/**
 * Card won after a Forbidden Memories victory: one card drawn from the beaten
 * duelist's drop pool for the rank band, with the original weights (out of
 * 2048), from sg4e/YGOFM-gamedata (MIT, `droppool` table):
 *
 *   S/A-POW -> SAPow,  B/C/D (POW or TEC) -> BCD,  S/A-TEC -> SATec.
 */
import dropsData from './data/fm-drops.json';
import type { FMDuelistId } from './duelist-decks.js';
import { getFMCardById, type FMCardRecord } from './fm-database.js';
import type { FMRankLetter, FMRankStyle } from './rank.js';

export type FMDropPoolType = 'SAPow' | 'BCD' | 'SATec';

/** Duelist numbers on the disc (duelistinfo) of the Free Duel opponents. */
export const FM_DUELIST_NUMBERS: Readonly<Record<FMDuelistId, number>> = {
  simon: 1, teana: 2, jono: 3, seto: 7, heishin: 8, rex: 9, weevil: 10, mai: 11,
  keith: 12, shadi: 13, bakura: 14, pegasus: 15, isis: 16, kaiba: 17, magesoldier: 18, oceanmage: 21,
};

const DROPS = dropsData as unknown as Record<string, Partial<Record<FMDropPoolType, [number, number][]>>>;

export const getDropPoolType = (rank: { letter: FMRankLetter; style: FMRankStyle }): FMDropPoolType => {
  if (rank.letter !== 'S' && rank.letter !== 'A') return 'BCD';
  return rank.style === 'POW' ? 'SAPow' : 'SATec';
};

/** The pool as [card, weight] pairs (weights add up to 2048). */
export const getDropPool = (duelistId: FMDuelistId, type: FMDropPoolType): { card: FMCardRecord; weight: number }[] =>
  (DROPS[String(FM_DUELIST_NUMBERS[duelistId])]?.[type] ?? []).flatMap(([id, weight]) => {
    const card = getFMCardById(id);
    return card ? [{ card, weight }] : [];
  });

/** Draws the won card; `random` returns [0, 1). Null when the pool is unknown. */
export const rollFMDrop = (
  duelistId: FMDuelistId,
  rank: { letter: FMRankLetter; style: FMRankStyle },
  random: () => number = Math.random
): FMCardRecord | null => {
  const pool = getDropPool(duelistId, getDropPoolType(rank));
  const total = pool.reduce((sum, item) => sum + item.weight, 0);
  if (total <= 0) return null;
  let threshold = random() * total;
  return (pool.find((item) => (threshold -= item.weight) < 0) ?? pool[pool.length - 1]).card;
};
