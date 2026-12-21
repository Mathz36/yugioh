import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  filterCatalogByType,
  getAllCatalogCards,
  getPrebuiltDecksList,
  getUnlockedDeckBuilderCards,
  localizeCardAttribute,
  localizeCardRace,
  localizeCardType,
  matchesLevelFilter,
  sortCatalogCards,
} from '../modules/deck-builder/catalog.utils';
import {
  buyShopCardForProfile,
  buyUnifiedShopCardAndSync,
  buyUnifiedShopCardForProfile,
  clearCachedFMProgress,
  decodeCardIdsToChest,
  encodeChestToCardIds,
  loadFMProgress,
  recordFreeDuelOutcome,
  recordFreeDuelOutcomeAndSync,
  resolveChestKeyForDatabaseCardId,
  resolveDatabaseCardId,
  saveFMProgress,
  setFMProgressSupabaseClient,
  syncFMProgressFromSupabase,
  waitForPendingFMProgressWrites,
} from './fmProgress';
import {
  buildUnifiedShopEntries,
  filterAvailableShopEntries,
} from '../modules/shop/shop-catalog.utils';
import {
  computeDuelRank,
  getFMCardByName,
  getFMCombinablePairsForCard,
  getRitualMaterialsForCard,
  OFFICIAL_RITUAL_MONSTERS,
} from '../../../src/modules/free-duel/index.js';

describe('FM Progress, Chest Unlocking, Guest Blocking & Shared Shop/Inventory Filters', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    setFMProgressSupabaseClient(null);
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (key: string) => storage.get(key) ?? null,
          setItem: (key: string, val: string) => storage.set(key, val),
          removeItem: (key: string) => storage.delete(key),
          clear: () => storage.clear(),
        },
      },
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    setFMProgressSupabaseClient(null);
  });

  it('starts player inventory with only cards from the 3 starter decks and unlocks bought cards immediately', () => {
    // Arrange
    const userId = 'user-uuid-1';
    const fullCatalogCount = getAllCatalogCards().length;
    const initialUnlocked = getUnlockedDeckBuilderCards(userId, false);
    const targetCard = getFMCardByName('Twin-headed Thunder Dragon')!;

    // Give enough Star Chips and buy the card
    const base = loadFMProgress(userId, false);
    saveFMProgress(userId, { ...base, starChips: 5000 }, false);

    // Act
    const initialHasCard = initialUnlocked.some((c) => c.name === targetCard.name);
    const bought = buyShopCardForProfile(userId, targetCard, { isGuest: false });
    const afterUnlocked = getUnlockedDeckBuilderCards(userId, false);

    // Assert
    expect(initialUnlocked.length).toBeLessThan(fullCatalogCount);
    expect(initialHasCard).toBe(false);
    expect(bought.ok).toBe(true);
    expect(afterUnlocked.some((c) => c.name === targetCard.name)).toBe(true);
    expect(afterUnlocked.length).toBe(initialUnlocked.length + 1);
  });

  it('awards Star Chips and records wins, losses and bestRank per authenticated user', () => {
    // Arrange
    const userA = 'user-uuid-a';
    const userB = 'user-uuid-b';
    const rank = computeDuelRank({
      turns: 4,
      effectiveAttacks: 3,
      defensiveWins: 0,
      faceDownPlays: 0,
      fusions: 1,
      equips: 0,
      pureMagics: 0,
      triggeredTraps: 0,
      remainingCards: 33,
      remainingLifePoints: 8000,
      victory: 'LIFE_POINTS',
    });

    // Act
    const afterWin = recordFreeDuelOutcome(userA, 'teana', true, rank, { isGuest: false });
    const afterLoss = recordFreeDuelOutcome(userA, 'teana', false, undefined, { isGuest: false });
    const userBProgress = loadFMProgress(userB, false);

    // Assert
    expect(afterWin.starChips).toBe(rank.starchips);
    expect(afterLoss.starChips).toBe(rank.starchips);
    expect(afterLoss.duelists.teana.wins).toBe(1);
    expect(afterLoss.duelists.teana.losses).toBe(1);
    expect(afterLoss.duelists.teana.bestRank).toBe(rank.letter);
    expect(userBProgress.starChips).toBe(0);
    expect(userBProgress.duelists).toEqual({});
  });

  it('blocks guests from earning Star Chips, recording Free Duel wins/losses, or buying cards', () => {
    // Arrange
    const rank = computeDuelRank({
      turns: 3,
      effectiveAttacks: 3,
      defensiveWins: 0,
      faceDownPlays: 0,
      fusions: 1,
      equips: 0,
      pureMagics: 0,
      triggeredTraps: 0,
      remainingCards: 34,
      remainingLifePoints: 8000,
      victory: 'LIFE_POINTS',
    });
    const targetCard = getFMCardByName('Blue-eyes White Dragon')!;

    // Act
    const afterGuestWin = recordFreeDuelOutcome('guest', 'seto', true, rank, { isGuest: true });
    const afterGuestLoss = recordFreeDuelOutcome('guest', 'seto', false, undefined, { isGuest: true });
    const afterNamedGuest = recordFreeDuelOutcome('Convidado_123', 'seto', true, rank, { isGuest: true });
    const guestBuyFm = buyShopCardForProfile('guest', targetCard, { isGuest: true });
    const guestBuyDk = buyUnifiedShopCardForProfile('guest', 'dk:44095762', 'Mirror Force', 100, {
      isGuest: true,
    });
    const guestLoaded = loadFMProgress('guest', true);

    // Assert
    expect(afterGuestWin.starChips).toBe(0);
    expect(afterGuestWin.duelists).toEqual({});
    expect(afterGuestLoss.duelists).toEqual({});
    expect(afterNamedGuest.starChips).toBe(0);
    expect(guestBuyFm.ok).toBe(false);
    expect(guestBuyDk.ok).toBe(false);
    expect(guestLoaded.starChips).toBe(0);
    expect(guestLoaded.chest).toEqual({});
    expect(storage.size).toBe(0);
  });

  it('encodes and decodes both FM and Duelist Kingdom chest cards losslessly for Supabase BIGINT[] storage', () => {
    // Arrange
    const chest = {
      '1': 2, // Blue-Eyes White Dragon (FM ID)
      '613': 1, // Twin-Headed Thunder Dragon (FM ID)
      'dk:44095762': 3, // Mirror Force (curated Duelist Kingdom card)
      'dk:74677422': 1, // Red-Eyes Black Dragon (curated Duelist Kingdom card)
    };

    // Act
    const encoded = encodeChestToCardIds(chest);
    const decoded = decodeCardIdsToChest(encoded);

    // Assert
    expect(encoded).toContain(1);
    expect(encoded).toContain(613);
    expect(encoded).toContain(-44095762);
    expect(encoded).toContain(-74677422);
    expect(encoded.filter((id) => id === -44095762)).toHaveLength(3);
    expect(decoded).toEqual(chest);
  });

  it('clears cached local progression on logout without affecting other users', () => {
    // Arrange
    const userA = 'user-uuid-logout-a';
    const userB = 'user-uuid-logout-b';
    saveFMProgress(userA, { ...loadFMProgress(userA, false), starChips: 250 }, false);
    saveFMProgress(userB, { ...loadFMProgress(userB, false), starChips: 999 }, false);

    // Act
    clearCachedFMProgress(userA);

    // Assert
    expect(loadFMProgress(userA, false).starChips).toBe(0);
    expect(loadFMProgress(userB, false).starChips).toBe(999);
  });

  it('filters cleanly by Fusion, Equip, Stars and sorts by ATK', () => {
    // Arrange
    const cards = getUnlockedDeckBuilderCards('user-uuid-filter', false);

    // Act
    const monsters = filterCatalogByType(cards, 'MONSTER');
    const fusions = filterCatalogByType(cards, 'FUSION');
    const equips = filterCatalogByType(cards, 'EQUIP');
    const level4 = monsters.filter((c) => matchesLevelFilter(c.level, '4'));
    const byAtk = sortCatalogCards(monsters, 'ATK_DESC');

    // Assert
    expect(monsters.length).toBeGreaterThan(0);
    expect(fusions.every((c) => c.type.toLowerCase().includes('fusion'))).toBe(true);
    expect(
      equips.every((c) => c.effectDefinition?.action === 'EQUIP_MONSTER' || c.race === 'Equip')
    ).toBe(true);
    expect(level4.every((c) => c.level === 4)).toBe(true);
    for (let i = 1; i < byAtk.length; i++) {
      expect(byAtk[i - 1].attack).toBeGreaterThanOrEqual(byAtk[i].attack);
    }
  });

  it('preserves 100% of curated Duelist Kingdom catalog cards in the Shop and keeps effects on purchase (regression)', () => {
    // Arrange
    const dkCards = getAllCatalogCards();
    const shopEntries = buildUnifiedShopEntries();
    const shopIds = new Set(shopEntries.map((e) => String(e.cardData.id).replace(/^0+/, '')));
    const userId = 'user-uuid-mirror-force';
    const base = loadFMProgress(userId, false);
    saveFMProgress(userId, { ...base, starChips: 1000 }, false);

    // Act
    const missingFromShop = dkCards.filter(
      (c) => !shopIds.has(String(c.id).replace(/^0+/, ''))
    );
    const mirrorForceEntry = shopEntries.find((e) => e.cardData.id === '44095762')!;
    const buyResult = buyUnifiedShopCardForProfile(
      userId,
      mirrorForceEntry.chestKey,
      mirrorForceEntry.cardData.name,
      mirrorForceEntry.starchipCost,
      { isGuest: false }
    );
    const unlockedAfter = getUnlockedDeckBuilderCards(userId, false);
    const unlockedMirrorForce = unlockedAfter.find((c) => c.id === '44095762');

    // Assert
    expect(missingFromShop).toEqual([]);
    expect(mirrorForceEntry.cardData.effectDefinition).toBeDefined();
    expect(buyResult.ok).toBe(true);
    expect(unlockedMirrorForce).toBeDefined();
    expect(unlockedMirrorForce?.effectDefinition).toEqual(
      mirrorForceEntry.cardData.effectDefinition
    );
  });

  it('provides 100% PT-BR namePt, descriptionPt and localized labels across all catalog and shop cards', () => {
    // Arrange
    const dkCards = getAllCatalogCards();
    const shopEntries = buildUnifiedShopEntries();

    // Act
    const dkMissingPt = dkCards.filter((c) => !c.namePt?.trim() || !c.descriptionPt?.trim());
    const shopMissingPt = shopEntries.filter(
      (e) => !e.cardData.namePt?.trim() || !e.cardData.descriptionPt?.trim()
    );

    // Assert
    expect(dkMissingPt).toEqual([]);
    expect(shopMissingPt).toEqual([]);
    expect(localizeCardType('Fusion Monster', true)).toBe('Monstro de Fusão');
    expect(localizeCardRace('Spellcaster', true)).toBe('Mago');
    expect(localizeCardAttribute('DARK', true)).toBe('TREVAS');
    expect(localizeCardRace('Dragon', false)).toBe('Dragon');
  });

  it('hides all cards from the 3 default starter decks (Yugi, Kaiba, FM) and hides purchased cards from the Shop', () => {
    // Arrange
    const userId = 'user-uuid-shop-filter';
    const allEntries = buildUnifiedShopEntries();
    const starterCardIds = new Set<string>();
    for (const deck of getPrebuiltDecksList()) {
      for (const entry of deck.cards) {
        starterCardIds.add(String(entry.card.id).trim().replace(/^0+/, ''));
      }
    }

    // Act 1: Filter Shop before any purchase
    const availableBefore = filterAvailableShopEntries(allEntries, {});
    const leakedStarterEntries = availableBefore.filter((entry) =>
      starterCardIds.has(String(entry.cardData.id).trim().replace(/^0+/, ''))
    );

    // Act 2: Buy a non-starter card (Mirror Force) and re-filter Shop
    const mirrorForce = availableBefore.find((e) => e.cardData.id === '44095762')!;
    expect(mirrorForce).toBeDefined();
    saveFMProgress(userId, { ...loadFMProgress(userId, false), starChips: 1000 }, false);
    const bought = buyUnifiedShopCardForProfile(
      userId,
      mirrorForce.chestKey,
      mirrorForce.cardData.name,
      mirrorForce.starchipCost,
      { isGuest: false },
      { cardId: mirrorForce.cardData.id, password: mirrorForce.password }
    );
    const availableAfter = filterAvailableShopEntries(allEntries, bought.progress.chest);

    // Assert
    expect(leakedStarterEntries).toEqual([]);
    expect(availableBefore.length).toBeLessThan(allEntries.length);
    expect(bought.ok).toBe(true);
    expect(availableAfter.some((e) => e.cardData.id === '44095762')).toBe(false);
    expect(availableAfter.length).toBe(availableBefore.length - 1);
  });

  it('lists all 14 classic Ritual Monsters under the Ritual tag with Ritual Spell + sacrifice materials and exposes FM fusion pairs for combinable monsters', () => {
    // Arrange
    const expectedRitualCount = Object.keys(OFFICIAL_RITUAL_MONSTERS).length;
    const allEntries = buildUnifiedShopEntries();
    const availableEntries = filterAvailableShopEntries(allEntries, {});

    // Act
    const ritualEntries = availableEntries.filter((e) => e.isRitual);
    const ritualCards = filterCatalogByType(
      availableEntries.map((e) => e.cardData),
      'RITUAL'
    );
    const blsEntry = ritualEntries.find((e) => e.cardData.id === '5405694');
    const blsRecipe = blsEntry ? getRitualMaterialsForCard(blsEntry.cardData) : null;
    const fmCombinableEntries = availableEntries.filter((e) => e.hasFmFusionPairs);
    const sampleCombinable = fmCombinableEntries[0];
    const samplePairs = sampleCombinable
      ? getFMCombinablePairsForCard(sampleCombinable.cardData, 4)
      : [];

    // Assert
    expect(expectedRitualCount).toBe(14);
    expect(ritualEntries).toHaveLength(expectedRitualCount);
    expect(ritualCards).toHaveLength(expectedRitualCount);
    expect(blsEntry).toBeDefined();
    expect(blsEntry?.cardData.namePt).toBe('Soldado do Lustro Negro');
    expect(blsEntry?.cardData.imageUrl).toContain('/5405694.jpg');
    expect(blsRecipe).not.toBeNull();
    expect(blsRecipe?.ritualSpell).toBe('Black Luster Ritual');
    expect(blsRecipe?.ritualSpellPt).toBe('Ritual do Lustro Negro');
    expect(blsRecipe?.materials.length).toBeGreaterThanOrEqual(2);
    expect(ritualEntries.every((e) => getRitualMaterialsForCard(e.cardData) !== null)).toBe(true);
    expect(fmCombinableEntries.length).toBeGreaterThan(20);
    expect(samplePairs.length).toBeGreaterThan(0);
    expect(samplePairs[0]).toHaveLength(2);
  });
});

interface MockProgressRow {
  user_id: string;
  star_chips: number;
  chest_card_ids: number[];
  duelist_stats: Record<string, unknown>;
  starter_deck_seed: number | null;
  updated_at?: string;
}

interface MockUserCardRow {
  user_id: string;
  card_id: number;
  quantity: number;
  updated_at?: string;
}

function createInMemorySupabaseMock(
  initialAuthUserId: string | null,
  options?: { progressWriteDelayMs?: number }
) {
  let currentAuthUserId = initialAuthUserId;
  const progressTable = new Map<string, MockProgressRow>();
  const userCardsTable = new Map<string, MockUserCardRow>();

  const cardKey = (userId: string, cardId: number) => `${userId}::${cardId}`;

  const client = {
    auth: {
      getSession: async () => ({
        data: {
          session: currentAuthUserId ? { user: { id: currentAuthUserId } } : null,
        },
        error: null,
      }),
      getUser: async () => ({
        data: {
          user: currentAuthUserId ? { id: currentAuthUserId } : null,
        },
        error: null,
      }),
    },
    from: (table: string) => {
      if (table === 'user_fm_progress') {
        return {
          upsert: async (payload: MockProgressRow) => {
            if (options?.progressWriteDelayMs) {
              await new Promise((resolve) => setTimeout(resolve, options.progressWriteDelayMs));
            }
            // Mirror PostgreSQL signed 32-bit INTEGER bounds (2147483647) on starter_deck_seed & star_chips
            const PG_INT32_MAX = 2147483647;
            const PG_INT32_MIN = -2147483648;
            if (
              payload.starter_deck_seed !== null &&
              (!Number.isInteger(payload.starter_deck_seed) ||
                payload.starter_deck_seed > PG_INT32_MAX ||
                payload.starter_deck_seed < PG_INT32_MIN)
            ) {
              return {
                data: null,
                error: {
                  code: '22003',
                  message: `value "${payload.starter_deck_seed}" is out of range for type integer`,
                },
              };
            }
            progressTable.set(payload.user_id, { ...payload });
            return { data: null, error: null };
          },
          select: () => ({
            eq: (_col: string, userId: string) => ({
              maybeSingle: async () => ({
                data: progressTable.get(userId) ?? null,
                error: null,
              }),
            }),
          }),
        };
      }

      if (table === 'user_cards') {
        return {
          upsert: async (payload: MockUserCardRow | MockUserCardRow[]) => {
            const rows = Array.isArray(payload) ? payload : [payload];
            for (const row of rows) {
              userCardsTable.set(cardKey(row.user_id, row.card_id), { ...row });
            }
            return { data: null, error: null };
          },
          select: () => ({
            eq: (_col: string, userId: string) => {
              const matched = Array.from(userCardsTable.values()).filter(
                (r) => r.user_id === userId
              );
              return Promise.resolve({ data: matched, error: null });
            },
          }),
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    },
  } as unknown as SupabaseClient;

  return {
    client,
    progressTable,
    userCardsTable,
    setAuthUserId: (id: string | null) => {
      currentAuthUserId = id;
    },
  };
}

describe('Supabase Per-User Star Chips & User Cards Inventory Persistence', () => {
  const storage = new Map<string, string>();
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    storage.clear();
    setFMProgressSupabaseClient(null);
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (key: string) => storage.get(key) ?? null,
          setItem: (key: string, val: string) => storage.set(key, val),
          removeItem: (key: string) => storage.delete(key),
          clear: () => storage.clear(),
        },
      },
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    setFMProgressSupabaseClient(null);
  });

  it('persists earned Star Chips per authenticated user_id and rejects cross-user writes', async () => {
    // Arrange
    const mock = createInMemorySupabaseMock(USER_A);
    setFMProgressSupabaseClient(mock.client);
    const rank = computeDuelRank({
      turns: 3,
      effectiveAttacks: 3,
      defensiveWins: 0,
      faceDownPlays: 0,
      fusions: 1,
      equips: 0,
      pureMagics: 0,
      triggeredTraps: 0,
      remainingCards: 34,
      remainingLifePoints: 8000,
      victory: 'LIFE_POINTS',
    });

    // Act
    const ownResult = await recordFreeDuelOutcomeAndSync(USER_A, 'seto', true, rank, {
      isGuest: false,
    });
    const crossUserAttempt = await recordFreeDuelOutcomeAndSync(USER_B, 'seto', true, rank, {
      isGuest: false,
    });

    // Assert
    expect(ownResult.syncedToCloud).toBe(true);
    expect(mock.progressTable.get(USER_A)?.star_chips).toBe(rank.starchips);
    expect(mock.progressTable.get(USER_A)?.user_id).toBe(USER_A);
    expect(crossUserAttempt.syncedToCloud).toBe(false);
    expect(mock.progressTable.has(USER_B)).toBe(false);
  });

  it('persists purchased cards into public.user_cards inventory and updates Star Chips in user_fm_progress', async () => {
    // Arrange
    const mock = createInMemorySupabaseMock(USER_A);
    setFMProgressSupabaseClient(mock.client);
    const shopEntries = buildUnifiedShopEntries();
    const mirrorForce = shopEntries.find((e) => e.cardData.id === '44095762')!;
    const blueEyes = shopEntries.find((e) => e.cardData.id === '89631139')!;

    saveFMProgress(
      USER_A,
      { ...loadFMProgress(USER_A, false), starChips: 2000 },
      false
    );

    // Act: Buy Mirror Force twice and Blue-Eyes once
    const firstBuy = await buyUnifiedShopCardAndSync(
      USER_A,
      mirrorForce.chestKey,
      mirrorForce.cardData.name,
      mirrorForce.starchipCost,
      { isGuest: false },
      { cardId: mirrorForce.cardData.id, password: mirrorForce.password }
    );
    const secondBuy = await buyUnifiedShopCardAndSync(
      USER_A,
      mirrorForce.chestKey,
      mirrorForce.cardData.name,
      mirrorForce.starchipCost,
      { isGuest: false },
      { cardId: mirrorForce.cardData.id, password: mirrorForce.password }
    );
    const blueEyesBuy = await buyUnifiedShopCardAndSync(
      USER_A,
      blueEyes.chestKey,
      blueEyes.cardData.name,
      blueEyes.starchipCost,
      { isGuest: false },
      { cardId: blueEyes.cardData.id, password: blueEyes.password }
    );

    // Assert
    const expectedBalance =
      2000 - mirrorForce.starchipCost * 2 - blueEyes.starchipCost;
    expect(firstBuy.ok && firstBuy.syncedToCloud && firstBuy.inventorySynced).toBe(true);
    expect(secondBuy.ok && secondBuy.syncedToCloud && secondBuy.inventorySynced).toBe(true);
    expect(blueEyesBuy.ok && blueEyesBuy.syncedToCloud && blueEyesBuy.inventorySynced).toBe(true);
    expect(mock.progressTable.get(USER_A)?.star_chips).toBe(expectedBalance);
    expect(mock.userCardsTable.get(`${USER_A}::44095762`)?.quantity).toBe(2);
    expect(mock.userCardsTable.get(`${USER_A}::89631139`)?.quantity).toBe(1);
    expect(resolveDatabaseCardId(mirrorForce.chestKey)).toBe(44095762);
    expect(resolveDatabaseCardId(blueEyes.chestKey)).toBe(89631139);
  });

  it('hydrates Star Chips and user_cards inventory from Supabase on fresh login and unlocks cards in DeckBuilder', async () => {
    // Arrange: Simulate fresh browser (empty localStorage) with existing DB rows for USER_A
    const mock = createInMemorySupabaseMock(USER_A);
    setFMProgressSupabaseClient(mock.client);
    mock.progressTable.set(USER_A, {
      user_id: USER_A,
      star_chips: 425,
      chest_card_ids: [],
      duelist_stats: { pegasus: { wins: 3, losses: 1, bestRank: 'A' } },
      starter_deck_seed: 99,
    });
    // Twin-Headed Thunder Dragon (54752875) & Mirror Force (44095762) stored in public.user_cards
    mock.userCardsTable.set(`${USER_A}::54752875`, {
      user_id: USER_A,
      card_id: 54752875,
      quantity: 2,
    });
    mock.userCardsTable.set(`${USER_A}::44095762`, {
      user_id: USER_A,
      card_id: 44095762,
      quantity: 1,
    });

    // Act
    const synced = await syncFMProgressFromSupabase(USER_A, false);
    const unlockedCards = getUnlockedDeckBuilderCards(USER_A, false);

    // Assert
    expect(synced.starChips).toBe(425);
    expect(synced.duelists.pegasus).toEqual({ wins: 3, losses: 1, bestRank: 'A' });
    expect(synced.chest[resolveChestKeyForDatabaseCardId(54752875)]).toBe(2);
    expect(synced.chest[resolveChestKeyForDatabaseCardId(44095762)]).toBe(1);
    expect(unlockedCards.some((c) => c.id === '44095762')).toBe(true);
    expect(unlockedCards.some((c) => c.name.toLowerCase().includes('twin-headed thunder dragon'))).toBe(true);
  });

  it('awaits in-flight Star Chips writes before reading on syncFMProgressFromSupabase (anti-race-condition regression)', async () => {
    // Arrange: DB currently holds 10 Star Chips and writes have 40ms network latency
    const mock = createInMemorySupabaseMock(USER_A, { progressWriteDelayMs: 40 });
    setFMProgressSupabaseClient(mock.client);
    mock.progressTable.set(USER_A, {
      user_id: USER_A,
      star_chips: 10,
      chest_card_ids: [],
      duelist_stats: {},
      starter_deck_seed: 7,
    });
    saveFMProgress(USER_A, { ...loadFMProgress(USER_A, false), starChips: 10 }, false);

    const rank = computeDuelRank({
      turns: 2,
      effectiveAttacks: 3,
      defensiveWins: 0,
      faceDownPlays: 0,
      fusions: 1,
      equips: 0,
      pureMagics: 0,
      triggeredTraps: 0,
      remainingCards: 35,
      remainingLifePoints: 8000,
      victory: 'LIFE_POINTS',
    });

    // Act: Fire duel win write and immediately trigger menu sync (as when clicking Exit to Menu right after winning)
    recordFreeDuelOutcome(USER_A, 'teana', true, rank, { isGuest: false });
    const syncedImmediately = await syncFMProgressFromSupabase(USER_A, false);
    await waitForPendingFMProgressWrites(USER_A);

    // Assert: Sync waited for the write and preserved the newly earned Star Chips
    expect(syncedImmediately.starChips).toBe(10 + rank.starchips);
    expect(mock.progressTable.get(USER_A)?.star_chips).toBe(10 + rank.starchips);
  });

  it('keeps starter_deck_seed within PostgreSQL int32 bounds even for high-bit UUIDs and legacy localStorage caches (regression)', async () => {
    // Arrange: UUID whose unsigned FNV-1a 32-bit hash exceeds 2147483647 (0x7fffffff)
    const HIGH_BIT_USER = '11111111-1111-4111-8111-111111111112';
    const mock = createInMemorySupabaseMock(HIGH_BIT_USER);
    setFMProgressSupabaseClient(mock.client);

    // Seed legacy localStorage entry containing an out-of-range uint32 starterDeckSeed (like 2421367436)
    storage.set(
      `ygo_fm_progress_${HIGH_BIT_USER}`,
      JSON.stringify({
        starChips: 150,
        chest: { 'dk:64389297': 1 },
        duelists: {},
        starterDeckSeed: 2421367436,
      })
    );

    const rank = computeDuelRank({
      turns: 3,
      effectiveAttacks: 3,
      defensiveWins: 0,
      faceDownPlays: 0,
      fusions: 1,
      equips: 0,
      pureMagics: 0,
      triggeredTraps: 0,
      remainingCards: 34,
      remainingLifePoints: 8000,
      victory: 'LIFE_POINTS',
    });

    // Act
    const loaded = loadFMProgress(HIGH_BIT_USER, false);
    const saved = await recordFreeDuelOutcomeAndSync(HIGH_BIT_USER, 'simon', true, rank, {
      isGuest: false,
    });
    const freshUserLoaded = loadFMProgress('33333333-3333-4333-8333-333333333333', false);

    // Assert
    expect(loaded.starterDeckSeed).toBeGreaterThanOrEqual(1);
    expect(loaded.starterDeckSeed).toBeLessThanOrEqual(2147483647);
    expect(freshUserLoaded.starterDeckSeed).toBeGreaterThanOrEqual(1);
    expect(freshUserLoaded.starterDeckSeed).toBeLessThanOrEqual(2147483647);
    expect(saved.syncedToCloud).toBe(true);
    expect(mock.progressTable.get(HIGH_BIT_USER)?.star_chips).toBe(150 + rank.starchips);
    expect(mock.progressTable.get(HIGH_BIT_USER)?.starter_deck_seed).toBeLessThanOrEqual(
      2147483647
    );
  });

  it('persists purchased Ritual Monsters into public.user_cards, hides them from Shop, and unlocks them under DeckBuilder RITUAL filter', async () => {
    // Arrange
    const mock = createInMemorySupabaseMock(USER_A);
    setFMProgressSupabaseClient(mock.client);
    const allEntries = buildUnifiedShopEntries();
    const bls = allEntries.find((e) => e.cardData.id === '5405694')!;
    expect(bls).toBeDefined();
    expect(bls.isRitual).toBe(true);
    saveFMProgress(USER_A, { ...loadFMProgress(USER_A, false), starChips: 1500 }, false);

    // Act
    const purchase = await buyUnifiedShopCardAndSync(
      USER_A,
      bls.chestKey,
      bls.cardData.name,
      bls.starchipCost,
      { isGuest: false },
      { cardId: bls.cardData.id, password: bls.password }
    );
    const remainingShop = filterAvailableShopEntries(allEntries, purchase.progress.chest);
    const unlockedRituals = filterCatalogByType(
      getUnlockedDeckBuilderCards(USER_A, false),
      'RITUAL'
    );

    // Simulate fresh browser hydration from Supabase
    storage.clear();
    const rehydrated = await syncFMProgressFromSupabase(USER_A, false);
    const rehydratedRituals = filterCatalogByType(
      getUnlockedDeckBuilderCards(USER_A, false),
      'RITUAL'
    );

    // Assert
    expect(purchase.ok && purchase.syncedToCloud && purchase.inventorySynced).toBe(true);
    expect(resolveDatabaseCardId(bls.chestKey)).toBe(5405694);
    expect(mock.userCardsTable.get(`${USER_A}::5405694`)?.quantity).toBe(1);
    expect(remainingShop.some((e) => e.cardData.id === '5405694')).toBe(false);
    expect(unlockedRituals.some((c) => c.id === '5405694')).toBe(true);
    expect(rehydrated.chest[bls.chestKey]).toBe(1);
    expect(rehydratedRituals.some((c) => c.id === '5405694')).toBe(true);
  });
});
