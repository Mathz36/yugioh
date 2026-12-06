import type { CardInstance, PlayerDuelState } from '../../duel/duel.types.js';
import type {
  ActionExecutionContext,
  CoinTossClearResult,
  DestroyMonsterResult,
  DestroyOpponentMonstersResult,
  DestroySpellTrapResult,
  EffectiveAtkFn,
  ReturnToHandResult,
  TriggerMirrorForceResult,
} from '../effects.types.js';
import {
  resetFieldTransientState,
  sendMonsterToGraveyard,
} from '../effects.utils.js';

/**
 * DESTROY_MONSTER: Destroys target monster(s) and sends them to the GY.
 * If targetUids provided, targets them; otherwise picks the opponent's strongest monster(s).
 */
export function handleDestroyMonster(
  context: ActionExecutionContext,
  effectiveAtkFn?: EffectiveAtkFn
): DestroyMonsterResult {
  const { cardInstance, player, opponent, targetUids, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const effectDef = cardInstance.data.effectDefinition;
  const maxTargets: number =
    (typeof effectDef?.target === 'object' && effectDef?.target?.maxTargets) ||
    effectDef?.target_max_count ||
    effectDef?.target_count ||
    1;

  const opponentMonsters = opponent.monsterZones
    .map((m, idx) => ({ card: m, index: idx }))
    .filter((item): item is { card: CardInstance; index: number } => item.card !== null);

  if (opponentMonsters.length === 0) {
    logFn?.(`🪲 EFEITO FLIP ATIVADO! ${cardName} não encontrou monstros do oponente para destruir.`);
    return { destroyedCardUids: [], destroyedNames: [] };
  }

  let targetsToDestroy: { card: CardInstance; index: number }[] = [];

  if (targetUids && targetUids.length > 0) {
    const targetSet = new Set(targetUids.slice(0, maxTargets));
    targetsToDestroy = opponentMonsters.filter((item) => targetSet.has(item.card.uid));
  }

  if (targetsToDestroy.length === 0) {
    const getAtk = effectiveAtkFn || ((c: CardInstance) => c.data.attack);
    const sorted = [...opponentMonsters].sort(
      (a, b) => getAtk(b.card, opponent, player) - getAtk(a.card, opponent, player)
    );
    targetsToDestroy = sorted.slice(0, maxTargets);
  }

  const destroyedCardUids: string[] = [];
  const destroyedNames: string[] = [];

  for (const target of targetsToDestroy) {
    opponent.monsterZones[target.index] = null;
    resetFieldTransientState(target.card);
    opponent.graveyard.push(target.card);
    const targetName = target.card.data.namePt || target.card.data.name;
    destroyedCardUids.push(target.card.uid);
    destroyedNames.push(targetName);
    logFn?.(`🪲 EFEITO FLIP ATIVADO! ${cardName} destruiu o monstro ${targetName} do oponente!`);
  }

  return { destroyedCardUids, destroyedNames };
}

/**
 * RETURN_TO_HAND: Smart multi-target bounce effect (e.g. Penguin Soldier).
 */
export function handleReturnToHand(
  context: ActionExecutionContext,
  effectiveAtkFn?: EffectiveAtkFn
): ReturnToHandResult {
  const { cardInstance, player, opponent, targetUids, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const effectDef = cardInstance.data.effectDefinition;
  const maxTargets: number =
    (typeof effectDef?.target === 'object' && effectDef?.target?.maxTargets) ||
    effectDef?.target_max_count ||
    effectDef?.target_count ||
    2;

  const opponentMonsters = opponent.monsterZones
    .map((m, idx) => ({ card: m, index: idx }))
    .filter((item): item is { card: CardInstance; index: number } => item.card !== null);

  if (opponentMonsters.length === 0) {
    logFn?.(`🐧 EFEITO FLIP ATIVADO! ${cardName} não encontrou monstros do oponente para devolver.`);
    return { returnedCardUids: [], returnedNames: [] };
  }

  let targetsToReturn: { card: CardInstance; index: number }[] = [];

  if (opponentMonsters.length <= maxTargets) {
    targetsToReturn = [...opponentMonsters];
  } else {
    if (targetUids && targetUids.length > 0) {
      const targetSet = new Set(targetUids.slice(0, maxTargets));
      targetsToReturn = opponentMonsters.filter((item) => targetSet.has(item.card.uid));
    }

    if (targetsToReturn.length === 0) {
      const getAtk = effectiveAtkFn || ((c: CardInstance) => c.data.attack);
      const sortedByAtk = [...opponentMonsters].sort(
        (a, b) => getAtk(b.card, opponent, player) - getAtk(a.card, opponent, player)
      );
      targetsToReturn = sortedByAtk.slice(0, maxTargets);
    }
  }

  const returnedCardUids: string[] = [];
  const returnedNames: string[] = [];

  for (const target of targetsToReturn) {
    opponent.monsterZones[target.index] = null;
    resetFieldTransientState(target.card);
    opponent.hand.push(target.card);
    const targetName = target.card.data.namePt || target.card.data.name;
    returnedCardUids.push(target.card.uid);
    returnedNames.push(targetName);
    logFn?.(`🐧 EFEITO FLIP ATIVADO! ${cardName} devolveu ${targetName} para a mão de ${opponent.nickname}!`);
  }

  return { returnedCardUids, returnedNames };
}

/**
 * COIN_TOSS_CLEAR: 50/50 Coin toss with clear / burn outcomes (e.g. Time Wizard).
 */
export function handleCoinTossClear(context: ActionExecutionContext): CoinTossClearResult {
  const { cardInstance, player, opponent, randomIntFn, logFn } = context;

  const coinRoll = randomIntFn ? randomIntFn(2) : Math.floor(Math.random() * 2);
  const outcome: 'HEADS' | 'TAILS' = coinRoll === 0 ? 'HEADS' : 'TAILS';
  const destroyedUids: string[] = [];
  let burnDamage = 0;

  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  logFn?.(`⏰ EFEITO DE IGNIÇÃO! ${player.nickname} ativou o efeito de ${cardName}! Girando a moeda...`);

  if (outcome === 'HEADS') {
    logFn?.(`🪙 RESULTADO: CARA (HEADS)! A magia do tempo teve sucesso absoluto!`);
    for (let i = 0; i < opponent.monsterZones.length; i++) {
      const monster = opponent.monsterZones[i];
      if (monster) {
        destroyedUids.push(monster.uid);
        opponent.monsterZones[i] = null;
        resetFieldTransientState(monster);
        opponent.graveyard.push(monster);
        const monName = monster.data.namePt || monster.data.name;
        logFn?.(`💥 Monstro do oponente ${monName} foi destruído pelo efeito do tempo!`);
      }
    }
  } else {
    logFn?.(`🪙 RESULTADO: COROA (TAILS)! O feitiço do tempo voltou-se contra você!`);
    let totalDestroyedAtk = 0;
    for (let i = 0; i < player.monsterZones.length; i++) {
      const monster = player.monsterZones[i];
      if (monster) {
        destroyedUids.push(monster.uid);
        totalDestroyedAtk += monster.data.attack + (monster.tempAtkBoost ?? 0);
        player.monsterZones[i] = null;
        resetFieldTransientState(monster);
        player.graveyard.push(monster);
        const monName = monster.data.namePt || monster.data.name;
        logFn?.(`💥 Seu monstro ${monName} foi destruído pela explosão temporal!`);
      }
    }

    burnDamage = Math.floor(totalDestroyedAtk / 2);
    player.lifePoints = Math.max(0, player.lifePoints - burnDamage);
    logFn?.(`🩸 ${player.nickname} sofreu ${burnDamage} de dano de efeito (metade do ATK total destruído)!`);
  }

  return {
    success: true,
    outcome,
    destroyedUids,
    burnDamage,
  };
}

/**
 * DESTROY_ALL_MONSTERS: Destroys all monsters on both sides of the field (e.g. Dark Hole).
 */
export function handleDestroyAllMonsters(
  context: ActionExecutionContext
): { destroyedCardUids: string[] } {
  const { cardInstance, player, opponent, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const destroyedCardUids: string[] = [];

  for (let i = 0; i < player.monsterZones.length; i++) {
    const monster = player.monsterZones[i];
    if (monster) {
      sendMonsterToGraveyard(destroyedCardUids, monster, player, i);
    }
  }

  for (let i = 0; i < opponent.monsterZones.length; i++) {
    const monster = opponent.monsterZones[i];
    if (monster) {
      sendMonsterToGraveyard(destroyedCardUids, monster, opponent, i);
    }
  }

  logFn?.(`🕳️ EFEITO MÁGICO! ${player.nickname} ativou ${cardName}! Todos os monstros no campo foram destruídos!`);
  return { destroyedCardUids };
}

/**
 * DESTROY_OPPONENT_MONSTERS: Destroys all monsters on the opponent's field and sends them to the GY (e.g. Raigeki).
 */
export function handleDestroyOpponentMonsters(
  context: ActionExecutionContext
): DestroyOpponentMonstersResult {
  const { cardInstance, opponent, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const destroyedCardUids: string[] = [];
  const destroyedNames: string[] = [];

  for (let i = 0; i < opponent.monsterZones.length; i++) {
    const monster = opponent.monsterZones[i];
    if (monster) {
      opponent.monsterZones[i] = null;
      resetFieldTransientState(monster);
      opponent.graveyard.push(monster);
      destroyedCardUids.push(monster.uid);
      const name = monster.data.namePt || monster.data.name;
      destroyedNames.push(name);
    }
  }

  if (destroyedCardUids.length > 0) {
    logFn?.(`⚡ DESTRUIÇÃO TOTAL! ${cardName} destruiu todos os monstros do oponente (${destroyedNames.join(', ')})!`);
  } else {
    logFn?.(`⚡ ${cardName} foi ativado, mas o oponente não controlava monstros no campo.`);
  }

  return { destroyedCardUids, destroyedNames };
}

/**
 * DESTROY_LOWEST_ATK_MONSTER: Destroys the opponent's face-up monster with the lowest ATK (e.g. Fissure).
 */
export function handleDestroyLowestAtkMonster(
  context: ActionExecutionContext,
  effectiveAtkFn?: EffectiveAtkFn
): { destroyedCardUid?: string; destroyedName?: string } {
  const { cardInstance, player, opponent, targetUids, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;

  const faceUpMonsters = opponent.monsterZones
    .map((m, idx) => ({ card: m, index: idx }))
    .filter((item): item is { card: CardInstance; index: number } => item.card !== null && !item.card.isFaceDown);

  if (faceUpMonsters.length === 0) {
    logFn?.(`⚡ ${player.nickname} ativou ${cardName}, mas o oponente não controla monstros com a face para cima!`);
    return {};
  }

  const getAtk = effectiveAtkFn || ((c: CardInstance) => c.data.attack + (c.tempAtkBoost ?? 0));
  const minAtk = Math.min(
    ...faceUpMonsters.map((item) => getAtk(item.card, opponent, player))
  );
  const tiedLowest = faceUpMonsters.filter(
    (item) => getAtk(item.card, opponent, player) === minAtk
  );

  const chosenFromTie =
    targetUids && targetUids.length > 0
      ? tiedLowest.find((item) => targetUids.includes(item.card.uid))
      : undefined;
  const lowest = chosenFromTie ?? tiedLowest[0];

  opponent.monsterZones[lowest.index] = null;
  resetFieldTransientState(lowest.card);
  opponent.graveyard.push(lowest.card);
  const targetName = lowest.card.data.namePt || lowest.card.data.name;

  logFn?.(`⚡ EFEITO MÁGICO! ${cardName} abriu uma fenda no solo e destruiu ${targetName}!`);
  return {
    destroyedCardUid: lowest.card.uid,
    destroyedName: targetName,
  };
}

/**
 * DESTROY_SUMMONED_MONSTER: Destroys a summoned monster (e.g. Trap Hole).
 */
export function handleDestroySummonedMonster(
  context: ActionExecutionContext
): { destroyed: boolean } {
  const { cardInstance, opponent, targetUids, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;

  if (!targetUids || targetUids.length === 0) {
    return { destroyed: false };
  }

  const targetUid = targetUids[0];
  const zoneIdx = opponent.monsterZones.findIndex((m) => m?.uid === targetUid);

  if (zoneIdx === -1) {
    return { destroyed: false };
  }

  const targetMonster = opponent.monsterZones[zoneIdx]!;
  opponent.monsterZones[zoneIdx] = null;
  resetFieldTransientState(targetMonster);
  opponent.graveyard.push(targetMonster);
  const targetName = targetMonster.data.namePt || targetMonster.data.name;

  logFn?.(`🪤 ARMADILHA ATIVADA! ${cardName} destruiu o monstro recém-invocado ${targetName}!`);
  return { destroyed: true };
}

/**
 * DESTROY_SPELL_TRAP: Removes target Spell/Trap card(s) from the opponent's Spell/Trap zones.
 */
export function handleDestroySpellTrap(context: ActionExecutionContext): DestroySpellTrapResult {
  const { cardInstance, opponent, targetUids, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const effectDef = cardInstance.data.effectDefinition;
  const maxTargets: number =
    (typeof effectDef?.target === 'object' && effectDef?.target?.maxTargets) ||
    effectDef?.target_max_count ||
    effectDef?.target_count ||
    1;

  const opponentSpellTraps = opponent.spellTrapZones
    .map((c, idx) => ({ card: c, index: idx }))
    .filter((item): item is { card: CardInstance; index: number } => item.card !== null);

  if (opponentSpellTraps.length === 0) {
    logFn?.(`🌪️ ${cardName} foi ativado, mas o oponente não possui Cartas Mágicas/Armadilhas no campo!`);
    return { destroyedCardUids: [], destroyedNames: [] };
  }

  let targetsToDestroy: { card: CardInstance; index: number }[] = [];
  if (targetUids && targetUids.length > 0) {
    const targetSet = new Set(targetUids.slice(0, maxTargets));
    targetsToDestroy = opponentSpellTraps.filter((item) => targetSet.has(item.card.uid));
  } else {
    targetsToDestroy = opponentSpellTraps.slice(0, maxTargets);
  }

  if (targetsToDestroy.length === 0) {
    logFn?.(`🌪️ ${cardName} não encontrou nenhum alvo válido na Zona de Magia/Armadilha do oponente.`);
    return { destroyedCardUids: [], destroyedNames: [] };
  }

  const destroyedCardUids: string[] = [];
  const destroyedNames: string[] = [];

  for (const target of targetsToDestroy) {
    opponent.spellTrapZones[target.index] = null;
    target.card.isFaceDown = false;
    opponent.graveyard.push(target.card);
    const targetName = target.card.data.namePt || target.card.data.name;
    destroyedCardUids.push(target.card.uid);
    destroyedNames.push(targetName);
    logFn?.(`🌪️ DESTRUIÇÃO DE MAGIA/ARMADILHA! ${cardName} destruiu ${targetName} do oponente!`);
  }

  return { destroyedCardUids, destroyedNames };
}

/**
 * TRIGGER_MIRROR_FORCE: Destroys all opponent monsters currently in ATTACK position (e.g. Mirror Force).
 */
export function handleTriggerMirrorForce(
  context: ActionExecutionContext
): TriggerMirrorForceResult {
  const { cardInstance, opponent, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const destroyedCardUids: string[] = [];
  const destroyedNames: string[] = [];

  for (let i = 0; i < opponent.monsterZones.length; i++) {
    const monster = opponent.monsterZones[i];
    if (monster && monster.position === 'ATTACK') {
      opponent.monsterZones[i] = null;
      resetFieldTransientState(monster);
      opponent.graveyard.push(monster);
      destroyedCardUids.push(monster.uid);
      const name = monster.data.namePt || monster.data.name;
      destroyedNames.push(name);
      logFn?.(`💥 ${name} em Modo de Ataque foi destruído por ${cardName}!`);
    }
  }

  if (destroyedCardUids.length > 0) {
    logFn?.(`🪤 FORÇA DO ESPELHO! ${cardName} refletiu o ataque e destruiu todos os monstros em Posição de Ataque do oponente!`);
  } else {
    logFn?.(`🪤 ${cardName} foi ativado, mas não havia monstros em Posição de Ataque para destruir.`);
  }

  return { destroyedCardUids, destroyedNames };
}

/**
 * DESTROY_ALL_OPPONENT_SPELL_TRAPS: Destroys all Spell/Trap cards on the opponent's field (e.g. Harpie's Feather Duster).
 */
export function handleDestroyAllOpponentSpellTraps(
  context: ActionExecutionContext
): { destroyedCardUids: string[]; destroyedNames: string[] } {
  const { cardInstance, opponent, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const destroyedCardUids: string[] = [];
  const destroyedNames: string[] = [];

  for (let i = 0; i < opponent.spellTrapZones.length; i++) {
    const st = opponent.spellTrapZones[i];
    if (!st) continue;
    opponent.spellTrapZones[i] = null;
    st.isFaceDown = false;
    opponent.graveyard.push(st);
    const targetName = st.data.namePt || st.data.name;
    destroyedCardUids.push(st.uid);
    destroyedNames.push(targetName);
  }

  if (destroyedCardUids.length > 0) {
    logFn?.(`🌪️ ${cardName} varreu todas as Magias e Armadilhas do oponente (${destroyedNames.join(', ')})!`);
  } else {
    logFn?.(`🌪️ ${cardName} foi ativada, mas o oponente não tinha Magias ou Armadilhas no campo.`);
  }

  return { destroyedCardUids, destroyedNames };
}

/**
 * DESTROY_OPPONENT_MONSTERS_ATK_MIN: Destroys all opponent monsters with effective ATK >= minAtk (e.g. Crush Card).
 */
export function handleDestroyOpponentMonstersAtkMin(
  context: ActionExecutionContext,
  getEffectiveAtk: (card: CardInstance, owner: PlayerDuelState, opponent: PlayerDuelState) => number
): { destroyedCardUids: string[]; destroyedNames: string[] } {
  const { cardInstance, player, opponent, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const minAtk = Number(cardInstance.data.effectDefinition?.minAtk ?? 1500);
  const destroyedCardUids: string[] = [];
  const destroyedNames: string[] = [];

  for (let i = 0; i < opponent.monsterZones.length; i++) {
    const monster = opponent.monsterZones[i];
    if (!monster) continue;
    if (getEffectiveAtk(monster, opponent, player) >= minAtk) {
      opponent.monsterZones[i] = null;
      resetFieldTransientState(monster);
      opponent.graveyard.push(monster);
      const targetName = monster.data.namePt || monster.data.name;
      destroyedCardUids.push(monster.uid);
      destroyedNames.push(targetName);
      logFn?.(`💀 ${cardName} destruiu ${targetName} (ATK >= ${minAtk})!`);
    }
  }

  return { destroyedCardUids, destroyedNames };
}

/**
 * DESTROY_MONSTERS_BY_RACE: Destroys all monsters of a specific race on both fields (e.g. Dragon Capture Jar, Warrior Elimination).
 */
export function handleDestroyMonstersByRace(
  context: ActionExecutionContext
): { destroyedCardUids: string[]; destroyedNames: string[] } {
  const { cardInstance, player, opponent, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const targetRace = String(cardInstance.data.effectDefinition?.race ?? '').toLowerCase();
  const destroyedCardUids: string[] = [];
  const destroyedNames: string[] = [];

  if (!targetRace) return { destroyedCardUids, destroyedNames };

  const sweepField = (owner: PlayerDuelState) => {
    for (let i = 0; i < owner.monsterZones.length; i++) {
      const monster = owner.monsterZones[i];
      if (!monster) continue;
      if ((monster.data.race ?? '').toLowerCase() === targetRace) {
        owner.monsterZones[i] = null;
        resetFieldTransientState(monster);
        owner.graveyard.push(monster);
        const targetName = monster.data.namePt || monster.data.name;
        destroyedCardUids.push(monster.uid);
        destroyedNames.push(targetName);
        logFn?.(`💥 ${cardName} destruiu ${targetName} (${monster.data.race})!`);
      }
    }
  };

  sweepField(opponent);
  sweepField(player);

  return { destroyedCardUids, destroyedNames };
}
