import { ACTION_HANDLERS } from '../../effects/index.js';
import type {
  CardInstance,
  DuelSessionContext,
  PlayerDuelState,
} from '../duel.types.js';

export function isReadyTrapHoleCard(
  card: CardInstance | null,
  currentTurn: number,
  effectiveAtk: number
): boolean {
  if (!card || !card.isFaceDown) return false;
  if (typeof card.turnSet !== 'number' || card.turnSet >= currentTurn) return false;
  const action = card.data.effectDefinition?.action;
  const isSummonTrapCard =
    action === 'TRAP_TRIGGER_ON_SUMMON' || action === 'DESTROY_SUMMONED_MONSTER';
  if (!isSummonTrapCard) return false;
  const minAtk = card.data.effectDefinition?.minAtk ?? 1000;
  return effectiveAtk >= minAtk;
}

export function isReadyMirrorForceCard(
  card: CardInstance | null,
  currentTurn: number
): boolean {
  if (!card || !card.isFaceDown) return false;
  if (typeof card.turnSet !== 'number' || card.turnSet >= currentTurn) return false;
  const action = card.data.effectDefinition?.action;
  return (
    action === 'TRIGGER_ON_ATTACK_MIRROR_FORCE' ||
    action === 'TRIGGER_MIRROR_FORCE' ||
    action === 'MIRROR_FORCE' ||
    action === 'DESTROY_ALL_ATTACK_POSITION_MONSTERS' ||
    action === 'DESTROY_ATTACK_POSITION_MONSTERS' ||
    card.data.id === '44095762'
  );
}

export function isWabokuCard(card: CardInstance): boolean {
  const action = card.data.effectDefinition?.action;
  return (
    action === 'WABOKU_SHIELD' ||
    action === 'PREVENT_BATTLE_DAMAGE_TURN' ||
    action === 'PREVENT_BATTLE_DAMAGE_AND_DESTRUCTION' ||
    action === 'PREVENT_BATTLE_DAMAGE' ||
    action === 'WABOKU' ||
    card.data.id === '12607053' ||
    card.data.name.toLowerCase() === 'waboku'
  );
}

export function checkCanActivateTrapHole(
  ctx: DuelSessionContext,
  targetMonster: CardInstance,
  defenderPlayerId: string
): { canActivate: boolean; trapZoneIndex: number } {
  if (!targetMonster || targetMonster.isFaceDown) {
    return { canActivate: false, trapZoneIndex: -1 };
  }

  const defender = ctx.player1.id === defenderPlayerId ? ctx.player1 : ctx.player2;
  const attacker = ctx.player1.id === defenderPlayerId ? ctx.player2 : ctx.player1;
  const effectiveAtk = ctx.getEffectiveAttack(targetMonster, attacker, defender);

  const trapZoneIndex = defender.spellTrapZones.findIndex((card) =>
    isReadyTrapHoleCard(card, ctx.matchState.currentTurn, effectiveAtk)
  );

  if (trapZoneIndex === -1) {
    return { canActivate: false, trapZoneIndex: -1 };
  }

  return { canActivate: true, trapZoneIndex };
}

export function executeActivateTrapHole(
  ctx: DuelSessionContext,
  defenderPlayerId: string,
  trapZoneIndex: number,
  summonedMonsterZoneIndex: number
): boolean {
  if (ctx.matchState.isGameOver) return false;

  const defender = ctx.player1.id === defenderPlayerId ? ctx.player1 : ctx.player2;
  const attacker = ctx.player1.id === defenderPlayerId ? ctx.player2 : ctx.player1;

  if (trapZoneIndex < 0 || trapZoneIndex > 4) {
    ctx.log('Zona de Armadilha inválida.');
    return false;
  }

  if (summonedMonsterZoneIndex < 0 || summonedMonsterZoneIndex > 4) {
    ctx.log('Zona de monstro invocado inválida.');
    return false;
  }

  const trapCard = defender.spellTrapZones[trapZoneIndex];
  if (!trapCard) {
    ctx.log('Nenhuma carta na Zona de Armadilha selecionada.');
    return false;
  }

  const summonedMonster = attacker.monsterZones[summonedMonsterZoneIndex];
  if (!summonedMonster || summonedMonster.isFaceDown) {
    ctx.log(
      'Nenhum monstro com a face para cima na zona indicada para ser destruído por Trap Hole.'
    );
    return false;
  }

  const effectiveAtk = ctx.getEffectiveAttack(summonedMonster, attacker, defender);
  if (!isReadyTrapHoleCard(trapCard, ctx.matchState.currentTurn, effectiveAtk)) {
    ctx.log('Condições para ativação de Trap Hole não atendidas na zona selecionada.');
    return false;
  }

  defender.spellTrapZones[trapZoneIndex] = null;
  trapCard.isFaceDown = false;
  defender.graveyard.push(trapCard);

  ACTION_HANDLERS.DESTROY_SUMMONED_MONSTER({
    cardInstance: trapCard,
    player: defender,
    opponent: attacker,
    targetUids: [summonedMonster.uid],
    logFn: (msg) => ctx.log(msg),
  });

  const trapName = trapCard.data.namePt || trapCard.data.name;
  const targetName = summonedMonster.data.namePt || summonedMonster.data.name;
  ctx.recordEvent({
    actorSide: defender.id === ctx.player1.id ? 'PLAYER' : 'BOT',
    actorName: defender.nickname,
    actionType: 'ACTIVATE_TRAP',
    cardId: trapCard.data.id,
    cardName: trapName,
    targetCardId: summonedMonster.data.id,
    targetCardName: targetName,
    details: {
      effectAction: 'TRAP_TRIGGER_ON_SUMMON',
      trapZoneIndex,
      summonedMonsterZoneIndex,
      destroyedTargetAtk: effectiveAtk,
    },
    message: `${defender.nickname} ativou ${trapName} e destruiu ${targetName} (ATK ${effectiveAtk}) na invocação.`,
  });

  return true;
}

export function checkCanActivateMirrorForce(
  ctx: DuelSessionContext,
  defenderPlayerId: string
): { canActivate: boolean; trapZoneIndex: number } {
  if (ctx.matchState.isGameOver) return { canActivate: false, trapZoneIndex: -1 };

  const defender = ctx.player1.id === defenderPlayerId ? ctx.player1 : ctx.player2;
  const attacker = ctx.player1.id === defenderPlayerId ? ctx.player2 : ctx.player1;

  const hasAttackingMonsters = attacker.monsterZones.some(
    (m) => m !== null && m.position === 'ATTACK'
  );
  if (!hasAttackingMonsters) {
    return { canActivate: false, trapZoneIndex: -1 };
  }

  const trapZoneIndex = defender.spellTrapZones.findIndex((card) =>
    isReadyMirrorForceCard(card, ctx.matchState.currentTurn)
  );

  if (trapZoneIndex === -1) {
    return { canActivate: false, trapZoneIndex: -1 };
  }

  return { canActivate: true, trapZoneIndex };
}

export function executeActivateMirrorForce(
  ctx: DuelSessionContext,
  defenderPlayerId: string,
  trapZoneIndex: number
): boolean {
  if (ctx.matchState.isGameOver) return false;

  const defender = ctx.player1.id === defenderPlayerId ? ctx.player1 : ctx.player2;
  const attacker = ctx.player1.id === defenderPlayerId ? ctx.player2 : ctx.player1;

  if (trapZoneIndex < 0 || trapZoneIndex > 4) {
    ctx.log('Zona de Armadilha inválida.');
    return false;
  }

  const trapCard = defender.spellTrapZones[trapZoneIndex];
  if (!trapCard) {
    ctx.log('Nenhuma carta na Zona de Armadilha selecionada.');
    return false;
  }

  const hasAttackingMonsters = attacker.monsterZones.some(
    (m) => m !== null && m.position === 'ATTACK'
  );
  if (!hasAttackingMonsters || !isReadyMirrorForceCard(trapCard, ctx.matchState.currentTurn)) {
    ctx.log('Condições para ativação de Força do Espelho não atendidas na zona selecionada.');
    return false;
  }

  defender.spellTrapZones[trapZoneIndex] = null;
  trapCard.isFaceDown = false;
  defender.graveyard.push(trapCard);

  const beforeAttackMonsters = attacker.monsterZones
    .filter((m): m is CardInstance => m !== null && m.position === 'ATTACK')
    .map((m) => ({ id: m.data.id, name: m.data.namePt || m.data.name }));

  ACTION_HANDLERS.TRIGGER_MIRROR_FORCE({
    cardInstance: trapCard,
    player: defender,
    opponent: attacker,
    logFn: (msg) => ctx.log(msg),
  });

  const trapName = trapCard.data.namePt || trapCard.data.name;
  ctx.recordEvent({
    actorSide: defender.id === ctx.player1.id ? 'PLAYER' : 'BOT',
    actorName: defender.nickname,
    actionType: 'ACTIVATE_TRAP',
    cardId: trapCard.data.id,
    cardName: trapName,
    targetCardId: beforeAttackMonsters[0]?.id,
    targetCardName: beforeAttackMonsters[0]?.name,
    details: {
      effectAction: 'TRIGGER_MIRROR_FORCE',
      trapZoneIndex,
      destroyedMonsters: beforeAttackMonsters,
    },
    message: `${defender.nickname} ativou ${trapName}, destruindo [${beforeAttackMonsters.map((m) => m.name).join(', ')}].`,
  });

  return true;
}

export function checkCanActivateWaboku(
  ctx: DuelSessionContext,
  playerId: string
): { canActivate: boolean; trapZoneIndex: number } {
  if (ctx.matchState.isGameOver) return { canActivate: false, trapZoneIndex: -1 };

  const player = ctx.player1.id === playerId ? ctx.player1 : ctx.player2;

  const trapZoneIndex = player.spellTrapZones.findIndex((card) => {
    if (!card || !card.isFaceDown) return false;
    if (typeof card.turnSet !== 'number' || card.turnSet >= ctx.matchState.currentTurn) {
      return false;
    }
    return isWabokuCard(card);
  });

  if (trapZoneIndex === -1) {
    return { canActivate: false, trapZoneIndex: -1 };
  }

  return { canActivate: true, trapZoneIndex };
}

export function executeActivateWaboku(
  ctx: DuelSessionContext,
  playerId: string,
  trapZoneIndex: number
): boolean {
  if (ctx.matchState.isGameOver) return false;

  const player = ctx.player1.id === playerId ? ctx.player1 : ctx.player2;
  const opponent = ctx.player1.id === playerId ? ctx.player2 : ctx.player1;

  if (trapZoneIndex < 0 || trapZoneIndex > 4) {
    ctx.log('Zona de Armadilha inválida.');
    return false;
  }

  const trapCard = player.spellTrapZones[trapZoneIndex];
  if (!trapCard) {
    ctx.log('Nenhuma carta na Zona de Armadilha selecionada.');
    return false;
  }

  if (!trapCard.isFaceDown) {
    ctx.log('A Carta Armadilha Waboku deve estar virada para baixo para ser ativada.');
    return false;
  }

  if (typeof trapCard.turnSet !== 'number' || trapCard.turnSet >= ctx.matchState.currentTurn) {
    ctx.log(
      '⏳ Cartas Armadilha baixadas não podem ser ativadas no mesmo turno em que foram colocadas no campo.'
    );
    return false;
  }

  if (!isWabokuCard(trapCard)) {
    ctx.log('A carta selecionada não é Waboku.');
    return false;
  }

  player.spellTrapZones[trapZoneIndex] = null;
  trapCard.isFaceDown = false;
  player.graveyard.push(trapCard);

  ctx.isWabokuActiveForPlayerId = playerId;

  ACTION_HANDLERS.WABOKU_SHIELD({
    cardInstance: trapCard,
    player,
    opponent,
    session: ctx,
    logFn: (msg) => ctx.log(msg),
  });

  const trapName = trapCard.data.namePt || trapCard.data.name;
  ctx.recordEvent({
    actorSide: player.id === ctx.player1.id ? 'PLAYER' : 'BOT',
    actorName: player.nickname,
    actionType: 'ACTIVATE_TRAP',
    cardId: trapCard.data.id,
    cardName: trapName,
    details: { effectAction: 'WABOKU_SHIELD', trapZoneIndex },
    message: `${player.nickname} ativou ${trapName} (escudo de dano e destruição em batalha).`,
  });

  return true;
}

export function checkCanActivateBoostTrap(
  ctx: DuelSessionContext,
  playerId: string,
  boostAction: 'BOOST_ATK_TRAP' | 'BOOST_DEF_TRAP'
): { canActivate: boolean; trapZoneIndex: number; card?: CardInstance } {
  if (ctx.matchState.isGameOver) return { canActivate: false, trapZoneIndex: -1 };
  const player = ctx.player1.id === playerId ? ctx.player1 : ctx.player2;
  const trapZoneIndex = player.spellTrapZones.findIndex((card) => {
    if (!card || !card.isFaceDown) return false;
    if (typeof card.turnSet !== 'number' || card.turnSet >= ctx.matchState.currentTurn) {
      return false;
    }
    return card.data.effectDefinition?.action === boostAction;
  });
  if (trapZoneIndex === -1) return { canActivate: false, trapZoneIndex: -1 };
  return { canActivate: true, trapZoneIndex, card: player.spellTrapZones[trapZoneIndex]! };
}

export function executeActivateTrap(
  ctx: DuelSessionContext,
  trapCardUid: string,
  targetMonsterUid?: string
): boolean {
  if (ctx.matchState.isGameOver) return false;

  let trapOwner: PlayerDuelState | null = null;
  let trapZoneIndex = -1;

  for (const player of [ctx.player1, ctx.player2]) {
    const idx = player.spellTrapZones.findIndex((c) => c?.uid === trapCardUid);
    if (idx !== -1) {
      trapOwner = player;
      trapZoneIndex = idx;
      break;
    }
  }

  if (!trapOwner || trapZoneIndex === -1) {
    ctx.log('Carta Armadilha não encontrada nas zonas de Magia/Armadilha.');
    return false;
  }

  const trapCard = trapOwner.spellTrapZones[trapZoneIndex]!;
  const opponent = trapOwner.id === ctx.player1.id ? ctx.player2 : ctx.player1;

  if (!trapCard.isFaceDown) {
    ctx.log('A Carta Armadilha já está ativada ou revelada.');
    return false;
  }

  if (typeof trapCard.turnSet !== 'number' || trapCard.turnSet >= ctx.matchState.currentTurn) {
    ctx.log('⏳ Cartas Armadilha não podem ser ativadas no mesmo turno em que foram baixadas.');
    return false;
  }

  const action = trapCard.data.effectDefinition?.action;

  if (action === 'TRAP_TRIGGER_ON_SUMMON' || action === 'DESTROY_SUMMONED_MONSTER') {
    if (!targetMonsterUid) {
      ctx.log('Nenhum monstro alvo foi especificado para a Carta Armadilha.');
      return false;
    }

    const targetMonster = opponent.monsterZones.find((m) => m?.uid === targetMonsterUid);
    if (!targetMonster) {
      ctx.log('O monstro alvo não se encontra no campo do oponente.');
      return false;
    }

    if (targetMonster.turnSummoned !== ctx.matchState.currentTurn) {
      ctx.log('Trap Hole só pode ser ativada em resposta a um monstro invocado neste turno.');
      return false;
    }

    const minAtk = trapCard.data.effectDefinition?.minAtk ?? 1000;
    const effectiveAtk = ctx.getEffectiveAttack(targetMonster, opponent, trapOwner);
    if (effectiveAtk < minAtk) {
      ctx.log(
        `⚠️ Trap Hole não pode ser ativada contra ${targetMonster.data.namePt || targetMonster.data.name} pois seu ATK (${effectiveAtk}) é inferior a ${minAtk}!`
      );
      return false;
    }

    const result = ACTION_HANDLERS.DESTROY_SUMMONED_MONSTER({
      cardInstance: trapCard,
      player: trapOwner,
      opponent,
      targetUids: [targetMonsterUid],
      logFn: (msg) => ctx.log(msg),
    });

    if (!result.destroyed) {
      return false;
    }
  } else if (action === 'GAIN_LP') {
    ACTION_HANDLERS.GAIN_LP({
      cardInstance: trapCard,
      player: trapOwner,
      opponent,
      logFn: (msg) => ctx.log(msg),
    });
  } else if (action === 'INFLICT_DAMAGE') {
    ACTION_HANDLERS.INFLICT_DAMAGE({
      cardInstance: trapCard,
      player: trapOwner,
      opponent,
      logFn: (msg) => ctx.log(msg),
    });
    if (opponent.lifePoints <= 0) {
      ctx.declareGameOver(
        trapOwner.id,
        `Os Pontos de Vida de ${opponent.nickname} chegaram a 0!`
      );
    }
  } else if (action === 'DESTROY_SPELL_TRAP') {
    ACTION_HANDLERS.DESTROY_SPELL_TRAP({
      cardInstance: trapCard,
      player: trapOwner,
      opponent,
      targetUids: targetMonsterUid ? [targetMonsterUid] : undefined,
      logFn: (msg) => ctx.log(msg),
    });
  } else if (
    action === 'TRIGGER_MIRROR_FORCE' ||
    action === 'TRIGGER_ON_ATTACK_MIRROR_FORCE' ||
    action === 'MIRROR_FORCE'
  ) {
    ACTION_HANDLERS.TRIGGER_MIRROR_FORCE({
      cardInstance: trapCard,
      player: trapOwner,
      opponent,
      logFn: (msg) => ctx.log(msg),
    });
  } else if (isWabokuCard(trapCard)) {
    ctx.isWabokuActiveForPlayerId = trapOwner.id;
    ACTION_HANDLERS.WABOKU_SHIELD({
      cardInstance: trapCard,
      player: trapOwner,
      opponent,
      session: ctx,
      logFn: (msg) => ctx.log(msg),
    });
  } else if (action === 'DESTROY_OPPONENT_MONSTERS') {
    ACTION_HANDLERS.DESTROY_OPPONENT_MONSTERS({
      cardInstance: trapCard,
      player: trapOwner,
      opponent,
      logFn: (msg) => ctx.log(msg),
    });
  } else if (action === 'BOOST_ATK_TRAP') {
    const res = ACTION_HANDLERS.BOOST_ATK_TRAP({
      cardInstance: trapCard,
      player: trapOwner,
      opponent,
      targetUids: targetMonsterUid ? [targetMonsterUid] : undefined,
      logFn: (msg) => ctx.log(msg),
    });
    if (!res.targetMonsterUid || res.boost <= 0) {
      return false;
    }
  } else if (action === 'BOOST_DEF_TRAP') {
    const res = ACTION_HANDLERS.BOOST_DEF_TRAP({
      cardInstance: trapCard,
      player: trapOwner,
      opponent,
      targetUids: targetMonsterUid ? [targetMonsterUid] : undefined,
      logFn: (msg) => ctx.log(msg),
    });
    if (!res.targetMonsterUid || res.boost <= 0) {
      return false;
    }
  } else {
    const cardName = trapCard.data.namePt || trapCard.data.name;
    ctx.log(`🪤 ${trapOwner.nickname} ativou a Carta Armadilha ${cardName}!`);
  }

  trapOwner.spellTrapZones[trapZoneIndex] = null;
  trapCard.isFaceDown = false;
  trapOwner.graveyard.push(trapCard);

  const trapName = trapCard.data.namePt || trapCard.data.name;
  const targetCard = targetMonsterUid
    ? [...trapOwner.monsterZones, ...opponent.monsterZones, ...opponent.spellTrapZones].find(
        (c) => c?.uid === targetMonsterUid
      )
    : undefined;
  ctx.recordEvent({
    actorSide: trapOwner.id === ctx.player1.id ? 'PLAYER' : 'BOT',
    actorName: trapOwner.nickname,
    actionType: 'ACTIVATE_TRAP',
    cardId: trapCard.data.id,
    cardName: trapName,
    targetCardId: targetCard?.data.id,
    targetCardName: targetCard ? targetCard.data.namePt || targetCard.data.name : undefined,
    details: {
      effectAction: action ?? 'TRAP',
      trapZoneIndex,
      targetMonsterUid: targetMonsterUid ?? null,
    },
    message: `${trapOwner.nickname} ativou a Armadilha ${trapName}${targetCard ? ` em ${targetCard.data.namePt || targetCard.data.name}` : ''}.`,
  });

  return true;
}
