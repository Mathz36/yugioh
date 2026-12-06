/**
 * Strangler Fig facade preserving backward compatibility for @duel/duel-rule-engine.
 * Implementation now lives in src/modules/duel/rules.engine.ts.
 */
export type {
  BattlePosition,
  MonsterCard,
  PlayerState,
  BattleResult,
} from '../modules/duel/index.js';
export { DuelRuleEngine } from '../modules/duel/index.js';
