import { findFMCardFor, getFMCardById, type FMCardRecord } from '../../../../src/modules/fm-dlc/fm-database';
import type { FMRankLetter, FMRankResult, FMRankStyle } from '../../../../src/modules/fm-dlc/rank';
import { addToChest, FM_STARCHIP_MAX, purchaseCard, type FMChest, type FMPurchaseResult } from '../../../../src/modules/fm-dlc/shop';
import { generateFMStarterDeck } from '../../../../src/modules/fm-dlc/starter-deck';
import { rollFMDrop } from '../../../../src/modules/fm-dlc/drops';
import type { FMDuelistId } from '../../../../src/modules/fm-dlc/duelist-decks';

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
  /** 2: the chest no longer starts with the Yugi and Kaiba deck cards. */
  collectionVersion?: number;
}

const storageKey = (nickname?: string): string => {
  const clean = nickname && nickname.trim() ? nickname.trim().toLowerCase() : 'guest';
  return `ygo_fm_dlc_progress_${clean}`;
};

const RANK_ORDER: Record<FMRankLetter, number> = { S: 5, A: 4, B: 3, C: 2, D: 1 };

const COLLECTION_VERSION = 2;

/** A new player's chest: only the random starter deck, as in Forbidden Memories. */
const createInitialCollection = (seed: number): Pick<FMProgress, 'chest' | 'starterDeck' | 'collectionVersion'> => {
  const starter = generateFMStarterDeck(seed);
  return { chest: addToChest({}, starter), starterDeck: starter.map((card) => card.id), collectionVersion: COLLECTION_VERSION };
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
    ...(hasCollection
      ? {
          chest: parsed.chest as FMChest,
          starterDeck: parsed.starterDeck as number[],
          collectionVersion: COLLECTION_VERSION,
        }
      : createInitialCollection(seed)),
  };
  if (!hasCollection) saveFMProgress(nickname, progress);
  return progress;
};

export const getDuelistRecord = (progress: FMProgress, duelistId: string): FMDuelistRecord =>
  progress.duels[duelistId] ?? { wins: 0, losses: 0, bestRank: null };

/** What a finished duel paid out. */
export interface FMDuelReward {
  starchips: number;
  /** Card won (goes to the chest), or null. */
  card: FMCardRecord | null;
  /** False when the duel was played with a prebuilt deck (Yugi or Kaiba): no rewards. */
  ownDeck: boolean;
}

/**
 * Adds one finished duel. A win with the player's own deck (the starter deck or
 * one they built) pays the rank's Star Chips and one card from the opponent's
 * drop pool, as in Forbidden Memories; a win with a prebuilt deck only counts
 * for the record. `random` is for tests.
 */
export const recordFMDuel = (
  nickname: string | undefined,
  duelistId: string,
  rank: FMRankResult | null,
  options: { ownDeck: boolean; random?: () => number } = { ownDeck: true }
): { progress: FMProgress; reward: FMDuelReward } => {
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
  const paid = Boolean(rank && options.ownDeck);
  const prize = paid ? rank!.starchips : 0;
  const card = paid ? rollFMDrop(duelistId as FMDuelistId, rank!, options.random) : null;
  const next: FMProgress = {
    ...progress,
    starchips: Math.min(FM_STARCHIP_MAX, progress.starchips + prize),
    earnedStarchips: progress.earnedStarchips + prize,
    duels: { ...progress.duels, [duelistId]: record },
    chest: card ? addToChest(progress.chest, [card]) : progress.chest,
  };
  saveFMProgress(nickname, next);
  return { progress: next, reward: { starchips: prize, card, ownDeck: options.ownDeck } };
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
