import { MemoryStorage, StorageLike } from '../../shared/utils/memory-storage.js';
import {
  SharedLocalDeckStore,
  STARTER_YUGI_DECK_ID,
  StoredCustomDeckRecord,
} from './decks.types.js';
import { canonicalizeStarterDeckId } from './decks.validator.js';

const fallbackMemoryStorage = new MemoryStorage();

/**
 * Local storage repository for user decks (localStorage with transparent MemoryStorage fallback).
 */
export class LocalDeckRepository {
  private readonly customStorage?: StorageLike;

  constructor(storage?: StorageLike) {
    this.customStorage = storage;
  }

  private getStorage(): StorageLike {
    if (this.customStorage) {
      return this.customStorage;
    }
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        return globalThis.localStorage;
      }
    } catch {
      // SecurityError or unavailable in environment
    }
    return fallbackMemoryStorage;
  }

  public getDeckStorageKey(userId: string): string {
    const cleanNick = userId && userId.trim() ? userId.trim().toLowerCase() : 'guest';
    return `ygo_decks_${cleanNick}`;
  }

  public load(userId: string): SharedLocalDeckStore {
    const defaultStore: SharedLocalDeckStore = {
      activeDeckId: STARTER_YUGI_DECK_ID,
      customDecks: [],
    };

    const storage = this.getStorage();
    const raw = storage.getItem(this.getDeckStorageKey(userId));
    if (!raw) return defaultStore;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaultStore;

      const customDecks: StoredCustomDeckRecord[] = Array.isArray(parsed.customDecks)
        ? parsed.customDecks.map((d: any) => ({
            id: String(d.id),
            userId: String(d.userId || userId),
            name: String(d.name || 'Deck Personalizado'),
            description: d.description ? String(d.description) : undefined,
            isActive: Boolean(d.isActive),
            cards: Array.isArray(d.cards)
              ? d.cards
              : Array.isArray(d.cardEntries)
                ? d.cardEntries
                : [],
            createdAt: String(d.createdAt || new Date().toISOString()),
            updatedAt: String(d.updatedAt || new Date().toISOString()),
          }))
        : [];

      return {
        activeDeckId:
          typeof parsed.activeDeckId === 'string'
            ? canonicalizeStarterDeckId(parsed.activeDeckId)
            : STARTER_YUGI_DECK_ID,
        customDecks,
      };
    } catch {
      return defaultStore;
    }
  }

  public save(userId: string, data: SharedLocalDeckStore): void {
    const storage = this.getStorage();
    storage.setItem(this.getDeckStorageKey(userId), JSON.stringify(data));
  }
}
