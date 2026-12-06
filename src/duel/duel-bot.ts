/**
 * Strangler Fig facade preserving backward compatibility for @duel/duel-bot.
 * Implementation now lives in src/modules/bot/.
 */
export type {
  BotDestroyedCardHint,
  BotSpellTrapActionResult,
} from '../modules/bot/index.js';

export { BOT_ACTION_DELAY_MS, DuelBot } from '../modules/bot/index.js';
