import type { CardInstance } from '../duel/duel.types.js';
import type { DuelMatchSession } from '../duel/duel-match.session.js';
import type {
  BotBoostTrapReaction,
  BotSpellTrapActionResult,
  BotWabokuDecision,
} from './bot.types.js';
import {
  evaluateAndPlaySpellsAndTraps,
  evaluateNextSpellOrTrapAction,
} from './strategies/spell-trap.strategy.js';
import {
  checkPlayerReactionOnSummon,
  findBotBoostTrapReaction,
  shouldBotActivateWaboku,
  tryActivateMirrorForceOnAttack,
  tryActivateTrapHoleOnSummon,
} from './strategies/reaction.strategy.js';
import { evaluateAndSummon } from './strategies/summon.strategy.js';
import { evaluateAndEquip, evaluateAndFuse } from './strategies/fusion-equip.strategy.js';
import { executeAttacks } from './strategies/combat.strategy.js';

/**
 * AI Bot orchestrator delegating turn phases and reactions to dedicated strategy modules.
 */
export class DuelBot {
  public static executeTurn(session: DuelMatchSession): void {
    if (session.matchState.isGameOver) return;

    const bot = session.getActivePlayer();

    if (session.matchState.phase !== 'MAIN1') {
      session.matchState.phase = 'MAIN1';
    }

    this.evaluateAndPlaySpellsAndTraps(session);
    if (session.matchState.isGameOver) return;

    evaluateAndFuse(session);

    if (!bot.hasNormalSummonedThisTurn) {
      this.evaluateAndSummon(session);
    }

    evaluateAndEquip(session);

    this.evaluateAndPlaySpellsAndTraps(session);
    if (session.matchState.isGameOver) return;

    const currentPhase = session.nextPhase();

    if (currentPhase === 'BATTLE') {
      this.executeAttacks(session);
    }

    session.nextPhase(); // Move to MAIN2
    session.nextPhase(); // End turn, passing back to user
  }

  public static evaluateNextSpellOrTrapAction(
    session: DuelMatchSession
  ): BotSpellTrapActionResult | null {
    return evaluateNextSpellOrTrapAction(session);
  }

  public static evaluateAndPlaySpellsAndTraps(
    session: DuelMatchSession
  ): BotSpellTrapActionResult[] {
    return evaluateAndPlaySpellsAndTraps(session);
  }

  public static tryActivateTrapHoleOnSummon(
    session: DuelMatchSession,
    defenderPlayerId: string,
    summonedZoneIndex: number
  ): boolean {
    return tryActivateTrapHoleOnSummon(session, defenderPlayerId, summonedZoneIndex);
  }

  public static checkPlayerReactionOnSummon(
    session: DuelMatchSession,
    playerId: string,
    summonedMonsterZoneIndex: number
  ): { canActivate: boolean; trapZoneIndex: number; card?: CardInstance | null } {
    return checkPlayerReactionOnSummon(session, playerId, summonedMonsterZoneIndex);
  }

  public static tryActivateMirrorForceOnAttack(
    session: DuelMatchSession,
    defenderPlayerId: string
  ): { activated: boolean; destroyedUids: string[] } {
    return tryActivateMirrorForceOnAttack(session, defenderPlayerId);
  }

  public static shouldBotActivateWaboku(
    session: DuelMatchSession,
    attackerZoneIndex: number,
    targetZoneIndex: number | null
  ): BotWabokuDecision {
    return shouldBotActivateWaboku(session, attackerZoneIndex, targetZoneIndex);
  }

  public static findBotBoostTrapReaction(
    session: DuelMatchSession,
    attackerZoneIndex: number,
    targetZoneIndex: number | null
  ): BotBoostTrapReaction {
    return findBotBoostTrapReaction(session, attackerZoneIndex, targetZoneIndex);
  }

  public static evaluateAndSummon(
    session: DuelMatchSession
  ): { summonedCard: CardInstance; zoneIndex: number } | null {
    return evaluateAndSummon(session);
  }

  public static evaluateAndFuse(session: DuelMatchSession): boolean {
    return evaluateAndFuse(session);
  }

  public static evaluateAndEquip(session: DuelMatchSession): boolean {
    return evaluateAndEquip(session);
  }

  public static executeAttacks(session: DuelMatchSession): void {
    executeAttacks(session);
  }
}
