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
import {
  BoltIcon,
  ChevronRightIcon,
  CloseIcon,
  InfoIcon,
  LayersIcon,
  LogIcon,
  SurrenderIcon,
  SwordsIcon,
} from '../../shared/icons';
import { PlayerLpPlates } from '../duel-arena/components/PlayerLpPlates';
import { FMCardFace, FMHudStyles, STAR_LABELS_PT } from './FMCardFace';
import {
  FMDuelistPortrait,
  FM_SIGNATURE_CARDS,
  getDlcSignatureArtUrl,
  preloadDlcPortraits,
} from './FMDuelistPortrait';
import { FMShop } from './FMShop';
import { getDuelistRecord, loadFMProgress, recordFMDuel, type FMDuelReward, type FMDuelistRecord, type FMProgress } from './fmProgress';
import { buildFMDlcBattleLogPayload, persistBattleLogToSupabase } from '../../utils/battleLogService';
import type { FMRankCriterion, FMRankResult } from '../../../../src/modules/fm-dlc/rank';
import {
  FMBattleOverlay,
  FMCardDetail,
  FMFusionAnimation,
  FMPlacementDialog,
  recordToInstance,
  type BattleOverlayData,
  type CardDetailData,
  type PlacementChoice,
  FMCardReveal,
} from './FMOverlays';

interface ForbiddenMemoriesFreeDuelProps {
  userId?: string;
  isGuest?: boolean;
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
    preloadDlcPortraits(FM_DUELISTS.map((d) => d.id));
  }, []);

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
    <div className="ygo-duelist-picker relative h-[100dvh] w-full overflow-hidden bg-[#07060a] text-stone-100 select-none">
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 30% 20%, #3b2a10 0%, transparent 55%), radial-gradient(circle at 80% 90%, #1d1440 0%, transparent 50%)' }} />
      <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 4px)' }} />
      <div className="relative z-10 flex h-full w-full flex-col overflow-hidden px-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] py-2 sm:py-2.5 lg:p-5">
        <header className="ygo-picker-header mx-auto mb-2 lg:mb-4 flex w-full max-w-6xl shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-amber-800/50 pb-1.5 lg:pb-3">
          <div className="min-w-0">
            <p className="hidden lg:block text-[10px] font-bold uppercase tracking-[0.4em] text-amber-500">Forbidden Memories</p>
            <div className="flex items-baseline gap-2">
              <h1 className="font-serif text-lg sm:text-xl lg:text-4xl font-black uppercase tracking-[0.1em] text-amber-100 leading-none truncate">Free Duel</h1>
              <span className="lg:hidden hidden sm:inline text-[9px] font-bold uppercase tracking-[0.22em] text-amber-500/90 truncate">Forbidden Memories</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-3 shrink-0">
            <div className="text-right pr-1">
              <p className="hidden lg:block text-[9px] font-bold uppercase tracking-widest text-stone-500">{playerNickname}</p>
              <p className="flex items-center justify-end gap-1 font-mono text-xs sm:text-sm lg:text-lg font-black text-amber-200 leading-none"><StarchipIcon className="h-3.5 w-3.5 lg:h-5 lg:w-5" />{progress.starchips}<span className="hidden sm:inline text-[9px] lg:text-[10px] font-bold uppercase tracking-widest text-amber-500/80">Star Chips</span></p>
              <p className="hidden lg:block text-[9px] font-bold uppercase tracking-widest text-stone-500">Ranking: {progress.earnedStarchips} ganhas</p>
            </div>
            {onOpenDecks && <button className={`${actionButton} !px-2.5 !py-1.5 lg:!px-3 lg:!py-2 !text-[10px] lg:!text-[11px] border-amber-400 text-amber-200`} onClick={onOpenDecks}>Decks</button>}
            <button className={`${actionButton} !px-2.5 !py-1.5 lg:!px-3 lg:!py-2 !text-[10px] lg:!text-[11px] border-amber-400 text-amber-200`} onClick={onOpenShop}>Loja</button>
            <button className={`${actionButton} !px-2.5 !py-1.5 lg:!px-3 lg:!py-2 !text-[10px] lg:!text-[11px]`} onClick={onExitToMenu}>Voltar</button>
          </div>
        </header>

        <div className="mx-auto grid w-full max-w-6xl flex-1 min-h-0 gap-2 sm:gap-3 lg:gap-5 grid-cols-1 sm:grid-cols-[minmax(195px,235px)_1fr] md:grid-cols-[minmax(225px,265px)_1fr] lg:grid-cols-[minmax(280px,340px)_1fr]">
          {/* Highlighted opponent */}
          <section className="ygo-rival-card flex flex-row sm:flex-col min-h-0 h-auto sm:h-full lg:h-auto lg:self-start overflow-hidden rounded-xl lg:rounded-2xl border-2 border-amber-600/70 bg-[#120e09] shadow-[0_0_40px_rgba(180,120,30,0.18)]">
            <div className="relative w-28 sm:w-full shrink-0 sm:shrink sm:flex-1 sm:min-h-[96px] lg:flex-none lg:aspect-[6/7] overflow-hidden border-r sm:border-r-0 sm:border-b-2 border-amber-700/60">
              <FMDuelistPortrait duelistId={duelist.id} title={duelist.name} priority className="h-full w-full" />
              <div className="hidden sm:block absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-2.5 pb-2 pt-7 lg:px-4 lg:pb-3 lg:pt-10">
                <h2 className="font-serif text-lg md:text-xl lg:text-3xl font-black leading-none text-amber-100 truncate">{duelist.name}</h2>
                <p className="mt-0.5 lg:mt-1 text-[10px] lg:text-xs text-stone-300 truncate">{duelist.title}</p>
                <p className="hidden lg:block mt-1 text-[10px] uppercase tracking-widest text-amber-500/80 truncate">Carta-assinatura: {FM_SIGNATURE_CARDS[duelist.id]}</p>
              </div>
            </div>
            <div className="flex flex-1 sm:flex-none flex-col justify-between min-w-0">
              <div className="sm:hidden px-2.5 pt-2">
                <h2 className="font-serif text-base font-black leading-tight text-amber-100 truncate">{duelist.name}</h2>
                <p className="text-[10px] text-stone-400 truncate">{duelist.title}</p>
              </div>
              <dl className="grid grid-cols-3 gap-px bg-amber-900/30 text-center shrink-0">
                <div className="bg-[#120e09] px-1.5 py-1 sm:py-1.5 lg:px-2 lg:py-2.5"><dt className="text-[8px] lg:text-[9px] font-bold uppercase tracking-wider text-stone-500">Nível</dt><dd className={`truncate text-[9px] lg:text-[10px] font-black uppercase ${DIFFICULTY_COLOR[duelist.difficulty]}`}>{DIFFICULTY_PT[duelist.difficulty]}</dd></div>
                <div className="bg-[#120e09] px-1.5 py-1 sm:py-1.5 lg:px-2 lg:py-2.5"><dt className="text-[8px] lg:text-[9px] font-bold uppercase tracking-wider text-stone-500">V / D</dt><dd className="font-mono text-xs lg:text-sm font-black text-stone-100">{record.wins} / {record.losses}</dd></div>
                <div className="bg-[#120e09] px-1.5 py-1 sm:py-1.5 lg:px-2 lg:py-2.5"><dt className="text-[8px] lg:text-[9px] font-bold uppercase tracking-wider text-stone-500">Rank</dt><dd className="font-mono text-xs lg:text-sm font-black text-amber-200">{formatBestRank(record)}</dd></div>
              </dl>
              <button
                className="m-2 lg:m-3 rounded-lg lg:rounded-xl border-2 border-amber-400 bg-gradient-to-b from-[#7a5216] to-[#4a3010] py-1.5 sm:py-2 lg:py-3 font-serif text-sm lg:text-lg font-black uppercase tracking-[0.22em] text-amber-50 shadow-lg transition hover:brightness-125 cursor-pointer shrink-0"
                onClick={() => onChoose(duelist.id)}
              >
                Duelar
              </button>
            </div>
          </section>

          {/* Portrait grid (scrollable right pane on mobile landscape so highlighted opponent & Duel button stay pinned) */}
          <section className="flex flex-col min-h-0 overflow-y-auto pr-0.5">
            <div className="grid content-start grid-cols-2 sm:grid-cols-4 gap-2 lg:gap-3 p-0.5">
              {FM_DUELISTS.map((item, index) => {
                const active = index === focused;
                const itemRecord = getDuelistRecord(progress, item.id);
                return (
                  <button
                    key={item.id}
                    onMouseEnter={() => setFocused(index)}
                    onFocus={() => setFocused(index)}
                    onClick={() => setFocused(index)}
                    onDoubleClick={() => onChoose(item.id)}
                    className={`ygo-duelist-tile group relative flex flex-col overflow-hidden rounded-lg lg:rounded-xl border-2 bg-black text-left transition cursor-pointer ${active ? 'z-10 border-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.45)]' : 'border-stone-700/80 opacity-85 hover:opacity-100'}`}
                    style={{ animationDelay: `${Math.min(index, 12) * 42}ms` }}
                    aria-label={`${item.name}, ${DIFFICULTY_PT[item.difficulty]}`}
                  >
                    <FMDuelistPortrait duelistId={item.id} title={item.name} priority={index < 8} className="block aspect-[5/4] lg:aspect-[6/7] w-full" />
                    <div className="absolute left-1 top-1 lg:left-1.5 lg:top-1.5 rounded bg-black/75 px-1 py-0.5 lg:px-1.5 font-mono text-[8px] lg:text-[9px] font-black text-amber-300 leading-none">{String(index + 1).padStart(2, '0')}</div>
                    {itemRecord.wins > 0 && (
                      <div className="absolute right-1 top-1 lg:right-1.5 lg:top-1.5 rounded bg-black/75 px-1 py-0.5 lg:px-1.5 font-mono text-[8px] lg:text-[9px] font-black text-emerald-300 leading-none">{formatBestRank(itemRecord)}</div>
                    )}
                    <div className={`border-t px-1.5 py-1 lg:border-t-2 lg:px-2 lg:py-1.5 ${active ? 'border-amber-300 bg-[#3a2810]' : 'border-stone-800 bg-[#14100b]'}`}>
                      <p className="truncate font-serif text-[11px] lg:text-[13px] font-black leading-tight text-amber-100">{item.name}</p>
                      <p className={`truncate text-[8px] lg:text-[9px] font-bold uppercase tracking-wider leading-tight ${DIFFICULTY_COLOR[item.difficulty]}`}>{DIFFICULTY_PT[item.difficulty]}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="hidden lg:block mt-2 text-[10px] leading-relaxed text-stone-500">
              Setas para escolher, Enter para duelar. Cada vitória rende Star Chips conforme o rank (S=5, A=4, B=3, C=2, D=1, em POW ou TEC) e uma carta do rival, sorteada como no FM. As cartas vão para o baú; monte seus decks de 40 cartas em Decks.
            </p>
            <p className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[10px] lg:text-[11px] font-bold shrink-0 ${deckIsOwn ? 'border-emerald-800/70 bg-emerald-950/30 text-emerald-200' : 'border-rose-800/70 bg-rose-950/30 text-rose-200'}`}>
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
  userId,
  isGuest = false,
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
  const [isFieldInfoOpen, setIsFieldInfoOpen] = useState(false);
  const [isLogOpen, setIsLogOpen] = useState(false);
  const playerLpRef = useRef<HTMLDivElement | null>(null);
  const opponentLpRef = useRef<HTMLDivElement | null>(null);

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

  const matchStartedAtRef = useRef<string>(new Date().toISOString());

  // Record each finished duel once (Star Chips go to the local ranking, battle log to Supabase).
  useEffect(() => {
    if (!match?.isGameOver || duelResult?.matchId === match.matchId) return;
    const rank = getMatchRank(match);
    const recorded = recordFMDuel(playerNickname, match.opponentId, rank, { ownDeck: playerDeckIsOwn });
    setProgress(recorded.progress);
    setDuelResult({ matchId: match.matchId, rank, reward: recorded.reward });

    if (!isGuest && userId && userId !== 'guest') {
      const logPayload = buildFMDlcBattleLogPayload(match, {
        userId,
        playerDeckName: playerDeckName ?? null,
        botName: match.opponent.nickname,
        surrendered: false,
        rank,
        starchipsEarned: recorded.reward.starchips,
        droppedCard: recorded.reward.card
          ? { id: recorded.reward.card.id, name: recorded.reward.card.name }
          : null,
        startedAtIso: matchStartedAtRef.current,
      });
      void persistBattleLogToSupabase(logPayload, { isGuest: false });
    }
  }, [match, duelResult, playerNickname, playerDeckIsOwn, playerDeckName, userId, isGuest]);

  const viewport = useViewport();
  const handCardWidth = Math.round(Math.max(72, Math.min(112, (viewport.w - 420) / 6.2, (viewport.h * 0.22) / 1.45)));
  const handHeight = Math.round(handCardWidth * 1.45 + 18);
  const isPlayerTurn = match ? match.activeSide === 'PLAYER' && !busy && !match.isGameOver : false;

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
    matchStartedAtRef.current = new Date().toISOString();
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
    matchStartedAtRef.current = new Date().toISOString();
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

  return (
    <div className="ygo-duel-screen relative h-[100dvh] w-full overflow-hidden bg-[#0c0a09] text-stone-100 select-none font-sans">
      <FMHudStyles />

      {/* Top Status Pill matching Playmat */}
      {message && (
        <div className="fixed top-[2%] left-1/2 -translate-x-1/2 z-40 pointer-events-none max-w-[44%]">
          <div className="px-4 py-1.5 rounded-full bg-[#141210]/95 border border-amber-800/80 shadow-[0_8px_30px_rgba(0,0,0,0.9)] backdrop-blur-md text-[11px] font-mono font-bold text-amber-200 truncate">
            {message}
          </div>
        </div>
      )}

      {/* 3D Duel Arena */}
      <div className="absolute inset-x-0 top-0" style={{ bottom: Math.max(0, handHeight - 76) }}>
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

      {/* Corner LP Plates matching normal Playmat */}
      <PlayerLpPlates
        playerId={match.player.id}
        playerNickname={match.player.nickname}
        playerLifePoints={match.player.lifePoints}
        playerSummonerIconId={null}
        playerAvatarUrl={null}
        opponentNickname={match.opponent.nickname}
        opponentLifePoints={match.opponent.lifePoints}
        opponentSummonerIconId={null}
        opponentAvatarUrl={getDlcSignatureArtUrl(match.opponentId)}
        wabokuActiveForPlayerId={null}
        targetHitZone={targetHitZone}
        floatingHeal={null}
        floatingDamage={floatingDamage}
        playerLpRef={playerLpRef}
        opponentLpRef={opponentLpRef}
        languagePt
      />

      {/* Original PR #2 Card Detail Inspector */}
      <div className="pointer-events-auto fixed left-[1.2%] top-[2%] z-20 hidden w-[204px] md:block">
        <FMCardDetail data={detail} />
      </div>

      {/* Right Tactical Phase & Action Panel matching TacticalPhasePanel */}
      <aside className="fixed right-[1.2%] top-[20%] z-30 w-[15%] min-w-[152px] max-w-[215px] bg-[#141210]/95 border border-amber-900/75 rounded-xl p-[clamp(8px,1.5vh,12px)] shadow-[0_8px_32px_rgba(0,0,0,0.92)] backdrop-blur-md flex flex-col gap-1.5">
        <div className="border-b border-amber-900/50 pb-1.5 text-center">
          <div className="text-[9px] font-mono uppercase tracking-widest text-amber-400/80">
            FM DLC · Turno {match.turn}
          </div>
          <div className="text-xs font-serif font-black text-amber-200 mt-0.5">
            {match.activeSide === 'PLAYER' ? 'Sua Vez' : `Vez de ${match.opponent.nickname}`}
          </div>
          <div className="text-[9px] font-mono text-stone-400 mt-0.5">
            Terreno: {match.terrain || 'Normal'}
          </div>
        </div>

        <button
          type="button"
          disabled={!canPlay || match.isGameOver || busy}
          onClick={toggleFusionMode}
          className={`w-full py-1.5 px-2.5 rounded-lg font-mono text-[10.5px] font-black uppercase tracking-wider border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
            fusionMode
              ? 'bg-purple-800 border-purple-400 text-purple-100'
              : 'bg-[#1c1917] hover:bg-[#292524] border-purple-700/70 text-purple-200'
          }`}
        >
          {fusionMode ? `Fusão (${fusionQueue.length}) · Cancelar` : 'Fundir'}
        </button>

        <button
          type="button"
          disabled={selectedAttackerZone === null || busy || !isPlayerTurn}
          onClick={handlePositionChange}
          className="w-full py-1.5 px-2.5 rounded-lg bg-[#1c1917] hover:bg-[#292524] border border-amber-800/70 text-amber-200 font-mono text-[10.5px] font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Mudar Posição
        </button>

        <button
          type="button"
          disabled={selectedMagicZone === null || busy || !isPlayerTurn}
          onClick={() => activateSelectedMagic()}
          className="w-full py-1.5 px-2.5 rounded-lg bg-[#1c1917] hover:bg-[#292524] border border-emerald-800/70 text-emerald-300 font-mono text-[10.5px] font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1"
        >
          <BoltIcon className="w-3 h-3" />
          <span>Ativar Magia</span>
        </button>

        <button
          type="button"
          disabled={selectedAttackerZone === null || busy || !isPlayerTurn || match.opponent.monsterZones.some(Boolean)}
          onClick={() => selectedAttackerZone !== null && void attackWith(selectedAttackerZone)}
          className="w-full py-1.5 px-2.5 rounded-lg bg-red-950/70 hover:bg-red-900/70 border border-red-700/70 text-red-200 font-mono text-[10.5px] font-black uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1"
        >
          <SwordsIcon className="w-3 h-3" />
          <span>Ataque Direto</span>
        </button>

        <button
          type="button"
          disabled={match.isGameOver || busy || match.activeSide !== 'PLAYER'}
          onClick={() => void handleEndTurn()}
          className="w-full py-2 px-2.5 rounded-lg bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-mono text-[11px] font-black uppercase tracking-wider shadow transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1 mt-0.5"
        >
          <span>Encerrar Turno</span>
          <ChevronRightIcon className="w-3.5 h-3.5" />
        </button>

        <div className="text-[9px] font-mono text-stone-400 text-center pt-1 border-t border-stone-800">
          Deck {match.player.deck.length} · Cem. {match.player.graveyard.length}
        </div>
      </aside>

      {/* Bottom FMCardFace Hand centered (leaving space for left LP plate and right footer) */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-center pb-2"
        style={{ height: handHeight }}
      >
        <div className="ygo-hand-row pointer-events-auto flex items-end gap-2 px-3 py-1.5 rounded-2xl bg-[#141210]/85 border border-amber-900/60 shadow-[0_8px_32px_rgba(0,0,0,0.9)] backdrop-blur-md">
          {match.player.hand.map((card, index) => {
            const order = fusionQueue.indexOf(card.uid);
            const selected = fusionMode ? order >= 0 : selectedHandUid === card.uid;
            return (
              <div
                key={card.uid}
                className={`ygo-hand-card fm-rise transition-transform duration-200 ${
                  selected ? '-translate-y-3' : 'hover:-translate-y-1.5'
                }`}
                style={{ animationDelay: `${index * 55}ms` }}
              >
                <FMCardFace
                  card={card}
                  width={handCardWidth}
                  stars={getGuardianStarOptions(card)}
                  selected={selected}
                  dimmed={match.activeSide !== 'PLAYER'}
                  onClick={() => handleHandCardClick(card)}
                  onMouseEnter={() => setHoverCard(card)}
                  onMouseLeave={() => setHoverCard(null)}
                  badge={
                    order >= 0 ? (
                      <span className="fm-pop absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-amber-200 bg-amber-600 font-mono text-xs font-black text-black shadow-lg">
                        {order + 1}
                      </span>
                    ) : undefined
                  }
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom-Right Tactical Controls & Drawers matching PlaymatFooterAndDrawers */}
      <div className="fixed bottom-[2%] right-[1.2%] z-30 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setIsFieldInfoOpen((v) => !v);
            setIsLogOpen(false);
          }}
          className={`px-2.5 py-2 rounded-xl border font-mono text-[10px] font-bold uppercase flex items-center gap-1 backdrop-blur-md cursor-pointer ${
            isFieldInfoOpen
              ? 'bg-amber-600 text-stone-950 border-amber-400'
              : 'bg-[#141210]/95 text-amber-200 border-amber-800/75 hover:border-amber-500'
          }`}
        >
          <InfoIcon className="w-3.5 h-3.5" />
          <span>Campo</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setIsLogOpen((v) => !v);
            setIsFieldInfoOpen(false);
          }}
          className={`px-2.5 py-2 rounded-xl border font-mono text-[10px] font-bold uppercase flex items-center gap-1 backdrop-blur-md cursor-pointer ${
            isLogOpen
              ? 'bg-amber-600 text-stone-950 border-amber-400'
              : 'bg-[#141210]/95 text-amber-200 border-amber-800/75 hover:border-amber-500'
          }`}
        >
          <LogIcon className="w-3.5 h-3.5" />
          <span>Log</span>
        </button>
        <button
          type="button"
          onClick={onExitToMenu}
          className="px-2.5 py-2 rounded-xl bg-[#141210]/95 hover:bg-red-950/60 border border-red-900/70 text-red-300 font-mono text-[10px] font-bold uppercase flex items-center gap-1 backdrop-blur-md cursor-pointer"
        >
          <SurrenderIcon className="w-3.5 h-3.5" />
          <span>Sair</span>
        </button>
      </div>

      {isFieldInfoOpen && (
        <div className="fixed bottom-[9%] right-[1.2%] z-40 w-72 max-h-[45dvh] overflow-y-auto rounded-xl bg-[#141210]/95 border border-amber-800/80 p-3 shadow-2xl backdrop-blur-md text-[10.5px] font-mono">
          <div className="flex items-center justify-between border-b border-amber-900/50 pb-1.5 mb-2">
            <span className="font-bold text-amber-300 uppercase inline-flex items-center gap-1">
              <LayersIcon className="w-3.5 h-3.5" />
              Resumo do Campo
            </span>
            <button type="button" onClick={() => setIsFieldInfoOpen(false)} className="text-stone-400 hover:text-white cursor-pointer">
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
          {([
            [match.opponent.nickname, match.opponent.monsterZones, 'text-rose-200'],
            [match.player.nickname, match.player.monsterZones, 'text-amber-100'],
          ] as const).map(([label, zones, tone]) => (
            <div key={label} className="mb-2 last:mb-0">
              <p className="font-bold uppercase text-amber-500">{label}</p>
              {zones.every((card) => !card) && <p className="text-stone-500">Sem monstros</p>}
              {zones.map((card, index) =>
                card ? (
                  <p key={card.uid} className={`flex justify-between gap-2 ${tone}`}>
                    <span className="truncate">
                      {index + 1}. {statLabels[card.uid]?.subLabel ?? 'Virado para baixo'}
                    </span>
                    <span className="shrink-0 font-bold">{statLabels[card.uid]?.label ?? '? / ?'}</span>
                  </p>
                ) : null
              )}
            </div>
          ))}
        </div>
      )}

      {isLogOpen && (
        <div className="fixed bottom-[9%] right-[1.2%] z-40 w-72 max-h-[45dvh] overflow-y-auto rounded-xl bg-[#141210]/95 border border-amber-800/80 p-3 shadow-2xl backdrop-blur-md text-[10.5px] font-mono">
          <div className="flex items-center justify-between border-b border-amber-900/50 pb-1.5 mb-2">
            <span className="font-bold text-amber-300 uppercase">Registro do Duelo</span>
            <button type="button" onClick={() => setIsLogOpen(false)} className="text-stone-400 hover:text-white cursor-pointer">
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
          {match.log.slice(0, 15).map((entry, index) => (
            <p key={`${index}-${entry}`} className="mb-1 leading-snug text-stone-300">
              {entry}
            </p>
          ))}
        </div>
      )}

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
  );
};
