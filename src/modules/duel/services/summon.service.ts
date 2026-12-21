import type {
  BattleCardSnapshot,
  BattlePosition,
  DuelSessionContext,
} from '../duel.types.js';
import { DuelRuleEngine } from '../rules.engine.js';

/**
 * Executes a Normal Summon or Tribute Summon (face-up or face-down Set) during Main Phase.
 */
export function executeNormalSummon(
  ctx: DuelSessionContext,
  cardUid: string,
  targetZoneIndex: number,
  position: BattlePosition = 'ATTACK',
  tributeZoneIndices: number[] = [],
  isFaceDown: boolean = false
): boolean {
  if (ctx.matchState.isGameOver) return false;
  if (ctx.matchState.phase !== 'MAIN1' && ctx.matchState.phase !== 'MAIN2') {
    ctx.log('Você só pode invocar monstros durante a Fase Principal.');
    return false;
  }

  const player = ctx.getActivePlayer();
  if (player.hasNormalSummonedThisTurn) {
    ctx.log('Você já realizou uma Invocação Normal neste turno.');
    return false;
  }

  const handIndex = player.hand.findIndex((c) => c.uid === cardUid);
  if (handIndex === -1) return false;
  const card = player.hand[handIndex];
  if (!card || !card.data) return false;

  const typeLower = (card.data.type || '').toLowerCase();
  const isSpellOrTrap =
    typeLower.includes('spell') ||
    typeLower.includes('mágica') ||
    typeLower.includes('trap') ||
    typeLower.includes('armadilha');
  if (isSpellOrTrap) {
    ctx.log('Apenas Cartas de Monstro podem ser invocadas.');
    return false;
  }

  if (typeof card.data.level !== 'number' || card.data.level < 1) {
    ctx.log('Nível de monstro inválido.');
    return false;
  }

  if (targetZoneIndex < 0 || targetZoneIndex > 4) {
    ctx.log('Zona de monstro inválida.');
    return false;
  }

  const requiredTributes = DuelRuleEngine.getRequiredTributes(card.data.level);
  if (tributeZoneIndices.length !== requiredTributes) {
    ctx.log(
      `Monstros Nível ${card.data.level} exigem exatamente ${requiredTributes} sacrifício(s).`
    );
    return false;
  }

  const isTargetZoneFreedByTribute = tributeZoneIndices.includes(targetZoneIndex);
  if (player.monsterZones[targetZoneIndex] !== null && !isTargetZoneFreedByTribute) {
    ctx.log('Zona de monstro já ocupada.');
    return false;
  }

  const uniqueTributes = new Set(tributeZoneIndices);
  if (uniqueTributes.size !== tributeZoneIndices.length) {
    ctx.log('Não é permitido selecionar o mesmo monstro mais de uma vez para sacrifício.');
    return false;
  }

  const sacrificedCards: BattleCardSnapshot[] = [];
  for (const zoneIdx of tributeZoneIndices) {
    const tributeMonster = player.monsterZones[zoneIdx];
    if (!tributeMonster) {
      ctx.log('Monstro de sacrifício inválido selecionado.');
      return false;
    }
    const tributeName = tributeMonster.data.namePt || tributeMonster.data.name;
    sacrificedCards.push({
      id: tributeMonster.data.id,
      name: tributeName,
      type: tributeMonster.data.type,
      level: tributeMonster.data.level,
      attack: tributeMonster.data.attack,
      defense: tributeMonster.data.defense,
      zoneIndex: zoneIdx,
      position: tributeMonster.position,
      isFaceDown: Boolean(tributeMonster.isFaceDown),
    });
    player.monsterZones[zoneIdx] = null;
    tributeMonster.isFaceDown = false;
    tributeMonster.tempAtkBoost = 0;
    tributeMonster.tempDefBoost = 0;
    player.graveyard.push(tributeMonster);
    ctx.log(`🔥 ${player.nickname} sacrificou ${tributeName} para o Cemitério.`);
  }

  player.hand.splice(handIndex, 1);
  card.position = position;
  card.isFaceDown = isFaceDown;
  card.turnSummoned = ctx.matchState.currentTurn;
  card.turnSet = isFaceDown ? ctx.matchState.currentTurn : undefined;
  card.hasAttacked = false;
  card.hasChangedPositionThisTurn = false;
  card.hasUsedEffectThisTurn = false;
  player.monsterZones[targetZoneIndex] = card;
  player.hasNormalSummonedThisTurn = true;

  const cardName = card.data.namePt || card.data.name;
  const posName = position === 'ATTACK' ? 'Posição de Ataque' : 'Posição de Defesa';
  const actorSide = player.id === ctx.player1.id ? 'PLAYER' : 'BOT';
  const actionType =
    sacrificedCards.length > 0
      ? 'TRIBUTE_SUMMON'
      : isFaceDown
      ? 'SET_MONSTER'
      : 'NORMAL_SUMMON';

  if (isFaceDown) {
    ctx.log(`🎴 ${player.nickname} baixou um monstro de cabeça para baixo!`);
  } else {
    ctx.log(`🌟 ${player.nickname} invocou ${cardName} em ${posName}!`);
  }

  const sacrificeSummary =
    sacrificedCards.length > 0
      ? ` (sacrificando: ${sacrificedCards.map((s) => `${s.name} [ATK ${s.attack}/DEF ${s.defense}]`).join(', ')})`
      : '';

  ctx.recordEvent({
    actorSide,
    actorName: player.nickname,
    actionType,
    cardId: card.data.id,
    cardName,
    details: {
      zoneIndex: targetZoneIndex,
      position,
      isFaceDown,
      level: card.data.level,
      attack: card.data.attack,
      defense: card.data.defense,
      requiredTributes,
      sacrificedCards,
    },
    message: isFaceDown
      ? `${player.nickname} baixou ${cardName} virado para baixo na zona ${targetZoneIndex + 1}${sacrificeSummary}.`
      : `${player.nickname} invocou ${cardName} (Nv.${card.data.level}, ${card.data.attack}/${card.data.defense}) em ${posName} na zona ${targetZoneIndex + 1}${sacrificeSummary}.`,
  });

  return true;
}
