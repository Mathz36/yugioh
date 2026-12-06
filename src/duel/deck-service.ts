/**
 * Strangler Fig facade preserving backward compatibility for @duel/deck-service.
 * Implementation now lives in src/modules/decks/.
 */
export type {
  StorageLike,
  DeckCardEntry,
  DeckCardIdInput,
  DeckModel,
  UserDeck,
  CustomDeckInput,
  DeckServiceOptions,
} from '../modules/decks/index.js';

export {
  MAX_CUSTOM_DECKS,
  MAX_CARD_COPIES,
  STARTER_YUGI_DECK_ID,
  STARTER_KAIBA_DECK_ID,
  LEGACY_STARTER_YUGI_ID,
  LEGACY_STARTER_KAIBA_ID,
  DeckService,
  deckService,
} from '../modules/decks/index.js';
