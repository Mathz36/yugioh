import { beforeEach, describe, expect, it } from 'vitest';
import { loadFMProgress } from './fmProgress';
import {
  createDlcDeck,
  deleteDlcDeck,
  FM_DLC_STARTER_DECK_ID,
  getActiveDlcDeck,
  listDlcDecks,
  saveDlcDeck,
  setActiveDlcDeck,
  validateDlcDeck,
} from './fmDlcDecks';

class LocalStorageMock {
  private store = new Map<string, string>();
  getItem(key: string) { return this.store.get(key) ?? null; }
  setItem(key: string, value: string) { this.store.set(key, value); }
  removeItem(key: string) { this.store.delete(key); }
  clear() { this.store.clear(); }
}

describe('fmDlcDecks', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = new LocalStorageMock();
  });

  it('starts with the 40-card starter deck active', () => {
    // Arrange
    const progress = loadFMProgress('Leo', 3);
    // Act
    const { activeId, decks } = listDlcDecks('Leo', progress);
    const active = getActiveDlcDeck('Leo', progress);
    // Assert
    expect(activeId).toBe(FM_DLC_STARTER_DECK_ID);
    expect(decks).toHaveLength(1);
    expect(active.cards).toHaveLength(40);
  });

  it('accepts only exactly 40 cards', () => {
    const progress = loadFMProgress('Leo', 3);
    expect(validateDlcDeck(progress, progress.starterDeck)).toBeNull();
    expect(validateDlcDeck(progress, progress.starterDeck.slice(0, 39))).toMatch(/exatamente 40/);
  });

  it('refuses cards the chest does not hold', () => {
    // Arrange: Blue-eyes White Dragon (id 1) is never in a starter deck.
    const progress = loadFMProgress('Leo', 3);
    const cards = [...progress.starterDeck.slice(0, 39), 1];
    // Act
    const error = validateDlcDeck(progress, cards);
    // Assert
    expect(error).toMatch(/baú permite 0/);
  });

  it('a copied deck keeps only the copies the chest allows', () => {
    const progress = loadFMProgress('Leo', 3);
    const created = createDlcDeck('Leo', progress, 'Teste', [...progress.starterDeck, 1, 1]);
    expect('cards' in created && created.cards).toEqual(progress.starterDeck);
  });

  it('saves a valid deck, makes it active and falls back to the starter deck after deletion', () => {
    // Arrange
    const progress = loadFMProgress('Leo', 3);
    const created = createDlcDeck('Leo', progress, 'Meu', progress.starterDeck);
    if (!('id' in created)) throw new Error(created.error);
    // Act
    const error = saveDlcDeck('Leo', progress, { ...created, name: 'Meu deck' });
    setActiveDlcDeck('Leo', created.id);
    const activeName = getActiveDlcDeck('Leo', progress).name;
    deleteDlcDeck('Leo', created.id);
    // Assert
    expect(error).toBeNull();
    expect(activeName).toBe('Meu deck');
    expect(listDlcDecks('Leo', progress).activeId).toBe(FM_DLC_STARTER_DECK_ID);
  });
});
