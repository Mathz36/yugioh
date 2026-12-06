import type {
  ActionExecutionContext,
  PreventBattleDamageResult,
  PreventDamageResult,
  WabokuShieldResult,
} from '../effects.types.js';

/**
 * PREVENT_DAMAGE: Discards trigger card from hand to prevent incoming battle damage (e.g. Kuriboh).
 */
export function handlePreventDamage(context: ActionExecutionContext): PreventDamageResult {
  const { cardInstance, player, logFn } = context;
  const handIndex = player.hand.findIndex((c) => c.uid === cardInstance.uid);

  if (handIndex === -1) {
    return { prevented: false };
  }

  const [discarded] = player.hand.splice(handIndex, 1);
  player.graveyard.push(discarded);

  const cardName = discarded.data.namePt || discarded.data.name;
  logFn?.(`🤎 EFEITO ATIVADO DA MÃO! ${player.nickname} descartou ${cardName} para o Cemitério! O dano de batalha foi anulado!`);

  return {
    prevented: true,
    discardedCardUid: discarded.uid,
  };
}

/**
 * WABOKU_SHIELD: Activates the session immunity flag (isWabokuActiveForPlayerId)
 * to protect all player's monsters from battle destruction and make battle damage 0 until end of turn.
 */
export function handleWabokuShield(context: ActionExecutionContext): WabokuShieldResult {
  const { cardInstance, player, session, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;

  if (session) {
    session.isWabokuActiveForPlayerId = player.id;
  }

  logFn?.(`🛡️ WABOKU ATIVADO! ${cardName} criou um escudo sagrado! Os monstros e Pontos de Vida de ${player.nickname} não sofrerão dano de batalha nem serão destruídos em combate até o fim do turno!`);

  return { activated: true, protectedPlayerId: player.id };
}

export function handlePreventBattleDamage(context: ActionExecutionContext): PreventBattleDamageResult {
  handleWabokuShield(context);
  return { protected: true };
}
