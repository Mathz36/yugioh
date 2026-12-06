/**
 * Forbidden Memories-style starter deck: 40 cards dealt from seven weighted
 * pools, as a new game does (facts from the community decompilation notes):
 *
 *   16 monsters with ATK+DEF 450-1050, 16 with 1100-1550, 4 with 1600-2050,
 *   1 with 2100-2450, then Dark Hole or Raigeki (50/50), one terrain card and
 *   one equip; never a fourth copy of a card.
 *
 * Approximation: the exact per-card weight tables live in the game's data and
 * are not published. Band membership here is "monsters the password shop
 * sells" (319 cards, the original has 309) with equal weights inside a band,
 * and the equip pool is the 31 equips the shop sells. The terrain weights and
 * the four heavier equips are the original's.
 */
import { createSeededRandom } from './deck-generator.js';
import { getAllFMCardRecords, getFMRecordKind, type FMCardRecord } from './fm-database.js';

interface StarterPool {
  draws: number;
  cards: { record: FMCardRecord; weight: number }[];
}

const MONSTER_BANDS: readonly [number, number, number][] = [
  [450, 1050, 16],
  [1100, 1550, 16],
  [1600, 2050, 4],
  [2100, 2450, 1],
];

const TERRAIN_WEIGHTS: Readonly<Record<string, number>> = {
  Forest: 344, Wasteland: 344, Mountain: 344, Sogen: 344, Umi: 336, Yami: 336,
};

const HEAVY_EQUIPS = new Set(['Dragon Treasure', 'Magical Labyrinth', 'Salamandra', 'Winged Trumpeter']);

export const FM_STARTER_DECK_SIZE = 40;

const buildPools = (): StarterPool[] => {
  // The original generator only scans card ids 1-720.
  const records = getAllFMCardRecords().filter((card) => card.id <= 720);
  const sold = records.filter((card) => card.starchipCost !== null);
  const pools: StarterPool[] = MONSTER_BANDS.map(([low, high, draws]) => ({
    draws,
    cards: sold
      .filter((card) => getFMRecordKind(card) === 'MONSTER' && card.attack + card.defense >= low && card.attack + card.defense <= high)
      .map((record) => ({ record, weight: 1 })),
  }));
  pools.push({
    draws: 1,
    cards: records.filter((card) => card.name === 'Dark Hole' || card.name === 'Raigeki').map((record) => ({ record, weight: 1024 })),
  });
  pools.push({
    draws: 1,
    cards: records.filter((card) => card.name in TERRAIN_WEIGHTS).map((record) => ({ record, weight: TERRAIN_WEIGHTS[record.name] })),
  });
  pools.push({
    draws: 1,
    cards: sold
      .filter((card) => getFMRecordKind(card) === 'EQUIP')
      .map((record) => ({ record, weight: HEAVY_EQUIPS.has(record.name) ? 80 : 72 })),
  });
  return pools;
};

let cachedPools: StarterPool[] | null = null;
export const getStarterDeckPools = (): StarterPool[] => (cachedPools ??= buildPools());

/** Deals a 40-card starter deck; the same seed always gives the same deck. */
export const generateFMStarterDeck = (seed: number): FMCardRecord[] => {
  const random = createSeededRandom(seed);
  const copies = new Map<number, number>();
  const deck: FMCardRecord[] = [];
  for (const pool of getStarterDeckPools()) {
    const total = pool.cards.reduce((sum, item) => sum + item.weight, 0);
    let dealt = 0;
    // A draw that would add a fourth copy is retried, as in the original.
    for (let attempt = 0; dealt < pool.draws && attempt < pool.draws * 50; attempt++) {
      let threshold = random() * total;
      const picked = pool.cards.find((item) => (threshold -= item.weight) < 0) ?? pool.cards[pool.cards.length - 1];
      const count = copies.get(picked.record.id) ?? 0;
      if (count >= 3) continue;
      copies.set(picked.record.id, count + 1);
      deck.push(picked.record);
      dealt += 1;
    }
  }
  return deck;
};
