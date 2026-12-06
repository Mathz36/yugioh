import { beforeEach, describe, expect, it } from 'vitest';
import {
  filterCatalogByType,
  getAllCatalogCards,
  getUnlockedDeckBuilderCards,
  localizeCardAttribute,
  localizeCardRace,
  localizeCardType,
  matchesLevelFilter,
  sortCatalogCards,
} from '../modules/deck-builder/catalog.utils';
import {
  buyShopCardForProfile,
  buyUnifiedShopCardForProfile,
  clearCachedFMProgress,
  decodeCardIdsToChest,
  encodeChestToCardIds,
  loadFMProgress,
  recordFreeDuelOutcome,
  saveFMProgress,
} from './fmProgress';
import { buildUnifiedShopEntries } from '../modules/shop/shop-catalog.utils';
import { computeDuelRank, getFMCardByName } from '../../../src/modules/free-duel/index.js';

describe('FM Progress, Chest Unlocking, Guest Blocking & Shared Shop/Inventory Filters', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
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
});
