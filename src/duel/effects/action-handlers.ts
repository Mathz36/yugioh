/**
 * Strangler Fig facade preserving backward compatibility for src/duel/effects/action-handlers.
 * Implementation now lives in src/modules/effects/.
 */
export type {
  EffectiveAtkFn,
  ActionExecutionContext,
  BoostAtkResult,
  DestroyMonsterResult,
  ReturnToHandResult,
  PreventDamageResult,
  CoinTossClearResult,
  GainLpResult,
  InflictDamageResult,
  DestroySpellTrapResult,
  DestroyAttackPositionResult,
  PreventBattleDamageResult,
  DestroyOpponentMonstersResult,
  TriggerMirrorForceResult,
  WabokuShieldResult,
  BoostTrapResult,
  ActionHandlerResult,
} from '../../modules/effects/index.js';

export { ACTION_HANDLERS } from '../../modules/effects/index.js';
