import type { CardData } from '@duel/duel-types';
import { createKaibaDeck, createYugiDeck } from '@duel/starter-decks';
import { findFMCardFor, getFMCardById, type FMCardRecord } from '@duel/forbidden-memories/fm-database';
import type { FMRankLetter, FMRankResult, FMRankStyle } from '@duel/forbidden-memories/rank';
import { addToChest, FM_STARCHIP_MAX, purchaseCard, type FMChest, type FMPurchaseResult } from '@duel/forbidden-memories/shop';
import { generateFMStarterDeck } from '@duel/forbidden-memories/starter-deck';

/** Per-opponent Free Duel record. */
export interface FMDuelistRecord {
  wins: number;
  losses: number;
  /** Best rank letter so far (S-POW and S-TEC both count as S). */
  bestRank: { letter: FMRankLetter; style: FMRankStyle; points: number } | null;
}

/** Star Chips, chest and Free Duel records for one nickname (browser storage). */
export interface FMProgress {
  /** Spendable balance. */
  starchips: number;
  /** Everything ever won (ranking; spending does not lower it). */
  earnedStarchips: number;
  duels: Record<string, FMDuelistRecord>;
  /** Cards owned, by FM card id. Only these can go into a custom deck. */
  chest: FMChest;
  /** FM card ids of this player's random starter deck (dealt once). */
  starterDeck: number[];
}

const storageKey = (nickname?: string): string => {
  const clean = nickname && nickname.trim() ? nickname.trim().toLowerCase() : 'guest';
  return `ygo_fm_progress_${clean}`;
};

const RANK_ORDER: Record<FMRankLetter, number> = { S: 5, A: 4, B: 3, C: 2, D: 1 };

const toFMRecords = (cards: CardData[]): FMCardRecord[] =>
  cards.flatMap((card) => {
    const record = findFMCardFor(card);
    return record ? [record] : [];
  });

/** A new player's chest: the random starter deck plus the FM cards of the Yugi and Kaiba decks. */
const createInitialCollection = (seed: number): Pick<FMProgress, 'chest' | 'starterDeck'> => {
  const starter = generateFMStarterDeck(seed);
  const chest = addToChest({}, [...starter, ...toFMRecords(createYugiDeck()), ...toFMRecords(createKaibaDeck())]);
  return { chest, starterDeck: starter.map((card) => card.id) };
};

const newSeed = (): number => Math.floor(Math.random() * 0x7fffffff) || 1;

const saveFMProgress = (nickname: string | undefined, progress: FMProgress): void => {
  try {
    globalThis.localStorage?.setItem(storageKey(nickname), JSON.stringify(progress));
  } catch {
    // Storage full or blocked: the session keeps working in memory.
  }
};

/** Loads (and on first use creates) the player's progress. `seed` is for tests. */
export const loadFMProgress = (nickname?: string, seed: number = newSeed()): FMProgress => {
  let parsed: Partial<FMProgress> = {};
  try {
    const raw = globalThis.localStorage?.getItem(storageKey(nickname));
    parsed = raw ? (JSON.parse(raw) as Partial<FMProgress>) : {};
  } catch {
    parsed = {};
  }
  const starchips = Number.isFinite(parsed.starchips) ? Math.max(0, Number(parsed.starchips)) : 0;
  const hasCollection = parsed.chest && typeof parsed.chest === 'object' && Array.isArray(parsed.starterDeck) && parsed.starterDeck.length > 0;
  const progress: FMProgress = {
    starchips,
    // Saves from before the shop only knew the balance, which was all earned.
    earnedStarchips: Number.isFinite(parsed.earnedStarchips) ? Number(parsed.earnedStarchips) : starchips,
    duels: parsed.duels && typeof parsed.duels === 'object' ? parsed.duels : {},
    ...(hasCollection ? { chest: parsed.chest as FMChest, starterDeck: parsed.starterDeck as number[] } : createInitialCollection(seed)),
  };
  if (!hasCollection) saveFMProgress(nickname, progress);
  return progress;
};

export const getDuelistRecord = (progress: FMProgress, duelistId: string): FMDuelistRecord =>
  progress.duels[duelistId] ?? { wins: 0, losses: 0, bestRank: null };

/** Adds one finished duel; a win adds the rank's Star Chips. Returns the saved progress. */
export const recordFMDuel = (nickname: string | undefined, duelistId: string, rank: FMRankResult | null): FMProgress => {
  const progress = loadFMProgress(nickname);
  const record = { ...getDuelistRecord(progress, duelistId) };
  if (rank) {
    record.wins += 1;
    const best = record.bestRank;
    if (!best || RANK_ORDER[rank.letter] > RANK_ORDER[best.letter]) {
      record.bestRank = { letter: rank.letter, style: rank.style, points: rank.points };
    }
  } else {
    record.losses += 1;
  }
  const prize = rank?.starchips ?? 0;
  const next: FMProgress = {
    ...progress,
    starchips: Math.min(FM_STARCHIP_MAX, progress.starchips + prize),
    earnedStarchips: progress.earnedStarchips + prize,
    duels: { ...progress.duels, [duelistId]: record },
  };
  saveFMProgress(nickname, next);
  return next;
};

/** Buys one copy of a card into the chest. On success the new progress is saved. */
export const buyFMCard = (
  nickname: string | undefined,
  card: FMCardRecord
): { result: FMPurchaseResult; progress: FMProgress } => {
  const progress = loadFMProgress(nickname);
  const result = purchaseCard(progress.starchips, progress.chest, card);
  if (!result.ok) return { result, progress };
  const next: FMProgress = { ...progress, starchips: result.balance, chest: result.chest };
  saveFMProgress(nickname, next);
  return { result, progress: next };
};

/** Copies of a catalog card in the chest (0 for cards outside the FM catalog). */
export const getOwnedCopies = (progress: FMProgress, card: { id?: string | number; name: string }): number => {
  const record = findFMCardFor(card);
  return record ? progress.chest[String(record.id)] ?? 0 : 0;
};

/** The player's starter deck as FM records. */
export const getStarterDeckRecords = (progress: FMProgress): FMCardRecord[] =>
  progress.starterDeck.flatMap((id) => {
    const record = getFMCardById(id);
    return record ? [record] : [];
  });
