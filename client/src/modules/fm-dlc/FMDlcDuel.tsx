import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CardData, CardInstance } from '@duel/duel-types';
import { DuelArena3D, type DestructionZoneHint } from '../../components/duel3d/DuelArena3D';
import { DUEL_HUD_ZOOM, uiZoom } from './uiScale';
import { FM_DUELISTS } from '../../../../src/modules/fm-dlc/duelist-decks';
import duelistKingdomCatalog from '../../data/duelist-kingdom-catalog.json';
import { getCardKind, isFMMonster } from '../../../../src/modules/fm-dlc/deck-generator';
import {
  activateMagicFromZone,
  ATTACK_TRAP_LIMITS,
  changeMonsterPosition,
  createForbiddenMemoriesMatch,
  declareAttack,
  finishOpponentTurn,
  getEffectiveStats,
  getGuardianStarOptions,
  getPlayableHandIndex,
  opponentNextAction,
  playCardFromHand,
  playFusion,
  previewBattle,
  previewFusion,
  getMatchRank,
  startOpponentTurn,
  type FMActionResult,
  type FMCardInstance,
  type FMMatchState,
} from '../../../../src/modules/fm-dlc/session';
import { resolveFusion, type FusionSuccess } from '../../../../src/modules/fm-dlc/fusion';
import type { GuardianStar } from '../../../../src/modules/fm-dlc/guardian-stars';
import { soundFX } from '../../utils/soundFX';
import { FMCardFace, FMHudStyles, STAR_LABELS_PT } from './FMCardFace';
import { FMDuelistPortrait, FM_SIGNATURE_CARDS } from './FMDuelistPortrait';
import { FMShop } from './FMShop';
import { getDuelistRecord, loadFMProgress, recordFMDuel, type FMDuelReward, type FMDuelistRecord, type FMProgress } from './fmProgress';
import type { FMRankCriterion, FMRankResult } from '../../../../src/modules/fm-dlc/rank';
import {
  FMBattleOverlay,
  FMCardDetail,
  FMFusionAnimation,
  FMLifePoints,
  FMPlacementDialog,
  recordToInstance,
  type BattleOverlayData,
  type CardDetailData,
  type PlacementChoice,
  FMCardReveal,
} from './FMOverlays';

interface ForbiddenMemoriesFreeDuelProps {
  playerNickname: string;
  playerDeck?: CardData[];
  playerDeckName?: string;
  /** False for the borrowed Yugi/Kaiba decks: wins then pay no Star Chips or cards. */
  playerDeckIsOwn?: boolean;
  /** Opens the DLC deck editor from the opponent picker. */
  onOpenDecks?: () => void;
  onExitToMenu: () => void;
  onHardwareError?: (reason: string) => void;
}

const IMAGE_CATALOG = duelistKingdomCatalog as CardData[];
const actionButton = 'rounded-lg border border-amber-700/70 bg-[#2b2115] px-3 py-2 text-[11px] font-black uppercase tracking-wider text-amber-100 transition hover:border-amber-400 hover:bg-[#48331a] disabled:cursor-not-allowed disabled:opacity-40';

type PendingPlacement =
  | { kind: 'NORMAL'; handIndex: number; zoneType: 'MONSTER' | 'SPELL_TRAP'; zoneIndex: number; card: CardInstance }
  | { kind: 'FUSION'; handIndices: number[]; zoneIndex: number; card: CardInstance; stars: GuardianStar[]; fused: boolean };

interface FusionAnimationState {
  materials: CardInstance[];
  resolution: FusionSuccess;
  onDone: () => void;
  title?: string;
}

/** CPU pacing (ms): time to "choose" a card, card reveal, and pause after each action. */
const CPU_THINK_MS = 1100;
const CPU_REVEAL_MS = 1600;
const CPU_AFTER_PLAY_MS = 1100;
const CPU_BETWEEN_ACTIONS_MS = 600;

const zoneUids = (state: FMMatchState): Map<string, DestructionZoneHint> => {
  const map = new Map<string, DestructionZoneHint>();
  ([['PLAYER', state.player], ['OPPONENT', state.opponent]] as const).forEach(([side, player]) => {
    player.monsterZones.forEach((card, zoneIndex) => card && map.set(card.uid, { uid: card.uid, isPlayer: side === 'PLAYER', zoneType: 'MONSTER', zoneIndex }));
    player.spellTrapZones.forEach((card, zoneIndex) => card && map.set(card.uid, { uid: card.uid, isPlayer: side === 'PLAYER', zoneType: 'SPELL_TRAP', zoneIndex }));
  });
  return map;
};

/** Height of the duel top bar in HUD pixels (before zoom). */
const TOP_BAR_HEIGHT = 58;

const useViewport = () => {
  const [size, setSize] = useState(() => ({ w: typeof window !== 'undefined' ? window.innerWidth : 1280, h: typeof window !== 'undefined' ? window.innerHeight : 720 }));
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return size;
};

const DIFFICULTY_PT: Record<string, string> = { EASY: 'Iniciante', NORMAL: 'Intermediário', HARD: 'Avançado', EXPERT: 'Mestre' };
const DIFFICULTY_COLOR: Record<string, string> = { EASY: 'text-teal-300', NORMAL: 'text-amber-300', HARD: 'text-rose-300', EXPERT: 'text-fuchsia-300' };

const StarchipIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#7a5a12" stroke="#f3d27a" strokeWidth="1.6" />
    <path d="M12 5.5 L13.9 10 L18.6 10.3 L15 13.4 L16.1 18 L12 15.5 L7.9 18 L9 13.4 L5.4 10.3 L10.1 10Z" fill="#f8e7a6" />
  </svg>
);

const formatBestRank = (record: FMDuelistRecord): string =>
  record.bestRank ? `${record.bestRank.letter}-${record.bestRank.style}` : '—';

const PICKER_COLUMNS = 4;

const DuelistPicker: React.FC<{
  playerNickname: string;
  progress: FMProgress;
  deckName?: string;
  deckIsOwn: boolean;
  onChoose: (id: string) => void;
  onOpenShop: () => void;
  onOpenDecks?: () => void;
  onExitToMenu: () => void;
}> = ({ playerNickname, progress, deckName, deckIsOwn, onChoose, onOpenShop, onOpenDecks, onExitToMenu }) => {
  const [focused, setFocused] = useState(0);
  const duelist = FM_DUELISTS[focused];
  const record = getDuelistRecord(progress, duelist.id);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const total = FM_DUELISTS.length;
      if (event.key === 'ArrowRight') setFocused((value) => (value + 1) % total);
      else if (event.key === 'ArrowLeft') setFocused((value) => (value - 1 + total) % total);
      else if (event.key === 'ArrowDown') setFocused((value) => Math.min(total - 1, value + PICKER_COLUMNS));
      else if (event.key === 'ArrowUp') setFocused((value) => Math.max(0, value - PICKER_COLUMNS));
      else if (event.key === 'Enter') onChoose(FM_DUELISTS[focused].id);
      else if (event.key === 'Escape') onExitToMenu();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focused, onChoose, onExitToMenu]);

  return (
    <div className="ygo-duelist-picker relative h-[100dvh] w-full overflow-hidden bg-[#07060a] text-stone-100">
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 30% 20%, #3b2a10 0%, transparent 55%), radial-gradient(circle at 80% 90%, #1d1440 0%, transparent 50%)' }} />
      <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 4px)' }} />
      <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto p-5" style={uiZoom(DUEL_HUD_ZOOM)}>
        <header className="ygo-picker-header mx-auto mb-5 flex w-full max-w-6xl items-center justify-between gap-4 border-b border-amber-800/50 pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.4em] text-amber-500">Forbidden Memories</p>
            <h1 className="font-serif text-3xl font-black uppercase tracking-[0.12em] text-amber-100 sm:text-4xl">Free Duel</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-[9px] font-bold uppercase tracking-widest text-stone-500">{playerNickname}</p>
              <p className="flex items-center justify-end gap-1.5 font-mono text-lg font-black text-amber-200"><StarchipIcon className="h-5 w-5" />{progress.starchips}<span className="text-[10px] font-bold uppercase tracking-widest text-amber-500/80">Star Chips</span></p>
              <p className="text-[9px] font-bold uppercase tracking-widest text-stone-500">Ranking: {progress.earnedStarchips} ganhas</p>
            </div>
            {onOpenDecks && <button className={`${actionButton} border-amber-400 text-amber-200`} onClick={onOpenDecks}>Decks</button>}
            <button className={`${actionButton} border-amber-400 text-amber-200`} onClick={onOpenShop}>Loja</button>
            <button className={actionButton} onClick={onExitToMenu}>Voltar</button>
          </div>
        </header>

        <div className="mx-auto grid w-full max-w-6xl flex-1 gap-5 lg:grid-cols-[minmax(260px,340px)_1fr]">
          {/* Highlighted opponent */}
          <section key={duelist.id} className="ygo-rival-card fm-fade flex flex-col overflow-hidden rounded-2xl border-2 border-amber-600/70 bg-[#120e09] shadow-[0_0_40px_rgba(180,120,30,0.18)]">
            <div className="relative aspect-[6/7] w-full overflow-hidden border-b-2 border-amber-700/60">
              <FMDuelistPortrait duelistId={duelist.id} title={duelist.name} className="h-full w-full" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-4 pb-3 pt-10">
                <h2 className="font-serif text-3xl font-black leading-none text-amber-100">{duelist.name}</h2>
                <p className="mt-1 text-xs text-stone-300">{duelist.title}</p>
                <p className="mt-1 text-[10px] uppercase tracking-widest text-amber-500/80">Carta-assinatura: {FM_SIGNATURE_CARDS[duelist.id]}</p>
              </div>
            </div>
            <dl className="grid grid-cols-3 gap-px bg-amber-900/30 text-center">
              <div className="bg-[#120e09] px-2 py-2.5"><dt className="text-[9px] font-bold uppercase tracking-widest text-stone-500">Nível</dt><dd className={`truncate text-[10px] font-black uppercase ${DIFFICULTY_COLOR[duelist.difficulty]}`}>{DIFFICULTY_PT[duelist.difficulty]}</dd></div>
              <div className="bg-[#120e09] px-2 py-2.5"><dt className="text-[9px] font-bold uppercase tracking-widest text-stone-500">V / D</dt><dd className="font-mono text-sm font-black text-stone-100">{record.wins} / {record.losses}</dd></div>
              <div className="bg-[#120e09] px-2 py-2.5"><dt className="text-[9px] font-bold uppercase tracking-widest text-stone-500">Melhor rank</dt><dd className="font-mono text-sm font-black text-amber-200">{formatBestRank(record)}</dd></div>
            </dl>
            <button
              className="m-3 rounded-xl border-2 border-amber-400 bg-gradient-to-b from-[#7a5216] to-[#4a3010] py-3 font-serif text-lg font-black uppercase tracking-[0.25em] text-amber-50 shadow-lg transition hover:brightness-125"
              onClick={() => onChoose(duelist.id)}
            >
              Duelar
            </button>
          </section>

          {/* Portrait grid */}
          <section className="grid content-start gap-3" style={{ gridTemplateColumns: `repeat(${PICKER_COLUMNS}, minmax(0, 1fr))` }}>
            {FM_DUELISTS.map((item, index) => {
              const active = index === focused;
              const itemRecord = getDuelistRecord(progress, item.id);
              return (
                <button
                  key={item.id}
                  onMouseEnter={() => setFocused(index)}
                  onFocus={() => setFocused(index)}
                  onClick={() => (active ? onChoose(item.id) : setFocused(index))}
                  onDoubleClick={() => onChoose(item.id)}
                  className={`ygo-duelist-tile group relative overflow-hidden rounded-xl border-2 bg-black text-left transition ${active ? 'z-10 scale-[1.04] border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.45)]' : 'border-stone-700/80 opacity-80 hover:opacity-100'}`}
                  style={{ animationDelay: `${Math.min(index, 12) * 42}ms` }}
                  aria-label={`${item.name}, ${DIFFICULTY_PT[item.difficulty]}`}
                >
                  <FMDuelistPortrait duelistId={item.id} title={item.name} className="block aspect-[6/7] w-full" />
                  <div className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[9px] font-black text-amber-300">{String(index + 1).padStart(2, '0')}</div>
                  {itemRecord.wins > 0 && (
                    <div className="absolute right-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[9px] font-black text-emerald-300">{formatBestRank(itemRecord)}</div>
                  )}
                  <div className={`border-t-2 px-2 py-1.5 ${active ? 'border-amber-300 bg-[#3a2810]' : 'border-stone-800 bg-[#14100b]'}`}>
                    <p className="truncate font-serif text-[13px] font-black text-amber-100">{item.name}</p>
                    <p className={`text-[9px] font-bold uppercase tracking-widest ${DIFFICULTY_COLOR[item.difficulty]}`}>{DIFFICULTY_PT[item.difficulty]}</p>
                  </div>
                </button>
              );
            })}
            <p className="col-span-full mt-2 text-[10px] leading-relaxed text-stone-500">
              Setas para escolher, Enter para duelar. Cada vitória rende Star Chips conforme o rank (S=5, A=4, B=3, C=2, D=1, em POW ou TEC) e uma carta do rival, sorteada como no FM. As cartas vão para o baú; monte seus decks de 40 cartas em Decks.
            </p>
            <p className={`col-span-full rounded-lg border px-3 py-2 text-[11px] font-bold ${deckIsOwn ? 'border-emerald-800/70 bg-emerald-950/30 text-emerald-200' : 'border-rose-800/70 bg-rose-950/30 text-rose-200'}`}>
              Deck ativo: {deckName ?? 'padrão'} · {deckIsOwn ? 'vitórias rendem Star Chips e cartas' : 'deck emprestado, vitórias não rendem prêmio'}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

const RANK_CRITERIA_PT: Record<FMRankCriterion, string> = {
  turns: 'Turnos',
  effectiveAttacks: 'Ataques efetivos',
  defensiveWins: 'Vitórias em defesa',
  faceDownPlays: 'Cartas para baixo',
  fusions: 'Fusões',
  equips: 'Equipamentos',
  pureMagics: 'Magias',
  triggeredTraps: 'Armadilhas disparadas',
  remainingCards: 'Cartas no deck',
  remainingLifePoints: 'LP restantes',
};

const VICTORY_PT: Record<string, string> = {
  LIFE_POINTS: 'Pontos de vida zerados',
  DECK_OUT: 'Deck esgotado',
  EXODIA: 'Exodia',
};

export const FMDuelResult: React.FC<{
  playerWon: boolean;
  winReason: FMMatchState['winReason'];
  opponentName: string;
  rank: FMRankResult | null;
  reward: FMDuelReward | null;
  totalStarchips: number;
  onRematch: () => void;
  onChooseRival: () => void;
  onMenu: () => void;
}> = ({ playerWon, winReason, opponentName, rank, reward, totalStarchips, onRematch, onChooseRival, onMenu }) => (
  <div className="pointer-events-auto absolute inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
    <div className="fm-pop w-full max-w-lg rounded-2xl border border-amber-700/70 bg-[#17110b] p-6 text-center shadow-2xl">
      <p className="text-[10px] font-black uppercase tracking-[0.35em] text-amber-500">Fim de duelo · {opponentName}</p>
      <h2 className="mt-2 font-serif text-3xl font-black text-amber-100">{playerWon ? 'Vitória!' : 'Derrota'}</h2>
      <p className="mt-1 text-sm text-stone-400">{winReason === 'EXODIA' ? 'As cinco peças de Exodia foram reunidas.' : winReason === 'DECK_OUT' ? 'Um duelista não conseguiu completar a mão.' : 'Os pontos de vida de um dos duelistas chegaram a zero.'}</p>

      {reward?.card ? (
        <div className="mt-4 flex flex-col items-center rounded-xl border-2 border-amber-400/80 bg-gradient-to-b from-[#3a2810] to-[#17110b] p-4 shadow-[0_0_40px_rgba(251,191,36,0.25)]">
          <p className="text-[11px] font-black uppercase tracking-[0.3em] text-amber-300">Você ganhou uma carta!</p>
          <div className="fm-pop mt-3"><FMCardFace card={recordToInstance(reward.card, 'duel-drop')} width={150} stars={reward.card.guardianStars} /></div>
          <p className="mt-3 font-serif text-2xl font-black text-amber-100">{reward.card.name}</p>
          <p className="font-mono text-xs text-stone-400">{reward.card.type}{reward.card.attack || reward.card.defense ? ` · ${reward.card.attack}/${reward.card.defense}` : ''} · foi para o baú</p>
        </div>
      ) : playerWon && reward && !reward.ownDeck ? (
        <div className="mt-4 rounded-xl border-2 border-rose-700/70 bg-rose-950/40 p-4">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-rose-200">Nenhuma carta ganha</p>
          <p className="mt-1 text-xs text-rose-100/90">Você venceu com um deck emprestado (Yugi ou Kaiba), que não rende carta nem Star Chips. Ative o seu deck inicial ou um deck que você montou no construtor.</p>
        </div>
      ) : null}

      {rank ? (
        <div className="mt-5 rounded-xl border border-amber-800/60 bg-black/40 p-4">
          <div className="flex items-center justify-center gap-6">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-widest text-stone-500">Rank</p>
              <p className="fm-pop font-serif text-5xl font-black leading-none text-amber-200">{rank.letter}<span className="ml-1 text-xl text-amber-400">{rank.style}</span></p>
              <p className="mt-1 font-mono text-[11px] text-stone-400">{rank.points} pontos</p>
            </div>
            <div className="h-14 w-px bg-amber-900/60" />
            <div>
              <p className="text-[9px] font-bold uppercase tracking-widest text-stone-500">Star Chips</p>
              <p className="flex items-center justify-center gap-1.5 font-mono text-3xl font-black text-amber-100"><StarchipIcon className="h-7 w-7" />+{reward?.starchips ?? 0}</p>
              <p className="mt-1 font-mono text-[11px] text-stone-400">Total: {totalStarchips}</p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-amber-900/40 pt-3 text-left text-[11px]">
            <div className="col-span-2 flex justify-between text-stone-400"><dt>Base · {VICTORY_PT[winReason ?? 'LIFE_POINTS']}</dt><dd className="font-mono">50 {rank.victoryPoints >= 0 ? '+' : '−'} {Math.abs(rank.victoryPoints)}</dd></div>
            {rank.breakdown.map((item) => (
              <div key={item.criterion} className="flex justify-between gap-2">
                <dt className="truncate text-stone-400">{RANK_CRITERIA_PT[item.criterion]} <span className="text-stone-600">({item.value})</span></dt>
                <dd className={`font-mono font-bold ${item.points > 0 ? 'text-emerald-300' : item.points < 0 ? 'text-rose-300' : 'text-stone-500'}`}>{item.points > 0 ? `+${item.points}` : item.points}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p className="mt-5 rounded-xl border border-stone-800 bg-black/40 p-3 text-xs text-stone-400">Derrotas não rendem Star Chips. Total atual: <span className="font-mono font-bold text-amber-200">{totalStarchips}</span></p>
      )}

      <div className="mt-6 flex justify-center gap-2">
        <button className={actionButton} onClick={onRematch}>Revanche</button>
        <button className={actionButton} onClick={onChooseRival}>Escolher rival</button>
        <button className={actionButton} onClick={onMenu}>Menu</button>
      </div>
    </div>
  </div>
);

export const FMDlcDuel: React.FC<ForbiddenMemoriesFreeDuelProps> = ({
  playerNickname,
  playerDeck,
  playerDeckName,
  playerDeckIsOwn = false,
  onOpenDecks,
  onExitToMenu,
  onHardwareError,
}) => {
  const [match, setMatch] = useState<FMMatchState | null>(null);
  const [selectedHandUid, setSelectedHandUid] = useState<string | null>(null);
  const [fusionMode, setFusionMode] = useState(false);
  const [fusionQueue, setFusionQueue] = useState<string[]>([]);
  const [selectedAttackerZone, setSelectedAttackerZone] = useState<number | null>(null);
  const [selectedMagicZone, setSelectedMagicZone] = useState<number | null>(null);
  const [message, setMessage] = useState('Escolha uma carta da mão e depois uma zona no campo.');
  const [busy, setBusy] = useState(false);
  const [hoverCard, setHoverCard] = useState<CardInstance | null>(null);
  const [pending, setPending] = useState<PendingPlacement | null>(null);
  const [fusionAnim, setFusionAnim] = useState<FusionAnimationState | null>(null);
  const [reveal, setReveal] = useState<{ card: CardInstance; caption: string } | null>(null);
  const [battle, setBattle] = useState<BattleOverlayData | null>(null);
  const [progress, setProgress] = useState<FMProgress>(() => loadFMProgress(playerNickname));
  const [shopOpen, setShopOpen] = useState(false);
  const [duelResult, setDuelResult] = useState<{ matchId: string; rank: FMRankResult | null; reward: FMDuelReward } | null>(null);

  // 3D arena animation inputs (the arena already implements these effects).
  const [slamZone, setSlamZone] = useState<{ isPlayer: boolean; zoneIndex: number } | null>(null);
  const [lungingZone, setLungingZone] = useState<{ isPlayer: boolean; zoneIndex: number; targetIndex?: number | null } | null>(null);
  const [targetHitZone, setTargetHitZone] = useState<{ isPlayer: boolean; zoneIndex: number | null } | null>(null);
  const [destroyedCardUids, setDestroyedCardUids] = useState<string[]>([]);
  const [destructionHints, setDestructionHints] = useState<DestructionZoneHint[]>([]);
  const [floatingDamage, setFloatingDamage] = useState<{ amount: number; isPlayer: boolean; zoneIndex: number | null } | null>(null);
  const [isCameraShaking, setIsCameraShaking] = useState(false);
  const [activeFieldVfx, setActiveFieldVfx] = useState<'DARK_HOLE' | null>(null);

  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  const wait = (ms: number) => new Promise<void>((resolve) => later(resolve, ms));

  // Record each finished duel once (Star Chips go to the local ranking).
  useEffect(() => {
    if (!match?.isGameOver || duelResult?.matchId === match.matchId) return;
    const rank = getMatchRank(match);
    const recorded = recordFMDuel(playerNickname, match.opponentId, rank, { ownDeck: playerDeckIsOwn });
    setProgress(recorded.progress);
    setDuelResult({ matchId: match.matchId, rank, reward: recorded.reward });
  }, [match, duelResult, playerNickname, playerDeckIsOwn]);

  const viewport = useViewport();
  const hudW = viewport.w / DUEL_HUD_ZOOM;
  const hudH = viewport.h / DUEL_HUD_ZOOM;
  const handCardWidth = Math.round(Math.max(82, Math.min(136, (hudW - 360) / 5.6, (hudH * 0.27) / 1.55)));

  const selectedCardIndex = useMemo(
    () => match && selectedHandUid ? getPlayableHandIndex(match.player.hand, selectedHandUid) : -1,
    [match, selectedHandUid]
  );
  const selectedCard = match && selectedCardIndex >= 0 ? match.player.hand[selectedCardIndex] : null;

  // Always-visible ATK/DEF (terrain and equips included) and Guardian Star of each visible
  // monster, shown in the field panel (the shared 3D arena is left untouched).
  const statLabels = useMemo(() => {
    const labels: Record<string, { label: string; subLabel?: string }> = {};
    if (!match) return labels;
    const add = (card: FMCardInstance | null, visible: boolean) => {
      if (!card || !visible) return;
      const stats = getEffectiveStats(match, card);
      const star = card.guardianStar ? ` · ${STAR_LABELS_PT[card.guardianStar]}` : '';
      const name = card.data.name.length > 14 ? `${card.data.name.slice(0, 13)}…` : card.data.name;
      labels[card.uid] = { label: `${stats.attack} / ${stats.defense}`, subLabel: `${name}${star}` };
    };
    match.player.monsterZones.forEach((card) => add(card, true));
    match.opponent.monsterZones.forEach((card) => add(card, Boolean(card && !card.isFaceDown)));
    return labels;
  }, [match]);

  const resetSelection = () => {
    setSelectedHandUid(null);
    setFusionMode(false);
    setFusionQueue([]);
    setSelectedAttackerZone(null);
    setSelectedMagicZone(null);
  };

  /** Applies a new engine state and drives the arena effects from the difference. */
  const commit = (next: FMMatchState, previous: FMMatchState, options: { destruction?: boolean } = {}) => {
    setMatch(next);
    if (options.destruction !== false) {
      const before = zoneUids(previous);
      const after = zoneUids(next);
      const gone = Array.from(before.values()).filter((hint) => !after.has(hint.uid));
      if (gone.length) {
        const uids = gone.map((hint) => hint.uid);
        setDestructionHints((prev) => [...prev, ...gone]);
        setDestroyedCardUids((prev) => [...prev, ...uids]);
        soundFX.playDestruction();
        later(() => {
          setDestroyedCardUids((prev) => prev.filter((uid) => !uids.includes(uid)));
          setDestructionHints((prev) => prev.filter((hint) => !uids.includes(hint.uid)));
        }, 700);
      }
    }
    const playerLoss = previous.player.lifePoints - next.player.lifePoints;
    const rivalLoss = previous.opponent.lifePoints - next.opponent.lifePoints;
    if (playerLoss > 0 || rivalLoss > 0) {
      const toPlayer = playerLoss > 0;
      setFloatingDamage({ amount: toPlayer ? playerLoss : rivalLoss, isPlayer: toPlayer, zoneIndex: null });
      later(() => setFloatingDamage(null), 1300);
      setIsCameraShaking(true);
      later(() => setIsCameraShaking(false), 320);
    } else if (next.player.lifePoints > previous.player.lifePoints || next.opponent.lifePoints > previous.opponent.lifePoints) {
      soundFX.playHeal();
    }
  };

  /** Shows a sprung trap face-up for a moment. Returns true when it destroyed the attacker. */
  const showTrap = async (trap: CardInstance, ownerName: string): Promise<boolean> => {
    soundFX.playFlipCard();
    const destroys = trap.data.name.toLowerCase() in ATTACK_TRAP_LIMITS;
    // Fake Trap is a bluff in Forbidden Memories: it springs, does nothing, and the attack goes on.
    setReveal({ card: { ...trap, isFaceDown: false }, caption: destroys ? `Armadilha de ${ownerName}` : `${ownerName} blefou: ${trap.data.name} não tem efeito` });
    if (!destroys) setMessage(`${trap.data.name} era só um blefe. O ataque continua!`);
    await wait(CPU_REVEAL_MS);
    setReveal(null);
    return destroys;
  };

  const slam = (isPlayer: boolean, zoneIndex: number) => {
    setSlamZone({ isPlayer, zoneIndex });
    later(() => setSlamZone(null), 520);
  };

  const startMatch = (opponentId: string) => {
    const next = createForbiddenMemoriesMatch({
      playerNickname,
      playerDeck,
      opponentId,
      imageCatalog: IMAGE_CATALOG,
      seed: (Date.now() ^ Math.floor(Math.random() * 0xffff)) >>> 0,
    });
    setMatch(next);
    resetSelection();
    setMessage(`Duelo iniciado contra ${next.opponent.nickname}.`);
  };

  const handleHandCardClick = (card: CardInstance) => {
    if (!match || busy || match.activeSide !== 'PLAYER') return;
    setSelectedAttackerZone(null);
    setSelectedMagicZone(null);
    if (fusionMode) {
      const nextQueue = fusionQueue.includes(card.uid) ? fusionQueue.filter((uid) => uid !== card.uid) : [...fusionQueue, card.uid];
      setFusionQueue(nextQueue);
      setMessage(nextQueue.length
        ? `Fusão com ${nextQueue.length} carta(s). Escolha uma zona de monstro: vazia, ou ocupada para fundir com o monstro dela.`
        : 'Fusão: escolha as cartas da mão na ordem desejada.');
      return;
    }
    const nextUid = selectedHandUid === card.uid ? null : card.uid;
    setSelectedHandUid(nextUid);
    setMessage(nextUid
      ? (isFMMonster(card) ? 'Escolha uma zona de monstro. Zona ocupada = fusão com o monstro dela.' : 'Escolha uma zona de magia/armadilha.')
      : 'Escolha uma carta da mão.');
  };

  const handIndicesForPlay = (): number[] => {
    if (!match) return [];
    if (fusionMode) return fusionQueue.map((uid) => getPlayableHandIndex(match.player.hand, uid)).filter((index) => index >= 0);
    return selectedCardIndex >= 0 ? [selectedCardIndex] : [];
  };

  const startFusion = (handIndices: number[], zoneIndex: number) => {
    if (!match) return;
    const preview = previewFusion(match, { side: 'PLAYER', handIndices, zoneIndex });
    if (!preview.ok) { setMessage(preview.message); return; }
    // Dry run of the real action (pure) so unsupported sequences are refused before animating.
    const dryRun = playFusion(match, { side: 'PLAYER', handIndices, zoneIndex });
    if (!dryRun.success) { setMessage(dryRun.message); return; }
    const field = match.player.monsterZones[zoneIndex];
    const materials = [...(field ? [field] : []), ...handIndices.map((index) => match.player.hand[index])];
    const finalCard = preview.final.source === 'MATERIAL' ? materials[preview.final.materialIndex] : recordToInstance(preview.final.card, 'fusion-preview');
    setBusy(true);
    setFusionAnim({
      materials,
      resolution: preview,
      onDone: () => {
        setFusionAnim(null);
        setBusy(false);
        setPending({ kind: 'FUSION', handIndices, zoneIndex, card: finalCard, stars: preview.final.card.guardianStars, fused: preview.fused });
      },
    });
  };

  const handleZoneClick = (isPlayer: boolean, zoneType: 'MONSTER' | 'SPELL_TRAP', index: number) => {
    if (!match || match.isGameOver || busy || pending || match.activeSide !== 'PLAYER') return;
    if (isPlayer) {
      const handIndices = handIndicesForPlay();
      if (handIndices.length > 0) {
        if (match.player.hasPlayedThisTurn) { setMessage('Você já jogou uma carta neste turno.'); return; }
        if (zoneType === 'MONSTER') {
          const occupied = Boolean(match.player.monsterZones[index]);
          if (handIndices.length >= 2 || occupied) { startFusion(handIndices, index); return; }
          const card = match.player.hand[handIndices[0]];
          if (!isFMMonster(card)) { setMessage('Magias e armadilhas vão na fileira de trás (ou sobre um monstro, para fusão).'); return; }
          setPending({ kind: 'NORMAL', handIndex: handIndices[0], zoneType, zoneIndex: index, card });
          return;
        }
        if (handIndices.length >= 2) { setMessage('A fusão termina numa zona de monstro.'); return; }
        const card = match.player.hand[handIndices[0]];
        if (isFMMonster(card)) { setMessage('Monstros vão na fileira da frente.'); return; }
        if (match.player.spellTrapZones[index]) { setMessage('Essa zona já está ocupada.'); return; }
        setPending({ kind: 'NORMAL', handIndex: handIndices[0], zoneType, zoneIndex: index, card });
        return;
      }
      if (zoneType === 'MONSTER' && match.player.monsterZones[index] && selectedMagicZone !== null
        && getCardKind(match.player.spellTrapZones[selectedMagicZone]!) === 'EQUIP') {
        activateSelectedMagic(index);
        return;
      }
      if (zoneType === 'MONSTER' && match.player.monsterZones[index]) {
        setSelectedAttackerZone(index);
        setSelectedMagicZone(null);
        setMessage('Monstro selecionado. Clique num monstro rival para atacar, ou use os botões.');
      } else if (zoneType === 'SPELL_TRAP' && match.player.spellTrapZones[index]) {
        const card = match.player.spellTrapZones[index]!;
        const kind = getCardKind(card);
        if (['MAGIC', 'FIELD', 'EQUIP'].includes(kind)) {
          setSelectedMagicZone(index);
          setSelectedAttackerZone(null);
          setMessage(kind === 'EQUIP'
            ? `${card.data.name} selecionado. Clique no monstro a equipar, ou "Ativar magia" para o primeiro que servir.`
            : `${card.data.name} selecionada. Use "Ativar magia".`);
        } else if (kind === 'TRAP') {
          setMessage(`${card.data.name} dispara sozinha quando o rival agir.`);
        }
      }
      return;
    }

    if (zoneType !== 'MONSTER' || selectedAttackerZone === null) return;
    if (!match.opponent.monsterZones.some(Boolean)) { void attackWith(selectedAttackerZone); return; }
    if (match.opponent.monsterZones[index]) void attackWith(selectedAttackerZone, index);
    else setMessage('Clique numa zona ocupada por um monstro rival.');
  };

  const confirmPlacement = (choice: PlacementChoice) => {
    if (!match || !pending) return;
    const result: FMActionResult = pending.kind === 'NORMAL'
      ? playCardFromHand(match, {
          side: 'PLAYER', handIndex: pending.handIndex, zoneType: pending.zoneType, zoneIndex: pending.zoneIndex,
          position: choice.position, faceDown: choice.faceDown, guardianStar: choice.guardianStar, imageCatalog: IMAGE_CATALOG,
        })
      : playFusion(match, {
          side: 'PLAYER', handIndices: pending.handIndices, zoneIndex: pending.zoneIndex,
          position: choice.position, guardianStar: choice.guardianStar, imageCatalog: IMAGE_CATALOG,
        });
    const placedZone = pending.kind === 'NORMAL' ? pending.zoneType : 'MONSTER';
    setPending(null);
    setMessage(result.message);
    if (!result.success) return;
    soundFX.playPlaceCard();
    const darkHole = pending.kind === 'NORMAL' && !choice.faceDown && pending.card.data.name.toLowerCase() === 'dark hole';
    if (darkHole) {
      setActiveFieldVfx('DARK_HOLE');
      later(() => setActiveFieldVfx(null), 1600);
    }
    commit(result.state, match, { destruction: pending.kind === 'NORMAL' });
    if (placedZone === 'MONSTER' && result.state.player.monsterZones[pending.zoneIndex]) slam(true, pending.zoneIndex);
    resetSelection();
  };

  const attackWith = async (attackerZone: number, defenderZone?: number) => {
    if (!match) return;
    const before = match;
    const result = declareAttack(before, attackerZone, defenderZone);
    if (!result.success) { setMessage(result.message); return; }
    const preview = previewBattle(before, attackerZone, defenderZone);
    const attacker = before.player.monsterZones[attackerZone] as FMCardInstance;
    const defender = defenderZone === undefined ? null : before.opponent.monsterZones[defenderZone] as FMCardInstance;
    setBusy(true);
    setSelectedAttackerZone(null);
    if (result.trap && await showTrap(result.trap, before.opponent.nickname)) {
      commit(result.state, before);
      setMessage(result.message);
      await wait(800);
      setBusy(false);
      return;
    }
    if (preview) {
      setBattle({
        attacker, attackerStar: attacker.guardianStar, defender: defender ? { ...defender, isFaceDown: false } : null, defenderStar: defender?.guardianStar,
        attackerPower: preview.attackerPower, defenderPower: preview.defenderPower,
        attackerStarBonus: preview.attackerStarBonus, defenderStarBonus: preview.defenderStarBonus,
        defenderPosition: preview.defenderPosition, attackerIsPlayer: true,
      });
    }
    soundFX.playAttackStrike();
    setLungingZone({ isPlayer: true, zoneIndex: attackerZone, targetIndex: defenderZone ?? null });
    await wait(700);
    soundFX.playCollisionImpact(defenderZone === undefined);
    setTargetHitZone({ isPlayer: false, zoneIndex: defenderZone ?? null });
    later(() => setTargetHitZone(null), 480);
    commit(result.state, before);
    setMessage(result.message);
    await wait(1100);
    setLungingZone(null);
    setBattle(null);
    setBusy(false);
  };

  const handleEndTurn = async () => {
    if (!match || busy) return;
    const began = startOpponentTurn(match);
    if (!began.success) { setMessage(began.message); return; }
    setBusy(true);
    resetSelection();
    const rival = began.state.opponent.nickname;
    const drawn = began.drawn ?? match;
    commit(drawn, match, { destruction: false });
    setMessage(`Vez de ${rival}. ${rival} está escolhendo uma carta...`);
    await wait(CPU_THINK_MS);

    const play = began.play;
    if (play?.kind === 'FUSION') {
      const resolution = resolveFusion(play.materials);
      if (resolution.ok) {
        await new Promise<void>((resolve) => setFusionAnim({
          materials: play.materials,
          resolution,
          title: `Fusão de ${rival}`,
          onDone: () => { setFusionAnim(null); resolve(); },
        }));
      }
    } else if ((play?.kind === 'MONSTER' && play.card) || play?.kind === 'ACTIVATE') {
      const shown = play.card!;
      soundFX.playFlipCard();
      setReveal({ card: shown, caption: play.kind === 'ACTIVATE' ? `${rival} ativa` : `${rival} invoca` });
      await wait(CPU_REVEAL_MS);
      setReveal(null);
    }

    let current = began.state;
    commit(current, drawn);
    if (play?.kind === 'MONSTER' || play?.kind === 'FUSION') { soundFX.playPlaceCard(); slam(false, play.zoneIndex); }
    if (play?.kind === 'BACK_ROW') soundFX.playPlaceCard();
    if (play?.kind === 'ACTIVATE' && play.card.data.name.toLowerCase() === 'dark hole') {
      setActiveFieldVfx('DARK_HOLE');
      later(() => setActiveFieldVfx(null), 1600);
    }
    const placedName = play && 'zoneIndex' in play ? current.opponent.monsterZones[play.zoneIndex]?.data.name : undefined;
    setMessage(
      !play ? `${rival} não jogou nenhuma carta.`
        : play.kind === 'MONSTER' ? (play.faceDown ? `${rival} baixou um monstro virado para baixo.` : `${rival} colocou ${placedName}.`)
          : play.kind === 'FUSION' ? `${rival} fundiu e colocou ${placedName}.`
            : play.kind === 'BACK_ROW' ? `${rival} baixou uma carta na fileira de trás.`
              : `${rival} ativou ${play.card.data.name}.`
    );
    await wait(CPU_AFTER_PLAY_MS);

    for (let guard = 0; guard < 20 && !current.isGameOver; guard++) {
      const step = opponentNextAction(current);
      const action = step.action;
      if (!action) break;
      if (action.kind === 'PASS') { current = step.state; commit(current, current); continue; }
      if (action.kind === 'DEFENSE' || action.kind === 'ACTIVATE') {
        if (action.kind === 'ACTIVATE' && action.cardName.toLowerCase() === 'dark hole') {
          setActiveFieldVfx('DARK_HOLE');
          later(() => setActiveFieldVfx(null), 1600);
        }
        soundFX.playPlaceCard();
        setMessage(action.kind === 'DEFENSE' ? `${action.cardName} mudou para Defesa.` : `${current.opponent.nickname} ativou ${action.cardName}.`);
        commit(step.state, current);
        current = step.state;
        await wait(action.kind === 'DEFENSE' ? 1000 : 1400);
        continue;
      }
      const info = action.attack;
      const attacker = current.opponent.monsterZones[info.attackerZone] as FMCardInstance;
      const defender = info.targetZone === null ? null : current.player.monsterZones[info.targetZone] as FMCardInstance;
      if (info.trap && await showTrap(info.trap, current.player.nickname)) {
        setMessage(`Sua armadilha ${info.trap.data.name} destruiu ${attacker.data.name}!`);
        commit(step.state, current);
        current = step.state;
        await wait(1000 + CPU_BETWEEN_ACTIONS_MS);
        continue;
      }
      setBattle({
        attacker, attackerStar: attacker.guardianStar, defender: defender ? { ...defender, isFaceDown: false } : null, defenderStar: defender?.guardianStar,
        attackerPower: info.attackerPower, defenderPower: info.defenderPower,
        attackerStarBonus: info.attackerStarBonus, defenderStarBonus: info.defenderStarBonus,
        defenderPosition: defender ? (defender.position === 'ATTACK' ? 'ATTACK' : 'DEFENSE') : null, attackerIsPlayer: false,
      });
      setMessage(defender ? `${attacker.data.name} ataca ${defender.data.name}!` : `${attacker.data.name} ataca diretamente!`);
      await wait(500);
      soundFX.playAttackStrike();
      setLungingZone({ isPlayer: false, zoneIndex: info.attackerZone, targetIndex: info.targetZone });
      await wait(900);
      soundFX.playCollisionImpact(info.targetZone === null);
      setTargetHitZone({ isPlayer: true, zoneIndex: info.targetZone });
      later(() => setTargetHitZone(null), 480);
      commit(step.state, current);
      current = step.state;
      await wait(1400);
      setLungingZone(null);
      setBattle(null);
      await wait(CPU_BETWEEN_ACTIONS_MS);
    }

    if (!current.isGameOver) {
      const finished = finishOpponentTurn(current);
      commit(finished.state, current, { destruction: false });
      current = finished.state;
      soundFX.playDrawCard();
      setMessage('Sua vez. Escolha uma carta da mão.');
    }
    setBusy(false);
  };

  const activateSelectedMagic = (targetZone?: number) => {
    if (!match || selectedMagicZone === null || busy) return;
    const card = match.player.spellTrapZones[selectedMagicZone];
    const result = activateMagicFromZone(match, 'PLAYER', selectedMagicZone, targetZone);
    // A trap that answered the magic (Goblin Fan, Reverse Trap...) leaves its line in the log.
    // The log is newest-first: the new lines sit before the previous top line.
    const added = match.log.length ? result.state.log.indexOf(match.log[0]) : result.state.log.length;
    const answered = result.state.log.slice(0, Math.max(0, added)).filter((line) => line.startsWith('Armadilha'));
    setMessage(result.success && answered.length ? `${answered.join(' ')} ${result.message}` : result.message);
    if (!result.success) return;
    if (card && getCardKind(card) === 'EQUIP') soundFX.playHeal();
    if (card?.data.name.toLowerCase() === 'dark hole') {
      setActiveFieldVfx('DARK_HOLE');
      later(() => setActiveFieldVfx(null), 1600);
    }
    commit(result.state, match);
    resetSelection();
  };

  const handlePositionChange = () => {
    if (!match || selectedAttackerZone === null || busy) return;
    const result = changeMonsterPosition(match, 'PLAYER', selectedAttackerZone);
    setMessage(result.message);
    if (result.success) { soundFX.playFlipCard(); setMatch(result.state); }
  };

  const toggleFusionMode = () => {
    const next = !fusionMode;
    setFusionMode(next);
    setFusionQueue([]);
    setSelectedHandUid(null);
    setSelectedAttackerZone(null);
    setSelectedMagicZone(null);
    setMessage(next ? 'Fusão: escolha as cartas da mão na ordem desejada.' : 'Fusão cancelada.');
  };

  const handleRestart = () => {
    if (!match) return;
    const next = createForbiddenMemoriesMatch({
      playerNickname: match.player.nickname,
      playerDeck,
      opponentId: match.opponentId,
      imageCatalog: IMAGE_CATALOG,
      seed: match.seed + 1,
    });
    setMatch(next);
    resetSelection();
    setMessage(`Nova partida contra ${next.opponent.nickname}.`);
  };

  if (!match) {
    if (shopOpen) {
      return <FMShop nickname={playerNickname} progress={progress} onProgress={setProgress} onBack={() => setShopOpen(false)} />;
    }
    return <DuelistPicker playerNickname={playerNickname} progress={progress} deckName={playerDeckName} deckIsOwn={playerDeckIsOwn} onChoose={startMatch} onOpenShop={() => setShopOpen(true)} onOpenDecks={onOpenDecks} onExitToMenu={onExitToMenu} />;
  }

  const handIndices = handIndicesForPlay();
  const canPlay = !match.player.hasPlayedThisTurn && match.activeSide === 'PLAYER' && !busy;
  const playingMonsterOrFusion = handIndices.length >= 2 || (handIndices.length === 1 && isFMMonster(match.player.hand[handIndices[0]]));
  const occupiedMonsterZones = match.player.monsterZones.map((card, index) => card ? index : -1).filter((index) => index >= 0);
  const validSummonZones = canPlay && handIndices.length > 0
    ? (playingMonsterOrFusion ? [0, 1, 2, 3, 4] : occupiedMonsterZones)
    : [];
  const validSpellTrapZones = canPlay && handIndices.length === 1 && !isFMMonster(match.player.hand[handIndices[0]])
    ? match.player.spellTrapZones.map((card, index) => card === null ? index : -1).filter((index) => index >= 0)
    : [];
  const playerWon = match.winner === 'PLAYER';

  // Card detail panel: hovered card, otherwise the current selection.
  const detailCard = hoverCard ?? selectedCard ?? (selectedAttackerZone !== null ? match.player.monsterZones[selectedAttackerZone] : null);
  const detail: CardDetailData | null = (() => {
    if (!detailCard) return null;
    const playerZone = match.player.monsterZones.findIndex((card) => card?.uid === detailCard.uid);
    const rivalZone = match.opponent.monsterZones.findIndex((card) => card?.uid === detailCard.uid);
    const inRivalSpells = match.opponent.spellTrapZones.some((card) => card?.uid === detailCard.uid);
    const onField = playerZone >= 0 || rivalZone >= 0;
    const live = playerZone >= 0 ? match.player.monsterZones[playerZone]! : rivalZone >= 0 ? match.opponent.monsterZones[rivalZone]! : detailCard;
    const hidden = Boolean((rivalZone >= 0 || inRivalSpells) && live.isFaceDown);
    const stats = onField ? getEffectiveStats(match, live) : undefined;
    let battleHint: string | undefined;
    if (rivalZone >= 0 && selectedAttackerZone !== null && !hidden) {
      const preview = previewBattle(match, selectedAttackerZone, rivalZone);
      if (preview) {
        const bonus = preview.attackerStarBonus ? ` (+${preview.attackerStarBonus} estrela)` : preview.defenderStarBonus ? ` (rival +${preview.defenderStarBonus} estrela)` : '';
        battleHint = `Seu ataque ${preview.attackerPower} x ${preview.defenderPosition === 'DEFENSE' ? 'DEF' : 'ATK'} ${preview.defenderPower}${bonus}`;
      }
    }
    return {
      card: live,
      hidden,
      stars: getGuardianStarOptions(live),
      activeStar: (live as FMCardInstance).guardianStar,
      attack: stats?.attack,
      defense: stats?.defense,
      owner: playerZone >= 0 ? 'Seu campo' : (rivalZone >= 0 || inRivalSpells) ? 'Campo rival' : 'Mão',
      battleHint,
    };
  })();

  const handHeight = Math.round(handCardWidth * 1.02 + 74);

  return (
    <div className="ygo-duel-screen relative h-[100dvh] w-full overflow-hidden bg-[#080706] text-stone-100">
      <FMHudStyles />
      <div className="absolute inset-x-0" style={{ top: Math.round(TOP_BAR_HEIGHT * DUEL_HUD_ZOOM), bottom: Math.max(0, Math.round(handHeight * DUEL_HUD_ZOOM) - 96) }}>
        <DuelArena3D
          playerMonsters={match.player.monsterZones}
          playerSpellTraps={match.player.spellTrapZones}
          opponentMonsters={match.opponent.monsterZones}
          opponentSpellTraps={match.opponent.spellTrapZones}
          playerHand={[]}
          opponentHandCount={match.opponent.hand.length}
          selectedHandCardUid={null}
          playerDeckCount={match.player.deck.length}
          playerGraveyardCount={match.player.graveyard.length}
          opponentDeckCount={match.opponent.deck.length}
          opponentGraveyardCount={match.opponent.graveyard.length}
          languagePt
          selectedAttackerZone={selectedAttackerZone}
          validSummonZones={validSummonZones}
          validSpellTrapZones={validSpellTrapZones}
          selectableTargetUids={selectedAttackerZone !== null
            ? match.opponent.monsterZones.filter((card): card is CardInstance => Boolean(card)).map((card) => card.uid)
            : []}
          slamZone={slamZone}
          lungingZone={lungingZone}
          targetHitZone={targetHitZone}
          destroyedCardUids={destroyedCardUids}
          destructionHints={destructionHints}
          floatingDamage={floatingDamage}
          isCameraShaking={isCameraShaking}
          activeFieldVfx={activeFieldVfx}
          onZoneClick={handleZoneClick}
          onCardHover={setHoverCard}
          onError={(error) => onHardwareError?.(error.message)}
        />
      </div>

      {/* HUD layer: zoomed for readability; the 3D arena below keeps its native resolution. */}
      <div className="pointer-events-none absolute inset-0 z-20" style={uiZoom(DUEL_HUD_ZOOM)}>
      <div className="ygo-duel-hud pointer-events-auto absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 border-b border-amber-900/50 bg-[#120e0a]/95 px-3 py-2 shadow-xl backdrop-blur sm:px-5">
        <div className="min-w-0">
          <p className="text-[8px] font-black uppercase tracking-[0.3em] text-amber-500">Forbidden Memories · DLC</p>
          <div className="flex items-center gap-2 text-xs sm:text-sm">
            <span className="truncate font-serif font-black text-amber-100">{match.player.nickname}</span>
            <span className="text-stone-600">vs</span>
            <span className="truncate font-serif font-black text-rose-200">{match.opponent.nickname}</span>
            <span className="ml-2 hidden rounded border border-amber-900/60 bg-black/40 px-1.5 py-0.5 text-[9px] text-stone-300 sm:inline">
              Turno {match.turn} · {match.activeSide === 'PLAYER' ? 'Sua vez' : 'Vez do rival'} · Terreno: {match.terrain || 'Normal'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 sm:gap-5">
          <FMLifePoints value={match.player.lifePoints} label="Seu LP" tone="player" />
          <FMLifePoints value={match.opponent.lifePoints} label="LP rival" tone="rival" />
          <button className={`${actionButton} px-2 py-1 text-[9px]`} onClick={onExitToMenu}>Sair</button>
        </div>
      </div>

      {/* Card detail panel */}
      <div className="pointer-events-auto absolute left-2 top-[64px] z-20 hidden w-[204px] md:block sm:left-4">
        <FMCardDetail data={detail} />
      </div>

      {/* Field stats: current ATK/DEF of every visible monster, zone by zone. */}
      <div className="pointer-events-auto absolute bottom-[38%] right-3 z-20 hidden w-56 rounded-lg border border-amber-900/50 bg-black/70 p-2 text-[10px] backdrop-blur lg:block">
        {([['Rival', match.opponent.monsterZones, 'text-rose-200'], ['Você', match.player.monsterZones, 'text-amber-100']] as const).map(([label, zones, tone]) => (
          <div key={label} className="mb-1 last:mb-0">
            <p className="font-black uppercase tracking-widest text-amber-500">{label}</p>
            {zones.every((card) => !card) && <p className="text-stone-500">Sem monstros</p>}
            {zones.map((card, index) => card ? (
              <p key={card.uid} className={`flex justify-between gap-2 ${tone}`}>
                <span className="truncate">{index + 1}. {statLabels[card.uid]?.subLabel ?? 'Virado para baixo'}</span>
                <span className="shrink-0 font-mono font-bold">{statLabels[card.uid]?.label ?? '? / ?'}</span>
              </p>
            ) : null)}
          </div>
        ))}
      </div>

      {/* Duel log */}
      <div className="pointer-events-auto absolute right-3 top-[66px] z-20 hidden max-h-[30%] w-56 overflow-y-auto rounded-lg border border-amber-900/50 bg-black/65 p-2 text-[10px] backdrop-blur lg:block">
        <p className="mb-1 border-b border-white/10 pb-1 font-black uppercase tracking-widest text-amber-500">Registro do duelo</p>
        {match.log.slice(0, 10).map((entry, index) => <p key={`${index}-${entry}`} className="mb-1 leading-snug text-stone-300">{entry}</p>)}
      </div>

      {/* Message */}
      <div className="pointer-events-none absolute inset-x-0 z-30 flex justify-center px-3" style={{ bottom: handHeight + 10 }}>
        <p key={message} className="ygo-duel-message max-w-[min(680px,92vw)] truncate rounded-full border border-amber-800/60 bg-black/75 px-4 py-1 text-[11px] font-semibold text-amber-100 shadow-lg backdrop-blur sm:text-xs">{message}</p>
      </div>

      {/* Hand + actions */}
      <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex items-end justify-center gap-3 border-t border-amber-900/50 bg-gradient-to-t from-[#090705] via-[#120d09]/95 to-[#120d09]/40 px-2 pb-2 pt-2" style={{ height: handHeight }}>
        <div className="ygo-hand-row flex items-end gap-2">
          {match.player.hand.map((card, index) => {
            const order = fusionQueue.indexOf(card.uid);
            const selected = fusionMode ? order >= 0 : selectedHandUid === card.uid;
            return (
              <div key={card.uid} className={`ygo-hand-card fm-rise transition-transform duration-200 ${selected ? '-translate-y-3' : 'hover:-translate-y-1.5'}`} style={{ animationDelay: `${index * 55}ms` }}>
                <FMCardFace
                  card={card}
                  width={handCardWidth}
                  stars={getGuardianStarOptions(card)}
                  selected={selected}
                  dimmed={match.activeSide !== 'PLAYER'}
                  onClick={() => handleHandCardClick(card)}
                  onMouseEnter={() => setHoverCard(card)}
                  onMouseLeave={() => setHoverCard(null)}
                  badge={order >= 0 ? (
                    <span className="fm-pop absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-amber-200 bg-amber-600 font-mono text-sm font-black text-black shadow-lg">{order + 1}</span>
                  ) : undefined}
                />
              </div>
            );
          })}
        </div>
        <div className="ygo-duel-actions flex w-[150px] shrink-0 flex-col gap-1.5 self-center sm:w-[170px]">
          <button className={`${actionButton} ${fusionMode ? 'border-amber-300 bg-[#5a3d17]' : ''}`} disabled={!canPlay || match.isGameOver} onClick={toggleFusionMode}>
            {fusionMode ? `Fusão (${fusionQueue.length}) · cancelar` : 'Fusão'}
          </button>
          <button className={actionButton} disabled={selectedAttackerZone === null || busy} onClick={handlePositionChange}>Mudar posição</button>
          <button className={actionButton} disabled={selectedMagicZone === null || busy} onClick={() => activateSelectedMagic()}>Ativar magia</button>
          <button className={actionButton} disabled={selectedAttackerZone === null || busy || match.opponent.monsterZones.some(Boolean)} onClick={() => selectedAttackerZone !== null && void attackWith(selectedAttackerZone)}>Ataque direto</button>
          <button className={`${actionButton} border-emerald-800/70 text-emerald-100`} disabled={match.isGameOver || busy || match.activeSide !== 'PLAYER'} onClick={() => void handleEndTurn()}>Encerrar turno</button>
          <p className="truncate text-center text-[8px] uppercase tracking-wider text-stone-500">Deck {match.player.deck.length} · Cemitério {match.player.graveyard.length}</p>
        </div>
      </div>

      {battle && <FMBattleOverlay data={battle} />}
      {fusionAnim && <FMFusionAnimation materials={fusionAnim.materials} resolution={fusionAnim.resolution} onDone={fusionAnim.onDone} title={fusionAnim.title} />}
      {reveal && <FMCardReveal card={reveal.card} caption={reveal.caption} stars={getGuardianStarOptions(reveal.card)} activeStar={(reveal.card as FMCardInstance).guardianStar} />}
      {pending && (
        <FMPlacementDialog
          key={`${pending.kind}-${pending.card.uid}`}
          card={pending.card}
          stars={pending.kind === 'FUSION' ? pending.stars : getGuardianStarOptions(pending.card)}
          isMonster={pending.kind === 'FUSION' || isFMMonster(pending.card)}
          allowFaceDown={pending.kind === 'NORMAL'}
          allowCancel={pending.kind === 'NORMAL'}
          title={pending.kind === 'FUSION' ? (pending.fused ? 'Resultado da fusão' : 'Sem fusão: esta carta fica no campo') : 'Colocar carta'}
          onConfirm={confirmPlacement}
          onCancel={() => setPending(null)}
        />
      )}

      {match.isGameOver && (
        <FMDuelResult
          playerWon={playerWon}
          winReason={match.winReason}
          opponentName={match.opponent.nickname}
          rank={duelResult?.matchId === match.matchId ? duelResult.rank : null}
          reward={duelResult?.matchId === match.matchId ? duelResult.reward : null}
          totalStarchips={progress.starchips}
          onRematch={handleRestart}
          onChooseRival={() => setMatch(null)}
          onMenu={onExitToMenu}
        />
      )}
      </div>
    </div>
  );
};
