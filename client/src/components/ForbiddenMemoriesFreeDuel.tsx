import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CardData, CardInstance } from '@duel/duel-types';
import { DuelArena3D, type DestructionZoneHint } from './duel3d/DuelArena3D';
import { DUEL_HUD_ZOOM, uiZoom } from '../utils/uiScale';
import { FM_DUELISTS } from '@duel/forbidden-memories/duelist-decks';
import duelistKingdomCatalog from '../data/duelist-kingdom-catalog.json';
import { getCardKind, isFMMonster } from '@duel/forbidden-memories/deck-generator';
import {
  activateMagicFromZone,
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
  startOpponentTurn,
  type FMActionResult,
  type FMCardInstance,
  type FMMatchState,
} from '@duel/forbidden-memories/session';
import { resolveFusion, type FusionSuccess } from '@duel/forbidden-memories/fusion';
import type { GuardianStar } from '@duel/forbidden-memories/guardian-stars';
import { soundFX } from '../utils/soundFX';
import { FMCardFace, FMHudStyles, STAR_LABELS_PT } from './forbidden-memories/FMCardFace';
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
} from './forbidden-memories/FMOverlays';

interface ForbiddenMemoriesFreeDuelProps {
  playerNickname: string;
  playerDeck?: CardData[];
  playerDeckName?: string;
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

const DuelistPicker: React.FC<{
  playerNickname: string;
  onChoose: (id: string) => void;
  onExitToMenu: () => void;
}> = ({ playerNickname, onChoose, onExitToMenu }) => (
  <div className="relative flex h-[100dvh] w-full items-center justify-center overflow-y-auto bg-[#0b0907] p-5 text-stone-100">
    <div className="pointer-events-none absolute inset-0 opacity-40" style={{ background: 'radial-gradient(circle at 50% 30%, #714a1d 0%, transparent 56%)' }} />
    <div className="relative z-10 w-full max-w-5xl" style={uiZoom(DUEL_HUD_ZOOM)}>
      <div className="mb-8 flex items-end justify-between gap-4 border-b border-amber-900/60 pb-5">
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.35em] text-amber-500">Forbidden Memories / Free Duel</p>
          <h1 className="font-serif text-3xl font-black uppercase tracking-wide text-amber-100 sm:text-5xl">Escolha seu oponente</h1>
          <p className="mt-2 text-sm text-stone-400">Duelista: <span className="font-bold text-stone-200">{playerNickname}</span></p>
        </div>
        <button className={actionButton} onClick={onExitToMenu}>Voltar</button>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {FM_DUELISTS.map((duelist, index) => {
          const difficulty = duelist.difficulty === 'EASY' ? 'Iniciante' : duelist.difficulty === 'NORMAL' ? 'Intermediário' : 'Avançado';
          const accent = index === 0 ? 'border-teal-800/80' : index === 1 ? 'border-orange-800/80' : 'border-rose-800/80';
          return (
            <button
              key={duelist.id}
              onClick={() => onChoose(duelist.id)}
              className={`group flex min-h-64 flex-col justify-between rounded-2xl border ${accent} bg-gradient-to-br from-[#211a12] to-[#0f0d0b] p-5 text-left shadow-xl transition hover:-translate-y-1 hover:border-amber-400 hover:shadow-amber-950/60`}
            >
              <div>
                <div className="mb-5 flex items-center justify-between">
                  <span className="rounded bg-black/40 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.2em] text-amber-500">Duelista 0{index + 1}</span>
                  <span className="text-[9px] font-bold uppercase tracking-widest text-stone-500">{difficulty}</span>
                </div>
                <h2 className="font-serif text-3xl font-black text-amber-100 transition group-hover:text-amber-300">{duelist.name}</h2>
                <p className="mt-2 text-sm text-stone-400">{duelist.title}</p>
              </div>
              <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-stone-400">
                <span>{duelist.deck.length} entradas no pool</span>
                <span className="font-black uppercase tracking-widest text-amber-400">Desafiar ↗</span>
              </div>
            </button>
          );
        })}
      </div>
      <p className="mt-6 text-center text-[10px] leading-relaxed text-stone-600">Os pools de cartas usam probabilidades publicadas para os duelistas. A base de cartas do jogador ainda utiliza o deck do construtor atual, quando disponível.</p>
    </div>
  </div>
);

export const ForbiddenMemoriesFreeDuel: React.FC<ForbiddenMemoriesFreeDuelProps> = ({
  playerNickname,
  playerDeck,
  playerDeckName,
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

  const viewport = useViewport();
  const hudW = viewport.w / DUEL_HUD_ZOOM;
  const hudH = viewport.h / DUEL_HUD_ZOOM;
  const handCardWidth = Math.round(Math.max(82, Math.min(136, (hudW - 360) / 5.6, (hudH * 0.27) / 1.55)));

  const selectedCardIndex = useMemo(
    () => match && selectedHandUid ? getPlayableHandIndex(match.player.hand, selectedHandUid) : -1,
    [match, selectedHandUid]
  );
  const selectedCard = match && selectedCardIndex >= 0 ? match.player.hand[selectedCardIndex] : null;

  // Always-visible ATK/DEF (terrain included) and Guardian Star under each visible monster.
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
      if (zoneType === 'MONSTER' && match.player.monsterZones[index]) {
        setSelectedAttackerZone(index);
        setSelectedMagicZone(null);
        setMessage('Monstro selecionado. Clique num monstro rival para atacar, ou use os botões.');
      } else if (zoneType === 'SPELL_TRAP' && match.player.spellTrapZones[index]) {
        const card = match.player.spellTrapZones[index]!;
        if (['MAGIC', 'FIELD'].includes(getCardKind(card))) {
          setSelectedMagicZone(index);
          setSelectedAttackerZone(null);
          setMessage(`${card.data.name} selecionada. Use "Ativar magia".`);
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

  const handleActivateMagic = () => {
    if (!match || selectedMagicZone === null || busy) return;
    const card = match.player.spellTrapZones[selectedMagicZone];
    const result = activateMagicFromZone(match, 'PLAYER', selectedMagicZone);
    setMessage(result.message);
    if (!result.success) return;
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
    return <DuelistPicker playerNickname={playerNickname} onChoose={startMatch} onExitToMenu={onExitToMenu} />;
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
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#080706] text-stone-100">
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
          persistentStatLabels={statLabels}
          activeFieldVfx={activeFieldVfx}
          onZoneClick={handleZoneClick}
          onCardHover={setHoverCard}
          onError={(error) => onHardwareError?.(error.message)}
        />
      </div>

      {/* HUD layer: zoomed for readability; the 3D arena below keeps its native resolution. */}
      <div className="pointer-events-none absolute inset-0 z-20" style={uiZoom(DUEL_HUD_ZOOM)}>
      <div className="pointer-events-auto absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 border-b border-amber-900/50 bg-[#120e0a]/95 px-3 py-2 shadow-xl backdrop-blur sm:px-5">
        <div className="min-w-0">
          <p className="text-[8px] font-black uppercase tracking-[0.3em] text-amber-500">Forbidden Memories · Free Duel</p>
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

      {/* Duel log */}
      <div className="pointer-events-auto absolute right-3 top-[66px] z-20 hidden max-h-[30%] w-56 overflow-y-auto rounded-lg border border-amber-900/50 bg-black/65 p-2 text-[10px] backdrop-blur lg:block">
        <p className="mb-1 border-b border-white/10 pb-1 font-black uppercase tracking-widest text-amber-500">Registro do duelo</p>
        {match.log.slice(0, 10).map((entry, index) => <p key={`${index}-${entry}`} className="mb-1 leading-snug text-stone-300">{entry}</p>)}
      </div>

      {/* Message */}
      <div className="pointer-events-none absolute inset-x-0 z-30 flex justify-center px-3" style={{ bottom: handHeight + 10 }}>
        <p className="max-w-[min(680px,92vw)] truncate rounded-full border border-amber-800/60 bg-black/75 px-4 py-1 text-[11px] font-semibold text-amber-100 shadow-lg backdrop-blur sm:text-xs">{message}</p>
      </div>

      {/* Hand + actions */}
      <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex items-end justify-center gap-3 border-t border-amber-900/50 bg-gradient-to-t from-[#090705] via-[#120d09]/95 to-[#120d09]/40 px-2 pb-2 pt-2" style={{ height: handHeight }}>
        <div className="flex items-end gap-2">
          {match.player.hand.map((card) => {
            const order = fusionQueue.indexOf(card.uid);
            const selected = fusionMode ? order >= 0 : selectedHandUid === card.uid;
            return (
              <div key={card.uid} className={`fm-rise transition-transform duration-200 ${selected ? '-translate-y-3' : 'hover:-translate-y-1.5'}`}>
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
        <div className="flex w-[150px] shrink-0 flex-col gap-1.5 self-center sm:w-[170px]">
          <button className={`${actionButton} ${fusionMode ? 'border-amber-300 bg-[#5a3d17]' : ''}`} disabled={!canPlay || match.isGameOver} onClick={toggleFusionMode}>
            {fusionMode ? `Fusão (${fusionQueue.length}) · cancelar` : 'Fusão'}
          </button>
          <button className={actionButton} disabled={selectedAttackerZone === null || busy} onClick={handlePositionChange}>Mudar posição</button>
          <button className={actionButton} disabled={selectedMagicZone === null || busy} onClick={handleActivateMagic}>Ativar magia</button>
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
        <div className="pointer-events-auto absolute inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="fm-pop w-full max-w-md rounded-2xl border border-amber-700/70 bg-[#17110b] p-6 text-center shadow-2xl">
            <p className="text-[10px] font-black uppercase tracking-[0.35em] text-amber-500">Fim de duelo</p>
            <h2 className="mt-2 font-serif text-3xl font-black text-amber-100">{playerWon ? 'Vitória!' : 'Derrota'}</h2>
            <p className="mt-2 text-sm text-stone-400">{match.winReason === 'EXODIA' ? 'As cinco peças de Exodia foram reunidas.' : match.winReason === 'DECK_OUT' ? 'Um duelista não conseguiu completar a mão.' : 'Os pontos de vida de um dos duelistas chegaram a zero.'}</p>
            <div className="mt-6 flex justify-center gap-2">
              <button className={actionButton} onClick={handleRestart}>Revanche</button>
              <button className={actionButton} onClick={() => setMatch(null)}>Escolher rival</button>
              <button className={actionButton} onClick={onExitToMenu}>Menu</button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
