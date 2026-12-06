/**
 * Strangler Fig facade preserving backward compatibility for @duel/duel-types.
 * Types now live in src/shared/types/card.types.ts and src/modules/duel/duel.types.ts.
 */
export type {
  BattlePosition,
  DuelPhase,
  CardEffectType,
  CardEffectDefinition,
  CardData,
  CardInstance,
  PlayerDuelState,
  MatchTurnState,
  FlipEffectResult,
  PositionChangeResult,
} from '../modules/duel/index.js';
