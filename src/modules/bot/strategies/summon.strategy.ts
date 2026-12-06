import type { CardInstance } from '../../duel/duel.types.js';
import type { DuelMatchSession } from '../../duel/duel-match.session.js';

/**
 * Evaluates the bot's hand and executes the strongest legal Normal or Tribute Summon.
 */
export function evaluateAndSummon(
  session: DuelMatchSession
): { summonedCard: CardInstance; zoneIndex: number } | null {
  const bot = session.getActivePlayer();

  const emptyZoneIndex = bot.monsterZones.findIndex((z) => z === null);

  const currentMonstersOnField = bot.monsterZones
    .map((m, idx) => ({ card: m, index: idx }))
    .filter((item): item is { card: CardInstance; index: number } => item.card !== null);

  const summonableCards = bot.hand
    .filter((c) => {
      const typeLower = (c.data.type || '').toLowerCase();
      const isSpellOrTrap =
        typeLower.includes('spell') ||
        typeLower.includes('mágica') ||
        typeLower.includes('trap') ||
        typeLower.includes('armadilha');
      return !isSpellOrTrap && c.data.level >= 1;
    })
    .sort((a, b) => b.data.attack - a.data.attack);

  for (const card of summonableCards) {
    if (card.data.level >= 1 && card.data.level <= 4 && emptyZoneIndex !== -1) {
      const isFlipMonster = card.data.effectType === 'FLIP';
      const position = isFlipMonster ? 'DEFENSE' : 'ATTACK';
      const isFaceDown = isFlipMonster;

      const success = session.normalSummon(card.uid, emptyZoneIndex, position, [], isFaceDown);
      if (success) {
        return { summonedCard: card, zoneIndex: emptyZoneIndex };
      }
    } else if (card.data.level >= 5 && card.data.level <= 6 && currentMonstersOnField.length >= 1) {
      const sortedTributes = [...currentMonstersOnField].sort(
        (a, b) => a.card.data.attack - b.card.data.attack
      );
      const sacrifice = sortedTributes[0];
      const targetZone = emptyZoneIndex !== -1 ? emptyZoneIndex : sacrifice.index;
      const success = session.normalSummon(card.uid, targetZone, 'ATTACK', [sacrifice.index]);
      if (success) {
        return { summonedCard: card, zoneIndex: targetZone };
      }
    } else if (card.data.level >= 7 && currentMonstersOnField.length >= 2) {
      const sortedTributes = [...currentMonstersOnField].sort(
        (a, b) => a.card.data.attack - b.card.data.attack
      );
      const sacrifices = [sortedTributes[0].index, sortedTributes[1].index];
      const targetZone = emptyZoneIndex !== -1 ? emptyZoneIndex : sacrifices[0];
      const success = session.normalSummon(card.uid, targetZone, 'ATTACK', sacrifices);
      if (success) {
        return { summonedCard: card, zoneIndex: targetZone };
      }
    }
  }

  return null;
}
