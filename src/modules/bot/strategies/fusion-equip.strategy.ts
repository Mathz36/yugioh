import type { DuelMatchSession } from '../../duel/duel-match.session.js';
import {
  isFMEquipCompatible,
  resolveFMCard,
} from '../../free-duel/fm-database.js';
import { resolveFusionChain } from '../../free-duel/fusion.js';

/**
 * Evaluates whether the bot can fuse 2 cards in hand into a stronger monster
 * and executes the fusion when a free monster zone is available.
 */
export function evaluateAndFuse(session: DuelMatchSession): boolean {
  if (session.matchState.isGameOver) return false;
  if (session.matchState.phase !== 'MAIN1' && session.matchState.phase !== 'MAIN2') return false;

  const bot = session.getActivePlayer();
  if (bot.hand.length < 2) return false;
  if (!bot.monsterZones.some((z) => z === null)) return false;

  // Find best 0-tribute single summon ATK for comparison
  const bestSingleAtk = bot.hand.reduce((best, card) => {
    const isMonster = card.data.type.toLowerCase().includes('monster');
    if (!isMonster || card.data.level > 4) return best;
    return Math.max(best, card.data.attack);
  }, 0);

  let bestPair: { i: number; j: number; atk: number } | null = null;
  for (let i = 0; i < bot.hand.length; i++) {
    for (let j = 0; j < bot.hand.length; j++) {
      if (i === j) continue;
      const outcome = resolveFusionChain([bot.hand[i].data, bot.hand[j].data]);
      if (!outcome.succeeded || !outcome.resultCard) continue;
      const resultAtk = outcome.resultCard.attack;
      if (resultAtk > bestSingleAtk && (!bestPair || resultAtk > bestPair.atk)) {
        bestPair = { i, j, atk: resultAtk };
      }
    }
  }

  if (!bestPair) return false;
  const result = session.fuseCards([bestPair.i, bestPair.j]);
  return result.success;
}

/**
 * Evaluates whether the bot has any Equip Spell in hand compatible with
 * a face-up monster on its field and equips it without occupying a Spell/Trap zone.
 */
export function evaluateAndEquip(session: DuelMatchSession): boolean {
  if (session.matchState.isGameOver) return false;
  if (session.matchState.phase !== 'MAIN1' && session.matchState.phase !== 'MAIN2') return false;

  const bot = session.getActivePlayer();
  const opponent = session.getOpponentPlayer();

  // Sort bot's face-up monsters by highest effective ATK so equips go to the strongest threat
  const monsters = bot.monsterZones
    .filter((m): m is NonNullable<typeof m> => m !== null && !m.isFaceDown)
    .sort(
      (a, b) =>
        session.getEffectiveAttack(b, bot, opponent) -
        session.getEffectiveAttack(a, bot, opponent)
    );

  if (monsters.length === 0) return false;

  for (let handIdx = 0; handIdx < bot.hand.length; handIdx++) {
    const card = bot.hand[handIdx];
    if (card.data.effectDefinition?.action !== 'EQUIP_MONSTER') continue;

    const equipFm = resolveFMCard(card.data);
    for (const monster of monsters) {
      const monsterFm = resolveFMCard(monster.data);
      if (equipFm && monsterFm && !isFMEquipCompatible(equipFm.id, monsterFm.id)) {
        continue;
      }
      const res = session.equipMonster(handIdx, monster.uid);
      if (res.success) return true;
    }
  }

  return false;
}
