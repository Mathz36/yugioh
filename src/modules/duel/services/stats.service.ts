import { ACTION_HANDLERS } from '../../effects/index.js';
import type {
  CardInstance,
  DuelSessionContext,
  PlayerDuelState,
} from '../duel.types.js';

/**
 * Calculates the dynamic effective ATK of a monster on the field,
 * applying temporary boosts and continuous effects strictly via effectDefinition/effectType.
 */
export function calculateEffectiveAttack(
  cardInstance: CardInstance,
  owner: PlayerDuelState,
  opponent: PlayerDuelState
): number {
  let effectiveAtk = (cardInstance.data.attack ?? 0) + (cardInstance.tempAtkBoost ?? 0);

  if (
    cardInstance.data.effectDefinition?.action === 'BOOST_ATK' ||
    cardInstance.data.effectType === 'CONTINUOUS'
  ) {
    const res = ACTION_HANDLERS.BOOST_ATK({
      cardInstance,
      player: owner,
      opponent,
    });
    effectiveAtk += res.bonus;
  }

  return effectiveAtk;
}

/**
 * Calculates the dynamic effective DEF of a monster on the field, including temporary end-of-turn boosts.
 */
export function calculateEffectiveDefense(cardInstance: CardInstance): number {
  return (cardInstance.data.defense ?? 0) + (cardInstance.tempDefBoost ?? 0);
}

/**
 * Returns all face-up opponent monsters tied for the lowest effective ATK (used by Fissure tie-break selection).
 */
export function findLowestAtkOpponentMonsters(
  ctx: DuelSessionContext,
  casterPlayerId: string
): { card: CardInstance; zoneIndex: number; effectiveAtk: number }[] {
  const caster = ctx.player1.id === casterPlayerId ? ctx.player1 : ctx.player2;
  const opponent = ctx.player1.id === casterPlayerId ? ctx.player2 : ctx.player1;

  const faceUp = opponent.monsterZones
    .map((card, zoneIndex) =>
      card && !card.isFaceDown
        ? { card, zoneIndex, effectiveAtk: ctx.getEffectiveAttack(card, opponent, caster) }
        : null
    )
    .filter(
      (item): item is { card: CardInstance; zoneIndex: number; effectiveAtk: number } =>
        item !== null
    );

  if (faceUp.length === 0) return [];
  const minAtk = Math.min(...faceUp.map((item) => item.effectiveAtk));
  return faceUp.filter((item) => item.effectiveAtk === minAtk);
}
