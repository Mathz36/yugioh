import type { CardData } from '../../shared/types/card.types.js';
import { createSeededRandom } from './deck-generator.js';
import {
  getAllFMCards,
  getFMCardKind,
  toCardDataFromFM,
  type FMCardRecord,
} from './fm-database.js';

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
  Forest: 344,
  Wasteland: 344,
  Mountain: 344,
  Sogen: 344,
  Umi: 336,
  Yami: 336,
};

const HEAVY_EQUIPS = new Set([
  'Dragon Treasure',
  'Magical Labyrinth',
  'Salamandra',
  'Winged Trumpeter',
]);

export const FM_STARTER_DECK_SIZE = 40;

const buildPools = (): StarterPool[] => {
  const records = getAllFMCards().filter((card) => card.id <= 720);
  const sold = records.filter((card) => card.starchipCost !== null);
  const pools: StarterPool[] = MONSTER_BANDS.map(([low, high, draws]) => ({
    draws,
    cards: sold
      .filter(
        (card) =>
          getFMCardKind(card) === 'MONSTER' &&
          card.attack + card.defense >= low &&
          card.attack + card.defense <= high
      )
      .map((record) => ({ record, weight: 1 })),
  }));
  pools.push({
    draws: 1,
    cards: records
      .filter((card) => card.name === 'Dark Hole' || card.name === 'Raigeki')
      .map((record) => ({ record, weight: 1024 })),
  });
  pools.push({
    draws: 1,
    cards: records
      .filter((card) => card.name in TERRAIN_WEIGHTS)
      .map((record) => ({ record, weight: TERRAIN_WEIGHTS[record.name] })),
  });
  pools.push({
    draws: 1,
    cards: sold
      .filter((card) => getFMCardKind(card) === 'EQUIP')
      .map((record) => ({ record, weight: HEAVY_EQUIPS.has(record.name) ? 80 : 72 })),
  });
  return pools;
};

let cachedPools: StarterPool[] | null = null;
export const getStarterDeckPools = (): StarterPool[] => (cachedPools ??= buildPools());

export const generateFMStarterDeck = (seed: number): FMCardRecord[] => {
  const random = createSeededRandom(seed);
  const copies = new Map<number, number>();
  const deck: FMCardRecord[] = [];
  for (const pool of getStarterDeckPools()) {
    const total = pool.cards.reduce((sum, item) => sum + item.weight, 0);
    let dealt = 0;
    for (let attempt = 0; dealt < pool.draws && attempt < pool.draws * 50; attempt++) {
      let threshold = random() * total;
      const picked =
        pool.cards.find((item) => (threshold -= item.weight) < 0) ??
        pool.cards[pool.cards.length - 1];
      const count = copies.get(picked.record.id) ?? 0;
      if (count >= 3) continue;
      copies.set(picked.record.id, count + 1);
      deck.push(picked.record);
      dealt += 1;
    }
  }
  return deck;
};

export const generateFMStarterCardDataDeck = (seed: number): CardData[] =>
  generateFMStarterDeck(seed).map((record) => toCardDataFromFM(record));
