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
} from './effects.types.js';

export {
  matchesRaceOrType,
  resetFieldTransientState,
  sendMonsterToGraveyard,
} from './effects.utils.js';

export { ACTION_HANDLERS } from './action-registry.js';
