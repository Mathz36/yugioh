export type {
  StorageLike,
  DeckCardEntry,
  DeckCardIdInput,
  DeckModel,
  UserDeck,
  CustomDeckInput,
  DeckServiceOptions,
  StoredCustomDeckRecord,
  SharedLocalDeckStore,
} from './decks.types.js';

export {
  MAX_CUSTOM_DECKS,
  MAX_CARD_COPIES,
  STARTER_YUGI_DECK_ID,
  STARTER_KAIBA_DECK_ID,
  LEGACY_STARTER_YUGI_ID,
  LEGACY_STARTER_KAIBA_ID,
} from './decks.types.js';

export {
  resolveCardData,
  expandDeckCards,
  expandCardsFromEntries,
  compressCardsToEntries,
  buildStarterDecks,
  hydrateCustomDeck,
} from './decks.mapper.js';

export {
  normalizeUserId,
  canonicalizeStarterDeckId,
  isStarterDeckId,
  isSupabaseEligibleUserId,
  validateAndSanitizeDeckName,
  validateAndNormalizeCards,
} from './decks.validator.js';

export { LocalDeckRepository } from './decks.local.repository.js';
export { SupabaseDeckRepository } from './decks.supabase.repository.js';
export { DeckService, deckService } from './decks.service.js';
