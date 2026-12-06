import { describe, expect, it } from 'vitest';
import { findFMCardByName, getFMRecordKind } from './fm-database.js';
import { addToChest, formatPassword, getChestCount, lookupShopCard, purchaseCard } from './shop.js';
import { FM_STARTER_DECK_SIZE, generateFMStarterDeck, getStarterDeckPools } from './starter-deck.js';

const card = (name: string) => findFMCardByName(name)!;

describe('password shop', () => {
  it('uses the original Star Chip prices', () => {
    // Arrange / Act / Assert
    expect(card('Mystical Elf').starchipCost).toBe(160);
    expect(card('Hitotsu-me Giant').starchipCost).toBe(70);
    expect(card('Forest').starchipCost).toBe(55);
  });

  it('does not sell cards the game never sold', () => {
    expect(card('Blue-eyes White Dragon').starchipCost).toBeNull();
    const result = purchaseCard(999999, {}, card('Blue-eyes White Dragon'));
    expect(result).toMatchObject({ ok: false, reason: 'NOT_FOR_SALE' });
  });

  it('finds a card by password with or without leading zeros, or by name', () => {
    expect(lookupShopCard('15025844')?.name).toBe('Mystical Elf');
    expect(lookupShopCard('  mystical elf ')?.name).toBe('Mystical Elf');
    expect(lookupShopCard('00000000')).toBeUndefined();
    expect(formatPassword(card('Mystical Elf'))).toBe('15025844');
  });

  it('deducts the price and adds one copy to the chest', () => {
    // Arrange
    const elf = card('Mystical Elf');
    // Act
    const result = purchaseCard(200, { [String(elf.id)]: 1 }, elf);
    // Assert
    expect(result).toEqual({ ok: true, balance: 40, chest: { [String(elf.id)]: 2 } });
  });

  it('refuses when the balance is short', () => {
    const result = purchaseCard(159, {}, card('Mystical Elf'));
    expect(result).toMatchObject({ ok: false, reason: 'NOT_ENOUGH', message: 'Faltam 1 Star Chips.' });
  });

  it('adds dealt cards to the chest', () => {
    const elf = card('Mystical Elf');
    expect(getChestCount(addToChest({}, [elf, elf]), elf)).toBe(2);
  });
});

describe('starter deck', () => {
  it('deals 40 cards with the original pool counts and no fourth copy', () => {
    // Act
    const deck = generateFMStarterDeck(42);
    // Assert
    expect(deck).toHaveLength(FM_STARTER_DECK_SIZE);
    const kinds = deck.map(getFMRecordKind);
    expect(kinds.filter((kind) => kind === 'MONSTER')).toHaveLength(37);
    expect(deck.filter((item) => item.name === 'Dark Hole' || item.name === 'Raigeki')).toHaveLength(1);
    expect(kinds.filter((kind) => kind === 'FIELD')).toHaveLength(1);
    expect(kinds.filter((kind) => kind === 'EQUIP')).toHaveLength(1);
    const copies = new Map<number, number>();
    deck.forEach((item) => copies.set(item.id, (copies.get(item.id) ?? 0) + 1));
    expect(Math.max(...copies.values())).toBeLessThanOrEqual(3);
  });

  it('is deterministic per seed and differs across seeds', () => {
    expect(generateFMStarterDeck(7).map((c) => c.id)).toEqual(generateFMStarterDeck(7).map((c) => c.id));
    expect(generateFMStarterDeck(7).map((c) => c.id)).not.toEqual(generateFMStarterDeck(8).map((c) => c.id));
  });

  it('keeps monsters inside their ATK+DEF bands', () => {
    const [weak, mid, good, strong] = getStarterDeckPools();
    expect(weak.cards.every(({ record }) => record.attack + record.defense <= 1050)).toBe(true);
    expect(mid.cards.every(({ record }) => record.attack + record.defense >= 1100 && record.attack + record.defense <= 1550)).toBe(true);
    expect(good.draws).toBe(4);
    expect(strong.draws).toBe(1);
  });
});
