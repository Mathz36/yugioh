import { ACTION_HANDLERS } from '../../effects/index.js';
import type {
  CardInstance,
  DuelSessionContext,
  MonsterCard,
} from '../duel.types.js';
import { DuelRuleEngine } from '../rules.engine.js';
import { resolveFMAttackTrapOnAttack } from '../../free-duel/fm-traps.js';
import {
  checkCanActivateMirrorForce,
  executeActivateMirrorForce,
} from './trap.service.js';

/**
 * Resolves attack declarations: optional Mirror Force reaction, direct attacks,
 * FLIP priority resolution, Waboku/Kuriboh shields, battle damage, and game over checks.
 */
export function executeDeclareAttack(
  ctx: DuelSessionContext,
  attackerZoneIndex: number,
  targetZoneIndex: number | null,
  selectedDefenderTargetUids?: string[],
  triggerMirrorForceTrapIndex?: number
): boolean {
  if (ctx.matchState.isGameOver) return false;
  if (ctx.matchState.currentTurn === 1) {
    ctx.log('Não há Fase de Batalha no primeiro turno do duelo.');
    return false;
  }
  if (ctx.matchState.phase !== 'BATTLE') {
    ctx.log('Você só pode declarar ataques durante a Fase de Batalha.');
    return false;
  }

  const attackerPlayer = ctx.getActivePlayer();
  const defenderPlayer = ctx.getOpponentPlayer();

  const attackingCard = attackerPlayer.monsterZones[attackerZoneIndex];
  if (!attackingCard) {
    ctx.log('Nenhum monstro na zona atacante.');
    return false;
  }

  if (attackingCard.position !== 'ATTACK') {
    ctx.log('Monstros em Posição de Defesa não podem atacar.');
    return false;
  }

  if (attackingCard.hasAttacked) {
    ctx.log(`${attackingCard.data.namePt || attackingCard.data.name} já atacou neste turno.`);
    return false;
  }

  const opponentMonsters = defenderPlayer.monsterZones.filter(
    (m): m is CardInstance => m !== null
  );
  const attackerName = attackingCard.data.namePt || attackingCard.data.name;

  const attackerEffectiveAtk = ctx.getEffectiveAttack(
    attackingCard,
    attackerPlayer,
    defenderPlayer
  );

  // Optional reactive Mirror Force activation by defender
  if (typeof triggerMirrorForceTrapIndex === 'number' && triggerMirrorForceTrapIndex >= 0) {
    const { canActivate } = checkCanActivateMirrorForce(ctx, defenderPlayer.id);
    if (canActivate) {
      executeActivateMirrorForce(ctx, defenderPlayer.id, triggerMirrorForceTrapIndex);
    }
  }

  // Auto-triggered FM attack traps (Adhesive Tape, Eatgaboon, Bear Trap, Invisible Wire, Acid Trap Hole, Widespread Ruin, Fake Trap)
  if (attackerPlayer.monsterZones.some((m) => m?.uid === attackingCard.uid)) {
    resolveFMAttackTrapOnAttack(
      ctx,
      attackingCard,
      attackerPlayer,
      defenderPlayer,
      attackerEffectiveAtk
    );
  }

  const actorSide = attackerPlayer.id === ctx.player1.id ? 'PLAYER' : 'BOT';

  // If attacker was destroyed (e.g. by Mirror Force or FM trap), abort combat cleanly
  if (!attackerPlayer.monsterZones.some((m) => m?.uid === attackingCard.uid)) {
    ctx.setPendingDamageShield(null);
    attackingCard.hasAttacked = true;
    ctx.log(`⚔️ O ataque de ${attackerName} foi interrompido porque o monstro foi destruído!`);
    ctx.recordEvent({
      actorSide,
      actorName: attackerPlayer.nickname,
      actionType: targetZoneIndex === null ? 'ATTACK_DIRECT' : 'ATTACK_MONSTER',
      cardId: attackingCard.data.id,
      cardName: attackerName,
      details: {
        attackerZoneIndex,
        targetZoneIndex,
        attackerEffectiveAtk,
        interruptedByTrap: true,
        attackerDestroyed: true,
        defenderDestroyed: false,
        damageToPlayer: 0,
        damageToBot: 0,
      },
      message: `Ataque de ${attackerName} (ATK ${attackerEffectiveAtk}) de ${attackerPlayer.nickname} foi interrompido por armadilha e o atacante foi destruído.`,
    });
    return true;
  }

  // Direct attack
  if (targetZoneIndex === null) {
    if (opponentMonsters.length > 0) {
      ctx.log('Não é permitido atacar diretamente enquanto o oponente controlar monstros!');
      return false;
    }

    const isWabokuShielded = ctx.isWabokuActiveForPlayerId === defenderPlayer.id;
    const isKuribohShielded = ctx.getPendingDamageShield() === defenderPlayer.id;
    if (isKuribohShielded) {
      ctx.setPendingDamageShield(null);
    }

    const damage = isWabokuShielded || isKuribohShielded ? 0 : attackerEffectiveAtk;
    if (damage > 0) {
      defenderPlayer.lifePoints = Math.max(0, defenderPlayer.lifePoints - damage);
    }
    attackingCard.hasAttacked = true;
    attackingCard.hasAttackedDirectly = true;
    if (isWabokuShielded) {
      ctx.log(
        `⚔️ ATAQUE DIRETO! ${attackerName} atacou diretamente, mas o dano de batalha foi reduzido a 0 pelo escudo de Waboku!`
      );
    } else if (isKuribohShielded) {
      ctx.log(
        `⚔️ ATAQUE DIRETO! ${attackerName} atacou diretamente, mas o dano de batalha foi reduzido a 0 por Kuriboh!`
      );
    } else {
      ctx.log(`⚔️ ATAQUE DIRETO! ${attackerName} atacou diretamente causando ${damage} de dano!`);
    }

    ctx.recordEvent({
      actorSide,
      actorName: attackerPlayer.nickname,
      actionType: 'ATTACK_DIRECT',
      cardId: attackingCard.data.id,
      cardName: attackerName,
      details: {
        attackerZoneIndex,
        attackerEffectiveAtk,
        damageDealt: damage,
        damageToPlayer: defenderPlayer.id === ctx.player1.id ? damage : 0,
        damageToBot: defenderPlayer.id === ctx.player2.id ? damage : 0,
        wabokuShielded: isWabokuShielded,
        kuribohShielded: isKuribohShielded,
      },
      message: `${attackerPlayer.nickname} atacou diretamente com ${attackerName} (ATK ${attackerEffectiveAtk}) causando ${damage} de dano em ${defenderPlayer.nickname}.`,
    });

    if (defenderPlayer.lifePoints <= 0) {
      ctx.declareGameOver(
        attackerPlayer.id,
        `Os Pontos de Vida de ${defenderPlayer.nickname} chegaram a 0!`
      );
    }
    return true;
  }

  // Monster vs Monster
  const defendingCard = defenderPlayer.monsterZones[targetZoneIndex];
  if (!defendingCard) {
    ctx.log('O monstro alvo não existe.');
    return false;
  }

  const defenderName = defendingCard.data.namePt || defendingCard.data.name;
  const defenderEffectiveAtk = ctx.getEffectiveAttack(
    defendingCard,
    defenderPlayer,
    attackerPlayer
  );

  const wasFaceDown = Boolean(defendingCard.isFaceDown);
  if (defendingCard.isFaceDown) {
    defendingCard.isFaceDown = false;
    ctx.log(`👁️ O monstro virado para baixo do oponente foi revelado: ${defenderName}!`);
  }

  const defPosName = defendingCard.position === 'ATTACK' ? 'Ataque' : 'Defesa';
  ctx.log(
    `⚔️ BATALHA: ${attackerName} (ATK ${attackerEffectiveAtk}) atacou ${defenderName} em ${defPosName}!`
  );

  // 1. Priority FLIP effect resolution before battle damage
  const triggersFlip = wasFaceDown && defendingCard.data.effectType === 'FLIP';
  let attackerRemovedByFlip = false;

  if (triggersFlip) {
    const action = defendingCard.data.effectDefinition?.action;

    if (action === 'DESTROY_MONSTER') {
      const targets =
        selectedDefenderTargetUids && selectedDefenderTargetUids.length > 0
          ? selectedDefenderTargetUids
          : [attackingCard.uid];

      ACTION_HANDLERS.DESTROY_MONSTER(
        {
          cardInstance: defendingCard,
          player: defenderPlayer,
          opponent: attackerPlayer,
          targetUids: targets,
          logFn: (msg) => ctx.log(msg),
        },
        (c, own, opp) => ctx.getEffectiveAttack(c, own, opp)
      );

      if (!attackerPlayer.monsterZones.some((m) => m?.uid === attackingCard.uid)) {
        attackerRemovedByFlip = true;
      }
    } else if (action === 'RETURN_TO_HAND') {
      const targets =
        selectedDefenderTargetUids && selectedDefenderTargetUids.length > 0
          ? selectedDefenderTargetUids
          : undefined;

      ACTION_HANDLERS.RETURN_TO_HAND(
        {
          cardInstance: defendingCard,
          player: defenderPlayer,
          opponent: attackerPlayer,
          targetUids: targets,
          logFn: (msg) => ctx.log(msg),
        },
        (c, own, opp) => ctx.getEffectiveAttack(c, own, opp)
      );

      if (!attackerPlayer.monsterZones.some((m) => m?.uid === attackingCard.uid)) {
        attackerRemovedByFlip = true;
      }
    } else if (action === 'GAIN_LP') {
      ACTION_HANDLERS.GAIN_LP({
        cardInstance: defendingCard,
        player: defenderPlayer,
        opponent: attackerPlayer,
        logFn: (msg) => ctx.log(msg),
      });
    } else if (action === 'INFLICT_DAMAGE') {
      ACTION_HANDLERS.INFLICT_DAMAGE({
        cardInstance: defendingCard,
        player: defenderPlayer,
        opponent: attackerPlayer,
        logFn: (msg) => ctx.log(msg),
      });
      if (attackerPlayer.lifePoints <= 0) {
        ctx.declareGameOver(
          defenderPlayer.id,
          `Os Pontos de Vida de ${attackerPlayer.nickname} chegaram a 0!`
        );
        attackingCard.hasAttacked = true;
        return true;
      }
    } else if (action === 'DESTROY_SPELL_TRAP') {
      ACTION_HANDLERS.DESTROY_SPELL_TRAP({
        cardInstance: defendingCard,
        player: defenderPlayer,
        opponent: attackerPlayer,
        targetUids: selectedDefenderTargetUids,
        logFn: (msg) => ctx.log(msg),
      });
    }
  }

  if (attackerRemovedByFlip) {
    ctx.setPendingDamageShield(null);
    attackingCard.hasAttacked = true;
    ctx.recordEvent({
      actorSide,
      actorName: attackerPlayer.nickname,
      actionType: 'ATTACK_MONSTER',
      cardId: attackingCard.data.id,
      cardName: attackerName,
      targetCardId: defendingCard.data.id,
      targetCardName: defenderName,
      details: {
        attackerZoneIndex,
        targetZoneIndex,
        attackerEffectiveAtk,
        defenderEffectiveAtk,
        defenderEffectiveDef: ctx.getEffectiveDefense(defendingCard),
        defenderPosition: defendingCard.position,
        wasFaceDown,
        flipTriggered: triggersFlip,
        flipAction: defendingCard.data.effectDefinition?.action ?? null,
        attackerRemovedByFlip: true,
        attackerDestroyed: true,
        defenderDestroyed: false,
        damageToPlayer: 0,
        damageToBot: 0,
      },
      message: `${attackerPlayer.nickname} atacou ${defenderName} com ${attackerName}, mas o efeito FLIP interrompeu o ataque.`,
    });
    return true;
  }

  // 2. Standard battle calculation
  const attackerDomain: MonsterCard = {
    id: attackingCard.uid,
    name: attackerName,
    level: attackingCard.data.level,
    attack: attackerEffectiveAtk,
    defense: ctx.getEffectiveDefense(attackingCard),
    position: attackingCard.position,
  };

  const defenderDomain: MonsterCard = {
    id: defendingCard.uid,
    name: defenderName,
    level: defendingCard.data.level,
    attack: defenderEffectiveAtk,
    defense: ctx.getEffectiveDefense(defendingCard),
    position: defendingCard.position,
  };

  const result = DuelRuleEngine.calculateBattle(attackerDomain, defenderDomain);

  const isAttackerWaboku = ctx.isWabokuActiveForPlayerId === attackerPlayer.id;
  const isDefenderWaboku = ctx.isWabokuActiveForPlayerId === defenderPlayer.id;

  const shouldDestroyAttacker = result.attackerDestroyed && !isAttackerWaboku;
  const shouldDestroyDefender = result.defenderDestroyed && !isDefenderWaboku;

  if (shouldDestroyAttacker) {
    attackerPlayer.monsterZones[attackerZoneIndex] = null;
    attackingCard.isFaceDown = false;
    attackingCard.tempAtkBoost = 0;
    attackingCard.tempDefBoost = 0;
    attackingCard.equippedCards = [];
    attackerPlayer.graveyard.push(attackingCard);
    ctx.log(`💥 ${attackerName} foi destruído e enviado ao Cemitério!`);
  } else if (result.attackerDestroyed && isAttackerWaboku) {
    ctx.log(`🛡️ ${attackerName} foi protegido da destruição em batalha pelo escudo de Waboku!`);
  }

  if (shouldDestroyDefender) {
    defenderPlayer.monsterZones[targetZoneIndex] = null;
    defendingCard.isFaceDown = false;
    defendingCard.tempAtkBoost = 0;
    defendingCard.tempDefBoost = 0;
    defendingCard.equippedCards = [];
    defenderPlayer.graveyard.push(defendingCard);
    attackingCard.monstersDestroyedCount = (attackingCard.monstersDestroyedCount || 0) + 1;
    ctx.log(
      `💥 ${defenderName} foi destruído e enviado ao Cemitério! (${attackerName} já destruiu ${attackingCard.monstersDestroyedCount} monstros)`
    );
  } else if (result.defenderDestroyed && isDefenderWaboku) {
    ctx.log(`🛡️ ${defenderName} foi protegido da destruição em batalha pelo escudo de Waboku!`);
  }

  let actualAttackerDamage = 0;
  let actualDefenderDamage = 0;

  if (result.attackerDamageTaken > 0) {
    if (isAttackerWaboku) {
      ctx.log(
        `🛡️ O dano de batalha contra ${attackerPlayer.nickname} foi reduzido a 0 pelo escudo de Waboku!`
      );
    } else if (ctx.getPendingDamageShield() === attackerPlayer.id) {
      ctx.setPendingDamageShield(null);
      ctx.log(`🛡️ O dano de batalha contra ${attackerPlayer.nickname} foi reduzido a 0 por Kuriboh!`);
    } else {
      actualAttackerDamage = result.attackerDamageTaken;
      attackerPlayer.lifePoints = Math.max(0, attackerPlayer.lifePoints - actualAttackerDamage);
      ctx.log(`🩸 ${attackerPlayer.nickname} recebeu ${actualAttackerDamage} de dano de batalha!`);
    }
  }

  if (result.defenderDamageTaken > 0) {
    if (isDefenderWaboku) {
      ctx.log(
        `🛡️ O dano de batalha contra ${defenderPlayer.nickname} foi reduzido a 0 pelo escudo de Waboku!`
      );
    } else if (ctx.getPendingDamageShield() === defenderPlayer.id) {
      ctx.setPendingDamageShield(null);
      ctx.log(`🛡️ O dano de batalha contra ${defenderPlayer.nickname} foi reduzido a 0 por Kuriboh!`);
    } else {
      actualDefenderDamage = result.defenderDamageTaken;
      defenderPlayer.lifePoints = Math.max(0, defenderPlayer.lifePoints - actualDefenderDamage);
      ctx.log(`🩸 ${defenderPlayer.nickname} recebeu ${actualDefenderDamage} de dano de batalha!`);
    }
  }

  ctx.setPendingDamageShield(null);
  attackingCard.hasAttacked = true;

  const damageToPlayer =
    (attackerPlayer.id === ctx.player1.id ? actualAttackerDamage : 0) +
    (defenderPlayer.id === ctx.player1.id ? actualDefenderDamage : 0);
  const damageToBot =
    (attackerPlayer.id === ctx.player2.id ? actualAttackerDamage : 0) +
    (defenderPlayer.id === ctx.player2.id ? actualDefenderDamage : 0);

  ctx.recordEvent({
    actorSide,
    actorName: attackerPlayer.nickname,
    actionType: 'ATTACK_MONSTER',
    cardId: attackingCard.data.id,
    cardName: attackerName,
    targetCardId: defendingCard.data.id,
    targetCardName: defenderName,
    details: {
      attackerZoneIndex,
      targetZoneIndex,
      attackerEffectiveAtk,
      defenderEffectiveAtk,
      defenderEffectiveDef: defenderDomain.defense,
      defenderPosition: defendingCard.position,
      wasFaceDown,
      flipTriggered: triggersFlip,
      attackerDestroyed: shouldDestroyAttacker,
      defenderDestroyed: shouldDestroyDefender,
      attackerWaboku: isAttackerWaboku,
      defenderWaboku: isDefenderWaboku,
      damageToAttacker: actualAttackerDamage,
      damageToDefender: actualDefenderDamage,
      damageToPlayer,
      damageToBot,
    },
    message: `${attackerPlayer.nickname} atacou ${defenderName} (${defPosName} ${defendingCard.position === 'ATTACK' ? `ATK ${defenderEffectiveAtk}` : `DEF ${defenderDomain.defense}`}) com ${attackerName} (ATK ${attackerEffectiveAtk}) — atacante destruído: ${shouldDestroyAttacker ? 'sim' : 'não'}, defensor destruído: ${shouldDestroyDefender ? 'sim' : 'não'}, dano ao jogador: ${damageToPlayer}, dano ao bot: ${damageToBot}.`,
  });

  if (attackerPlayer.lifePoints <= 0) {
    ctx.declareGameOver(
      defenderPlayer.id,
      `Os Pontos de Vida de ${attackerPlayer.nickname} chegaram a 0!`
    );
  } else if (defenderPlayer.lifePoints <= 0) {
    ctx.declareGameOver(
      attackerPlayer.id,
      `Os Pontos de Vida de ${defenderPlayer.nickname} chegaram a 0!`
    );
  }

  return true;
}
