import type { CardData, CardInstance } from '../../duel/duel-types.js';
import { createInstance, createSeededRandom, expandUserDeck, generateDuelistDeck, getCardKind, isFMMonster } from './deck-generator.js';
import { getFMDuelist, type FMCardKind } from './duelist-decks.js';
import { canEquip, findFMCardByName, findFMCardFor, fmRecordToCardData, getEquipBonus, isFMRecordMonster, type FMCardRecord } from './fm-database.js';
import { resolveFusion, type FusionResolution } from './fusion.js';
import { getGuardianStarBonus, type GuardianStar } from './guardian-stars.js';
import { computeDuelRank, createDuelStats, type FMDuelStats, type FMRankResult } from './rank.js';
// Circular import (cpu-ai reads session helpers); only used at call time.
import { getCpuGuardianStar, planCpuFieldAction, planCpuHandPlay, shouldCpuSetFaceDown, type CpuHandPlan } from './cpu-ai.js';

export type FMSide = 'PLAYER' | 'OPPONENT';
export type FMBoardRow = 'MONSTER' | 'SPELL_TRAP';
export type FMWinReason = 'LIFE_POINTS' | 'DECK_OUT' | 'EXODIA';

/** Card instance on an FM board; carries the Guardian Star chosen when it was placed. */
export interface FMCardInstance extends CardInstance {
  guardianStar?: GuardianStar;
}

export interface FMPlayerState {
  id: FMSide;
  nickname: string;
  lifePoints: number;
  deck: CardInstance[];
  hand: CardInstance[];
  monsterZones: (FMCardInstance | null)[];
  spellTrapZones: (CardInstance | null)[];
  graveyard: CardInstance[];
  hasPlayedThisTurn: boolean;
}

export interface FMMatchState {
  matchId: string;
  opponentId: string;
  turn: number;
  activeSide: FMSide;
  phase: 'MAIN' | 'GAME_OVER';
  player: FMPlayerState;
  opponent: FMPlayerState;
  terrain: string | null;
  isGameOver: boolean;
  winner: FMSide | null;
  winReason: FMWinReason | null;
  log: string[];
  seed: number;
  /** Player-side counters used by the duel rank (rank.ts). */
  stats: FMDuelStats;
}

export interface FMActionResult {
  state: FMMatchState;
  success: boolean;
  message: string;
  /** Trap the defender sprang on this attack, if any (Fake Trap: the attack went on). */
  trap?: CardInstance;
}

const EMPTY_ZONES = (): (CardInstance | null)[] => Array.from({ length: 5 }, () => null);
const clonePlayer = (player: FMPlayerState): FMPlayerState => ({
  ...player,
  deck: [...player.deck],
  hand: [...player.hand],
  monsterZones: [...player.monsterZones],
  spellTrapZones: [...player.spellTrapZones],
  graveyard: [...player.graveyard],
});
const cloneState = (state: FMMatchState): FMMatchState => ({
  ...state,
  player: clonePlayer(state.player),
  opponent: clonePlayer(state.opponent),
  log: [...state.log],
  stats: { ...state.stats },
});

const shuffle = <T,>(items: T[], seed: number): T[] => {
  const result = [...items];
  const random = createSeededRandom(seed);
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

const makePlayer = (id: FMSide, nickname: string, deck: CardInstance[]): FMPlayerState => ({
  id,
  nickname,
  lifePoints: 8000,
  deck: [...deck],
  hand: [],
  monsterZones: EMPTY_ZONES(),
  spellTrapZones: EMPTY_ZONES(),
  graveyard: [],
  hasPlayedThisTurn: false,
});

const sidePlayer = (state: FMMatchState, side: FMSide): FMPlayerState =>
  side === 'PLAYER' ? state.player : state.opponent;
const otherSide = (side: FMSide): FMSide => side === 'PLAYER' ? 'OPPONENT' : 'PLAYER';

const pushLog = (state: FMMatchState, message: string): void => {
  state.log = [message, ...state.log].slice(0, 80);
};

const normalizeCardName = (name: string): string =>
  name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const EXODIA_PIECES = new Set([
  'right arm of the forbidden one',
  'left arm of the forbidden one',
  'right leg of the forbidden one',
  'left leg of the forbidden one',
  'exodia the forbidden one',
]);

const hasExodia = (player: FMPlayerState): boolean => {
  const names = new Set(player.hand.map((card) => normalizeCardName(card.data.name)));
  return Array.from(EXODIA_PIECES).every((name) => names.has(name));
};

const checkWinner = (state: FMMatchState): void => {
  if (hasExodia(state.player)) {
    state.isGameOver = true;
    state.phase = 'GAME_OVER';
    state.winner = 'PLAYER';
    state.winReason = 'EXODIA';
    pushLog(state, `${state.player.nickname} reuniu as cinco peças de Exodia e venceu.`);
  } else if (hasExodia(state.opponent)) {
    state.isGameOver = true;
    state.phase = 'GAME_OVER';
    state.winner = 'OPPONENT';
    state.winReason = 'EXODIA';
    pushLog(state, `${state.opponent.nickname} reuniu as cinco peças de Exodia e venceu.`);
  } else if (state.player.lifePoints <= 0) {
    state.isGameOver = true;
    state.phase = 'GAME_OVER';
    state.winner = 'OPPONENT';
    state.winReason = 'LIFE_POINTS';
  } else if (state.opponent.lifePoints <= 0) {
    state.isGameOver = true;
    state.phase = 'GAME_OVER';
    state.winner = 'PLAYER';
    state.winReason = 'LIFE_POINTS';
  }
};

const drawUpToFive = (state: FMMatchState, side: FMSide): void => {
  const player = sidePlayer(state, side);
  while (player.hand.length < 5 && player.deck.length > 0) {
    player.hand.push(player.deck.shift()!);
  }
  checkWinner(state);
  if (!state.isGameOver && player.hand.length < 5) {
    state.isGameOver = true;
    state.phase = 'GAME_OVER';
    state.winner = otherSide(side);
    state.winReason = 'DECK_OUT';
    pushLog(state, `${player.nickname} não conseguiu completar a mão. ${sidePlayer(state, otherSide(side)).nickname} venceu.`);
  }
};

const startTurn = (state: FMMatchState, side: FMSide): void => {
  state.activeSide = side;
  state.turn += side === 'PLAYER' ? 1 : 0;
  const player = sidePlayer(state, side);
  player.hasPlayedThisTurn = false;
  player.monsterZones = player.monsterZones.map((card) =>
    card ? { ...card, hasAttacked: false, hasChangedPositionThisTurn: false } : null
  );
  drawUpToFive(state, side);
  if (!state.isGameOver) pushLog(state, `Turno ${state.turn}: ${player.nickname}.`);
};

export const createForbiddenMemoriesMatch = (args: {
  playerNickname: string;
  playerDeck?: CardData[];
  opponentId: string;
  seed?: number;
  imageCatalog?: CardData[];
}): FMMatchState => {
  const seed = args.seed ?? 20261206;
  const duelist = getFMDuelist(args.opponentId);
  if (!duelist) throw new Error(`Duelista inválido: ${args.opponentId}`);

  const imageCatalog = args.imageCatalog ?? [];
  const playerDeck = shuffle(expandUserDeck(args.playerDeck, seed ^ 0x1234, imageCatalog), seed ^ 0x5678);
  const opponentDeck = generateDuelistDeck(duelist, seed ^ 0x9abc, 40, imageCatalog);
  const state: FMMatchState = {
    matchId: `fm-${duelist.id}-${seed}`,
    opponentId: duelist.id,
    turn: 1,
    activeSide: 'PLAYER',
    phase: 'MAIN',
    player: makePlayer('PLAYER', args.playerNickname || 'Duelista', playerDeck),
    opponent: makePlayer('OPPONENT', duelist.name, opponentDeck),
    terrain: null,
    isGameOver: false,
    winner: null,
    winReason: null,
    log: [],
    seed,
    stats: createDuelStats(),
  };

  // Forbidden Memories starts with five cards in each hand.
  drawUpToFive(state, 'PLAYER');
  drawUpToFive(state, 'OPPONENT');
  pushLog(state, `Duelo iniciado contra ${duelist.name}.`);
  return state;
};

const firstEmptyZone = (zones: (CardInstance | null)[]): number => zones.findIndex((card) => card === null);

/**
 * Burn and recovery magic, with the original game's amounts (per-card
 * parameters of effect groups 2 and 3, community decompilation notes §5.5).
 */
const IMMEDIATE_MAGIC_EFFECTS: Readonly<Record<string, { kind: 'damage' | 'heal'; value: number }>> = {
  sparks: { kind: 'damage', value: 50 },
  hinotama: { kind: 'damage', value: 100 },
  'final flame': { kind: 'damage', value: 200 },
  ookazi: { kind: 'damage', value: 500 },
  'tremendous fire': { kind: 'damage', value: 1000 },
  'mooyan curry': { kind: 'heal', value: 200 },
  'red medicine': { kind: 'heal', value: 500 },
  "goblin's secret remedy": { kind: 'heal', value: 1000 },
  'soul of the pure': { kind: 'heal', value: 2000 },
  'dian keto the cure master': { kind: 'heal', value: 5000 },
};

/** Burn/heal effect of a known immediate magic card, or null. */
export const getImmediateMagicEffect = (name: string): { kind: 'damage' | 'heal'; value: number } | null =>
  IMMEDIATE_MAGIC_EFFECTS[name.toLowerCase()] ?? null;

/** Magic that destroys the opponent's monsters of one type (effect group 5). */
const TYPE_REMOVAL: Readonly<Record<string, string>> = {
  'warrior elimination': 'warrior',
  'eternal rest': 'zombie',
  'stain storm': 'machine',
  'eradicating aerosol': 'insect',
  'breath of light': 'rock',
  'eternal draught': 'fish',
};

/** Removal magic the engine resolves, for the CPU planner. */
export const REMOVAL_MAGIC: readonly string[] = ['raigeki', 'dark hole', "harpie's feather duster", 'dragon capture jar', 'crush card', ...Object.keys(TYPE_REMOVAL)];

/* ------------------------------------------------------------------ */
/* Traps (ids 681-690): set face-down, they fire by themselves          */
/* ------------------------------------------------------------------ */

/** Attack traps: the attacker is destroyed when its ATK is at most the limit. */
export const ATTACK_TRAP_LIMITS: Readonly<Record<string, number>> = {
  'house of adhesive tape': 500,
  eatgaboon: 1000,
  'bear trap': 1500,
  'invisible wire': 2000,
  'acid trap hole': 3000,
  'widespread ruin': Number.POSITIVE_INFINITY,
};

const trapName = (card: CardInstance | null): string => (card ? card.data.name.toLowerCase() : '');

/** Zone of the first set trap with this name, or -1. */
const findSetTrap = (owner: FMPlayerState, name: string): number =>
  owner.spellTrapZones.findIndex((card) => trapName(card) === name);

/** Sends a fired trap to the graveyard; the player's own fired traps count for the rank. */
const spendTrap = (state: FMMatchState, side: FMSide, zoneIndex: number): CardInstance => {
  const owner = sidePlayer(state, side);
  const card = owner.spellTrapZones[zoneIndex]!;
  owner.spellTrapZones[zoneIndex] = null;
  owner.graveyard.push({ ...card, isFaceDown: false });
  if (side === 'PLAYER') state.stats.triggeredTraps += 1;
  pushLog(state, `Armadilha de ${owner.nickname}: ${card.data.name}!`);
  return card;
};

/**
 * Trap the defender springs on an attack: the set attack trap with the lowest
 * limit that still covers the attacker's ATK (the later slot on ties); with none,
 * a set Fake Trap is spent and the attack goes on.
 */
const springAttackTrap = (state: FMMatchState, defenderSide: FMSide, attackerAttack: number): { card: CardInstance; destroysAttacker: boolean } | null => {
  const defender = sidePlayer(state, defenderSide);
  let best = -1;
  defender.spellTrapZones.forEach((card, index) => {
    const limit = ATTACK_TRAP_LIMITS[trapName(card)];
    if (limit === undefined || attackerAttack > limit) return;
    if (best < 0 || limit <= ATTACK_TRAP_LIMITS[trapName(defender.spellTrapZones[best])]) best = index;
  });
  if (best >= 0) return { card: spendTrap(state, defenderSide, best), destroysAttacker: true };
  const fake = findSetTrap(defender, 'fake trap');
  if (fake >= 0) return { card: spendTrap(state, defenderSide, fake), destroysAttacker: false };
  return null;
};

const destroyMonsters = (state: FMMatchState, side: FMSide, predicate: (card: FMCardInstance) => boolean): number => {
  const owner = sidePlayer(state, side);
  let count = 0;
  owner.monsterZones.forEach((card, index) => {
    if (!card || !predicate(card)) return;
    owner.graveyard.push({ ...card, isFaceDown: false });
    owner.monsterZones[index] = null;
    count += 1;
  });
  return count;
};

const resolveImmediateMagic = (state: FMMatchState, side: FMSide, card: CardInstance): boolean => {
  const name = card.data.name.toLowerCase();
  const actor = sidePlayer(state, side);
  const rivalSide = otherSide(side);
  const rival = sidePlayer(state, rivalSide);
  const effect = IMMEDIATE_MAGIC_EFFECTS[name];
  if (effect) {
    // Goblin Fan reflects burn; Bad Reaction to Simochi turns recovery into damage.
    const reflector = findSetTrap(rival, effect.kind === 'damage' ? 'goblin fan' : 'bad reaction to simochi');
    if (reflector >= 0) {
      spendTrap(state, rivalSide, reflector);
      actor.lifePoints = Math.max(0, actor.lifePoints - effect.value);
      pushLog(state, `${card.data.name} voltou contra ${actor.nickname}: ${effect.value} de dano.`);
    } else if (effect.kind === 'damage') {
      rival.lifePoints = Math.max(0, rival.lifePoints - effect.value);
      pushLog(state, `${card.data.name}: ${rival.nickname} recebeu ${effect.value} de dano.`);
    } else {
      actor.lifePoints = Math.min(8000, actor.lifePoints + effect.value);
      pushLog(state, `${card.data.name}: ${actor.nickname} recuperou ${effect.value} LP.`);
    }
    return true;
  }

  if (name === 'dark hole') {
    destroyMonsters(state, 'PLAYER', () => true);
    destroyMonsters(state, 'OPPONENT', () => true);
    pushLog(state, 'Dark Hole destruiu todos os monstros no campo.');
    return true;
  }
  if (name === 'raigeki') {
    destroyMonsters(state, rivalSide, () => true);
    pushLog(state, `Raigeki destruiu os monstros de ${rival.nickname}.`);
    return true;
  }
  if (name === "harpie's feather duster") {
    rival.spellTrapZones.forEach((zoneCard, index) => {
      if (!zoneCard) return;
      rival.graveyard.push({ ...zoneCard, isFaceDown: false });
      rival.spellTrapZones[index] = null;
    });
    pushLog(state, `Harpie's Feather Duster destruiu as magias e armadilhas de ${rival.nickname}.`);
    return true;
  }
  if (name === 'dragon capture jar') {
    const count = destroyMonsters(state, rivalSide, (monster) => (monster.data.race ?? '').toLowerCase() === 'dragon');
    pushLog(state, `Dragon Capture Jar levou ${count} dragão(ões) de ${rival.nickname}.`);
    return true;
  }
  if (name === 'crush card') {
    const count = destroyMonsters(state, rivalSide, (monster) => monster.data.attack >= 1500);
    pushLog(state, `Crush Card destruiu ${count} monstro(s) com ATK 1500 ou mais.`);
    return true;
  }
  const removedType = TYPE_REMOVAL[name];
  if (removedType) {
    const count = destroyMonsters(state, rivalSide, (monster) => (monster.data.race ?? '').toLowerCase() === removedType);
    pushLog(state, `${card.data.name} destruiu ${count} monstro(s) de ${rival.nickname}.`);
    return true;
  }

  const fields = ['forest', 'wasteland', 'mountain', 'sogen', 'umi', 'yami'];
  if (fields.includes(name)) {
    state.terrain = card.data.name;
    pushLog(state, `O terreno mudou para ${card.data.name}.`);
    return true;
  }

  return false;
};

/**
 * Applies an equip raise to a monster in place. A set Reverse Trap on the other
 * side turns the power-up into a power-down. Returns the applied change.
 */
const applyEquipBonus = (state: FMMatchState, side: FMSide, monster: FMCardInstance, bonus: number): number => {
  const rivalSide = otherSide(side);
  const reverse = findSetTrap(sidePlayer(state, rivalSide), 'reverse trap');
  const change = reverse >= 0 ? -bonus : bonus;
  if (reverse >= 0) spendTrap(state, rivalSide, reverse);
  monster.tempAtkBoost = (monster.tempAtkBoost ?? 0) + change;
  monster.tempDefBoost = (monster.tempDefBoost ?? 0) + change;
  return change;
};

/** First own monster an equip fits (the CPU's rule; also the default for the player). */
export const findEquipTarget = (monsters: (CardInstance | null)[], equip: CardInstance): number => {
  const equipRecord = findFMCardFor(equip.data);
  if (!equipRecord) return -1;
  return monsters.findIndex((monster) => {
    const record = monster ? findFMCardFor(monster.data) : undefined;
    return Boolean(record && canEquip(equipRecord.id, record.id));
  });
};

/** Guardian Stars a card may use: the two printed stars of its FM record, or none if unknown/non-monster. */
export const getGuardianStarOptions = (card: CardInstance): GuardianStar[] =>
  findFMCardByName(card.data.name)?.guardianStars ?? [];

/** Validates a requested star against the card's options; defaults to the first printed star. */
const pickGuardianStar = (
  options: GuardianStar[],
  requested: GuardianStar | undefined
): { ok: true; star: GuardianStar | undefined } | { ok: false } => {
  if (requested === undefined) return { ok: true, star: options[0] };
  return options.includes(requested) ? { ok: true, star: requested } : { ok: false };
};

export const playCardFromHand = (
  current: FMMatchState,
  args: {
    side: FMSide;
    handIndex: number;
    zoneType: FMBoardRow;
    zoneIndex: number;
    position?: 'ATTACK' | 'DEFENSE';
    faceDown?: boolean;
    guardianStar?: GuardianStar;
    imageCatalog?: CardData[];
  }
): FMActionResult => {
  const state = cloneState(current);
  if (state.isGameOver) return { state, success: false, message: 'O duelo já terminou.' };
  if (state.activeSide !== args.side) return { state, success: false, message: 'Não é o turno desse jogador.' };
  const actor = sidePlayer(state, args.side);
  if (actor.hasPlayedThisTurn) return { state, success: false, message: 'Você já realizou sua jogada neste turno.' };
  const card = actor.hand[args.handIndex];
  if (!card) return { state, success: false, message: 'Carta não encontrada na mão.' };
  if (!Number.isInteger(args.zoneIndex) || args.zoneIndex < 0 || args.zoneIndex > 4) {
    return { state, success: false, message: 'Zona inválida.' };
  }

  // FM rule: playing a hand card onto an occupied own monster zone fuses it with that monster.
  if (args.zoneType === 'MONSTER' && actor.monsterZones[args.zoneIndex]) {
    return playFusion(current, {
      side: args.side,
      handIndices: [args.handIndex],
      zoneIndex: args.zoneIndex,
      position: args.position,
      guardianStar: args.guardianStar,
      imageCatalog: args.imageCatalog,
    });
  }

  const kind = getCardKind(card);
  const monster = isFMMonster(card);
  if (monster && args.zoneType !== 'MONSTER') {
    return { state, success: false, message: 'Monstros precisam ser colocados em uma zona de monstros.' };
  }
  if (!monster && args.zoneType !== 'SPELL_TRAP') {
    return { state, success: false, message: 'Magias e armadilhas precisam ser colocadas na zona de magia/armadilha.' };
  }
  const zones = args.zoneType === 'MONSTER' ? actor.monsterZones : actor.spellTrapZones;
  if (zones[args.zoneIndex]) return { state, success: false, message: 'Essa zona já está ocupada.' };
  const star = monster ? pickGuardianStar(getGuardianStarOptions(card), args.guardianStar) : { ok: true as const, star: undefined };
  if (!star.ok) return { state, success: false, message: `${card.data.name} não possui essa Guardian Star.` };

  actor.hand.splice(args.handIndex, 1);
  if (!args.faceDown && (kind === 'MAGIC' || kind === 'FIELD')) {
    if (resolveImmediateMagic(state, args.side, card)) {
      actor.graveyard.push(card);
      actor.hasPlayedThisTurn = true;
      if (args.side === 'PLAYER') state.stats.pureMagics += 1;
      checkWinner(state);
      return { state, success: true, message: `${card.data.name} foi ativada.` };
    }
  }

  const placed: FMCardInstance = {
    ...card,
    position: monster && args.faceDown ? 'DEFENSE' : (args.position ?? 'ATTACK'),
    isFaceDown: Boolean(args.faceDown || kind === 'TRAP'),
    turnSummoned: state.turn,
    hasAttacked: false,
    hasChangedPositionThisTurn: false,
    ...(star.star ? { guardianStar: star.star } : {}),
  };
  zones[args.zoneIndex] = placed;
  actor.hasPlayedThisTurn = true;
  if (args.side === 'PLAYER' && placed.isFaceDown) state.stats.faceDownPlays += 1;
  pushLog(state, `${actor.nickname} colocou ${card.data.name}${placed.isFaceDown ? ' virada para baixo' : ''}${star.star ? ` (${star.star})` : ''}.`);
  return { state, success: true, message: `${card.data.name} foi colocada no campo.` };
};


export interface FMFusionArgs {
  side: FMSide;
  /** Hand cards in the order they were selected. */
  handIndices: number[];
  /** Target monster zone. If it holds an own monster, that monster is the first material. */
  zoneIndex: number;
  position?: 'ATTACK' | 'DEFENSE';
  guardianStar?: GuardianStar;
  imageCatalog?: CardData[];
}

export type FMFusionPreview =
  | FusionResolution
  | { ok: false; reason: 'INVALID_SELECTION'; message: string };

type FusionMaterialRef = { card: FMCardInstance; origin: 'FIELD' } | { card: CardInstance; origin: 'HAND'; handIndex: number };

const collectFusionMaterials = (
  state: FMMatchState,
  args: Pick<FMFusionArgs, 'side' | 'handIndices' | 'zoneIndex'>
): { ok: true; materials: FusionMaterialRef[] } | { ok: false; message: string } => {
  if (!Number.isInteger(args.zoneIndex) || args.zoneIndex < 0 || args.zoneIndex > 4) {
    return { ok: false, message: 'Zona inválida.' };
  }
  const actor = sidePlayer(state, args.side);
  const handIndices = Array.isArray(args.handIndices) ? args.handIndices : [];
  if (new Set(handIndices).size !== handIndices.length) return { ok: false, message: 'A mesma carta foi selecionada duas vezes.' };
  if (handIndices.some((index) => !Number.isInteger(index) || !actor.hand[index])) {
    return { ok: false, message: 'Carta não encontrada na mão.' };
  }
  const field = actor.monsterZones[args.zoneIndex];
  const materials: FusionMaterialRef[] = [
    ...(field ? [{ card: field, origin: 'FIELD' as const }] : []),
    ...handIndices.map((handIndex) => ({ card: actor.hand[handIndex], origin: 'HAND' as const, handIndex })),
  ];
  return { ok: true, materials };
};

/** Read-only fusion preview for the UI (no state change). */
export const previewFusion = (
  state: FMMatchState,
  args: Pick<FMFusionArgs, 'side' | 'handIndices' | 'zoneIndex'>
): FMFusionPreview => {
  const collected = collectFusionMaterials(state, args);
  if (!collected.ok) return { ok: false, reason: 'INVALID_SELECTION', message: collected.message };
  return resolveFusion(collected.materials.map((material) => material.card));
};

/**
 * Plays a fusion sequence as the turn's single card play. Materials are the
 * monster already in the target zone (if any) followed by the selected hand
 * cards, in selection order. The final card is placed face-up in the target zone.
 */
export const playFusion = (current: FMMatchState, args: FMFusionArgs): FMActionResult => {
  const state = cloneState(current);
  if (state.isGameOver) return { state, success: false, message: 'O duelo já terminou.' };
  if (state.activeSide !== args.side) return { state, success: false, message: 'Não é o turno desse jogador.' };
  const actor = sidePlayer(state, args.side);
  if (actor.hasPlayedThisTurn) return { state, success: false, message: 'Você já realizou sua jogada neste turno.' };

  const collected = collectFusionMaterials(state, args);
  if (!collected.ok) return { state, success: false, message: collected.message };
  const { materials } = collected;
  const resolution = resolveFusion(materials.map((material) => material.card));
  if (!resolution.ok) return { state, success: false, message: resolution.message };

  const finalRecord: FMCardRecord = resolution.final.card;
  if (!isFMRecordMonster(finalRecord)) {
    return { state, success: false, message: `O resultado ${finalRecord.name} não é um monstro; esse caso ainda não foi implementado.` };
  }
  const star = pickGuardianStar(finalRecord.guardianStars, args.guardianStar);
  if (!star.ok) return { state, success: false, message: `${finalRecord.name} não possui essa Guardian Star.` };

  const fieldMaterial = materials[0].origin === 'FIELD' ? materials[0].card : null;
  const lastMaterial = materials[materials.length - 1].card;
  const baseCard: CardInstance = resolution.final.source === 'RESULT'
    ? createInstance(fmRecordToCardData(finalRecord, args.imageCatalog, { fusionResult: true }), `${lastMaterial.uid}-fusion`)
    : materials[resolution.final.materialIndex].card;

  // Every selected card leaves the hand and the field material leaves its zone.
  const handIndicesDesc = materials
    .flatMap((material) => (material.origin === 'HAND' ? [material.handIndex] : []))
    .sort((a, b) => b - a);
  for (const handIndex of handIndicesDesc) actor.hand.splice(handIndex, 1);
  if (fieldMaterial) actor.monsterZones[args.zoneIndex] = null;

  for (const index of resolution.discardedMaterialIndices) actor.graveyard.push({ ...materials[index].card, isFaceDown: false });
  resolution.discardedResults.forEach((record, index) => {
    actor.graveyard.push(createInstance(fmRecordToCardData(record, args.imageCatalog), `${lastMaterial.uid}-discarded-${index}`));
  });
  for (const index of resolution.fusedMaterialIndices) actor.graveyard.push({ ...materials[index].card, isFaceDown: false });
  for (const index of resolution.equipMaterialIndices) actor.graveyard.push({ ...materials[index].card, isFaceDown: false });

  const placed: FMCardInstance = {
    ...baseCard,
    position: args.position ?? 'ATTACK',
    isFaceDown: false,
    turnSummoned: state.turn,
    // Fusing onto a monster that already attacked must not grant a second attack.
    hasAttacked: Boolean(fieldMaterial?.hasAttacked),
    hasChangedPositionThisTurn: false,
    ...(star.star ? { guardianStar: star.star } : {}),
  };
  if (resolution.equipBonus !== 0) {
    const change = applyEquipBonus(state, args.side, placed, resolution.equipBonus);
    pushLog(state, `${placed.data.name} ${change >= 0 ? 'ganhou' : 'perdeu'} ${Math.abs(change)} de ATK/DEF.`);
  }
  actor.monsterZones[args.zoneIndex] = placed;
  actor.hasPlayedThisTurn = true;
  if (args.side === 'PLAYER') state.stats.equips += resolution.steps.filter((step) => step.kind === 'EQUIPPED').length;
  // Rank "INITIATE FUSION": successful fusions started from the hand. Playing onto a
  // field monster is a field fusion in the original game and does not count.
  if (args.side === 'PLAYER' && !fieldMaterial) state.stats.fusions += resolution.steps.filter((step) => step.kind === 'FUSED').length;

  for (const step of resolution.steps) {
    const second = materials[step.secondIndex].card.data.name;
    if (step.kind === 'FUSED') pushLog(state, `Fusão: ${step.first.card.name} + ${second} = ${step.result.name}.`);
    else if (step.kind === 'EQUIPPED') pushLog(state, `Equipamento: ${materials[step.equipIndex].card.data.name} em ${step.target.card.name} (+${step.bonus}).`);
    else pushLog(state, `Combinação falhou: ${step.discarded.card.name} foi para o cemitério e ${step.kept.card.name} continua.`);
  }
  pushLog(state, `${actor.nickname} colocou ${placed.data.name}${star.star ? ` (${star.star})` : ''}.`);
  checkWinner(state);
  return {
    state,
    success: true,
    message: resolution.fused
      ? `Fusão concluída: ${placed.data.name}.`
      : resolution.equipMaterialIndices.length > 0
      ? `${placed.data.name} foi equipado.`
      : `Nenhuma fusão possível; ${placed.data.name} foi colocada no campo.`,
  };
};

/** Equips a set equip card onto an own monster, in place. Returns an error message or null. */
const equipFromZoneInPlace = (state: FMMatchState, side: FMSide, zoneIndex: number, targetZone?: number): string | null => {
  const actor = sidePlayer(state, side);
  const card = actor.spellTrapZones[zoneIndex]!;
  const target = targetZone ?? findEquipTarget(actor.monsterZones, card);
  const monster = target >= 0 ? actor.monsterZones[target] : null;
  const equipRecord = findFMCardFor(card.data);
  const monsterRecord = monster ? findFMCardFor(monster.data) : undefined;
  if (!monster || !equipRecord || !monsterRecord || !canEquip(equipRecord.id, monsterRecord.id)) {
    return `${card.data.name} não serve em nenhum dos seus monstros.`;
  }
  actor.spellTrapZones[zoneIndex] = null;
  actor.graveyard.push({ ...card, isFaceDown: false });
  const equipped: FMCardInstance = { ...monster };
  const change = applyEquipBonus(state, side, equipped, getEquipBonus(equipRecord));
  actor.monsterZones[target] = equipped;
  if (side === 'PLAYER') state.stats.equips += 1;
  pushLog(state, `${actor.nickname} equipou ${card.data.name} em ${monster.data.name} (${change >= 0 ? '+' : ''}${change}).`);
  return null;
};

export const activateMagicFromZone = (
  current: FMMatchState,
  side: FMSide,
  zoneIndex: number,
  /** For an equip: the own monster zone to equip; defaults to the first monster it fits. */
  targetZone?: number
): FMActionResult => {
  const state = cloneState(current);
  if (state.isGameOver || state.activeSide !== side) {
    return { state, success: false, message: 'Ação fora do turno.' };
  }
  if (!Number.isInteger(zoneIndex) || zoneIndex < 0 || zoneIndex > 4) {
    return { state, success: false, message: 'Zona inválida.' };
  }

  const actor = sidePlayer(state, side);
  const card = actor.spellTrapZones[zoneIndex];
  if (card && getCardKind(card) === 'EQUIP') {
    const error = equipFromZoneInPlace(state, side, zoneIndex, targetZone);
    if (error) return { state, success: false, message: error };
    return { state, success: true, message: `${card.data.name} foi equipado.` };
  }
  if (!card || !['MAGIC', 'FIELD'].includes(getCardKind(card))) {
    return { state, success: false, message: 'Não há uma Magia ativável nessa zona.' };
  }
  if (!resolveImmediateMagic(state, side, card)) {
    return { state, success: false, message: `O efeito de ${card.data.name} ainda não está implementado.` };
  }

  actor.spellTrapZones[zoneIndex] = null;
  actor.graveyard.push({ ...card, isFaceDown: false });
  if (side === 'PLAYER') state.stats.pureMagics += 1;
  pushLog(state, `${actor.nickname} ativou ${card.data.name}.`);
  checkWinner(state);
  return { state, success: true, message: `${card.data.name} foi ativada.` };
};

export const changeMonsterPosition = (
  current: FMMatchState,
  side: FMSide,
  zoneIndex: number
): FMActionResult => {
  const state = cloneState(current);
  if (state.isGameOver || state.activeSide !== side) return { state, success: false, message: 'Ação fora do turno.' };
  const player = sidePlayer(state, side);
  const monster = player.monsterZones[zoneIndex];
  if (!monster || monster.hasAttacked) return { state, success: false, message: 'Esse monstro não pode mudar de posição agora.' };
  player.monsterZones[zoneIndex] = {
    ...monster,
    position: monster.position === 'ATTACK' ? 'DEFENSE' : 'ATTACK',
    isFaceDown: false,
    hasChangedPositionThisTurn: true,
  };
  pushLog(state, `${monster.data.name} mudou para ${monster.position === 'ATTACK' ? 'Defesa' : 'Ataque'}.`);
  return { state, success: true, message: 'Posição alterada.' };
};

const terrainBoost = (card: CardInstance, terrain: string | null): number => {
  if (!terrain) return 0;
  const race = (card.data.race || '').toLowerCase();
  const name = terrain.toLowerCase();
  const boosts: Record<string, string[]> = {
    forest: ['insect', 'plant', 'beast', 'beast-warrior'],
    wasteland: ['zombie', 'rock', 'dinosaur'],
    mountain: ['dragon', 'winged beast', 'thunder'],
    sogen: ['warrior', 'beast-warrior'],
    umi: ['aqua', 'fish', 'sea serpent', 'thunder'],
    yami: ['fiend', 'spellcaster'],
  };
  const disadvantages: Record<string, string[]> = {
    umi: ['machine', 'pyro'],
    yami: ['fairy'],
  };
  if ((boosts[name] || []).includes(race)) return 500;
  if ((disadvantages[name] || []).includes(race)) return -500;
  return 0;
};

/** Terrain modifier (+500 / -500 / 0) a terrain would give this card. */
export const getTerrainBonus = (card: CardInstance, terrain: string | null): number => terrainBoost(card, terrain);

const effectiveAttack = (card: CardInstance, terrain: string | null): number =>
  card.data.attack + (card.tempAtkBoost || 0) + terrainBoost(card, terrain);
const effectiveDefense = (card: CardInstance, terrain: string | null): number =>
  card.data.defense + (card.tempDefBoost || 0) + terrainBoost(card, terrain);

/** Battle-only Guardian Star bonus (+500 ATK/DEF) of `card` against `rival`. */
const guardianBonus = (card: FMCardInstance, rival: FMCardInstance): number =>
  getGuardianStarBonus(card.guardianStar, rival.guardianStar);

/** Current ATK/DEF of a card on the field (terrain included, Guardian Star bonus excluded). */
export const getEffectiveStats = (state: FMMatchState, card: CardInstance): { attack: number; defense: number } => ({
  attack: effectiveAttack(card, state.terrain),
  defense: effectiveDefense(card, state.terrain),
});

export interface FMBattlePreview {
  attackerPower: number;
  /** ATK or DEF of the target according to its position; 0 for a direct attack. */
  defenderPower: number;
  attackerStarBonus: number;
  defenderStarBonus: number;
  defenderPosition: 'ATTACK' | 'DEFENSE' | null;
}

/** Read-only combat values for a player attack, using the same rules as declareAttack. */
export const previewBattle = (state: FMMatchState, attackerZone: number, defenderZone?: number): FMBattlePreview | null => {
  const attacker = state.player.monsterZones[attackerZone];
  if (!attacker) return null;
  const target = defenderZone === undefined ? null : state.opponent.monsterZones[defenderZone];
  if (!target) {
    return { attackerPower: effectiveAttack(attacker, state.terrain), defenderPower: 0, attackerStarBonus: 0, defenderStarBonus: 0, defenderPosition: null };
  }
  const attackerStarBonus = guardianBonus(attacker, target);
  const defenderStarBonus = guardianBonus(target, attacker);
  return {
    attackerPower: effectiveAttack(attacker, state.terrain) + attackerStarBonus,
    defenderPower: (target.position === 'ATTACK' ? effectiveAttack(target, state.terrain) : effectiveDefense(target, state.terrain)) + defenderStarBonus,
    attackerStarBonus,
    defenderStarBonus,
    defenderPosition: target.position === 'ATTACK' ? 'ATTACK' : 'DEFENSE',
  };
};

export const declareAttack = (
  current: FMMatchState,
  attackerZone: number,
  defenderZone?: number
): FMActionResult => {
  const state = cloneState(current);
  if (state.isGameOver || state.activeSide !== 'PLAYER') return { state, success: false, message: 'Ataque fora do turno do jogador.' };
  const attacker = state.player.monsterZones[attackerZone];
  if (!attacker || attacker.isFaceDown || attacker.position !== 'ATTACK' || attacker.hasAttacked) {
    return { state, success: false, message: 'Monstro não pode atacar.' };
  }

  const opponentMonsters = state.opponent.monsterZones;
  const livingTargets = opponentMonsters.map((card, index) => ({ card, index })).filter((item) => item.card);
  const target = defenderZone === undefined ? undefined : opponentMonsters[defenderZone];
  if (livingTargets.length > 0 && !target) {
    return { state, success: false, message: 'Escolha um monstro adversário para atacar.' };
  }
  if (livingTargets.length === 0 && defenderZone !== undefined) {
    return { state, success: false, message: 'Não há monstro adversário; escolha ataque direto.' };
  }

  const basePower = effectiveAttack(attacker, state.terrain);
  state.player.monsterZones[attackerZone] = { ...attacker, hasAttacked: true };

  const trap = springAttackTrap(state, 'OPPONENT', basePower);
  if (trap?.destroysAttacker) {
    state.player.monsterZones[attackerZone] = null;
    state.player.graveyard.push(attacker);
    pushLog(state, `${trap.card.data.name} destruiu ${attacker.data.name}.`);
    return { state, success: true, message: `Armadilha! ${trap.card.data.name} destruiu ${attacker.data.name}.`, trap: trap.card };
  }

  if (!target || defenderZone === undefined) {
    const attackerPower = basePower;
    state.opponent.lifePoints = Math.max(0, state.opponent.lifePoints - attackerPower);
    pushLog(state, `${attacker.data.name} atacou diretamente: ${attackerPower} de dano.`);
    checkWinner(state);
    return { state, success: true, message: `Ataque direto: ${attackerPower} de dano.`, ...(trap ? { trap: trap.card } : {}) };
  }

  const revealedTarget = { ...target, isFaceDown: false };
  state.opponent.monsterZones[defenderZone] = revealedTarget;
  const attackerStarBonus = guardianBonus(attacker, revealedTarget);
  const defenderStarBonus = guardianBonus(revealedTarget, attacker);
  const attackerPower = basePower + attackerStarBonus;
  const defenderPower = (target.position === 'ATTACK'
    ? effectiveAttack(revealedTarget, state.terrain)
    : effectiveDefense(revealedTarget, state.terrain)) + defenderStarBonus;
  if (attackerStarBonus > 0) pushLog(state, `Guardian Star: ${attacker.data.name} (${attacker.guardianStar}) vence ${revealedTarget.guardianStar} e recebe +${attackerStarBonus}.`);
  if (defenderStarBonus > 0) pushLog(state, `Guardian Star: ${revealedTarget.data.name} (${revealedTarget.guardianStar}) vence ${attacker.guardianStar} e recebe +${defenderStarBonus}.`);

  if (target.position === 'ATTACK') {
    if (attackerPower > defenderPower) {
      state.stats.effectiveAttacks += 1;
      state.opponent.monsterZones[defenderZone] = null;
      state.opponent.graveyard.push(revealedTarget);
      state.opponent.lifePoints = Math.max(0, state.opponent.lifePoints - (attackerPower - defenderPower));
      pushLog(state, `${attacker.data.name} destruiu ${target.data.name}. ${attackerPower - defenderPower} de dano.`);
    } else if (attackerPower < defenderPower) {
      state.player.monsterZones[attackerZone] = null;
      state.player.graveyard.push(attacker);
      state.player.lifePoints = Math.max(0, state.player.lifePoints - (defenderPower - attackerPower));
      pushLog(state, `${target.data.name} destruiu ${attacker.data.name}. ${defenderPower - attackerPower} de dano.`);
    } else {
      state.player.monsterZones[attackerZone] = null;
      state.opponent.monsterZones[defenderZone] = null;
      state.player.graveyard.push(attacker);
      state.opponent.graveyard.push(revealedTarget);
      pushLog(state, `${attacker.data.name} e ${target.data.name} foram destruídos no empate.`);
    }
  } else if (attackerPower > defenderPower) {
    state.opponent.monsterZones[defenderZone] = null;
    state.opponent.graveyard.push(revealedTarget);
    pushLog(state, `${attacker.data.name} destruiu ${target.data.name} em Defesa.`);
  } else {
    state.player.lifePoints = Math.max(0, state.player.lifePoints - (defenderPower - attackerPower));
    pushLog(state, `${attacker.data.name} não superou a Defesa de ${target.data.name}. ${defenderPower - attackerPower} de dano ao jogador.`);
  }

  checkWinner(state);
  return { state, success: true, message: 'Combate resolvido.', ...(trap ? { trap: trap.card } : {}) };
};

export const endPlayerTurn = (current: FMMatchState): FMActionResult => {
  const state = cloneState(current);
  if (state.isGameOver || state.activeSide !== 'PLAYER') return { state, success: false, message: 'Não é o turno do jogador.' };
  pushLog(state, 'O jogador encerrou o turno.');
  startTurn(state, 'OPPONENT');
  if (!state.isGameOver) runOpponentTurnInPlace(state);
  return { state, success: true, message: 'Turno encerrado.' };
};

/** Information about one resolved CPU attack, for UI animation. */
export interface FMAttackInfo {
  attackerZone: number;
  /** null for a direct attack. */
  targetZone: number | null;
  attackerPower: number;
  defenderPower: number;
  attackerStarBonus: number;
  defenderStarBonus: number;
  /** Player trap sprung on this attack; when it destroyed the attacker, no battle happened. */
  trap?: CardInstance;
}

/** Moves the CPU's chosen deck-window cards into its hand (card swap of the retail AI). */
const swapWindowCardsIntoHand = (state: FMMatchState, sources: number[]): number[] | null => {
  const opponent = state.opponent;
  const handSize = opponent.hand.length;
  const reserved = new Set(sources.filter((source) => source < handSize));
  const mapped: number[] = [];
  for (const source of sources) {
    if (source < handSize) {
      mapped.push(source);
      continue;
    }
    const deckIndex = source - handSize;
    const slot = opponent.hand.findIndex((_, index) => !reserved.has(index));
    if (slot < 0 || !opponent.deck[deckIndex]) return null;
    // The displaced hand card takes the deck position of the chosen card.
    const displaced = opponent.hand[slot];
    opponent.hand[slot] = opponent.deck[deckIndex];
    opponent.deck[deckIndex] = displaced;
    reserved.add(slot);
    mapped.push(slot);
  }
  return mapped;
};

const sendOpponentZoneToGraveyard = (state: FMMatchState, zones: (CardInstance | null)[], zoneIndex: number): void => {
  const occupant = zones[zoneIndex];
  if (occupant) state.opponent.graveyard.push({ ...occupant, isFaceDown: false });
  zones[zoneIndex] = null;
};

/** What the CPU played from its hand, for UI animation (face-down cards carry no identity). */
export type FMCpuPlayInfo =
  | { kind: 'MONSTER'; zoneIndex: number; card: CardInstance | null; faceDown: boolean }
  | { kind: 'FUSION'; zoneIndex: number; materials: CardInstance[] }
  | { kind: 'BACK_ROW'; zoneIndex: number }
  | { kind: 'ACTIVATE'; card: CardInstance };

/** Executes a CPU hand plan in place; returns null when it could not be carried out. */
const executeCpuHandPlan = (state: FMMatchState, plan: CpuHandPlan): FMCpuPlayInfo | null => {
  const opponent = state.opponent;
  const sources = plan.kind === 'FUSION' ? plan.sources : [plan.source];
  const handIndices = swapWindowCardsIntoHand(state, sources);
  if (!handIndices) return null;

  if (plan.kind === 'FUSION') {
    // A hand-only chain onto a full row replaces the weakest monster first.
    if (plan.fieldZone === null) sendOpponentZoneToGraveyard(state, opponent.monsterZones, plan.zoneIndex);
    const field = opponent.monsterZones[plan.zoneIndex];
    const materials = [...(field ? [field] : []), ...handIndices.map((index) => opponent.hand[index])];
    const result = playFusion(state, { side: 'OPPONENT', handIndices, zoneIndex: plan.zoneIndex, position: 'ATTACK' });
    if (!result.success) return null;
    Object.assign(state, result.state);
    return { kind: 'FUSION', zoneIndex: plan.zoneIndex, materials };
  }

  const handIndex = handIndices[0];
  const card = opponent.hand[handIndex];
  if (!card) return null;
  if (plan.kind === 'ACTIVATE_NOW') {
    if (!resolveImmediateMagic(state, 'OPPONENT', card)) return null;
    opponent.hand.splice(handIndex, 1);
    opponent.graveyard.push(card);
    opponent.hasPlayedThisTurn = true;
    pushLog(state, `${opponent.nickname} ativou ${card.data.name}.`);
    checkWinner(state);
    return { kind: 'ACTIVATE', card };
  }
  if (plan.kind === 'BACK_ROW') {
    sendOpponentZoneToGraveyard(state, opponent.spellTrapZones, plan.zoneIndex);
    opponent.hand.splice(handIndex, 1);
    opponent.spellTrapZones[plan.zoneIndex] = { ...card, isFaceDown: true, turnSummoned: state.turn, hasAttacked: false, hasChangedPositionThisTurn: false };
    opponent.hasPlayedThisTurn = true;
    pushLog(state, `${opponent.nickname} colocou uma carta virada para baixo.`);
    return { kind: 'BACK_ROW', zoneIndex: plan.zoneIndex };
  }
  if (!isFMMonster(card)) return null;
  sendOpponentZoneToGraveyard(state, opponent.monsterZones, plan.zoneIndex);
  opponent.hand.splice(handIndex, 1);
  // The CPU always uses the card's first printed Guardian Star.
  const cpuStar = getCpuGuardianStar(card);
  const faceDown = shouldCpuSetFaceDown(state, card);
  opponent.monsterZones[plan.zoneIndex] = {
    ...card,
    position: faceDown ? 'DEFENSE' : 'ATTACK',
    isFaceDown: faceDown,
    turnSummoned: state.turn,
    hasAttacked: false,
    hasChangedPositionThisTurn: false,
    ...(cpuStar ? { guardianStar: cpuStar } : {}),
  };
  opponent.hasPlayedThisTurn = true;
  pushLog(state, faceDown
    ? `${opponent.nickname} colocou um monstro virado para baixo.`
    : `${opponent.nickname} colocou ${card.data.name}${cpuStar ? ` (${cpuStar})` : ''}.`);
  return { kind: 'MONSTER', zoneIndex: plan.zoneIndex, card: faceDown ? null : opponent.monsterZones[plan.zoneIndex], faceDown };
};

/** CPU hand phase (one play), in place, following cpu-ai.ts. */
const opponentPlayInPlace = (state: FMMatchState): FMCpuPlayInfo | null => {
  if (state.isGameOver) return null;
  const plan = planCpuHandPlay(state);
  if (plan) {
    const snapshot = cloneState(state);
    const played = executeCpuHandPlan(state, plan);
    if (played) return played;
    Object.assign(state, snapshot);
  }
  // Safety net: if the plan could not be executed, place the strongest hand monster.
  const opponent = state.opponent;
  const pick = opponent.hand
    .map((card, index) => ({ card, index }))
    .filter((item) => isFMMonster(item.card))
    .sort((a, b) => b.card.data.attack - a.card.data.attack)[0];
  const zone = firstEmptyZone(opponent.monsterZones);
  return pick && zone >= 0 ? executeCpuHandPlan(state, { kind: 'MONSTER', source: pick.index, zoneIndex: zone, reason: 'reserva' }) : null;
};

/** Information about one CPU field action, for UI animation. */
export type FMCpuActionInfo =
  | { kind: 'ATTACK'; attack: FMAttackInfo }
  | { kind: 'DEFENSE'; zoneIndex: number; cardName: string }
  | { kind: 'PASS'; zoneIndex: number; cardName: string }
  | { kind: 'ACTIVATE'; zoneIndex: number; cardName: string; targetZone?: number };

/** Resolves one CPU attack in place. */
const resolveOpponentAttack = (state: FMMatchState, plan: { attackerZone: number; targetZone: number | null }): FMAttackInfo => {
  const opponent = state.opponent;
  const attackerIndex = plan.attackerZone;
  const current = opponent.monsterZones[attackerIndex]!;
  // Attacking from Defense switches the monster to Attack Position.
  const attacker: FMCardInstance = { ...current, position: 'ATTACK', isFaceDown: false };
  if (current.position !== 'ATTACK') pushLog(state, `${attacker.data.name} mudou para Ataque.`);
  const baseAttackPower = effectiveAttack(attacker, state.terrain);
  const trap = springAttackTrap(state, 'PLAYER', baseAttackPower);
  if (trap?.destroysAttacker) {
    opponent.monsterZones[attackerIndex] = null;
    opponent.graveyard.push(attacker);
    pushLog(state, `${trap.card.data.name} destruiu ${attacker.data.name}.`);
    return { attackerZone: attackerIndex, targetZone: plan.targetZone, attackerPower: baseAttackPower, defenderPower: 0, attackerStarBonus: 0, defenderStarBonus: 0, trap: trap.card };
  }
  if (plan.targetZone === null) {
    const attackPower = baseAttackPower;
    state.player.lifePoints = Math.max(0, state.player.lifePoints - attackPower);
    opponent.monsterZones[attackerIndex] = { ...attacker, hasAttacked: true };
    pushLog(state, `${attacker.data.name} atacou diretamente: ${attackPower} de dano.`);
    checkWinner(state);
    return { attackerZone: attackerIndex, targetZone: null, attackerPower: attackPower, defenderPower: 0, attackerStarBonus: 0, defenderStarBonus: 0, ...(trap ? { trap: trap.card } : {}) };
  }
  const target = { card: state.player.monsterZones[plan.targetZone]!, index: plan.targetZone };
  const defender: FMCardInstance = { ...target.card, isFaceDown: false };
  state.player.monsterZones[target.index] = defender;
  opponent.monsterZones[attackerIndex] = { ...attacker, hasAttacked: true };
  const attackerStarBonus = guardianBonus(attacker, defender);
  const defenderStarBonus = guardianBonus(defender, attacker);
  const attackPower = baseAttackPower + attackerStarBonus;
  const defenderPower = (defender.position === 'ATTACK' ? effectiveAttack(defender, state.terrain) : effectiveDefense(defender, state.terrain))
    + defenderStarBonus;
  if (defender.position === 'ATTACK') {
    if (attackPower > defenderPower) {
      state.player.monsterZones[target.index] = null;
      state.player.graveyard.push({ ...defender, isFaceDown: false });
      state.player.lifePoints = Math.max(0, state.player.lifePoints - (attackPower - defenderPower));
    } else if (attackPower < defenderPower) {
      opponent.monsterZones[attackerIndex] = null;
      opponent.graveyard.push(attacker);
      opponent.lifePoints = Math.max(0, opponent.lifePoints - (defenderPower - attackPower));
    } else {
      state.player.monsterZones[target.index] = null;
      opponent.monsterZones[attackerIndex] = null;
      state.player.graveyard.push({ ...defender, isFaceDown: false });
      opponent.graveyard.push(attacker);
    }
  } else if (attackPower > defenderPower) {
    state.player.monsterZones[target.index] = null;
    state.player.graveyard.push({ ...defender, isFaceDown: false });
  } else {
    // The player's Defense monster survived the attack.
    state.stats.defensiveWins += 1;
    opponent.lifePoints = Math.max(0, opponent.lifePoints - (defenderPower - attackPower));
  }
  pushLog(state, `${attacker.data.name} atacou ${defender.data.name}.`);
  checkWinner(state);
  return { attackerZone: attackerIndex, targetZone: target.index, attackerPower: attackPower, defenderPower, attackerStarBonus, defenderStarBonus, ...(trap ? { trap: trap.card } : {}) };
};

/** Executes the next CPU field action (cpu-ai.ts) in place; returns null when the CPU is done. */
const opponentActionOnceInPlace = (state: FMMatchState): FMCpuActionInfo | null => {
  if (state.isGameOver) return null;
  const action = planCpuFieldAction(state);
  if (!action) return null;
  const opponent = state.opponent;
  if (action.kind === 'ATTACK') return { kind: 'ATTACK', attack: resolveOpponentAttack(state, action) };
  if (action.kind === 'ACTIVATE') {
    const card = opponent.spellTrapZones[action.zoneIndex]!;
    if (getCardKind(card) === 'EQUIP') {
      if (equipFromZoneInPlace(state, 'OPPONENT', action.zoneIndex, action.targetZone)) return null;
      return { kind: 'ACTIVATE', zoneIndex: action.zoneIndex, cardName: card.data.name, targetZone: action.targetZone };
    }
    if (!resolveImmediateMagic(state, 'OPPONENT', card)) return null;
    opponent.spellTrapZones[action.zoneIndex] = null;
    opponent.graveyard.push({ ...card, isFaceDown: false });
    pushLog(state, `${opponent.nickname} ativou ${card.data.name}.`);
    checkWinner(state);
    return { kind: 'ACTIVATE', zoneIndex: action.zoneIndex, cardName: card.data.name };
  }
  const monster = opponent.monsterZones[action.zoneIndex]!;
  if (action.kind === 'DEFENSE') {
    opponent.monsterZones[action.zoneIndex] = { ...monster, position: 'DEFENSE', hasChangedPositionThisTurn: true };
    pushLog(state, `${monster.data.name} mudou para Defesa.`);
  } else {
    opponent.monsterZones[action.zoneIndex] = { ...monster, hasChangedPositionThisTurn: true };
  }
  return action.kind === 'DEFENSE'
    ? { kind: 'DEFENSE', zoneIndex: action.zoneIndex, cardName: monster.data.name }
    : { kind: 'PASS', zoneIndex: action.zoneIndex, cardName: monster.data.name };
};

/** Upper bound on CPU field actions per turn (each action consumes a card, so this is only a guard). */
const MAX_CPU_FIELD_ACTIONS = 20;

const opponentFinishInPlace = (state: FMMatchState): void => {
  if (!state.isGameOver) {
    pushLog(state, `${state.opponent.nickname} encerrou o turno.`);
    startTurn(state, 'PLAYER');
  }
};

const runOpponentTurnInPlace = (state: FMMatchState): void => {
  if (state.isGameOver) return;
  opponentPlayInPlace(state);
  for (let step = 0; step < MAX_CPU_FIELD_ACTIONS && opponentActionOnceInPlace(state); step++) { /* one action at a time */ }
  opponentFinishInPlace(state);
};

/*
 * Step-by-step CPU turn for animated UIs. Composing these three calls gives the
 * same result as endPlayerTurn: startOpponentTurn, then opponentNextAction until
 * it returns action === null, then finishOpponentTurn.
 */
export const startOpponentTurn = (current: FMMatchState): FMActionResult & { play: FMCpuPlayInfo | null; drawn: FMMatchState | null } => {
  const state = cloneState(current);
  if (state.isGameOver || state.activeSide !== 'PLAYER') return { state, success: false, message: 'Não é o turno do jogador.', play: null, drawn: null };
  pushLog(state, 'O jogador encerrou o turno.');
  startTurn(state, 'OPPONENT');
  // State after the draw and before the CPU's play, so a UI can show the play step by step.
  const drawn = cloneState(state);
  const play = opponentPlayInPlace(state);
  return { state, success: true, message: `Vez de ${state.opponent.nickname}.`, play, drawn };
};

export const opponentNextAction = (current: FMMatchState): FMActionResult & { action: FMCpuActionInfo | null } => {
  const state = cloneState(current);
  if (state.activeSide !== 'OPPONENT') return { state, success: false, message: 'Não é o turno do oponente.', action: null };
  const action = opponentActionOnceInPlace(state);
  return { state, success: action !== null, message: action ? 'Ação do oponente.' : 'Sem ações.', action };
};

export const finishOpponentTurn = (current: FMMatchState): FMActionResult => {
  const state = cloneState(current);
  if (state.activeSide !== 'OPPONENT') return { state, success: false, message: 'Não é o turno do oponente.' };
  opponentFinishInPlace(state);
  return { state, success: true, message: 'Sua vez.' };
};

export const restartForbiddenMemoriesMatch = (state: FMMatchState, playerDeck?: CardData[]): FMMatchState =>
  createForbiddenMemoriesMatch({
    playerNickname: state.player.nickname,
    playerDeck,
    opponentId: state.opponentId,
    seed: state.seed + 1,
  });

export const getPlayableHandIndex = (hand: CardInstance[], uid: string): number =>
  hand.findIndex((card) => card.uid === uid);

export const findFirstFreeZone = (zones: (CardInstance | null)[]): number =>
  firstEmptyZone(zones);

export const getOpponentDifficultyLabel = (id: string): string =>
  getFMDuelist(id)?.difficulty ?? 'NORMAL';

export const getFMKindForCard = (card: CardInstance): FMCardKind => getCardKind(card);

/**
 * Duel rank and Star Chips for a finished duel the player won; null otherwise.
 * The original game's turn counter starts one turn late, so a win on the
 * player's second turn counts as one turn.
 */
export const getMatchRank = (state: FMMatchState): FMRankResult | null => {
  if (!state.isGameOver || state.winner !== 'PLAYER' || !state.winReason) return null;
  return computeDuelRank({
    ...(state.stats ?? createDuelStats()),
    turns: Math.max(0, state.turn - 1),
    remainingCards: state.player.deck.length,
    remainingLifePoints: state.player.lifePoints,
    victory: state.winReason,
  });
};
