import type {
  CardData,
  CardEffectDefinition,
  CardEffectType,
} from '../../shared/types/card.types.js';

export type { CardData, CardEffectDefinition, CardEffectType };

export type BattlePosition = 'ATTACK' | 'DEFENSE';

export interface MonsterCard {
  id: string;
  name: string;
  level: number;
  attack: number;
  defense: number;
  position: BattlePosition;
}

export interface PlayerState {
  id: string;
  lifePoints: number;
  monsters: MonsterCard[];
}

export interface BattleResult {
  attackerDamageTaken: number;
  defenderDamageTaken: number;
  attackerDestroyed: boolean;
  defenderDestroyed: boolean;
}

export type DuelPhase = 'DRAW' | 'STANDBY' | 'MAIN1' | 'BATTLE' | 'MAIN2' | 'END';

export interface EquippedCardInfo {
  uid: string;
  id: string;
  name: string;
  namePt?: string;
  atkBonus: number;
  defBonus: number;
}

export interface CardInstance {
  uid: string; // Unique instance identifier in match
  data: CardData;
  position: BattlePosition;
  hasAttacked: boolean;
  hasChangedPositionThisTurn: boolean;
  turnSummoned: number;
  monstersDestroyedCount: number;
  hasAttackedDirectly: boolean;
  hasUsedEffectThisTurn?: boolean;
  isFaceDown?: boolean;
  turnSet?: number;
  tempAtkBoost?: number;
  tempDefBoost?: number;
  equippedCards?: EquippedCardInfo[];
}

export interface PlayerDuelState {
  id: string;
  nickname: string;
  lifePoints: number;
  deck: CardInstance[];
  hand: CardInstance[];
  monsterZones: (CardInstance | null)[]; // 5 zones
  spellTrapZones: (CardInstance | null)[]; // 5 zones
  graveyard: CardInstance[];
  hasNormalSummonedThisTurn: boolean;
  reverseTrapActive?: boolean;
  fusionCount?: number;
}

export type BattleActorSide = 'PLAYER' | 'BOT' | 'SYSTEM';

export type BattleActionType =
  | 'MATCH_START'
  | 'TURN_START'
  | 'TURN_END'
  | 'PHASE_CHANGE'
  | 'DRAW_CARD'
  | 'NORMAL_SUMMON'
  | 'TRIBUTE_SUMMON'
  | 'SET_MONSTER'
  | 'FUSION_SUCCESS'
  | 'FUSION_FAIL'
  | 'EQUIP_MONSTER'
  | 'SET_SPELL_TRAP'
  | 'ACTIVATE_SPELL'
  | 'ACTIVATE_TRAP'
  | 'FLIP_SUMMON'
  | 'POSITION_CHANGE'
  | 'MONSTER_EFFECT'
  | 'ATTACK_DIRECT'
  | 'ATTACK_MONSTER'
  | 'SURRENDER'
  | 'GAME_OVER';

export interface BattleCardSnapshot {
  id: string;
  name: string;
  type: string;
  level: number;
  attack: number;
  defense: number;
  zoneIndex?: number;
  position?: BattlePosition;
  isFaceDown?: boolean;
}

export interface BattleLogEventRecord {
  sequenceNo: number;
  turn: number;
  phase: DuelPhase | 'MAIN' | 'GAME_OVER';
  actorSide: BattleActorSide;
  actorName: string;
  actionType: BattleActionType;
  cardId?: string;
  cardName?: string;
  targetCardId?: string;
  targetCardName?: string;
  details: Record<string, unknown>;
  playerLpAfter: number;
  botLpAfter: number;
  message: string;
  timestampIso: string;
}

export type BattleLogEventInput = Omit<
  BattleLogEventRecord,
  'sequenceNo' | 'turn' | 'phase' | 'playerLpAfter' | 'botLpAfter' | 'timestampIso'
>;

export interface MatchTurnState {
  matchId: string;
  currentTurn: number;
  activePlayerId: string;
  phase: DuelPhase;
  isGameOver: boolean;
  winnerPlayerId: string | null;
  winReason: string | null;
  log: string[];
  events: BattleLogEventRecord[];
  startedAtIso: string;
}

export interface FlipEffectResult {
  cardName: string;
  action: string;
  targetCardUid?: string;
  targetName?: string;
  targetCardUids?: string[];
  targetNames?: string[];
}

export interface PositionChangeResult {
  success: boolean;
  flipped: boolean;
  flipEffect?: FlipEffectResult;
}

/**
 * Internal contract shared between DuelMatchSession and its domain sub-services.
 */
export interface DuelSessionContext {
  matchState: MatchTurnState;
  player1: PlayerDuelState;
  player2: PlayerDuelState;
  isWabokuActiveForPlayerId: string | null;
  getPendingDamageShield(): string | null;
  setPendingDamageShield(playerId: string | null): void;
  getActivePlayer(): PlayerDuelState;
  getOpponentPlayer(): PlayerDuelState;
  getEffectiveAttack(
    cardInstance: CardInstance,
    owner: PlayerDuelState,
    opponent: PlayerDuelState
  ): number;
  getEffectiveDefense(cardInstance: CardInstance): number;
  getRandomIntValue(maxExclusive: number): number;
  declareGameOver(winnerId: string, reason: string): void;
  log(message: string): void;
  recordEvent(event: BattleLogEventInput): void;
}
