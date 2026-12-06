import type { CardInstance, PlayerDuelState } from '../../duel/duel-types.js';

export type EffectiveAtkFn = (
  card: CardInstance,
  owner: PlayerDuelState,
  opponent: PlayerDuelState
) => number;

export interface ActionExecutionContext {
  cardInstance: CardInstance;
  player: PlayerDuelState;
  opponent: PlayerDuelState;
  targetUids?: string[];
  randomIntFn?: (maxExclusive: number) => number;
  logFn?: (message: string) => void;
  session?: {
    isWabokuActiveForPlayerId: string | null;
    [key: string]: any;
  };
}

export interface BoostAtkResult {
  bonus: number;
}

export interface DestroyMonsterResult {
  destroyedCardUids: string[];
  destroyedNames: string[];
}

export interface ReturnToHandResult {
  returnedCardUids: string[];
  returnedNames: string[];
}

export interface PreventDamageResult {
  prevented: boolean;
  discardedCardUid?: string;
}

export interface CoinTossClearResult {
  success: boolean;
  outcome: 'HEADS' | 'TAILS';
  destroyedUids: string[];
  burnDamage: number;
}

export interface GainLpResult {
  gainedLp: number;
}

export interface InflictDamageResult {
  damageDealt: number;
}

export interface DestroySpellTrapResult {
  destroyedCardUids: string[];
  destroyedNames: string[];
}

export interface DestroyAttackPositionResult {
  destroyedCardUids: string[];
  destroyedNames: string[];
}

export interface PreventBattleDamageResult {
  protected: boolean;
}

export interface DestroyOpponentMonstersResult {
  destroyedCardUids: string[];
  destroyedNames: string[];
}

export interface TriggerMirrorForceResult {
  destroyedCardUids: string[];
  destroyedNames: string[];
}

export interface WabokuShieldResult {
  activated: boolean;
  protectedPlayerId: string;
}

export interface BoostTrapResult {
  targetMonsterUid?: string;
  boost: number;
}

export type ActionHandlerResult =
  | BoostAtkResult
  | DestroyMonsterResult
  | ReturnToHandResult
  | PreventDamageResult
  | CoinTossClearResult
  | GainLpResult
  | InflictDamageResult
  | DestroySpellTrapResult
  | DestroyAttackPositionResult
  | PreventBattleDamageResult
  | DestroyOpponentMonstersResult
  | TriggerMirrorForceResult
  | WabokuShieldResult
  | BoostTrapResult;
