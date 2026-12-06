import {
  FM_STARCHIP_MAX,
  getFMCardById,
  purchaseCard,
  type FMCardRecord,
  type FMChest,
  type FMPurchaseResult,
  type FMRankLetter,
  type FMRankResult,
} from '../../../src/modules/free-duel/index.js';
import { supabase } from '../supabase';

export interface FMDuelistProgress {
  wins: number;
  losses: number;
  bestRank: FMRankLetter | null;
}

export interface FMProgressData {
  starChips: number;
  chest: FMChest;
  duelists: Record<string, FMDuelistProgress>;
  starterDeckSeed: number;
}

export interface FMProgressOptions {
  isGuest?: boolean;
}

const RANK_ORDER: Record<FMRankLetter, number> = { S: 5, A: 4, B: 3, C: 2, D: 1 };

export const isGuestProgressScope = (scope?: string, isGuest = false): boolean => {
  if (isGuest) return true;
  if (!scope) return true;
  const clean = scope.trim().toLowerCase();
  return clean.length === 0 || clean === 'guest';
};

const getStorageKey = (scope: string): string => {
  const clean = scope.trim().toLowerCase();
  return `ygo_fm_progress_${clean}`;
};

const defaultSeedForScope = (scope?: string): number => {
  const clean = (scope || 'guest').trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1337;
};

export const createEmptyFMProgress = (scope?: string): FMProgressData => ({
  starChips: 0,
  chest: {},
  duelists: {},
  starterDeckSeed: defaultSeedForScope(scope),
});

/**
 * Lossless encoding of both FM numeric IDs (positive BIGINT) and curated
 * Duelist Kingdom card IDs ("dk:<cardId>", stored as negative BIGINT) into
 * `public.user_fm_progress.chest_card_ids BIGINT[]`.
 */
export const encodeChestToCardIds = (chest: FMChest): number[] => {
  const encoded: number[] = [];
  for (const [key, qty] of Object.entries(chest)) {
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const count = Math.min(250, Math.floor(qty));
    if (key.startsWith('dk:')) {
      const dkId = Number.parseInt(key.slice(3).replace(/^0+/, ''), 10);
      if (!Number.isFinite(dkId) || dkId <= 0) continue;
      for (let i = 0; i < count; i++) {
        encoded.push(-dkId);
      }
    } else {
      const fmId = Number.parseInt(key, 10);
      if (!Number.isFinite(fmId) || fmId <= 0) continue;
      for (let i = 0; i < count; i++) {
        encoded.push(fmId);
      }
    }
  }
  return encoded;
};

export const decodeCardIdsToChest = (cardIds: unknown): FMChest => {
  const chest: FMChest = {};
  if (!Array.isArray(cardIds)) return chest;
  for (const raw of cardIds) {
    const num = Number(raw);
    if (!Number.isFinite(num) || num === 0) continue;
    const key = num < 0 ? `dk:${Math.abs(Math.trunc(num))}` : String(Math.trunc(num));
    chest[key] = (chest[key] ?? 0) + 1;
  }
  return chest;
};

const sanitizeDuelistStats = (raw: unknown): Record<string, FMDuelistProgress> => {
  const result: Record<string, FMDuelistProgress> = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const [duelistId, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const best = obj.bestRank;
    const validBest: FMRankLetter | null =
      best === 'S' || best === 'A' || best === 'B' || best === 'C' || best === 'D' ? best : null;
    result[duelistId] = {
      wins: typeof obj.wins === 'number' && Number.isFinite(obj.wins) ? Math.max(0, Math.trunc(obj.wins)) : 0,
      losses:
        typeof obj.losses === 'number' && Number.isFinite(obj.losses) ? Math.max(0, Math.trunc(obj.losses)) : 0,
      bestRank: validBest,
    };
  }
  return result;
};

export const clearCachedFMProgress = (scope?: string): void => {
  if (!scope || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(getStorageKey(scope));
  } catch {
    // Ignore storage cleanup errors
  }
};

export const loadFMProgress = (scope?: string, isGuest = false): FMProgressData => {
  if (isGuestProgressScope(scope, isGuest)) {
    return createEmptyFMProgress('guest');
  }

  const fallback = createEmptyFMProgress(scope);
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(getStorageKey(scope!));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      starChips: typeof parsed.starChips === 'number' ? Math.max(0, Math.trunc(parsed.starChips)) : 0,
      chest: parsed.chest && typeof parsed.chest === 'object' ? parsed.chest : {},
      duelists: sanitizeDuelistStats(parsed.duelists),
      starterDeckSeed:
        typeof parsed.starterDeckSeed === 'number'
          ? parsed.starterDeckSeed
          : fallback.starterDeckSeed,
    };
  } catch {
    return fallback;
  }
};

export const saveFMProgress = (
  scope: string | undefined,
  data: FMProgressData,
  isGuest = false
): void => {
  if (isGuestProgressScope(scope, isGuest)) return;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getStorageKey(scope!), JSON.stringify(data));
  } catch (err) {
    console.warn('[FMProgress] Failed to save progress to localStorage:', err);
  }
};

export async function persistFMProgressToSupabase(
  data: FMProgressData,
  isGuest = false
): Promise<boolean> {
  if (isGuest || !supabase) return false;
  try {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return false;

    const chestCardIds = encodeChestToCardIds(data.chest);

    const { error } = await supabase.from('user_fm_progress').upsert(
      {
        user_id: userId,
        star_chips: Math.max(0, Math.trunc(data.starChips)),
        chest_card_ids: chestCardIds,
        duelist_stats: data.duelists,
        starter_deck_seed: data.starterDeckSeed,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );

    if (error) {
      console.warn('[FMProgress] Supabase upsert failed:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[FMProgress] Failed to sync progress to Supabase:', err);
    return false;
  }
}

/**
 * Loads authoritative user progression from Supabase `public.user_fm_progress`.
 * Guests never read or write remote progression and always receive empty progress.
 */
export async function syncFMProgressFromSupabase(
  scope?: string,
  isGuest = false
): Promise<FMProgressData> {
  if (isGuestProgressScope(scope, isGuest)) {
    return createEmptyFMProgress('guest');
  }

  const local = loadFMProgress(scope, false);
  if (!supabase) return local;

  try {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return local;

    const effectiveScope = scope || userId;
    const { data, error } = await supabase
      .from('user_fm_progress')
      .select('star_chips, chest_card_ids, duelist_stats, starter_deck_seed')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) return local;

    if (!data) {
      // First time this authenticated account accesses Free Duel progression: initialize row in DB
      await persistFMProgressToSupabase(local, false);
      return local;
    }

    const authoritative: FMProgressData = {
      starChips: Math.max(0, Math.trunc(Number(data.star_chips ?? 0))),
      chest: decodeCardIdsToChest(data.chest_card_ids),
      duelists: sanitizeDuelistStats(data.duelist_stats),
      starterDeckSeed:
        typeof data.starter_deck_seed === 'number'
          ? data.starter_deck_seed
          : local.starterDeckSeed,
    };

    saveFMProgress(effectiveScope, authoritative, false);
    return authoritative;
  } catch {
    return local;
  }
}

export const recordFreeDuelOutcome = (
  scope: string | undefined,
  duelistId: string,
  won: boolean,
  rank?: FMRankResult,
  options?: FMProgressOptions
): FMProgressData => {
  if (isGuestProgressScope(scope, options?.isGuest)) {
    return createEmptyFMProgress('guest');
  }

  const current = loadFMProgress(scope, false);
  const prev = current.duelists[duelistId] ?? { wins: 0, losses: 0, bestRank: null };

  let bestRank = prev.bestRank;
  if (won && rank) {
    if (!bestRank || RANK_ORDER[rank.letter] > RANK_ORDER[bestRank]) {
      bestRank = rank.letter;
    }
  }

  const next: FMProgressData = {
    ...current,
    starChips: Math.min(
      FM_STARCHIP_MAX,
      current.starChips + (won && rank ? rank.starchips : 0)
    ),
    duelists: {
      ...current.duelists,
      [duelistId]: {
        wins: prev.wins + (won ? 1 : 0),
        losses: prev.losses + (won ? 0 : 1),
        bestRank,
      },
    },
  };

  saveFMProgress(scope, next, false);
  void persistFMProgressToSupabase(next, false);
  return next;
};

export const buyShopCardForProfile = (
  scope: string | undefined,
  card: FMCardRecord,
  options?: FMProgressOptions
): FMPurchaseResult & { progress: FMProgressData } => {
  if (isGuestProgressScope(scope, options?.isGuest)) {
    return {
      ok: false,
      reason: 'NOT_ENOUGH',
      message: 'Modo convidado: faça login em uma conta para ganhar Star Chips e comprar cartas.',
      progress: createEmptyFMProgress('guest'),
    };
  }

  const current = loadFMProgress(scope, false);
  const result = purchaseCard(current.starChips, current.chest, card);
  if (!result.ok) {
    return { ...result, progress: current };
  }
  const next: FMProgressData = {
    ...current,
    starChips: result.balance,
    chest: result.chest,
  };
  saveFMProgress(scope, next, false);
  void persistFMProgressToSupabase(next, false);
  return { ...result, progress: next };
};

export const buyUnifiedShopCardForProfile = (
  scope: string | undefined,
  chestKey: string,
  cardName: string,
  price: number,
  options?: FMProgressOptions
): FMPurchaseResult & { progress: FMProgressData } => {
  if (isGuestProgressScope(scope, options?.isGuest)) {
    return {
      ok: false,
      reason: 'NOT_ENOUGH',
      message: 'Modo convidado: faça login em uma conta para ganhar Star Chips e comprar cartas.',
      progress: createEmptyFMProgress('guest'),
    };
  }

  const current = loadFMProgress(scope, false);
  const owned = current.chest[chestKey] ?? 0;
  if (owned >= 250) {
    return {
      ok: false,
      reason: 'CHEST_FULL',
      message: `O baú já tem 250 cópias de ${cardName}.`,
      progress: current,
    };
  }
  if (current.starChips < price) {
    return {
      ok: false,
      reason: 'NOT_ENOUGH',
      message: `Faltam ${price - current.starChips} Star Chips.`,
      progress: current,
    };
  }
  const nextChest: FMChest = { ...current.chest, [chestKey]: owned + 1 };
  const next: FMProgressData = {
    ...current,
    starChips: current.starChips - price,
    chest: nextChest,
  };
  saveFMProgress(scope, next, false);
  void persistFMProgressToSupabase(next, false);
  return { ok: true, balance: next.starChips, chest: nextChest, progress: next };
};

export const getChestFMCardRecords = (chest: FMChest): FMCardRecord[] => {
  const records: FMCardRecord[] = [];
  for (const [idStr, qty] of Object.entries(chest)) {
    if (qty <= 0 || idStr.startsWith('dk:')) continue;
    const record = getFMCardById(Number.parseInt(idStr, 10));
    if (record) records.push(record);
  }
  return records;
};
