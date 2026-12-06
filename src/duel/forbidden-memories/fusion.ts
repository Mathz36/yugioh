/**
 * Pure Forbidden Memories fusion-sequence resolver.
 *
 * Proven rules implemented here:
 * - A pair fuses only if it is in the original fusion table (sg4e/YGOFM-gamedata).
 *   The lookup is commutative (sg4e FMDB.fuseImpl checks both orders).
 * - Materials are combined left to right: the running card fuses with the next one.
 * - When a pair cannot fuse, the first card goes to the graveyard and the second
 *   continues (sg4e FMDB.fuse "returns the second card ... mirrors the in-game
 *   mechanic"; FM Castell Mods /pt/guia/fusoes/: "a segunda carta fica no campo e
 *   a primeira vai para o cemitério").
 *
 * Not implemented (no source confirmed in this task; returned as UNSUPPORTED_NON_MONSTER):
 * a failed pair that involves a non-monster card (equip / magic / trap / ritual
 * behaviour). Non-monster pairs that are listed in the fusion table do resolve.
 */
import { findFMCardByName, isFMRecordMonster, lookupFusion, type FMCardRecord } from './fm-database.js';

export interface FusionMaterial {
  data: { name: string };
}

/** The running card of a sequence: an original material or an intermediate result. */
export type FusionCurrent =
  | { source: 'MATERIAL'; materialIndex: number; card: FMCardRecord }
  | { source: 'RESULT'; card: FMCardRecord };

export type FusionStep =
  | { kind: 'FUSED'; first: FusionCurrent; secondIndex: number; result: FMCardRecord }
  | { kind: 'FAILED'; discarded: FusionCurrent; secondIndex: number };

export type FusionFailureReason = 'NOT_ENOUGH_MATERIALS' | 'UNKNOWN_CARD' | 'UNSUPPORTED_NON_MONSTER';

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
  const steps: FusionStep[] = [];
  const fusedMaterialIndices: number[] = [];
  const discardedMaterialIndices: number[] = [];
  const discardedResults: FMCardRecord[] = [];

  for (let index = 1; index < records.length; index++) {
    const next = records[index];
    const result = lookupFusion(current.card.id, next.id);
    if (result) {
      steps.push({ kind: 'FUSED', first: current, secondIndex: index, result });
      if (current.source === 'MATERIAL') fusedMaterialIndices.push(current.materialIndex);
      fusedMaterialIndices.push(index);
      current = { source: 'RESULT', card: result };
      continue;
    }

    if (!isFMRecordMonster(current.card) || !isFMRecordMonster(next)) {
      return {
        ok: false,
        reason: 'UNSUPPORTED_NON_MONSTER',
        message: `${current.card.name} + ${next.name} não está na tabela de fusões e envolve carta não-monstro; esse comportamento ainda não foi implementado.`,
        materialIndex: index,
      };
    }

    steps.push({ kind: 'FAILED', discarded: current, secondIndex: index });
    if (current.source === 'MATERIAL') discardedMaterialIndices.push(current.materialIndex);
    else discardedResults.push(current.card);
    current = { source: 'MATERIAL', materialIndex: index, card: next };
  }

  return {
    ok: true,
    final: current,
    fused: steps.some((step) => step.kind === 'FUSED'),
    fusedMaterialIndices,
    discardedMaterialIndices,
    discardedResults,
    steps,
  };
};
