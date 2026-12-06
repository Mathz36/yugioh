import type { CardInstance } from '../duel/duel.types.js';

/** Default pacing delay (ms) between consecutive AI bot actions for human readability. */
export const BOT_ACTION_DELAY_MS = 2000;

export interface BotDestroyedCardHint {
  uid: string;
  zoneIndex: number;
  name: string;
  namePt?: string;
}

export interface BotSpellTrapActionResult {
  kind: 'ACTIVATE_SPELL' | 'SET_TRAP';
  card: CardInstance;
  action: string;
  zoneIndex?: number;
  destroyedOpponentMonsters: BotDestroyedCardHint[];
  destroyedBotMonsters: BotDestroyedCardHint[];
  destroyedOpponentSpellTraps: BotDestroyedCardHint[];
  cardsDrawn?: number;
  lpGained?: number;
  damageDealt?: number;
}

export interface BotWabokuDecision {
  shouldActivate: boolean;
  trapZoneIndex: number;
  trapCard?: CardInstance;
}

export interface BotBoostTrapReaction {
  shouldActivate: boolean;
  action?: 'BOOST_ATK_TRAP' | 'BOOST_DEF_TRAP';
  trapCard?: CardInstance;
  targetMonster?: CardInstance;
  boost?: number;
}
