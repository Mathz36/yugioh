import { ACTION_HANDLERS } from '../../effects/index.js';
import type { DuelSessionContext } from '../duel.types.js';

/**
 * Checks if the specified player has a PREVENT_DAMAGE hand trigger in their hand (e.g. Kuriboh).
 */
export function checkCanActivateKuriboh(
  ctx: DuelSessionContext,
  playerId: string
): boolean {
  const player = ctx.player1.id === playerId ? ctx.player1 : ctx.player2;
  return player.hand.some(
    (c) => c.data.effectDefinition?.action === 'PREVENT_DAMAGE'
  );
}

/**
 * Discards a PREVENT_DAMAGE monster from hand to GY and activates the pending battle damage shield.
 */
export function executeActivateKuriboh(
  ctx: DuelSessionContext,
  playerId: string
): boolean {
  if (ctx.matchState.isGameOver) return false;

  const player = ctx.player1.id === playerId ? ctx.player1 : ctx.player2;
  const kuribohCard = player.hand.find(
    (c) => c.data.effectDefinition?.action === 'PREVENT_DAMAGE'
  );

  if (!kuribohCard) {
    ctx.log(`${player.nickname} não possui Kuriboh na mão para ativar.`);
    return false;
  }

  const res = ACTION_HANDLERS.PREVENT_DAMAGE({
    cardInstance: kuribohCard,
    player,
    opponent: ctx.getOpponentPlayer(),
    logFn: (msg) => ctx.log(msg),
  });

  if (res.prevented) {
    ctx.setPendingDamageShield(player.id);
    const cardName = kuribohCard.data.namePt || kuribohCard.data.name;
    ctx.recordEvent({
      actorSide: player.id === ctx.player1.id ? 'PLAYER' : 'BOT',
      actorName: player.nickname,
      actionType: 'MONSTER_EFFECT',
      cardId: kuribohCard.data.id,
      cardName,
      details: { effectAction: 'PREVENT_DAMAGE', discardedFromHand: true },
      message: `${player.nickname} descartou ${cardName} da mão para anular o dano de batalha.`,
    });
  }

  return res.prevented;
}

/**
 * Activates COIN_TOSS_CLEAR ignition effect (e.g. Time Wizard).
 */
export function executeActivateTimeWizard(
  ctx: DuelSessionContext,
  zoneIndex: number
): {
  success: boolean;
  outcome: 'HEADS' | 'TAILS';
  destroyedUids: string[];
  burnDamage: number;
} {
  const failureResult = {
    success: false,
    outcome: 'TAILS' as const,
    destroyedUids: [],
    burnDamage: 0,
  };

  if (ctx.matchState.isGameOver) {
    return failureResult;
  }

  if (ctx.matchState.phase !== 'MAIN1' && ctx.matchState.phase !== 'MAIN2') {
    ctx.log('O efeito de Time Wizard só pode ser ativado durante a Fase Principal.');
    return failureResult;
  }

  if (zoneIndex < 0 || zoneIndex > 4) {
    ctx.log('Zona de monstro inválida.');
    return failureResult;
  }

  const player = ctx.getActivePlayer();
  const opponent = ctx.getOpponentPlayer();

  const timeWizardCard = player.monsterZones[zoneIndex];
  if (!timeWizardCard) {
    ctx.log('Nenhum monstro na zona para ativar o efeito.');
    return failureResult;
  }

  const isCoinTossEffect =
    timeWizardCard.data.effectDefinition?.action === 'COIN_TOSS_CLEAR';

  if (!isCoinTossEffect) {
    ctx.log('O monstro selecionado não é o Time Wizard.');
    return failureResult;
  }

  if (timeWizardCard.hasUsedEffectThisTurn) {
    ctx.log('Time Wizard só pode usar seu efeito uma vez por turno.');
    return failureResult;
  }

  timeWizardCard.hasUsedEffectThisTurn = true;

  const res = ACTION_HANDLERS.COIN_TOSS_CLEAR({
    cardInstance: timeWizardCard,
    player,
    opponent,
    randomIntFn: (max) => ctx.getRandomIntValue(max),
    logFn: (msg) => ctx.log(msg),
  });

  const cardName = timeWizardCard.data.namePt || timeWizardCard.data.name;
  ctx.recordEvent({
    actorSide: player.id === ctx.player1.id ? 'PLAYER' : 'BOT',
    actorName: player.nickname,
    actionType: 'MONSTER_EFFECT',
    cardId: timeWizardCard.data.id,
    cardName,
    details: {
      effectAction: 'COIN_TOSS_CLEAR',
      zoneIndex,
      coinOutcome: res.outcome,
      destroyedCount: res.destroyedUids.length,
      burnDamage: res.burnDamage,
    },
    message: `${player.nickname} ativou ${cardName}: resultado ${res.outcome} (${res.destroyedUids.length} monstros destruídos${res.burnDamage > 0 ? `, ${res.burnDamage} de dano` : ''}).`,
  });

  if (player.lifePoints <= 0) {
    ctx.declareGameOver(
      opponent.id,
      `Os Pontos de Vida de ${player.nickname} chegaram a 0 pela explosão de Time Wizard!`
    );
  }

  return {
    success: res.success,
    outcome: res.outcome,
    destroyedUids: res.destroyedUids,
    burnDamage: res.burnDamage,
  };
}
