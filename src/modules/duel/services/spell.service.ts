import { ACTION_HANDLERS } from '../../effects/index.js';
import { consumeReadyFMReactiveTrap } from '../../free-duel/fm-traps.js';
import type { CardInstance, DuelSessionContext } from '../duel.types.js';

/**
 * Activates a Spell card from hand or spell/trap zone.
 * Resolves the spell effect and sends the card to the GY.
 */
export function executeActivateSpell(
  ctx: DuelSessionContext,
  cardUid: string,
  _zoneIndex?: number,
  selectedTargetUids?: string[]
): boolean {
  if (ctx.matchState.isGameOver) return false;
  if (ctx.matchState.phase !== 'MAIN1' && ctx.matchState.phase !== 'MAIN2') {
    ctx.log('Cartas Mágicas só podem ser ativadas durante a Fase Principal.');
    return false;
  }

  const player = ctx.getActivePlayer();
  const opponent = ctx.getOpponentPlayer();

  const handIndex = player.hand.findIndex((c) => c.uid === cardUid);
  let cardInstance: CardInstance | null = null;
  let fromZoneIndex: number | null = null;

  if (handIndex !== -1) {
    cardInstance = player.hand[handIndex];
  } else {
    const stZoneIndex = player.spellTrapZones.findIndex((c) => c?.uid === cardUid);
    if (stZoneIndex !== -1) {
      cardInstance = player.spellTrapZones[stZoneIndex];
      fromZoneIndex = stZoneIndex;
    }
  }

  if (!cardInstance) {
    ctx.log('Carta Mágica não encontrada na mão ou campo.');
    return false;
  }

  // Official Yu-Gi-Oh! rule: Set Normal Spells can be activated on the same turn they were set
  const cardType = cardInstance.data.type.toLowerCase();
  if (!cardType.includes('spell') && !cardType.includes('mágica')) {
    ctx.log('Apenas Cartas Mágicas podem ser ativadas diretamente.');
    return false;
  }

  const effectDef = cardInstance.data.effectDefinition;
  const action = effectDef?.action;
  const isRaigeki =
    action === 'DESTROY_OPPONENT_MONSTERS' ||
    action === 'DESTROY_ALL_OPPONENT_MONSTERS' ||
    action === 'RAIGEKI' ||
    cardInstance.data.id === '12580477';

  // Validate activation legality before consuming the card to prevent wasted casts
  if (action === 'DRAW_CARDS') {
    const requiredDraws = Math.max(1, Number(effectDef?.value ?? 2));
    if (player.deck.length < requiredDraws) {
      ctx.log(
        `Você precisa de pelo menos ${requiredDraws} cartas no Deck para ativar ${cardInstance.data.namePt || cardInstance.data.name}.`
      );
      return false;
    }
  } else if (action === 'DESTROY_ALL_MONSTERS') {
    const anyMonsterOnField =
      player.monsterZones.some((m) => m !== null) ||
      opponent.monsterZones.some((m) => m !== null);
    if (!anyMonsterOnField) {
      ctx.log('Não há monstros no campo para destruir.');
      return false;
    }
  } else if (isRaigeki) {
    if (!opponent.monsterZones.some((m) => m !== null)) {
      ctx.log('O oponente não controla monstros para destruir.');
      return false;
    }
  } else if (action === 'DESTROY_LOWEST_ATK_MONSTER') {
    if (!opponent.monsterZones.some((m) => m !== null && !m.isFaceDown)) {
      ctx.log('O oponente não controla monstros com a face para cima para destruir.');
      return false;
    }
  } else if (action === 'DESTROY_ALL_OPPONENT_SPELL_TRAPS') {
    if (!opponent.spellTrapZones.some((st) => st !== null)) {
      ctx.log('O oponente não possui Cartas Mágicas ou Armadilhas no campo.');
      return false;
    }
  } else if (action === 'DESTROY_OPPONENT_MONSTERS_ATK_MIN') {
    const minAtk = Number(effectDef?.minAtk ?? 1500);
    const hasMatch = opponent.monsterZones.some(
      (m) => m !== null && ctx.getEffectiveAttack(m, opponent, player) >= minAtk
    );
    if (!hasMatch) {
      ctx.log(`O oponente não controla monstros com ATK >= ${minAtk}.`);
      return false;
    }
  } else if (action === 'DESTROY_MONSTERS_BY_RACE') {
    const race = String(effectDef?.race ?? '').toLowerCase();
    const hasRace =
      player.monsterZones.some((m) => (m?.data.race ?? '').toLowerCase() === race) ||
      opponent.monsterZones.some((m) => (m?.data.race ?? '').toLowerCase() === race);
    if (!hasRace) {
      ctx.log(`Não há monstros do tipo ${effectDef?.race} no campo.`);
      return false;
    }
  } else if (action === 'DESTROY_SPELL_TRAP') {
    const oppSpellTraps = opponent.spellTrapZones.filter(
      (st): st is CardInstance => st !== null
    );
    if (oppSpellTraps.length === 0) {
      ctx.log('O oponente não possui Cartas Mágicas ou Armadilhas no campo.');
      return false;
    }
    if (selectedTargetUids && selectedTargetUids.length > 0) {
      const hasValidTarget = oppSpellTraps.some((st) => selectedTargetUids.includes(st.uid));
      if (!hasValidTarget) {
        ctx.log('Selecione um alvo válido na Zona de Magia/Armadilha do oponente.');
        return false;
      }
    }
  }

  const actorSide = player.id === ctx.player1.id ? 'PLAYER' : 'BOT';
  const spellName = cardInstance.data.namePt || cardInstance.data.name;
  const playerLpBefore = player.lifePoints;
  const oppLpBefore = opponent.lifePoints;
  const oppFieldBefore = [
    ...opponent.monsterZones.filter((c): c is CardInstance => c !== null),
    ...opponent.spellTrapZones.filter((c): c is CardInstance => c !== null),
  ];
  const playerFieldBefore = player.monsterZones.filter((c): c is CardInstance => c !== null);

  // Remove card from hand or zone
  if (handIndex !== -1) {
    player.hand.splice(handIndex, 1);
  } else if (fromZoneIndex !== null) {
    player.spellTrapZones[fromZoneIndex] = null;
  }

  let reactiveTrapTriggered: { id: string; name: string; action: string } | null = null;

  // Execute spell effect
  if (action === 'DRAW_CARDS') {
    ACTION_HANDLERS.DRAW_CARDS({
      cardInstance,
      player,
      opponent,
      logFn: (msg) => ctx.log(msg),
    });
  } else if (action === 'DESTROY_ALL_MONSTERS') {
    ACTION_HANDLERS.DESTROY_ALL_MONSTERS({
      cardInstance,
      player,
      opponent,
      logFn: (msg) => ctx.log(msg),
    });
  } else if (action === 'DESTROY_LOWEST_ATK_MONSTER') {
    ACTION_HANDLERS.DESTROY_LOWEST_ATK_MONSTER(
      {
        cardInstance,
        player,
        opponent,
        targetUids: selectedTargetUids,
        logFn: (msg) => ctx.log(msg),
      },
      (c, own, opp) => ctx.getEffectiveAttack(c, own, opp)
    );
  } else if (action === 'DESTROY_MONSTER') {
    ACTION_HANDLERS.DESTROY_MONSTER(
      {
        cardInstance,
        player,
        opponent,
        targetUids: selectedTargetUids,
        logFn: (msg) => ctx.log(msg),
      },
      (c, own, opp) => ctx.getEffectiveAttack(c, own, opp)
    );
  } else if (action === 'RETURN_TO_HAND') {
    ACTION_HANDLERS.RETURN_TO_HAND(
      {
        cardInstance,
        player,
        opponent,
        targetUids: selectedTargetUids,
        logFn: (msg) => ctx.log(msg),
      },
      (c, own, opp) => ctx.getEffectiveAttack(c, own, opp)
    );
  } else if (action === 'GAIN_LP') {
    const simochi = consumeReadyFMReactiveTrap(ctx, opponent, 'FM_REVERSE_HEAL_TRAP');
    if (simochi) {
      const simochiName = simochi.data.namePt || simochi.data.name;
      reactiveTrapTriggered = {
        id: simochi.data.id,
        name: simochiName,
        action: 'FM_REVERSE_HEAL_TRAP',
      };
      const amount = Math.max(0, Number(effectDef?.value ?? 0));
      player.lifePoints = Math.max(0, player.lifePoints - amount);
      ctx.log(
        `😈 ${simochiName} disparou! A cura de ${amount} LP virou ${amount} de dano contra ${player.nickname}!`
      );
      ctx.recordEvent({
        actorSide: opponent.id === ctx.player1.id ? 'PLAYER' : 'BOT',
        actorName: opponent.nickname,
        actionType: 'ACTIVATE_TRAP',
        cardId: simochi.data.id,
        cardName: simochiName,
        targetCardId: cardInstance.data.id,
        targetCardName: spellName,
        details: { effectAction: 'FM_REVERSE_HEAL_TRAP', reversedHealDamage: amount },
        message: `${opponent.nickname} disparou ${simochiName}, convertendo ${amount} LP de cura em dano contra ${player.nickname}.`,
      });
      if (player.lifePoints <= 0) {
        ctx.declareGameOver(
          opponent.id,
          `Os Pontos de Vida de ${player.nickname} chegaram a 0!`
        );
      }
    } else {
      ACTION_HANDLERS.GAIN_LP({
        cardInstance,
        player,
        opponent,
        logFn: (msg) => ctx.log(msg),
      });
    }
  } else if (action === 'INFLICT_DAMAGE') {
    const goblinFan = consumeReadyFMReactiveTrap(ctx, opponent, 'FM_REFLECT_BURN_TRAP');
    if (goblinFan) {
      const fanName = goblinFan.data.namePt || goblinFan.data.name;
      reactiveTrapTriggered = {
        id: goblinFan.data.id,
        name: fanName,
        action: 'FM_REFLECT_BURN_TRAP',
      };
      const amount = Math.max(0, Number(effectDef?.value ?? 0));
      player.lifePoints = Math.max(0, player.lifePoints - amount);
      ctx.log(
        `🌀 ${fanName} disparou! O dano de ${amount} foi refletido para ${player.nickname}!`
      );
      ctx.recordEvent({
        actorSide: opponent.id === ctx.player1.id ? 'PLAYER' : 'BOT',
        actorName: opponent.nickname,
        actionType: 'ACTIVATE_TRAP',
        cardId: goblinFan.data.id,
        cardName: fanName,
        targetCardId: cardInstance.data.id,
        targetCardName: spellName,
        details: { effectAction: 'FM_REFLECT_BURN_TRAP', reflectedDamage: amount },
        message: `${opponent.nickname} disparou ${fanName}, refletindo ${amount} de dano contra ${player.nickname}.`,
      });
      if (player.lifePoints <= 0) {
        ctx.declareGameOver(
          opponent.id,
          `Os Pontos de Vida de ${player.nickname} chegaram a 0!`
        );
      }
    } else {
      ACTION_HANDLERS.INFLICT_DAMAGE({
        cardInstance,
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
    }
  } else if (action === 'DESTROY_ALL_OPPONENT_SPELL_TRAPS') {
    ACTION_HANDLERS.DESTROY_ALL_OPPONENT_SPELL_TRAPS({
      cardInstance,
      player,
      opponent,
      logFn: (msg) => ctx.log(msg),
    });
  } else if (action === 'DESTROY_OPPONENT_MONSTERS_ATK_MIN') {
    ACTION_HANDLERS.DESTROY_OPPONENT_MONSTERS_ATK_MIN(
      {
        cardInstance,
        player,
        opponent,
        logFn: (msg) => ctx.log(msg),
      },
      (c, own, opp) => ctx.getEffectiveAttack(c, own, opp)
    );
  } else if (action === 'DESTROY_MONSTERS_BY_RACE') {
    ACTION_HANDLERS.DESTROY_MONSTERS_BY_RACE({
      cardInstance,
      player,
      opponent,
      logFn: (msg) => ctx.log(msg),
    });
  } else if (action === 'DESTROY_SPELL_TRAP') {
    ACTION_HANDLERS.DESTROY_SPELL_TRAP({
      cardInstance,
      player,
      opponent,
      targetUids: selectedTargetUids,
      logFn: (msg) => ctx.log(msg),
    });
  } else if (isRaigeki) {
    ACTION_HANDLERS.DESTROY_OPPONENT_MONSTERS({
      cardInstance,
      player,
      opponent,
      logFn: (msg) => ctx.log(msg),
    });
  } else {
    ctx.log(`✨ ${player.nickname} ativou a Carta Mágica ${spellName}!`);
  }

  // Standard Normal Spell: goes to graveyard upon resolution
  cardInstance.isFaceDown = false;
  player.graveyard.push(cardInstance);

  const oppFieldAfterUids = new Set([
    ...opponent.monsterZones.filter((c): c is CardInstance => c !== null).map((c) => c.uid),
    ...opponent.spellTrapZones.filter((c): c is CardInstance => c !== null).map((c) => c.uid),
  ]);
  const playerFieldAfterUids = new Set(
    player.monsterZones.filter((c): c is CardInstance => c !== null).map((c) => c.uid)
  );
  const removedOpponentCards = oppFieldBefore
    .filter((c) => !oppFieldAfterUids.has(c.uid))
    .map((c) => ({ id: c.data.id, name: c.data.namePt || c.data.name }));
  const removedPlayerCards = playerFieldBefore
    .filter((c) => !playerFieldAfterUids.has(c.uid))
    .map((c) => ({ id: c.data.id, name: c.data.namePt || c.data.name }));

  ctx.recordEvent({
    actorSide,
    actorName: player.nickname,
    actionType: 'ACTIVATE_SPELL',
    cardId: cardInstance.data.id,
    cardName: spellName,
    targetCardId: removedOpponentCards[0]?.id,
    targetCardName: removedOpponentCards[0]?.name,
    details: {
      effectAction: action ?? (isRaigeki ? 'DESTROY_OPPONENT_MONSTERS' : 'SPELL'),
      fromZoneIndex,
      removedOpponentCards,
      removedPlayerCards,
      casterLpDelta: player.lifePoints - playerLpBefore,
      opponentLpDelta: opponent.lifePoints - oppLpBefore,
      reactiveTrapTriggered,
    },
    message: `${player.nickname} ativou a Magia ${spellName}${removedOpponentCards.length > 0 ? ` (removeu: ${removedOpponentCards.map((c) => c.name).join(', ')})` : ''}.`,
  });

  return true;
}

/**
 * Sets a Spell or Trap card face-down in a spell/trap zone.
 */
export function executeSetSpellTrap(
  ctx: DuelSessionContext,
  cardUid: string,
  zoneIndex: number
): boolean {
  if (ctx.matchState.isGameOver) return false;
  if (ctx.matchState.phase !== 'MAIN1' && ctx.matchState.phase !== 'MAIN2') {
    ctx.log('Você só pode baixar cartas durante a Fase Principal.');
    return false;
  }

  if (zoneIndex < 0 || zoneIndex > 4) {
    ctx.log('Zona de Magia/Armadilha inválida.');
    return false;
  }

  const player = ctx.getActivePlayer();
  if (player.spellTrapZones[zoneIndex] !== null) {
    ctx.log('A Zona de Magia/Armadilha já está ocupada.');
    return false;
  }

  const handIndex = player.hand.findIndex((c) => c.uid === cardUid);
  if (handIndex === -1) {
    ctx.log('Carta não encontrada na mão.');
    return false;
  }

  const card = player.hand.splice(handIndex, 1)[0];
  card.isFaceDown = true;
  card.turnSet = ctx.matchState.currentTurn;
  player.spellTrapZones[zoneIndex] = card;

  const cardType = card.data.type.toLowerCase();
  const isTrap = cardType.includes('trap') || cardType.includes('armadilha');
  const typeLabel = isTrap ? 'Armadilha' : 'Mágica';
  const cardName = card.data.namePt || card.data.name;
  ctx.log(`🎴 ${player.nickname} baixou uma Carta ${typeLabel} virada para baixo.`);
  ctx.recordEvent({
    actorSide: player.id === ctx.player1.id ? 'PLAYER' : 'BOT',
    actorName: player.nickname,
    actionType: 'SET_SPELL_TRAP',
    cardId: card.data.id,
    cardName,
    details: {
      zoneIndex,
      cardCategory: isTrap ? 'TRAP' : 'SPELL',
      isFaceDown: true,
    },
    message: `${player.nickname} baixou ${cardName} (${typeLabel}) virada para baixo na zona M/A ${zoneIndex + 1}.`,
  });
  return true;
}
