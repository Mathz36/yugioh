/**
 * Forbidden Memories fusion chain resolver (without Guardian Stars).
 * Resolves 2+ card sequences left-to-right against the 25,146-pair fusion table.
 */

import type { CardData } from '../../shared/types/card.types.js';
import {
  findFMFusionResult,
  getFMCardKind,
  resolveFMCard,
  toCardDataFromFM,
  type FMCardRecord,
} from './fm-database.js';

export interface FusionChainOutcome {
  succeeded: boolean;
  resultCard?: CardData;
  resultRecord?: FMCardRecord;
  stepsCount: number;
}

/**
 * Resolves a sequence of 2 or more CardData materials from left to right.
 * Returns succeeded=true when at least one valid fusion step occurred and the final result is a monster.
 */
export function resolveFusionChain(cards: readonly CardData[]): FusionChainOutcome {
  if (cards.length < 2) {
    return { succeeded: false, stepsCount: 0 };
  }

  let current = resolveFMCard(cards[0]);
  if (!current) {
    return { succeeded: false, stepsCount: 0 };
  }

  let stepsCount = 0;

  for (let i = 1; i < cards.length; i++) {
    const next = resolveFMCard(cards[i]);
    if (!next) {
      return { succeeded: false, stepsCount };
    }

    const fused = findFMFusionResult(current.id, next.id);
    if (!fused) {
      return { succeeded: false, stepsCount };
    }

    current = fused;
    stepsCount += 1;
  }

  const finalKind = getFMCardKind(current);
  if (stepsCount === 0 || (finalKind !== 'MONSTER' && finalKind !== 'RITUAL')) {
    return { succeeded: false, stepsCount };
  }

  return {
    succeeded: true,
    resultCard: toCardDataFromFM(current),
    resultRecord: current,
    stepsCount,
  };
}
