import type { SupabaseClient } from '@supabase/supabase-js';
import {
  FM_STARCHIP_MAX,
  getFMCardById,
  getFMCardByPassword,
  OFFICIAL_RITUAL_MONSTERS,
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

export interface ShopCardDbMetadata {
  cardId?: string | number | null;
  password?: string | null;
}

export type FMPurchaseSyncResult = FMPurchaseResult & {
  progress: FMProgressData;
  syncedToCloud: boolean;
  inventorySynced: boolean;
};

const RANK_ORDER: Record<FMRankLetter, number> = { S: 5, A: 4, B: 3, C: 2, D: 1 };
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let activeSupabaseClient: SupabaseClient | null = supabase;
const pendingWritesByScope = new Map<string, Promise<unknown>>();

/**
 * Allows injecting a custom or mocked SupabaseClient (mirroring DeckService.setSupabaseClient).
 */
export const setFMProgressSupabaseClient = (client: SupabaseClient | null): void => {
  activeSupabaseClient = client;
};

export const getFMProgressSupabaseClient = (): SupabaseClient | null => activeSupabaseClient;

export const isGuestProgressScope = (scope?: string, isGuest = false): boolean => {
  if (isGuest) return true;
  if (!scope) return true;
  const clean = scope.trim().toLowerCase();
  return clean.length === 0 || clean === 'guest';
};

const normalizeScopeKey = (scope: string): string => scope.trim().toLowerCase();

const getStorageKey = (scope: string): string => `ygo_fm_progress_${normalizeScopeKey(scope)}`;

const PG_INT32_MAX = 0x7fffffff; // 2147483647 (PostgreSQL signed INTEGER max)

const defaultSeedForScope = (scope?: string): number => {
  const clean = (scope || 'guest').trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash & PG_INT32_MAX) || 1337;
};

/**
 * Guarantees `starter_deck_seed` stays strictly within PostgreSQL signed 32-bit INTEGER bounds
 * (`1..2147483647`), healing legacy localStorage values produced by unsigned `>>> 0` hashes.
 */
export const sanitizeStarterDeckSeed = (raw: unknown, fallbackScope?: string): number => {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const normalized = Math.trunc(raw) & PG_INT32_MAX;
    if (normalized > 0) return normalized;
  }
  return defaultSeedForScope(fallbackScope);
};

export const createEmptyFMProgress = (scope?: string): FMProgressData => ({
  starChips: 0,
  chest: {},
  duelists: {},
  starterDeckSeed: defaultSeedForScope(scope),
});

const parsePositiveCardId = (raw: string | number | null | undefined): number | null => {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).trim().replace(/^0+/, '');
  if (!/^\d{1,12}$/.test(cleaned)) return null;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

/**
 * Resolves the canonical `public.cards.id` (YGOPRODeck numeric card ID) for a chest/shop entry
 * so purchases can be persisted directly into `public.user_cards (user_id, card_id, quantity)`.
 */
export const resolveDatabaseCardId = (
  chestKey: string,
  metadata?: ShopCardDbMetadata
): number | null => {
  if (chestKey.startsWith('dk:')) {
    const dkId = parsePositiveCardId(chestKey.slice(3));
    if (dkId !== null) return dkId;
  }

  const fromPassword = parsePositiveCardId(metadata?.password);
  if (fromPassword !== null) return fromPassword;

  const fromCardId = parsePositiveCardId(metadata?.cardId);
  if (fromCardId !== null) return fromCardId;

  const fmId = parsePositiveCardId(chestKey);
  if (fmId !== null) {
    const ritualMeta = OFFICIAL_RITUAL_MONSTERS[fmId];
    if (ritualMeta?.cardId) return ritualMeta.cardId;
    const fmRecord = getFMCardById(fmId);
    const recordPassword = parsePositiveCardId(fmRecord?.password);
    if (recordPassword !== null) return recordPassword;
  }

  return null;
};

/**
 * Maps a `public.user_cards.card_id` back to the canonical local chest key
 * (FM numeric id if present in the FM table by password, otherwise `"dk:<cardId>"`).
 */
export const resolveChestKeyForDatabaseCardId = (cardId: number): string => {
  const fmRecord = getFMCardByPassword(String(cardId));
  return fmRecord ? String(fmRecord.id) : `dk:${Math.trunc(cardId)}`;
};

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

const enqueueUserWrite = <T>(scope: string, task: () => Promise<T>): Promise<T> => {
  const key = normalizeScopeKey(scope);
  const previous = pendingWritesByScope.get(key) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(task);
  const tracked = next.finally(() => {
    if (pendingWritesByScope.get(key) === tracked) {
      pendingWritesByScope.delete(key);
    }
  });
  pendingWritesByScope.set(key, tracked);
  return next;
};

/**
 * Waits for any queued Supabase writes for this user scope to finish before
 * reading authoritative data, eliminating post-duel / post-purchase race conditions.
 */
export const waitForPendingFMProgressWrites = async (scope?: string): Promise<void> => {
  if (!scope) return;
  const pending = pendingWritesByScope.get(normalizeScopeKey(scope));
  if (pending) {
    try {
      await pending;
    } catch {
      // Ignore write failures while awaiting queue drain
    }
  }
};

async function resolveAuthenticatedUserId(
  client: SupabaseClient,
  expectedScope?: string
): Promise<string | null> {
  try {
    let authUserId: string | null = null;
    if (typeof client.auth?.getSession === 'function') {
      const { data: sessionData } = await client.auth.getSession();
      authUserId = sessionData?.session?.user?.id ?? null;
    }
    if (!authUserId && typeof client.auth?.getUser === 'function') {
      const { data: userData } = await client.auth.getUser();
      authUserId = userData?.user?.id ?? null;
    }
    if (!authUserId) return null;

    // Enforce strict per-user isolation: if a UUID scope was supplied, it must match the authenticated user.
    if (expectedScope && UUID_REGEX.test(expectedScope.trim())) {
      if (expectedScope.trim().toLowerCase() !== authUserId.toLowerCase()) {
        return null;
      }
    }
    return authUserId;
  } catch {
    return null;
  }
}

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
      starterDeckSeed: sanitizeStarterDeckSeed(parsed.starterDeckSeed, scope),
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

async function persistFMProgressDirect(
  client: SupabaseClient,
  userId: string,
  data: FMProgressData
): Promise<boolean> {
  const chestCardIds = encodeChestToCardIds(data.chest);

  const { error } = await client.from('user_fm_progress').upsert(
    {
      user_id: userId,
      star_chips: Math.min(FM_STARCHIP_MAX, Math.max(0, Math.trunc(data.starChips))),
      chest_card_ids: chestCardIds,
      duelist_stats: data.duelists,
      starter_deck_seed: sanitizeStarterDeckSeed(data.starterDeckSeed, userId),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    console.warn('[FMProgress] Supabase upsert failed:', error.message);
    return false;
  }
  return true;
}

async function persistUserCardDirect(
  client: SupabaseClient,
  userId: string,
  cardId: number,
  quantity: number
): Promise<boolean> {
  if (!Number.isSafeInteger(cardId) || cardId <= 0) return false;
  const safeQty = Math.min(250, Math.max(1, Math.trunc(quantity)));
  const { error } = await client.from('user_cards').upsert(
    {
      user_id: userId,
      card_id: cardId,
      quantity: safeQty,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,card_id' }
  );

  if (error) {
    console.warn(`[FMProgress] Supabase user_cards upsert failed (card_id=${cardId}):`, error.message);
    return false;
  }
  return true;
}

export async function persistFMProgressToSupabase(
  data: FMProgressData,
  isGuest = false,
  expectedScope?: string
): Promise<boolean> {
  const client = activeSupabaseClient;
  if (isGuest || !client) return false;

  const userId = await resolveAuthenticatedUserId(client, expectedScope);
  if (!userId) return false;

  const queueKey = expectedScope || userId;
  return enqueueUserWrite(queueKey, async () => {
    try {
      return await persistFMProgressDirect(client, userId, data);
    } catch (err) {
      console.warn('[FMProgress] Failed to sync progress to Supabase:', err);
      return false;
    }
  });
}

/**
 * Persists a purchased card into the user's official database inventory (`public.user_cards`),
 * strictly scoped to the authenticated `user_id` under Row Level Security.
 */
export async function persistPurchasedCardToUserInventory(
  scope: string | undefined,
  cardId: number | null,
  quantity: number,
  isGuest = false
): Promise<boolean> {
  const client = activeSupabaseClient;
  if (isGuest || !client || !cardId || !Number.isSafeInteger(cardId) || cardId <= 0) {
    return false;
  }

  const userId = await resolveAuthenticatedUserId(client, scope);
  if (!userId) return false;

  const queueKey = scope || userId;
  return enqueueUserWrite(queueKey, async () => {
    try {
      return await persistUserCardDirect(client, userId, cardId, quantity);
    } catch (err) {
      console.warn('[FMProgress] Failed to sync purchased card to user_cards:', err);
      return false;
    }
  });
}

/**
 * Fetches the authenticated user's owned card inventory from `public.user_cards`.
 */
export async function fetchUserInventoryFromSupabase(
  scope?: string,
  isGuest = false
): Promise<Record<number, number> | null> {
  const client = activeSupabaseClient;
  if (isGuestProgressScope(scope, isGuest) || !client) return null;

  const userId = await resolveAuthenticatedUserId(client, scope);
  if (!userId) return null;

  try {
    const { data, error } = await client
      .from('user_cards')
      .select('card_id, quantity')
      .eq('user_id', userId);

    if (error || !Array.isArray(data)) return null;

    const inventory: Record<number, number> = {};
    for (const row of data) {
      const cardId = parsePositiveCardId((row as { card_id?: number | string }).card_id);
      const qty = Number((row as { quantity?: number }).quantity ?? 0);
      if (cardId !== null && Number.isFinite(qty) && qty > 0) {
        inventory[cardId] = Math.min(250, Math.trunc(qty));
      }
    }
    return inventory;
  } catch {
    return null;
  }
}

async function backfillMissingUserCards(
  client: SupabaseClient,
  userId: string,
  chest: FMChest,
  existingInventory: Record<number, number>
): Promise<void> {
  const toSync: Array<{ cardId: number; quantity: number }> = [];
  for (const [chestKey, rawQty] of Object.entries(chest)) {
    const qty = Math.min(250, Math.max(0, Math.trunc(Number(rawQty) || 0)));
    if (qty <= 0) continue;
    const dbCardId = resolveDatabaseCardId(chestKey);
    if (dbCardId === null) continue;
    if ((existingInventory[dbCardId] ?? 0) < qty) {
      toSync.push({ cardId: dbCardId, quantity: qty });
    }
  }
  if (toSync.length === 0) return;

  const nowIso = new Date().toISOString();
  const payload = toSync.map(({ cardId, quantity }) => ({
    user_id: userId,
    card_id: cardId,
    quantity,
    updated_at: nowIso,
  }));

  const { error } = await client
    .from('user_cards')
    .upsert(payload, { onConflict: 'user_id,card_id' });

  // If a batch upsert hits an FK error on a single non-catalog card, fall back per card
  if (error) {
    for (const item of toSync) {
      await persistUserCardDirect(client, userId, item.cardId, item.quantity);
    }
  }
}

/**
 * Loads authoritative per-user progression from Supabase `public.user_fm_progress`
 * AND the user's card inventory from `public.user_cards`, merging both seamlessly.
 * Awaits any in-flight writes for the same user to avoid overwriting fresh Star Chips or purchases.
 * Guests never read or write remote progression and always receive empty progress.
 */
export async function syncFMProgressFromSupabase(
  scope?: string,
  isGuest = false
): Promise<FMProgressData> {
  if (isGuestProgressScope(scope, isGuest)) {
    return createEmptyFMProgress('guest');
  }

  await waitForPendingFMProgressWrites(scope);

  const local = loadFMProgress(scope, false);
  const client = activeSupabaseClient;
  if (!client) return local;

  try {
    const userId = await resolveAuthenticatedUserId(client, scope);
    if (!userId) return local;

    await waitForPendingFMProgressWrites(userId);

    const effectiveScope = scope || userId;
    const [progressResp, inventoryResp] = await Promise.all([
      client
        .from('user_fm_progress')
        .select('star_chips, chest_card_ids, duelist_stats, starter_deck_seed')
        .eq('user_id', userId)
        .maybeSingle(),
      client.from('user_cards').select('card_id, quantity').eq('user_id', userId),
    ]);

    if (progressResp.error) return local;

    const inventoryByCardId: Record<number, number> = {};
    if (!inventoryResp.error && Array.isArray(inventoryResp.data)) {
      for (const row of inventoryResp.data) {
        const cardId = parsePositiveCardId((row as { card_id?: number | string }).card_id);
        const qty = Number((row as { quantity?: number }).quantity ?? 0);
        if (cardId !== null && Number.isFinite(qty) && qty > 0) {
          inventoryByCardId[cardId] = Math.min(250, Math.trunc(qty));
        }
      }
    }

    const mergeInventoryIntoChest = (baseChest: FMChest): FMChest => {
      const merged: FMChest = { ...baseChest };
      for (const [cardIdStr, qty] of Object.entries(inventoryByCardId)) {
        const cardId = Number(cardIdStr);
        const chestKey = resolveChestKeyForDatabaseCardId(cardId);
        merged[chestKey] = Math.max(merged[chestKey] ?? 0, qty);
      }
      return merged;
    };

    if (!progressResp.data) {
      // First time this authenticated account accesses Free Duel progression: initialize row in DB
      const initialMerged: FMProgressData = {
        ...local,
        chest: mergeInventoryIntoChest(local.chest),
      };
      saveFMProgress(effectiveScope, initialMerged, false);
      await persistFMProgressToSupabase(initialMerged, false, effectiveScope);
      return initialMerged;
    }

    const decodedChest = decodeCardIdsToChest(progressResp.data.chest_card_ids);
    const mergedChest = mergeInventoryIntoChest(decodedChest);

    const authoritative: FMProgressData = {
      starChips: Math.min(
        FM_STARCHIP_MAX,
        Math.max(0, Math.trunc(Number(progressResp.data.star_chips ?? 0)))
      ),
      chest: mergedChest,
      duelists: sanitizeDuelistStats(progressResp.data.duelist_stats),
      starterDeckSeed: sanitizeStarterDeckSeed(
        progressResp.data.starter_deck_seed,
        effectiveScope
      ),
    };

    saveFMProgress(effectiveScope, authoritative, false);

    // Ensure any chest cards previously stored only in user_fm_progress are also reflected in user_cards
    if (!inventoryResp.error) {
      void enqueueUserWrite(effectiveScope, () =>
        backfillMissingUserCards(client, userId, decodedChest, inventoryByCardId)
      );
    }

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
  void persistFMProgressToSupabase(next, false, scope);
  return next;
};

export const recordFreeDuelOutcomeAndSync = async (
  scope: string | undefined,
  duelistId: string,
  won: boolean,
  rank?: FMRankResult,
  options?: FMProgressOptions
): Promise<{ progress: FMProgressData; syncedToCloud: boolean }> => {
  if (isGuestProgressScope(scope, options?.isGuest)) {
    return { progress: createEmptyFMProgress('guest'), syncedToCloud: false };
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
  const syncedToCloud = await persistFMProgressToSupabase(next, false, scope);
  return { progress: next, syncedToCloud };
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

  const chestKey = String(card.id);
  const newQty = next.chest[chestKey] ?? 1;
  const dbCardId = resolveDatabaseCardId(chestKey, { password: card.password });
  void persistFMProgressToSupabase(next, false, scope);
  void persistPurchasedCardToUserInventory(scope, dbCardId, newQty, false);

  return { ...result, progress: next };
};

export const buyUnifiedShopCardForProfile = (
  scope: string | undefined,
  chestKey: string,
  cardName: string,
  price: number,
  options?: FMProgressOptions,
  cardMetadata?: ShopCardDbMetadata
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
  const newQty = owned + 1;
  const nextChest: FMChest = { ...current.chest, [chestKey]: newQty };
  const next: FMProgressData = {
    ...current,
    starChips: current.starChips - price,
    chest: nextChest,
  };
  saveFMProgress(scope, next, false);

  const dbCardId = resolveDatabaseCardId(chestKey, cardMetadata);
  void persistFMProgressToSupabase(next, false, scope);
  void persistPurchasedCardToUserInventory(scope, dbCardId, newQty, false);

  return { ok: true, balance: next.starChips, chest: nextChest, progress: next };
};

/**
 * Purchases a card using Star Chips and awaits authoritative persistence to both
 * `public.user_fm_progress` (Star Chips + chest) and `public.user_cards` (user card inventory).
 */
export const buyUnifiedShopCardAndSync = async (
  scope: string | undefined,
  chestKey: string,
  cardName: string,
  price: number,
  options?: FMProgressOptions,
  cardMetadata?: ShopCardDbMetadata
): Promise<FMPurchaseSyncResult> => {
  if (isGuestProgressScope(scope, options?.isGuest)) {
    return {
      ok: false,
      reason: 'NOT_ENOUGH',
      message: 'Modo convidado: faça login em uma conta para ganhar Star Chips e comprar cartas.',
      progress: createEmptyFMProgress('guest'),
      syncedToCloud: false,
      inventorySynced: false,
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
      syncedToCloud: false,
      inventorySynced: false,
    };
  }
  if (current.starChips < price) {
    return {
      ok: false,
      reason: 'NOT_ENOUGH',
      message: `Faltam ${price - current.starChips} Star Chips.`,
      progress: current,
      syncedToCloud: false,
      inventorySynced: false,
    };
  }

  const newQty = owned + 1;
  const nextChest: FMChest = { ...current.chest, [chestKey]: newQty };
  const next: FMProgressData = {
    ...current,
    starChips: current.starChips - price,
    chest: nextChest,
  };
  saveFMProgress(scope, next, false);

  const dbCardId = resolveDatabaseCardId(chestKey, cardMetadata);
  const [syncedToCloud, inventorySynced] = await Promise.all([
    persistFMProgressToSupabase(next, false, scope),
    persistPurchasedCardToUserInventory(scope, dbCardId, newQty, false),
  ]);

  return {
    ok: true,
    balance: next.starChips,
    chest: nextChest,
    progress: next,
    syncedToCloud,
    inventorySynced,
  };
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
