import type { CardInstance } from '../../duel/duel.types.js';
import type { DuelMatchSession } from '../../duel/duel-match.session.js';
import type {
  BotDestroyedCardHint,
  BotSpellTrapActionResult,
} from '../bot.types.js';

/**
 * Executes a SINGLE tactical Spell activation or Trap set action for the active Bot player,
 * returning rich metadata so the UI can animate, notify, and pace actions.
 */
export function evaluateNextSpellOrTrapAction(
  session: DuelMatchSession
): BotSpellTrapActionResult | null {
  if (session.matchState.isGameOver) return null;
  if (session.matchState.phase !== 'MAIN1' && session.matchState.phase !== 'MAIN2') return null;

  const bot = session.getActivePlayer();
  const opponent = session.getOpponentPlayer();

  const executeTrackedSpell = (
    card: CardInstance,
    fallbackAction: string,
    targetUids?: string[]
  ): BotSpellTrapActionResult | null => {
    const prevBotMonsters: (BotDestroyedCardHint | null)[] = bot.monsterZones.map((m, idx) =>
      m ? { uid: m.uid, zoneIndex: idx, name: m.data.name, namePt: m.data.namePt } : null
    );
    const prevOppMonsters: (BotDestroyedCardHint | null)[] = opponent.monsterZones.map((m, idx) =>
      m ? { uid: m.uid, zoneIndex: idx, name: m.data.name, namePt: m.data.namePt } : null
    );
    const prevOppSpellTraps: (BotDestroyedCardHint | null)[] = opponent.spellTrapZones.map(
      (st, idx) =>
        st ? { uid: st.uid, zoneIndex: idx, name: st.data.name, namePt: st.data.namePt } : null
    );
    const prevBotLp = bot.lifePoints;
    const prevOppLp = opponent.lifePoints;
    const prevBotDeckLen = bot.deck.length;

    const activated = session.activateSpell(card.uid, undefined, targetUids);
    if (!activated) return null;

    const destroyedBotMonsters = prevBotMonsters.filter(
      (item): item is BotDestroyedCardHint =>
        item !== null && !bot.monsterZones.some((m) => m?.uid === item.uid)
    );
    const destroyedOpponentMonsters = prevOppMonsters.filter(
      (item): item is BotDestroyedCardHint =>
        item !== null && !opponent.monsterZones.some((m) => m?.uid === item.uid)
    );
    const destroyedOpponentSpellTraps = prevOppSpellTraps.filter(
      (item): item is BotDestroyedCardHint =>
        item !== null && !opponent.spellTrapZones.some((st) => st?.uid === item.uid)
    );

    const cardsDrawn = Math.max(0, prevBotDeckLen - bot.deck.length);
    const lpGained = Math.max(0, bot.lifePoints - prevBotLp);
    const damageDealt = Math.max(0, prevOppLp - opponent.lifePoints);

    return {
      kind: 'ACTIVATE_SPELL',
      card,
      action: card.data.effectDefinition?.action || fallbackAction,
      destroyedOpponentMonsters,
      destroyedBotMonsters,
      destroyedOpponentSpellTraps,
      cardsDrawn: cardsDrawn > 0 ? cardsDrawn : undefined,
      lpGained: lpGained > 0 ? lpGained : undefined,
      damageDealt: damageDealt > 0 ? damageDealt : undefined,
    };
  };

  // 1. Activate Pot of Greed (DRAW_CARDS) first to maximize options
  const potCard = bot.hand.find(
    (c) => c.data.effectDefinition?.action === 'DRAW_CARDS' || c.data.id === '55144522'
  );
  const drawCount = Number(potCard?.data.effectDefinition?.value ?? 2);
  if (potCard && bot.deck.length >= drawCount) {
    return executeTrackedSpell(potCard, 'DRAW_CARDS');
  }

  // 2. Check Dark Hole (DESTROY_ALL_MONSTERS)
  const darkHoleCard = bot.hand.find(
    (c) => c.data.effectDefinition?.action === 'DESTROY_ALL_MONSTERS' || c.data.id === '53129443'
  );
  if (darkHoleCard) {
    const botMonsters = bot.monsterZones.filter((m): m is CardInstance => m !== null);
    const oppMonsters = opponent.monsterZones.filter((m): m is CardInstance => m !== null);
    const maxBotAtk = botMonsters.reduce(
      (max, m) => Math.max(max, session.getEffectiveAttack(m, bot, opponent)),
      0
    );
    const maxOppAtk = oppMonsters.reduce(
      (max, m) => Math.max(max, m.isFaceDown ? 0 : session.getEffectiveAttack(m, opponent, bot)),
      0
    );

    if (
      oppMonsters.length > 0 &&
      (oppMonsters.length > botMonsters.length || maxOppAtk > maxBotAtk)
    ) {
      return executeTrackedSpell(darkHoleCard, 'DESTROY_ALL_MONSTERS');
    }
  }

  // 3. Check Fissure (DESTROY_LOWEST_ATK_MONSTER)
  const fissureCard = bot.hand.find(
    (c) =>
      c.data.effectDefinition?.action === 'DESTROY_LOWEST_ATK_MONSTER' || c.data.id === '66788016'
  );
  if (fissureCard) {
    const oppFaceUpMonsters = opponent.monsterZones.filter(
      (m): m is CardInstance => m !== null && !m.isFaceDown
    );
    if (oppFaceUpMonsters.length > 0) {
      return executeTrackedSpell(fissureCard, 'DESTROY_LOWEST_ATK_MONSTER');
    }
  }

  // 4. Check Raigeki (DESTROY_OPPONENT_MONSTERS)
  const raigekiCard = bot.hand.find(
    (c) =>
      c.data.effectDefinition?.action === 'DESTROY_ALL_OPPONENT_MONSTERS' ||
      c.data.effectDefinition?.action === 'DESTROY_OPPONENT_MONSTERS' ||
      c.data.id === '12580477'
  );
  if (raigekiCard) {
    const oppMonsters = opponent.monsterZones.filter((m) => m !== null);
    if (oppMonsters.length > 0) {
      return executeTrackedSpell(raigekiCard, 'DESTROY_OPPONENT_MONSTERS');
    }
  }

  // 5. Check LP-Gain Spells (e.g., Dian Keto)
  const healCard = bot.hand.find((c) => c.data.effectDefinition?.action === 'GAIN_LP');
  if (healCard) {
    return executeTrackedSpell(healCard, 'GAIN_LP');
  }

  // 6. Check Direct Burn Spells
  const burnCard = bot.hand.find((c) => c.data.effectDefinition?.action === 'INFLICT_DAMAGE');
  if (burnCard) {
    return executeTrackedSpell(burnCard, 'INFLICT_DAMAGE');
  }

  // 7. Check Spell/Trap Removal Spells (e.g., De-Spell)
  const removalCard = bot.hand.find(
    (c) => c.data.effectDefinition?.action === 'DESTROY_SPELL_TRAP'
  );
  if (removalCard) {
    const targetSt = opponent.spellTrapZones.find((st): st is CardInstance => st !== null);
    if (targetSt) {
      return executeTrackedSpell(removalCard, 'DESTROY_SPELL_TRAP', [targetSt.uid]);
    }
  }

  // 8. Set ONE Trap card
  const emptyStZone = bot.spellTrapZones.findIndex((z) => z === null);
  if (emptyStZone !== -1) {
    const trapCard = bot.hand.find((c) => {
      const typeLower = (c.data.type || '').toLowerCase();
      return (
        c.data.effectDefinition?.action === 'TRAP_TRIGGER_ON_SUMMON' ||
        c.data.effectDefinition?.action === 'TRIGGER_MIRROR_FORCE' ||
        c.data.effectDefinition?.action === 'TRIGGER_ON_ATTACK_MIRROR_FORCE' ||
        c.data.effectDefinition?.action === 'MIRROR_FORCE' ||
        c.data.effectDefinition?.action === 'WABOKU_SHIELD' ||
        c.data.effectDefinition?.action === 'PREVENT_BATTLE_DAMAGE_TURN' ||
        c.data.effectDefinition?.action === 'WABOKU' ||
        c.data.effectDefinition?.action === 'BOOST_ATK_TRAP' ||
        c.data.effectDefinition?.action === 'BOOST_DEF_TRAP' ||
        typeLower.includes('trap') ||
        typeLower.includes('armadilha')
      );
    });

    if (trapCard && session.setSpellTrap(trapCard.uid, emptyStZone)) {
      return {
        kind: 'SET_TRAP',
        card: trapCard,
        action: trapCard.data.effectDefinition?.action || 'SET_TRAP',
        zoneIndex: emptyStZone,
        destroyedOpponentMonsters: [],
        destroyedBotMonsters: [],
        destroyedOpponentSpellTraps: [],
      };
    }
  }

  return null;
}

/**
 * Evaluates and plays all available tactical Spells and sets Traps during Main Phase synchronously.
 */
export function evaluateAndPlaySpellsAndTraps(
  session: DuelMatchSession
): BotSpellTrapActionResult[] {
  const executed: BotSpellTrapActionResult[] = [];
  const maxActions = 20;

  for (let i = 0; i < maxActions; i++) {
    const next = evaluateNextSpellOrTrapAction(session);
    if (!next) break;
    executed.push(next);
    if (session.matchState.isGameOver) break;
  }

  return executed;
}
