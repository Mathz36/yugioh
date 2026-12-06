/**
 * Strangler Fig facade preserving backward compatibility for @duel/starter-decks.
 * Implementation now lives in src/modules/catalog/starter-decks.data.ts.
 */
export {
  CLASSIC_CARDS,
  createYugiDeck,
  createKaibaDeck,
} from '../modules/catalog/index.js';
