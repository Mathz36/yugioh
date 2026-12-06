import type { CardInstance } from '../../duel/duel.types.js';
import type { DuelMatchSession } from '../../duel/duel-match.session.js';

/**
 * Evaluates all attack-eligible bot monsters and declares favorable attacks or direct attacks.
 */
export function executeAttacks(session: DuelMatchSession): void {
  const bot = session.getActivePlayer();
  const opponent = session.getOpponentPlayer();

  const botAttackers = bot.monsterZones
    .map((m, idx) => ({ card: m, index: idx }))
    .filter(
      (item): item is { card: CardInstance; index: number } =>
        item.card !== null &&
        item.card.position === 'ATTACK' &&
        !item.card.hasAttacked &&
        item.card.turnSummoned !== session.matchState.currentTurn
    )
    .sort(
      (a, b) =>
        session.getEffectiveAttack(b.card, bot, opponent) -
        session.getEffectiveAttack(a.card, bot, opponent)
    );

  for (const attacker of botAttackers) {
    if (session.matchState.isGameOver) break;

    const attackerAtk = session.getEffectiveAttack(attacker.card, bot, opponent);
    const opponentMonsters = opponent.monsterZones
      .map((m, idx) => ({ card: m, index: idx }))
      .filter((item): item is { card: CardInstance; index: number } => item.card !== null);

    if (opponentMonsters.length === 0) {
      session.declareAttack(attacker.index, null);
    } else {
      const vulnerableTarget = opponentMonsters.find(
        (target) =>
          (target.card.position === 'ATTACK' &&
            attackerAtk > session.getEffectiveAttack(target.card, opponent, bot)) ||
          (target.card.position === 'DEFENSE' &&
            attackerAtk > session.getEffectiveDefense(target.card))
      );

      if (vulnerableTarget) {
        session.declareAttack(attacker.index, vulnerableTarget.index);
      }
    }
  }
}
