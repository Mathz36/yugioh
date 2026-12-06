import type { CardInstance } from '../../duel/duel.types.js';
import type { DuelMatchSession } from '../../duel/duel-match.session.js';
import type { BotBoostTrapReaction, BotWabokuDecision } from '../bot.types.js';

/**
 * Auto-activates Trap Hole on summon strictly for the AI Bot (player2).
 */
export function tryActivateTrapHoleOnSummon(
  session: DuelMatchSession,
  defenderPlayerId: string,
  summonedZoneIndex: number
): boolean {
  if (defenderPlayerId !== session.player2.id) {
    return false;
  }

  const attackerPlayer = session.player1;
  const summonedMonster = attackerPlayer.monsterZones[summonedZoneIndex];
  if (!summonedMonster || summonedMonster.isFaceDown) return false;

  const check = session.canActivateTrapHole(summonedMonster, defenderPlayerId);
  if (check.canActivate && check.trapZoneIndex !== -1) {
    return session.activateTrapHole(defenderPlayerId, check.trapZoneIndex, summonedZoneIndex);
  }
  return false;
}

/**
 * Pure query method checking whether a player has a Trap reaction on opponent's face-up summon.
 */
export function checkPlayerReactionOnSummon(
  session: DuelMatchSession,
  playerId: string,
  summonedMonsterZoneIndex: number
): { canActivate: boolean; trapZoneIndex: number; card?: CardInstance | null } {
  const reactingPlayer = session.player1.id === playerId ? session.player1 : session.player2;
  const opponentPlayer = session.player1.id === playerId ? session.player2 : session.player1;

  if (
    summonedMonsterZoneIndex < 0 ||
    summonedMonsterZoneIndex >= opponentPlayer.monsterZones.length
  ) {
    return { canActivate: false, trapZoneIndex: -1 };
  }

  const summonedMonster = opponentPlayer.monsterZones[summonedMonsterZoneIndex];
  if (!summonedMonster || summonedMonster.isFaceDown) {
    return { canActivate: false, trapZoneIndex: -1 };
  }

  const check = session.canActivateTrapHole(summonedMonster, playerId);
  if (check.canActivate && check.trapZoneIndex !== -1) {
    return {
      canActivate: true,
      trapZoneIndex: check.trapZoneIndex,
      card: reactingPlayer.spellTrapZones[check.trapZoneIndex] ?? null,
    };
  }

  return { canActivate: false, trapZoneIndex: -1 };
}

/**
 * Auto-activates Mirror Force on attack strictly for the AI Bot (player2).
 */
export function tryActivateMirrorForceOnAttack(
  session: DuelMatchSession,
  defenderPlayerId: string
): { activated: boolean; destroyedUids: string[] } {
  if (defenderPlayerId !== session.player2.id) {
    return { activated: false, destroyedUids: [] };
  }

  const check = session.canActivateMirrorForce(defenderPlayerId);
  if (check.canActivate && check.trapZoneIndex !== -1) {
    const attacker = session.player1;
    const attackMonsters = attacker.monsterZones.filter(
      (m): m is CardInstance => m !== null && m.position === 'ATTACK'
    );
    const destroyedUids = attackMonsters.map((m) => m.uid);

    const success = session.activateMirrorForce(defenderPlayerId, check.trapZoneIndex);
    return { activated: success, destroyedUids };
  }
  return { activated: false, destroyedUids: [] };
}

/**
 * Evaluates whether the AI Bot (player2) should activate a ready Waboku in response to an incoming attack.
 */
export function shouldBotActivateWaboku(
  session: DuelMatchSession,
  attackerZoneIndex: number,
  targetZoneIndex: number | null
): BotWabokuDecision {
  const bot = session.player2;
  const player = session.player1;
  if (session.isWabokuActiveForPlayerId === bot.id) {
    return { shouldActivate: false, trapZoneIndex: -1 };
  }
  const check = session.canActivateWaboku(bot.id);
  if (!check.canActivate || check.trapZoneIndex === -1) {
    return { shouldActivate: false, trapZoneIndex: -1 };
  }
  const attacker = player.monsterZones[attackerZoneIndex];
  if (!attacker) return { shouldActivate: false, trapZoneIndex: -1 };
  const atkEff = session.getEffectiveAttack(attacker, player, bot);

  if (targetZoneIndex === null) {
    const worthBlocking = atkEff >= 1000 || atkEff >= bot.lifePoints;
    return worthBlocking
      ? {
          shouldActivate: true,
          trapZoneIndex: check.trapZoneIndex,
          trapCard: bot.spellTrapZones[check.trapZoneIndex] ?? undefined,
        }
      : { shouldActivate: false, trapZoneIndex: -1 };
  }

  const defender = bot.monsterZones[targetZoneIndex];
  if (!defender) return { shouldActivate: false, trapZoneIndex: -1 };
  const wouldDestroy =
    defender.position === 'ATTACK'
      ? atkEff >= session.getEffectiveAttack(defender, bot, player)
      : atkEff > session.getEffectiveDefense(defender);
  return wouldDestroy
    ? {
        shouldActivate: true,
        trapZoneIndex: check.trapZoneIndex,
        trapCard: bot.spellTrapZones[check.trapZoneIndex] ?? undefined,
      }
    : { shouldActivate: false, trapZoneIndex: -1 };
}

/**
 * Evaluates whether the AI Bot (player2) should activate Reinforcements or Castle Walls on its attacked face-up monster.
 */
export function findBotBoostTrapReaction(
  session: DuelMatchSession,
  attackerZoneIndex: number,
  targetZoneIndex: number | null
): BotBoostTrapReaction {
  if (targetZoneIndex === null) return { shouldActivate: false };
  const bot = session.player2;
  const player = session.player1;
  const attacker = player.monsterZones[attackerZoneIndex];
  const defender = bot.monsterZones[targetZoneIndex];
  if (!attacker || !defender || defender.isFaceDown) return { shouldActivate: false };

  const atkEff = session.getEffectiveAttack(attacker, player, bot);

  if (defender.position === 'ATTACK') {
    const check = session.canActivateBoostTrap(bot.id, 'BOOST_ATK_TRAP');
    if (check.canActivate && check.card) {
      const boost = Number(check.card.data.effectDefinition?.value ?? 500);
      const defAtk = session.getEffectiveAttack(defender, bot, player);
      if (atkEff >= defAtk && defAtk + boost >= atkEff) {
        return {
          shouldActivate: true,
          action: 'BOOST_ATK_TRAP',
          trapCard: check.card,
          targetMonster: defender,
          boost,
        };
      }
    }
  } else if (defender.position === 'DEFENSE') {
    const check = session.canActivateBoostTrap(bot.id, 'BOOST_DEF_TRAP');
    if (check.canActivate && check.card) {
      const boost = Number(check.card.data.effectDefinition?.value ?? 500);
      const defVal = session.getEffectiveDefense(defender);
      if (atkEff > defVal && defVal + boost >= atkEff) {
        return {
          shouldActivate: true,
          action: 'BOOST_DEF_TRAP',
          trapCard: check.card,
          targetMonster: defender,
          boost,
        };
      }
    }
  }

  return { shouldActivate: false };
}
