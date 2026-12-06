/**
 * Pure Forbidden Memories card-combination resolver (fusion, equip, failure).
 *
 * For each pair, in order (community decompilation notes, the-game.md §5.4):
 * 1. Fusion: the pair is in the fusion table (sg4e/YGOFM-gamedata, commutative).
 * 2. Equip: one card is an equip that fits the monster (the game's equip table):
 *    the monster stays and gains +500 ATK/DEF (Megamorph +1000); the equip is used up.
 * 3. Failure: when only one card is a monster, the monster stays and the other
 *    card is discarded; when both are monsters (or neither), the first card is
 *    discarded and the second continues.
 * Materials are combined left to right: the running card meets the next one.
 */
import { canEquip, findFMCardByName, getEquipBonus, getFMRecordKind, isFMRecordMonster, lookupFusion, type FMCardRecord } from './fm-database.js';

export interface FusionMaterial {
  data: { name: string };
}

/** The running card of a sequence: an original material or an intermediate result. */
export type FusionCurrent =
  | { source: 'MATERIAL'; materialIndex: number; card: FMCardRecord }
  | { source: 'RESULT'; card: FMCardRecord };

export type FusionStep =
  | { kind: 'FUSED'; first: FusionCurrent; secondIndex: number; result: FMCardRecord }
  /** target: the monster that stays; equipIndex: material index of the equip card used up. */
  | { kind: 'EQUIPPED'; target: FusionCurrent; equipIndex: number; secondIndex: number; bonus: number }
  | { kind: 'FAILED'; discarded: FusionCurrent; kept: FusionCurrent; secondIndex: number };

export type FusionFailureReason = 'NOT_ENOUGH_MATERIALS' | 'UNKNOWN_CARD';

export interface FusionSuccess {
  ok: true;
  /** Card left at the end of the sequence (to be placed on the field). */
  final: FusionCurrent;
  /** True when at least one pair fused. */
  fused: boolean;
  /** Indices of original materials used up by a successful fusion. */
  fusedMaterialIndices: number[];
  /** Indices of original materials sent to the graveyard by a failed pair. */
  discardedMaterialIndices: number[];
  /** Intermediate fusion results sent to the graveyard by a later failed pair. */
  discardedResults: FMCardRecord[];
  /** Indices of equip cards used up on a monster. */
  equipMaterialIndices: number[];
  /** ATK/DEF raise the final card gained from equips during this sequence. */
  equipBonus: number;
  steps: FusionStep[];
}

export interface FusionFailure {
  ok: false;
  reason: FusionFailureReason;
  message: string;
  materialIndex?: number;
}

export type FusionResolution = FusionSuccess | FusionFailure;

export const resolveFusion = (materials: readonly FusionMaterial[]): FusionResolution => {
  if (materials.length < 2) {
    return { ok: false, reason: 'NOT_ENOUGH_MATERIALS', message: 'Uma fusão precisa de pelo menos duas cartas.' };
  }

  const records: FMCardRecord[] = [];
  for (let index = 0; index < materials.length; index++) {
    const record = findFMCardByName(materials[index].data.name);
    if (!record) {
      return {
        ok: false,
        reason: 'UNKNOWN_CARD',
        message: `${materials[index].data.name} não existe na base de Forbidden Memories; a fusão não pode ser resolvida.`,
        materialIndex: index,
      };
    }
    records.push(record);
  }

  let current: FusionCurrent = { source: 'MATERIAL', materialIndex: 0, card: records[0] };
  let currentBonus = 0;
  const steps: FusionStep[] = [];
  const fusedMaterialIndices: number[] = [];
  const discardedMaterialIndices: number[] = [];
  const discardedResults: FMCardRecord[] = [];
  const equipMaterialIndices: number[] = [];
  const discard = (item: FusionCurrent) => {
    if (item.source === 'MATERIAL') discardedMaterialIndices.push(item.materialIndex);
    else discardedResults.push(item.card);
  };

  for (let index = 1; index < records.length; index++) {
    const next = records[index];
    const nextItem: FusionCurrent = { source: 'MATERIAL', materialIndex: index, card: next };

    // 1. Fusion.
    const result = lookupFusion(current.card.id, next.id);
    if (result) {
      steps.push({ kind: 'FUSED', first: current, secondIndex: index, result });
      if (current.source === 'MATERIAL') fusedMaterialIndices.push(current.materialIndex);
      fusedMaterialIndices.push(index);
      current = { source: 'RESULT', card: result };
      currentBonus = 0;
      continue;
    }

    // 2. Equip (either order).
    const currentIsEquip = getFMRecordKind(current.card) === 'EQUIP';
    const nextIsEquip = getFMRecordKind(next) === 'EQUIP';
    if (nextIsEquip && isFMRecordMonster(current.card) && canEquip(next.id, current.card.id)) {
      const bonus = getEquipBonus(next);
      steps.push({ kind: 'EQUIPPED', target: current, equipIndex: index, secondIndex: index, bonus });
      equipMaterialIndices.push(index);
      currentBonus += bonus;
      continue;
    }
    if (currentIsEquip && current.source === 'MATERIAL' && isFMRecordMonster(next) && canEquip(current.card.id, next.id)) {
      const bonus = getEquipBonus(current.card);
      steps.push({ kind: 'EQUIPPED', target: nextItem, equipIndex: current.materialIndex, secondIndex: index, bonus });
      equipMaterialIndices.push(current.materialIndex);
      current = nextItem;
      currentBonus = bonus;
      continue;
    }

    // 3. Failure: a lone monster survives; otherwise the first card is discarded.
    if (isFMRecordMonster(current.card) && !isFMRecordMonster(next)) {
      steps.push({ kind: 'FAILED', discarded: nextItem, kept: current, secondIndex: index });
      discard(nextItem);
      continue;
    }
    steps.push({ kind: 'FAILED', discarded: current, kept: nextItem, secondIndex: index });
    discard(current);
    current = nextItem;
    currentBonus = 0;
  }

  return {
    ok: true,
    final: current,
    fused: steps.some((step) => step.kind === 'FUSED'),
    fusedMaterialIndices,
    discardedMaterialIndices,
    discardedResults,
    equipMaterialIndices,
    equipBonus: currentBonus,
    steps,
  };
};
