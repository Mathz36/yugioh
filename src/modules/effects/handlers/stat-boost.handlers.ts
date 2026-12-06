import type { CardInstance } from '../../../duel/duel-types.js';
import type {
  ActionExecutionContext,
  BoostAtkResult,
  BoostTrapResult,
} from '../effects.types.js';
import { matchesRaceOrType } from '../effects.utils.js';

/**
 * BOOST_ATK: Calculates continuous dynamic attack boost based on condition (e.g. Dragon monsters in opponent field / GY).
 * Face-down monsters on the field do not reveal their race and are not counted.
 */
export function handleBoostAtk(context: ActionExecutionContext): BoostAtkResult {
  const { cardInstance, opponent } = context;
  const effectDef = cardInstance.data.effectDefinition;

  if (!effectDef || effectDef.action !== 'BOOST_ATK') {
    return { bonus: 0 };
  }

  const boostValue = typeof effectDef.value === 'number' ? effectDef.value : 500;
  const condition = effectDef.condition;

  let targetRace = 'Dragon';
  if (typeof condition === 'object' && condition?.target_race) {
    targetRace = condition.target_race;
  } else if (typeof condition === 'string' && condition.includes('DRAGON')) {
    targetRace = 'Dragon';
  }

  const matchingOnField = opponent.monsterZones.filter(
    (m): m is CardInstance => m !== null && !m.isFaceDown && matchesRaceOrType(m, targetRace)
  ).length;

  const matchingInGY = opponent.graveyard.filter((m) => matchesRaceOrType(m, targetRace)).length;

  const totalMatching = matchingOnField + matchingInGY;
  return {
    bonus: totalMatching * boostValue,
  };
}

/**
 * BOOST_ATK_TRAP: Reinforcements (+500 temporary ATK until end of turn, never mutating card.data).
 */
export function handleBoostAtkTrap(context: ActionExecutionContext): BoostTrapResult {
  const { cardInstance, player, opponent, targetUids, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const boost = Number(cardInstance.data.effectDefinition?.value ?? 500);

  const target =
    targetUids && targetUids.length > 0
      ? player.monsterZones.find((m) => m?.uid === targetUids[0] && !m.isFaceDown) ||
        opponent.monsterZones.find((m) => m?.uid === targetUids[0] && !m.isFaceDown)
      : player.monsterZones.find((m) => m !== null && !m.isFaceDown);

  if (target) {
    target.tempAtkBoost = (target.tempAtkBoost ?? 0) + boost;
    const effectiveAtk = (target.data.attack || 0) + target.tempAtkBoost;
    const targetName = target.data.namePt || target.data.name;
    logFn?.(`🪤 ${cardName} aumentou o ATK de ${targetName} em +${boost} até o fim do turno! Novo ATK: ${effectiveAtk}.`);
    return { targetMonsterUid: target.uid, boost };
  }

  logFn?.(`🪤 ${cardName} foi ativado, mas não há monstros com a face para cima para receber o bônus.`);
  return { boost: 0 };
}

/**
 * BOOST_DEF_TRAP: Castle Walls (+500 temporary DEF until end of turn, never mutating card.data).
 */
export function handleBoostDefTrap(context: ActionExecutionContext): BoostTrapResult {
  const { cardInstance, player, opponent, targetUids, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const boost = Number(cardInstance.data.effectDefinition?.value ?? 500);

  const target =
    targetUids && targetUids.length > 0
      ? player.monsterZones.find((m) => m?.uid === targetUids[0] && !m.isFaceDown) ||
        opponent.monsterZones.find((m) => m?.uid === targetUids[0] && !m.isFaceDown)
      : player.monsterZones.find((m) => m !== null && !m.isFaceDown);

  if (target) {
    target.tempDefBoost = (target.tempDefBoost ?? 0) + boost;
    const effectiveDef = (target.data.defense || 0) + target.tempDefBoost;
    const targetName = target.data.namePt || target.data.name;
    logFn?.(`🪤 ${cardName} aumentou a DEF de ${targetName} em +${boost} até o fim do turno! Nova DEF: ${effectiveDef}.`);
    return { targetMonsterUid: target.uid, boost };
  }

  logFn?.(`🪤 ${cardName} foi ativado, mas não há monstros com a face para cima para receber o bônus.`);
  return { boost: 0 };
}
