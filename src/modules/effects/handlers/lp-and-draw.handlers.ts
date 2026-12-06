import type {
  ActionExecutionContext,
  GainLpResult,
  InflictDamageResult,
} from '../effects.types.js';

/**
 * DRAW_CARDS: Draws N cards from deck (e.g. Pot of Greed).
 */
export function handleDrawCards(context: ActionExecutionContext): { cardsDrawn: number } {
  const { cardInstance, player, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const count = cardInstance.data.effectDefinition?.value || 2;
  let drawn = 0;

  for (let i = 0; i < count; i++) {
    if (player.deck.length > 0) {
      const topCard = player.deck.pop()!;
      player.hand.push(topCard);
      drawn++;
    }
  }

  logFn?.(`🏺 EFEITO MÁGICO! ${player.nickname} ativou ${cardName} e comprou ${drawn} carta(s) do Deck!`);
  return { cardsDrawn: drawn };
}

/**
 * GAIN_LP: Increases the active player's Life Points by `effectDefinition.value`.
 */
export function handleGainLp(context: ActionExecutionContext): GainLpResult {
  const { cardInstance, player, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const amount = Math.max(0, Number(cardInstance.data.effectDefinition?.value ?? 0));

  player.lifePoints += amount;
  logFn?.(`💚 EFEITO DE CURA! ${player.nickname} ativou ${cardName} e recuperou ${amount} Pontos de Vida!`);

  return { gainedLp: amount };
}

/**
 * INFLICT_DAMAGE: Decreases the opponent's Life Points by `effectDefinition.value`.
 */
export function handleInflictDamage(context: ActionExecutionContext): InflictDamageResult {
  const { cardInstance, player, opponent, logFn } = context;
  const cardName = cardInstance.data.namePt || cardInstance.data.name;
  const amount = Math.max(0, Number(cardInstance.data.effectDefinition?.value ?? 0));

  opponent.lifePoints = Math.max(0, opponent.lifePoints - amount);
  logFn?.(`🔥 DANO DE EFEITO! ${player.nickname} ativou ${cardName} e causou ${amount} de dano aos Pontos de Vida de ${opponent.nickname}!`);

  return { damageDealt: amount };
}
