/**
 * CPU opponent for the Forbidden Memories Free Duel.
 *
 * Behaviour follows the description of the retail AI in
 * krystalgamer/Yu-Gi-Oh-Forbidden-Memories-Recompiled, notes/ai-hard-mode-research.md
 * (research baseline ReDecomp 011376e91, SLUS_01411): a scripted priority system with
 * a hand phase (one play) and a field phase (one action at a time, re-evaluated after
 * each action). Only the behaviour is reproduced here; no code was copied (that
 * repository has no license).
 *
 * Equips (in the fusion search, onto the first monster they fit, or directly when
 * the back row is full), traps, Raigeki, Dark Hole, Harpie's Feather Duster, Crush
 * Card and the type-removal magics are used as the retail AI uses them. Cards whose
 * effects this engine does not implement (Swords of Revealing Light, rituals) are
 * skipped; see docs/FORBIDDEN_MEMORIES_BASELINE.md.
 *
 * All functions here are pure planners: they read the state and return a decision.
 * session.ts executes the decisions through the normal game actions.
 */
import type { CardInstance } from '../../duel/duel-types.js';
import { createInstance, createSeededRandom, getCardKind, isFMMonster } from './deck-generator.js';
import {
  canEquip,
  findFMCardFor,
  fmRecordToCardData,
  getEquipBonus,
  getFMRecordKind,
  isFMRecordMonster,
  lookupFusion,
  normalizeFMName,
  type FMCardRecord,
} from './fm-database.js';
import { getGuardianStarBonus } from './guardian-stars.js';
import {
  findEquipTarget,
  getEffectiveStats,
  getGuardianStarOptions,
  getImmediateMagicEffect,
  getTerrainBonus,
  type FMCardInstance,
  type FMMatchState,
} from './session.js';

/* ------------------------------------------------------------------ */
/* Opponent parameters (retail table, section 6 of the research note)  */
/* ------------------------------------------------------------------ */

export interface CpuProfile {
  /** Searchable hand + upcoming deck cards (byte 0). */
  window: number;
  /** Own LP below this forces strategy B on the ahead path (byte 1 x 100). */
  lpThreshold: number;
  /** Strategy A fusion depth operand (byte 3). */
  depthA: number;
  /** Strategy B setting (byte 4). */
  depthB: number;
  /** Hold percentage in the conditional burn/heal case (byte 7). */
  holdPercent: number;
  /** Chance of attacking a face-down monster (byte 8). */
  blindPercent: number;
  /** Whether the CPU may read face-down cards (only six late duelists). */
  seesHidden: boolean;
  /** A/B/C percentages when its weakest monster meets the player's best. */
  strongBoard: [number, number, number];
  /** A/B/C percentages otherwise. */
  weakMember: [number, number, number];
}

export const CPU_PROFILES: Readonly<Record<string, CpuProfile>> = {
  // ID 1
  simon: { window: 5, lpThreshold: 2000, depthA: 1, depthB: 1, holdPercent: 25, blindPercent: 50, seesHidden: false, strongBoard: [40, 30, 30], weakMember: [30, 30, 40] },
  // ID 2
  teana: { window: 5, lpThreshold: 3000, depthA: 1, depthB: 2, holdPercent: 25, blindPercent: 25, seesHidden: false, strongBoard: [30, 60, 10], weakMember: [20, 60, 20] },
  // ID 3
  jono: { window: 5, lpThreshold: 1000, depthA: 2, depthB: 1, holdPercent: 25, blindPercent: 75, seesHidden: false, strongBoard: [70, 15, 15], weakMember: [70, 15, 15] },
  // ID 7
  seto: { window: 10, lpThreshold: 2000, depthA: 3, depthB: 3, holdPercent: 50, blindPercent: 50, seesHidden: false, strongBoard: [70, 15, 15], weakMember: [30, 40, 30] },
  // ID 9
  rex: { window: 8, lpThreshold: 1000, depthA: 3, depthB: 2, holdPercent: 25, blindPercent: 75, seesHidden: false, strongBoard: [70, 15, 15], weakMember: [70, 15, 15] },
  // ID 10
  weevil: { window: 8, lpThreshold: 1000, depthA: 2, depthB: 3, holdPercent: 25, blindPercent: 50, seesHidden: false, strongBoard: [30, 60, 10], weakMember: [30, 30, 40] },
  // ID 11
  mai: { window: 10, lpThreshold: 2000, depthA: 3, depthB: 3, holdPercent: 75, blindPercent: 25, seesHidden: false, strongBoard: [15, 15, 70], weakMember: [20, 60, 20] },
  // ID 15: one of the six duelists that read face-down cards.
  pegasus: { window: 16, lpThreshold: 2000, depthA: 3, depthB: 3, holdPercent: 75, blindPercent: 0, seesHidden: true, strongBoard: [30, 30, 40], weakMember: [20, 20, 60] },
  // ID 8: reads face-down cards.
  heishin: { window: 20, lpThreshold: 2000, depthA: 2, depthB: 2, holdPercent: 75, blindPercent: 50, seesHidden: true, strongBoard: [30, 40, 30], weakMember: [20, 60, 20] },
  // ID 12
  keith: { window: 12, lpThreshold: 2000, depthA: 2, depthB: 2, holdPercent: 50, blindPercent: 50, seesHidden: false, strongBoard: [70, 15, 15], weakMember: [40, 30, 30] },
  // ID 13
  shadi: { window: 12, lpThreshold: 3000, depthA: 2, depthB: 2, holdPercent: 50, blindPercent: 25, seesHidden: false, strongBoard: [30, 30, 40], weakMember: [20, 60, 20] },
  // ID 14
  bakura: { window: 14, lpThreshold: 2000, depthA: 3, depthB: 3, holdPercent: 75, blindPercent: 25, seesHidden: false, strongBoard: [15, 15, 70], weakMember: [30, 40, 30] },
  // ID 16
  isis: { window: 16, lpThreshold: 2000, depthA: 3, depthB: 3, holdPercent: 75, blindPercent: 25, seesHidden: false, strongBoard: [30, 40, 30], weakMember: [10, 60, 30] },
  // ID 17
  kaiba: { window: 16, lpThreshold: 2000, depthA: 3, depthB: 3, holdPercent: 75, blindPercent: 50, seesHidden: false, strongBoard: [70, 15, 15], weakMember: [30, 60, 10] },
  // ID 18
  magesoldier: { window: 12, lpThreshold: 1000, depthA: 1, depthB: 1, holdPercent: 25, blindPercent: 75, seesHidden: false, strongBoard: [40, 30, 30], weakMember: [30, 30, 40] },
  // ID 21
  oceanmage: { window: 14, lpThreshold: 1000, depthA: 2, depthB: 2, holdPercent: 50, blindPercent: 50, seesHidden: false, strongBoard: [30, 40, 30], weakMember: [40, 30, 30] },
};

export const getCpuProfile = (opponentId: string): CpuProfile => CPU_PROFILES[opponentId] ?? CPU_PROFILES.teana;

/** Monsters sent to Defense before attacks are considered (field program 08F4). */
export const CPU_WALL_MONSTERS: readonly string[] = [
  'Cocoon of Evolution', 'Millennium Shield', 'Labyrinth Wall', 'Mystical Elf', 'Dragon Piper',
  'Castle of Dark Illusions', 'Metal Guardian', 'Sleeping Lion', 'Hard Armor', 'Spirit of the Harp',
  'Prevent Rat', 'Green Phantom King', 'Gorgon Egg', 'Wall Shadow', 'Blocker', 'Golgoil',
  '30,000-Year White Turtle', 'Queen Bird', 'Yado Karu', 'Boulder Tortoise',
];

/** Monsters left in their position instead of the leftover Defense rule (field program 0C7F). */
export const CPU_KEEP_POSITION_MONSTERS: readonly string[] = [
  'Blue-eyes Ultimate Dragon', 'Gate Guardian', 'Perfectly Ultimate Great Moth', 'Meteor B. Dragon',
  'B. Skull Dragon', 'Black Luster Soldier', 'Blue-eyes White Dragon', 'Metalzoa',
];

/** Lethal burn order of the hand program (005E). */
const LETHAL_BURN_ORDER = ['sparks', 'hinotama', 'final flame', 'ookazi', 'tremendous fire'];
/** Traps the behind path sets, strongest first (hand program, removal step). */
const BEHIND_TRAP_ORDER = [
  'widespread ruin', 'acid trap hole', 'invisible wire', 'bear trap', 'eatgaboon', 'house of adhesive tape', 'fake trap',
];
/** Type-removal magics and the monster type each one destroys. */
const TYPE_REMOVAL_TARGETS: Readonly<Record<string, string>> = {
  'warrior elimination': 'warrior',
  'eternal rest': 'zombie',
  'stain storm': 'machine',
  'eradicating aerosol': 'insect',
  'breath of light': 'rock',
  'eternal draught': 'fish',
  'dragon capture jar': 'dragon',
};
const TERRAINS = ['Forest', 'Wasteland', 'Mountain', 'Sogen', 'Umi', 'Yami'];

const WALLS = new Set(CPU_WALL_MONSTERS.map(normalizeFMName));
const KEEP_POSITION = new Set(CPU_KEEP_POSITION_MONSTERS.map(normalizeFMName));

/* ------------------------------------------------------------------ */
/* Decisions                                                           */
/* ------------------------------------------------------------------ */

/**
 * Card reference inside the CPU's searchable window: indices below hand.length
 * are hand cards, the rest are upcoming deck cards (deck[index - hand.length]).
 */
export type WindowIndex = number;

export type CpuHandPlan =
  | { kind: 'MONSTER'; source: WindowIndex; zoneIndex: number; reason: string }
  /** fieldZone: own monster used as first material (equals zoneIndex), or null for a hand-only chain. */
  | { kind: 'FUSION'; sources: WindowIndex[]; fieldZone: number | null; zoneIndex: number; reason: string }
  | { kind: 'BACK_ROW'; source: WindowIndex; zoneIndex: number; reason: string }
  | { kind: 'ACTIVATE_NOW'; source: WindowIndex; reason: string };

export type CpuFieldAction =
  /** targetZone: own monster for an equip. */
  | { kind: 'ACTIVATE'; zoneIndex: number; targetZone?: number }
  | { kind: 'DEFENSE'; zoneIndex: number }
  | { kind: 'PASS'; zoneIndex: number }
  | { kind: 'ATTACK'; attackerZone: number; targetZone: number | null };

/** Deterministic AI roll source for a decision (keeps the engine pure and replayable). */
export const createCpuRandom = (state: FMMatchState, salt: number): (() => number) =>
  createSeededRandom((state.seed ^ Math.imul(state.turn + 1, 0x9e3779b1) ^ Math.imul(state.log.length + 7, 0x85ebca6b) ^ salt) >>> 0);

const rollPercent = (random: () => number): number => Math.floor(random() * 100);

/* ------------------------------------------------------------------ */
/* Board evaluation helpers                                            */
/* ------------------------------------------------------------------ */

const power = (state: FMMatchState, card: CardInstance): number => {
  const stats = getEffectiveStats(state, card);
  return Math.max(stats.attack, stats.defense);
};

const recordInstance = (record: FMCardRecord): CardInstance => createInstance(fmRecordToCardData(record), `cpu-eval-${record.id}`);
const recordPower = (state: FMMatchState, record: FMCardRecord): number => power(state, recordInstance(record));

/** Unused this turn: has not attacked and has not taken a defense/pass action. */
const isUnused = (card: CardInstance): boolean => !card.hasAttacked && !card.hasChangedPositionThisTurn;

const ownMonsters = (state: FMMatchState) =>
  state.opponent.monsterZones.map((card, index) => ({ card, index })).filter((item): item is { card: FMCardInstance; index: number } => Boolean(item.card));

/** Player monsters the CPU may evaluate (face-down ones are hidden unless the profile sees them). */
const visiblePlayerMonsters = (state: FMMatchState, profile: CpuProfile) =>
  state.player.monsterZones
    .map((card, index) => ({ card, index }))
    .filter((item): item is { card: FMCardInstance; index: number } => Boolean(item.card && (profile.seesHidden || !item.card.isFaceDown)));

const bestPower = (state: FMMatchState, cards: { card: CardInstance }[]): number =>
  cards.reduce((best, item) => Math.max(best, power(state, item.card)), -1);

const getWindow = (state: FMMatchState, profile: CpuProfile): CardInstance[] => {
  const hand = state.opponent.hand;
  const extra = Math.max(0, profile.window - hand.length);
  return [...hand, ...state.opponent.deck.slice(0, extra)];
};

const firstEmpty = (zones: (CardInstance | null)[]): number => zones.findIndex((card) => card === null);

/** Monsters go to the first empty zone, otherwise over the weakest own monster. */
const monsterDestination = (state: FMMatchState): number => {
  const empty = firstEmpty(state.opponent.monsterZones);
  if (empty >= 0) return empty;
  const own = ownMonsters(state);
  return own.sort((a, b) => power(state, a.card) - power(state, b.card))[0].index;
};

/* ------------------------------------------------------------------ */
/* Fusion search (Ai_CompleteFusion behaviour)                         */
/* ------------------------------------------------------------------ */

interface FusionCandidate {
  /** Own field zone used as the first material, or null for a hand-only chain. */
  fieldZone: number | null;
  sources: WindowIndex[];
  result: FMCardRecord;
  score: number;
}

/**
 * Searches chains made only of successful table fusions and fitting equips. The
 * depth operand sets limit = operand + 1; a field seed recurses when limit >= 2 and
 * a hand seed only when limit >= 3. Results rank by the higher of ATK/DEF (card
 * table + terrain + equip raises), shorter chains first on ties. At most five hand
 * cards can be executed.
 */
const searchFusions = (
  state: FMMatchState,
  window: CardInstance[],
  depthOperand: number,
  options: { fieldZones?: number[]; allowHandSeeds?: boolean; maxAdditions?: number } = {}
): FusionCandidate[] => {
  const limit = depthOperand + 1;
  const records = window.map((card) => findFMCardFor(card.data));
  const candidates: FusionCandidate[] = [];
  const maxHandCards = 5;

  // `bonus`: equip raise the running card already has (a fusion resets it).
  const extend = (current: FMCardRecord, path: WindowIndex[], fieldZone: number | null, maxLength: number, bonus = 0) => {
    if (path.length >= Math.min(maxLength, maxHandCards)) return;
    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      if (!record || path.includes(index)) continue;
      const nextPath = [...path, index];
      const result = lookupFusion(current.id, record.id);
      if (result) {
        if (isFMRecordMonster(result)) {
          candidates.push({ fieldZone, sources: nextPath, result, score: recordPower(state, result) });
        }
        extend(result, nextPath, fieldZone, maxLength);
        continue;
      }
      if (getFMRecordKind(record) === 'EQUIP' && isFMRecordMonster(current) && canEquip(record.id, current.id)) {
        const raised = bonus + getEquipBonus(record);
        candidates.push({ fieldZone, sources: nextPath, result: current, score: recordPower(state, current) + raised });
        extend(current, nextPath, fieldZone, maxLength, raised);
      }
    }
  };

  const fieldZones = options.fieldZones ?? ownMonsters(state).map((item) => item.index);
  if (limit >= 2) {
    for (const zone of fieldZones) {
      const fieldCard = state.opponent.monsterZones[zone];
      const record = fieldCard ? findFMCardFor(fieldCard.data) : undefined;
      // The field monster's own raises (equips, terrain) are part of its score already.
      if (!fieldCard || !record) continue;
      const raised = Math.max(0, power(state, fieldCard) - recordPower(state, record));
      extend(record, [], zone, options.maxAdditions ?? limit - 1, raised);
    }
  }
  if ((options.allowHandSeeds ?? true) && limit >= 3) {
    records.forEach((record, index) => {
      if (record) extend(record, [index], null, limit);
    });
  }
  return candidates.filter((candidate) => candidate.fieldZone !== null || candidate.sources.length >= 2);
};

const bestCandidate = (candidates: FusionCandidate[]): FusionCandidate | null =>
  [...candidates].sort((a, b) => b.score - a.score || a.sources.length - b.sources.length)[0] ?? null;

const fusionPlan = (state: FMMatchState, candidate: FusionCandidate, reason: string): CpuHandPlan => ({
  kind: 'FUSION',
  sources: candidate.sources,
  fieldZone: candidate.fieldZone,
  zoneIndex: candidate.fieldZone ?? monsterDestination(state),
  reason,
});

/* ------------------------------------------------------------------ */
/* Hand phase                                                          */
/* ------------------------------------------------------------------ */

const windowMonsters = (state: FMMatchState, window: CardInstance[]) =>
  window
    .map((card, index) => ({ card, index, score: isFMMonster(card) ? power(state, card) : -1 }))
    .filter((item) => item.score >= 0);

/** Strategy C: first trap, else equip, else magic, else ritual; otherwise strongest monster. */
const strategyC = (state: FMMatchState, window: CardInstance[], random: () => number): CpuHandPlan | null => {
  const emptyBack = firstEmpty(state.opponent.spellTrapZones);
  for (const kind of ['TRAP', 'EQUIP', 'MAGIC', 'RITUAL'] as const) {
    const index = window.findIndex((card) => {
      const cardKind = getCardKind(card);
      return kind === 'MAGIC' ? cardKind === 'MAGIC' || cardKind === 'FIELD' : cardKind === kind;
    });
    if (index < 0) continue;
    if (emptyBack >= 0) return { kind: 'BACK_ROW', source: index, zoneIndex: emptyBack, reason: `C: ${kind}` };
    // A trap may overwrite a random back-row slot when the row is full.
    if (kind === 'TRAP') return { kind: 'BACK_ROW', source: index, zoneIndex: Math.floor(random() * 5), reason: 'C: armadilha (fileira cheia)' };
    // With the row full, an equip goes straight onto the first monster it fits.
    if (kind === 'EQUIP') {
      const target = findEquipTarget(state.opponent.monsterZones, window[index]);
      if (target >= 0) return { kind: 'FUSION', sources: [index], fieldZone: target, zoneIndex: target, reason: 'C: equipar direto (fileira cheia)' };
    }
  }
  const strongest = windowMonsters(state, window).sort((a, b) => b.score - a.score)[0];
  return strongest ? { kind: 'MONSTER', source: strongest.index, zoneIndex: monsterDestination(state), reason: 'C: monstro mais forte' } : null;
};

/** Strategy A: best single monster or fusion chain; if a field monster alone is best, try its terrain. */
const strategyA = (state: FMMatchState, profile: CpuProfile, window: CardInstance[], random: () => number): CpuHandPlan | null => {
  const singles = windowMonsters(state, window);
  const bestSingle = [...singles].sort((a, b) => b.score - a.score)[0];
  const fusion = bestCandidate(searchFusions(state, window, profile.depthA));
  const fieldBest = ownMonsters(state).sort((a, b) => power(state, b.card) - power(state, a.card))[0];
  const fieldScore = fieldBest ? power(state, fieldBest.card) : -1;
  const playScore = Math.max(bestSingle?.score ?? -1, fusion?.score ?? -1);

  if (fieldBest && fieldScore >= playScore) {
    const terrainIndex = window.findIndex((card) =>
      TERRAINS.some((terrain) => normalizeFMName(terrain) === normalizeFMName(card.data.name))
      && card.data.name !== state.terrain
      && getTerrainBonus(fieldBest.card, card.data.name) > 0);
    if (terrainIndex >= 0) return { kind: 'ACTIVATE_NOW', source: terrainIndex, reason: 'A: terreno para o monstro do campo' };
    return strategyC(state, window, random);
  }
  if (fusion && (!bestSingle || fusion.score > bestSingle.score)) return fusionPlan(state, fusion, 'A: melhor fusão');
  if (bestSingle) return { kind: 'MONSTER', source: bestSingle.index, zoneIndex: monsterDestination(state), reason: 'A: melhor monstro' };
  return strategyC(state, window, random);
};

/** Strategy B: improve the weakest own field monster with a fusion; fall back to A. */
const strategyB = (state: FMMatchState, profile: CpuProfile, window: CardInstance[], random: () => number): CpuHandPlan | null => {
  const weakestFirst = ownMonsters(state).sort((a, b) => power(state, a.card) - power(state, b.card));
  for (const monster of weakestFirst) {
    const candidates = searchFusions(state, window, profile.depthB, {
      fieldZones: [monster.index],
      allowHandSeeds: false,
      maxAdditions: Math.max(1, profile.depthB),
    }).filter((candidate) => candidate.score > power(state, monster.card));
    const best = bestCandidate(candidates);
    if (best) return fusionPlan(state, best, 'B: melhorar o monstro mais fraco');
  }
  return strategyA(state, profile, window, random);
};

const findInWindow = (window: CardInstance[], name: string): number =>
  window.findIndex((card) => card.data.name.toLowerCase() === name);

/** The player's strongest visible monster, or null. */
const playerBestMonster = (state: FMMatchState, profile: CpuProfile): FMCardInstance | null =>
  [...visiblePlayerMonsters(state, profile)].sort((a, b) => power(state, b.card) - power(state, a.card))[0]?.card ?? null;

/**
 * Behind path, removal step: type removal that hits the player's best monster, Crush
 * Card on a base ATK of 1500 or more, Raigeki, a set trap (strongest first), then
 * Dark Hole when the player has more monsters.
 */
const planBehindRemoval = (state: FMMatchState, profile: CpuProfile, window: CardInstance[], random: () => number): CpuHandPlan | null => {
  const best = playerBestMonster(state, profile);
  if (best) {
    const type = (best.data.race ?? '').toLowerCase();
    for (const [magic, removedType] of Object.entries(TYPE_REMOVAL_TARGETS)) {
      const index = findInWindow(window, magic);
      if (index >= 0 && removedType === type) return { kind: 'ACTIVATE_NOW', source: index, reason: `Atrás: ${window[index].data.name}` };
    }
    const crush = findInWindow(window, 'crush card');
    if (crush >= 0 && best.data.attack >= 1500) return { kind: 'ACTIVATE_NOW', source: crush, reason: 'Atrás: Crush Card' };
  }
  const playerCount = state.player.monsterZones.filter(Boolean).length;
  const raigeki = findInWindow(window, 'raigeki');
  if (raigeki >= 0 && playerCount > 0) return { kind: 'ACTIVATE_NOW', source: raigeki, reason: 'Atrás: Raigeki' };
  for (const trap of BEHIND_TRAP_ORDER) {
    const index = findInWindow(window, trap);
    if (index < 0) continue;
    const empty = firstEmpty(state.opponent.spellTrapZones);
    return { kind: 'BACK_ROW', source: index, zoneIndex: empty >= 0 ? empty : Math.floor(random() * 5), reason: `Atrás: armadilha ${window[index].data.name}` };
  }
  const darkHole = findInWindow(window, 'dark hole');
  if (darkHole >= 0 && ownMonsters(state).length < playerCount) return { kind: 'ACTIVATE_NOW', source: darkHole, reason: 'Atrás: Dark Hole' };
  return null;
};

export const planCpuHandPlay = (state: FMMatchState): CpuHandPlan | null => {
  if (state.isGameOver || state.activeSide !== 'OPPONENT' || state.opponent.hasPlayedThisTurn) return null;
  const profile = getCpuProfile(state.opponentId);
  const random = createCpuRandom(state, 0x4a11);
  const window = getWindow(state, profile);
  if (window.length === 0) return null;

  // 1. Lethal burn when the player's back row is empty.
  if (state.player.spellTrapZones.every((card) => card === null)) {
    for (const burn of LETHAL_BURN_ORDER) {
      const index = window.findIndex((card) => card.data.name.toLowerCase() === burn);
      const effect = getImmediateMagicEffect(burn);
      if (index >= 0 && effect && effect.value >= state.player.lifePoints) {
        return { kind: 'ACTIVATE_NOW', source: index, reason: 'Dano letal' };
      }
    }
  }

  // 2. Board comparison by the higher of ATK/DEF.
  const own = ownMonsters(state);
  const visible = visiblePlayerMonsters(state, profile);
  const ownBest = bestPower(state, own);
  const playerBest = bestPower(state, visible);
  const ahead = (own.length === 0 && visible.length === 0) || (own.length > 0 && ownBest > playerBest);

  if (ahead) {
    if (state.opponent.lifePoints < profile.lpThreshold) return strategyB(state, profile, window, random);
    const ownWeakest = own.reduce((weakest, item) => Math.min(weakest, power(state, item.card)), Number.POSITIVE_INFINITY);
    const strong = visible.length === 0 || ownWeakest >= playerBest;
    const [a, b] = strong ? profile.strongBoard : profile.weakMember;
    const roll = rollPercent(random);
    if (roll < a) return strategyA(state, profile, window, random);
    if (roll < a + b) return strategyB(state, profile, window, random);
    return strategyC(state, window, random);
  }

  // 3. Behind: a monster that meets the player's best, else fusion (33+ deck cards), else removal, else A.
  const answer = windowMonsters(state, window).filter((item) => item.score >= playerBest).sort((a, b) => b.score - a.score)[0];
  if (answer) return { kind: 'MONSTER', source: answer.index, zoneIndex: monsterDestination(state), reason: 'Atrás: monstro que alcança o melhor rival' };
  if (state.opponent.deck.length >= 33) {
    const fusion = bestCandidate(searchFusions(state, window, profile.depthA));
    if (fusion) return fusionPlan(state, fusion, 'Atrás: fusão');
  }
  const removal = planBehindRemoval(state, profile, window, random);
  if (removal) return removal;
  return strategyA(state, profile, window, random);
};

/* ------------------------------------------------------------------ */
/* Field phase                                                         */
/* ------------------------------------------------------------------ */

const BURN_HEAL = new Set([
  'sparks', 'hinotama', 'final flame', 'ookazi', 'tremendous fire',
  'mooyan curry', 'red medicine', "goblin's secret remedy", 'soul of the pure', 'dian keto the cure master',
]);

const shouldActivate = (state: FMMatchState, profile: CpuProfile, card: CardInstance, random: () => number): boolean => {
  const name = card.data.name.toLowerCase();
  const own = ownMonsters(state);
  const visible = visiblePlayerMonsters(state, profile);
  const threat = visible.length > 0 && bestPower(state, visible) >= bestPower(state, own);

  if (BURN_HEAL.has(name)) {
    if (state.opponent.lifePoints >= state.player.lifePoints) return false;
    if (state.opponent.lifePoints > profile.lpThreshold || state.player.spellTrapZones.every((item) => item === null)) return true;
    return rollPercent(random) >= profile.holdPercent;
  }
  const playerCount = state.player.monsterZones.filter(Boolean).length;
  if (name === 'dark hole') return threat && playerCount > own.length;
  if (name === 'raigeki') return threat && playerCount >= own.length;
  if (name === "harpie's feather duster") {
    return state.player.spellTrapZones.some(Boolean) && rollPercent(random) >= profile.holdPercent;
  }
  const best = playerBestMonster(state, profile);
  const removedType = TYPE_REMOVAL_TARGETS[name];
  if (removedType) return threat && Boolean(best) && (best!.data.race ?? '').toLowerCase() === removedType;
  if (name === 'crush card') return threat && Boolean(best) && best!.data.attack >= 1500;
  const terrain = TERRAINS.find((item) => item.toLowerCase() === name);
  if (terrain) {
    if (!threat || own.length === 0 || state.terrain === terrain) return false;
    const ownBest = [...own].sort((a, b) => power(state, b.card) - power(state, a.card))[0].card;
    const playerBest = [...visible].sort((a, b) => power(state, b.card) - power(state, a.card))[0].card;
    if ((ownBest.data.race ?? '') === (playerBest.data.race ?? '')) return false;
    return getTerrainBonus(ownBest, terrain) > 0 && getTerrainBonus(playerBest, terrain) <= 0;
  }
  return false;
};

const battleDifference = (state: FMMatchState, attacker: FMCardInstance, target: FMCardInstance): number => {
  const attack = getEffectiveStats(state, attacker).attack + getGuardianStarBonus(attacker.guardianStar, target.guardianStar);
  const targetStats = getEffectiveStats(state, target);
  const defend = (target.position === 'ATTACK' ? targetStats.attack : targetStats.defense) + getGuardianStarBonus(target.guardianStar, attacker.guardianStar);
  return attack - defend;
};

/** Minimum ATK for a blind attack on a face-down monster (not in the original game). */
export const CPU_BLIND_ATTACK_MIN_POWER = 1000;

/** Attack selection (field program 0AD0). Returns null when no attack should be made. */
export const planCpuAttack = (state: FMMatchState, random: () => number = createCpuRandom(state, 0xa77c)): { attackerZone: number; targetZone: number | null } | null => {
  const profile = getCpuProfile(state.opponentId);
  // Any unused monster may attack; attacking from Defense switches it to Attack Position.
  const attackers = ownMonsters(state).filter((item) => isUnused(item.card));
  if (attackers.length === 0) return null;
  const attack = (item: { card: CardInstance }) => getEffectiveStats(state, item.card).attack;
  const strongest = [...attackers].sort((a, b) => attack(b) - attack(a))[0];
  const weakestFirst = [...attackers].sort((a, b) => attack(a) - attack(b));
  const allPlayer = state.player.monsterZones.map((card, index) => ({ card, index })).filter((item): item is { card: FMCardInstance; index: number } => Boolean(item.card));
  const visible = visiblePlayerMonsters(state, profile);

  // 1. Single lethal attack (strongest ATK against the weakest Attack Position ATK, no star matchup).
  if (allPlayer.length === 0) {
    if (attack(strongest) >= state.player.lifePoints) return { attackerZone: strongest.index, targetZone: null };
  } else {
    const weakestTarget = visible.filter((item) => item.card.position === 'ATTACK').sort((a, b) => attack(a) - attack(b))[0];
    if (weakestTarget && attack(strongest) - attack(weakestTarget) >= state.player.lifePoints && attack(strongest) > attack(weakestTarget)) {
      return { attackerZone: strongest.index, targetZone: weakestTarget.index };
    }
  }

  // 2-3. Strongest targets first (Attack Position, then Defense); weakest own attacker that strictly wins.
  for (const position of ['ATTACK', 'DEFENSE'] as const) {
    const targets = visible
      .filter((item) => item.card.position === position)
      .sort((a, b) => {
        const stat = (item: { card: CardInstance }) => position === 'ATTACK' ? attack(item) : getEffectiveStats(state, item.card).defense;
        return stat(b) - stat(a);
      });
    for (const target of targets) {
      const killer = weakestFirst.find((attacker) => battleDifference(state, attacker.card, target.card) > 0);
      if (killer) return { attackerZone: killer.index, targetZone: target.index };
    }
  }

  // 4. Blind attack on a hidden monster with the strongest attacker.
  // Deliberate deviation: the retail AI also blind-attacks with a 0 ATK monster;
  // here the attacker needs at least CPU_BLIND_ATTACK_MIN_POWER.
  const hidden = allPlayer.filter((item) => item.card.isFaceDown && !profile.seesHidden);
  if (hidden.length > 0 && attack(strongest) >= CPU_BLIND_ATTACK_MIN_POWER && rollPercent(random) < profile.blindPercent) {
    return { attackerZone: strongest.index, targetZone: hidden[0].index };
  }

  // 5. Empty field: direct attack with the strongest attacker.
  if (allPlayer.length === 0) return { attackerZone: strongest.index, targetZone: null };
  return null;
};

export const planCpuFieldAction = (state: FMMatchState): CpuFieldAction | null => {
  if (state.isGameOver || state.activeSide !== 'OPPONENT') return null;
  const profile = getCpuProfile(state.opponentId);
  const random = createCpuRandom(state, 0xf1e1);

  // 1. Back-row activations.
  for (let zoneIndex = 0; zoneIndex < 5; zoneIndex++) {
    const card = state.opponent.spellTrapZones[zoneIndex];
    if (!card) continue;
    const kind = getCardKind(card);
    // A set equip goes onto the first own monster it fits.
    if (kind === 'EQUIP') {
      const targetZone = findEquipTarget(state.opponent.monsterZones, card);
      if (targetZone >= 0) return { kind: 'ACTIVATE', zoneIndex, targetZone };
      continue;
    }
    if (!['MAGIC', 'FIELD'].includes(kind)) continue;
    if (shouldActivate(state, profile, card, random)) return { kind: 'ACTIVATE', zoneIndex };
  }

  // 2. Wall monsters go to Defense before attacks.
  const wall = ownMonsters(state).find((item) => isUnused(item.card) && item.card.position === 'ATTACK' && WALLS.has(normalizeFMName(item.card.data.name)));
  if (wall) return { kind: 'DEFENSE', zoneIndex: wall.index };

  // 3. Attacks.
  const attack = planCpuAttack(state, random);
  if (attack) return { kind: 'ATTACK', ...attack };

  // 4. Leftover unused monsters go to Defense, except the keep-position list.
  const leftover = ownMonsters(state).find((item) => isUnused(item.card));
  if (leftover) {
    if (KEEP_POSITION.has(normalizeFMName(leftover.card.data.name)) || leftover.card.position === 'DEFENSE') {
      return { kind: 'PASS', zoneIndex: leftover.index };
    }
    return { kind: 'DEFENSE', zoneIndex: leftover.index };
  }
  return null;
};

/**
 * Face-down placement (project rule: the research note does not define this policy).
 * A newly placed monster goes face-up in Attack only when it could attack this turn:
 * the player's field is empty or it strictly beats a visible player monster (first
 * Guardian Star included). The eight boss monsters always go face-up. Otherwise it is
 * set face-down in Defense, hiding its stats until it attacks or is attacked.
 */
export const shouldCpuSetFaceDown = (state: FMMatchState, card: CardInstance): boolean => {
  if (KEEP_POSITION.has(normalizeFMName(card.data.name))) return false;
  const players = state.player.monsterZones.filter((item): item is FMCardInstance => Boolean(item));
  if (players.length === 0) return false;
  const profile = getCpuProfile(state.opponentId);
  const placed: FMCardInstance = { ...card, position: 'ATTACK', guardianStar: getCpuGuardianStar(card) };
  return !players
    .filter((target) => profile.seesHidden || !target.isFaceDown)
    .some((target) => battleDifference(state, placed, target) > 0);
};

/** Guardian Star used by the CPU: always the first printed star. */
export const getCpuGuardianStar = (card: CardInstance) => getGuardianStarOptions(card)[0];
