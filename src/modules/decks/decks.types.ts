import type { SupabaseClient } from '@supabase/supabase-js';
import type { CardData } from '../../shared/types/card.types.js';
import type { StorageLike } from '../../shared/utils/memory-storage.js';

export type { StorageLike };

export const MAX_CUSTOM_DECKS = 3;
export const MAX_CARD_COPIES = 3;
export const STARTER_YUGI_DECK_ID = 'prebuilt-yugi-classic';
export const STARTER_KAIBA_DECK_ID = 'prebuilt-kaiba-classic';
export const LEGACY_STARTER_YUGI_ID = 'starter_yugi';
export const LEGACY_STARTER_KAIBA_ID = 'starter_kaiba';

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface DeckCardEntry {
  card: CardData;
  quantity: number;
  cardId?: string;
}

export interface DeckCardIdInput {
  cardId: string;
  quantity: number;
  card?: CardData;
}

export interface DeckModel {
  id: string;
  userId?: string;
  name: string;
  description?: string;
  isActive: boolean;
  isPrebuilt: boolean;
  cards: DeckCardEntry[];
  isMain?: boolean;
  isPreset?: boolean;
  isCustom?: boolean;
  cardEntries?: DeckCardEntry[];
  expandedCards?: CardData[];
  createdAt?: string;
  updatedAt?: string;
}

export interface UserDeck extends DeckModel {
  userId: string;
  isMain: boolean;
  isPreset: boolean;
  isCustom: boolean;
  cardEntries: DeckCardEntry[];
  expandedCards: CardData[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomDeckInput {
  id?: string;
  name: string;
  description?: string;
  isActive?: boolean;
  isMain?: boolean;
  cards?: Array<CardData | DeckCardEntry | DeckCardIdInput | string>;
  cardEntries?: Array<DeckCardEntry | DeckCardIdInput>;
}

export interface DeckServiceOptions {
  supabaseClient?: SupabaseClient | null;
  supabaseUrl?: string;
  supabaseKey?: string;
  storage?: StorageLike;
}

export interface StoredCustomDeckRecord {
  id: string;
  userId: string;
  name: string;
  description?: string;
  isActive: boolean;
  cards: DeckCardEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SharedLocalDeckStore {
  activeDeckId: string;
  customDecks: StoredCustomDeckRecord[];
}
