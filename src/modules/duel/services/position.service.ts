import { ACTION_HANDLERS } from '../../effects/index.js';
import type {
  DuelSessionContext,
  PositionChangeResult,
} from '../duel.types.js';

/**
 * Changes a monster's battle position (ATK <-> DEF) or performs a Flip Summon
 * on a face-down monster set on a previous turn, dispatching any FLIP effect declaratively.
 */
export function executeChangeMonsterPosition(
  ctx: DuelSessionContext,
  zoneIndex: number,
  selectedTargetUids?: string[]
): PositionChangeResult {
  if (ctx.matchState.isGameOver) {
    return { success: false, flipped: false };
  }
  if (ctx.matchState.phase !== 'MAIN1' && ctx.matchState.phase !== 'MAIN2') {
    ctx.log(
      'A posição de batalha só pode ser alterada durante a Fase Principal (antes ou depois da Batalha).'
    );
    return { success: false, flipped: false };
  }

  const player = ctx.getActivePlayer();
  const opponent = ctx.getOpponentPlayer();
  const monster = player.monsterZones[zoneIndex];
  if (!monster) {
    ctx.log('Nenhum monstro na zona para alterar posição.');
    return { success: false, flipped: false };
  }

  if (monster.hasAttacked) {
    ctx.log('Um monstro que já atacou não pode mudar de posição neste turno.');
    return { success: false, flipped: false };
  }

  if (monster.isFaceDown && monster.turnSet === ctx.matchState.currentTurn) {
    ctx.log(
      '⏳ Um monstro baixado para baixo só pode ser virado de face para cima a partir do próximo turno.'
    );
    return { success: false, flipped: false };
  }

  if (monster.isFaceDown) {
    monster.isFaceDown = false;
    monster.position = 'ATTACK';
    monster.hasChangedPositionThisTurn = true;
    const cardName = monster.data.namePt || monster.data.name;
    ctx.log(
      `✨ INVOCAÇÃO POR VIRAR (FLIP)! ${player.nickname} revelou ${cardName} em Posição de Ataque!`
    );

    let flipEffect: PositionChangeResult['flipEffect'];

    if (
      monster.data.effectType === 'FLIP' ||
      monster.data.effectDefinition?.trigger === 'FLIP'
    ) {
      const action = monster.data.effectDefinition?.action;

      if (action === 'DESTROY_MONSTER') {
        const res = ACTION_HANDLERS.DESTROY_MONSTER(
          {
            cardInstance: monster,
            player,
            opponent,
            targetUids: selectedTargetUids,
            logFn: (msg) => ctx.log(msg),
          },
          (c, own, opp) => ctx.getEffectiveAttack(c, own, opp)
        );

        flipEffect = {
          cardName,
          action: 'DESTROY_MONSTER',
          targetCardUid: res.destroyedCardUids[0],
          targetName: res.destroyedNames[0],
          targetCardUids: res.destroyedCardUids,
          targetNames: res.destroyedNames,
        };
      } else if (action === 'RETURN_TO_HAND') {
        const res = ACTION_HANDLERS.RETURN_TO_HAND(
          {
            cardInstance: monster,
            player,
            opponent,
            targetUids: selectedTargetUids,
            logFn: (msg) => ctx.log(msg),
          },
          (c, own, opp) => ctx.getEffectiveAttack(c, own, opp)
        );

        flipEffect = {
          cardName,
          action: 'RETURN_TO_HAND',
          targetCardUid: res.returnedCardUids[0],
          targetName: res.returnedNames.join(', '),
          targetCardUids: res.returnedCardUids,
          targetNames: res.returnedNames,
        };
      } else if (action === 'GAIN_LP') {
        ACTION_HANDLERS.GAIN_LP({
          cardInstance: monster,
          player,
          opponent,
          logFn: (msg) => ctx.log(msg),
        });
        flipEffect = {
          cardName,
          action: 'GAIN_LP',
        };
      } else if (action === 'INFLICT_DAMAGE') {
        ACTION_HANDLERS.INFLICT_DAMAGE({
          cardInstance: monster,
          player,
          opponent,
          logFn: (msg) => ctx.log(msg),
        });
        if (opponent.lifePoints <= 0) {
          ctx.declareGameOver(
            player.id,
            `Os Pontos de Vida de ${opponent.nickname} chegaram a 0!`
          );
        }
        flipEffect = {
          cardName,
          action: 'INFLICT_DAMAGE',
        };
      } else if (action === 'DESTROY_SPELL_TRAP') {
        const res = ACTION_HANDLERS.DESTROY_SPELL_TRAP({
          cardInstance: monster,
          player,
          opponent,
          targetUids: selectedTargetUids,
          logFn: (msg) => ctx.log(msg),
        });
        flipEffect = {
          cardName,
          action: 'DESTROY_SPELL_TRAP',
          targetCardUid: res.destroyedCardUids[0],
          targetName: res.destroyedNames[0],
          targetCardUids: res.destroyedCardUids,
          targetNames: res.destroyedNames,
        };
      }
    }

    ctx.recordEvent({
      actorSide: player.id === ctx.player1.id ? 'PLAYER' : 'BOT',
      actorName: player.nickname,
      actionType: 'FLIP_SUMMON',
      cardId: monster.data.id,
      cardName,
      targetCardId: flipEffect?.targetCardUid,
      targetCardName: flipEffect?.targetName,
      details: {
        zoneIndex,
        positionAfter: monster.position,
        flipEffect: flipEffect ?? null,
      },
      message: `${player.nickname} realizou Invocação por Virar (FLIP) de ${cardName}${flipEffect ? ` (efeito: ${flipEffect.action}${flipEffect.targetName ? ` -> ${flipEffect.targetName}` : ''})` : ''}.`,
    });

    return { success: true, flipped: true, flipEffect };
  }

  const previousPosition = monster.position;
  monster.position = monster.position === 'ATTACK' ? 'DEFENSE' : 'ATTACK';
  monster.hasChangedPositionThisTurn = true;

  const cardName = monster.data.namePt || monster.data.name;
  const newPosName =
    monster.position === 'ATTACK'
      ? 'Posição de Ataque (Vertical)'
      : 'Posição de Defesa (Horizontal)';
  ctx.log(`🔄 ${player.nickname} alterou ${cardName} para ${newPosName}.`);
  ctx.recordEvent({
    actorSide: player.id === ctx.player1.id ? 'PLAYER' : 'BOT',
    actorName: player.nickname,
    actionType: 'POSITION_CHANGE',
    cardId: monster.data.id,
    cardName,
    details: {
      zoneIndex,
      fromPosition: previousPosition,
      toPosition: monster.position,
    },
    message: `${player.nickname} alterou ${cardName} de ${previousPosition} para ${monster.position}.`,
  });
  return { success: true, flipped: false };
}
