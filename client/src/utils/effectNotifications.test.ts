import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { DuelMatchSession } from '@duel/duel-match-session';
import { DuelBot, BOT_ACTION_DELAY_MS } from '@duel/duel-bot';
import { CLASSIC_CARDS, createYugiDeck, createKaibaDeck } from '@duel/starter-decks';
import { CardData, CardInstance } from '@duel/duel-types';
import { buildSpellTrapNotification } from './effectNotifications';

const EMOJI_PATTERN = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/u;

const loadCatalogCards = (): CardData[] => {
  const catalogPath = path.resolve(__dirname, '../data/duelist-kingdom-catalog.json');
  const raw = fs.readFileSync(catalogPath, 'utf-8');
  return JSON.parse(raw) as CardData[];
};

const makeCardInstance = (data: CardData, uid: string): CardInstance => ({
  uid,
  data: { ...data },
  position: 'ATTACK',
  isFaceDown: false,
  hasAttacked: false,
  hasChangedPositionThisTurn: false,
  turnSummoned: 1,
  monstersDestroyedCount: 0,
  hasAttackedDirectly: false,
});

describe('Bot pacing and Spell/Trap notification system', () => {
  it('defines BOT_ACTION_DELAY_MS as strictly 2000ms (2 seconds)', () => {
    // Arrange & Act
    const delayMs = BOT_ACTION_DELAY_MS;

    // Assert
    expect(delayMs).toBe(2000);
  });

  it('executes strictly ONE Spell/Trap action per evaluateNextSpellOrTrapAction call in priority order', () => {
    // Arrange
    const session = new DuelMatchSession(
      'Yugi Muto',
      createYugiDeck(),
      'Seto Kaiba (Bot)',
      createKaibaDeck()
    );
    const playerMonster = makeCardInstance(CLASSIC_CARDS.SUMMONED_SKULL, 'p1-m1');
    playerMonster.isFaceDown = false;
    session.player1.monsterZones[0] = playerMonster;

    session.endTurn(); // Pass turn to Bot (MAIN1)
    const bot = session.player2;
    bot.hand = [
      makeCardInstance(CLASSIC_CARDS.TRAP_HOLE, 'bot-trap-1'),
      makeCardInstance(CLASSIC_CARDS.FISSURE, 'bot-fissure-1'),
      makeCardInstance(CLASSIC_CARDS.DARK_HOLE, 'bot-darkhole-1'),
      makeCardInstance(CLASSIC_CARDS.POT_OF_GREED, 'bot-pot-1'),
    ];
    // Guarantee deterministic deck top so drawn cards are vanilla monsters, not extra Spells/Traps
    bot.deck = [
      makeCardInstance(CLASSIC_CARDS.BLUE_EYES, 'bot-deck-1'),
      makeCardInstance(CLASSIC_CARDS.BLUE_EYES, 'bot-deck-2'),
      makeCardInstance(CLASSIC_CARDS.BLUE_EYES, 'bot-deck-3'),
    ];

    // Act 1: Pot of Greed first (ONLY 1 action executed)
    const step1 = DuelBot.evaluateNextSpellOrTrapAction(session);
    expect(step1).not.toBeNull();
    expect(step1?.kind).toBe('ACTIVATE_SPELL');
    expect(step1?.action).toBe('DRAW_CARDS');
    expect(step1?.cardsDrawn).toBe(2);
    expect(session.player1.monsterZones[0]?.uid).toBe('p1-m1');
    expect(bot.spellTrapZones.every((z) => z === null)).toBe(true);

    // Act 2: Dark Hole destroys opponent's monster
    const step2 = DuelBot.evaluateNextSpellOrTrapAction(session);
    expect(step2).not.toBeNull();
    expect(step2?.kind).toBe('ACTIVATE_SPELL');
    expect(step2?.action).toBe('DESTROY_ALL_MONSTERS');
    expect(step2?.destroyedOpponentMonsters).toHaveLength(1);
    expect(step2?.destroyedOpponentMonsters[0].uid).toBe('p1-m1');
    expect(bot.spellTrapZones.every((z) => z === null)).toBe(true);

    // Put another face-up monster on player field so Fissure becomes eligible
    const secondMonster = makeCardInstance(CLASSIC_CARDS.CELTIC_GUARDIAN, 'p1-m2');
    secondMonster.isFaceDown = false;
    session.player1.monsterZones[1] = secondMonster;

    // Act 3: Fissure destroys lowest ATK face-up opponent monster
    const step3 = DuelBot.evaluateNextSpellOrTrapAction(session);
    expect(step3).not.toBeNull();
    expect(step3?.kind).toBe('ACTIVATE_SPELL');
    expect(step3?.action).toBe('DESTROY_LOWEST_ATK_MONSTER');
    expect(step3?.destroyedOpponentMonsters.map((m) => m.uid)).toEqual(['p1-m2']);
    expect(bot.spellTrapZones.every((z) => z === null)).toBe(true);

    // Act 4: Trap Hole is set face-down into first open zone
    const step4 = DuelBot.evaluateNextSpellOrTrapAction(session);
    expect(step4).not.toBeNull();
    expect(step4?.kind).toBe('SET_TRAP');
    expect(step4?.zoneIndex).toBe(0);
    expect(bot.spellTrapZones[0]?.uid).toBe('bot-trap-1');
    expect(bot.spellTrapZones[0]?.isFaceDown).toBe(true);

    // Act 5: Queue exhausted -> returns null
    const step5 = DuelBot.evaluateNextSpellOrTrapAction(session);
    expect(step5).toBeNull();
  });

  it('tracks GAIN_LP, INFLICT_DAMAGE, and DESTROY_SPELL_TRAP step-by-step in DuelBot', () => {
    // Arrange
    const catalog = loadCatalogCards();
    const dianKeto = catalog.find((c) => c.effectDefinition?.action === 'GAIN_LP')!;
    const hinotama = catalog.find(
      (c) => c.effectDefinition?.action === 'INFLICT_DAMAGE' && c.name === 'Hinotama'
    )!;
    const deSpell = catalog.find((c) => c.effectDefinition?.action === 'DESTROY_SPELL_TRAP')!;

    expect(dianKeto).toBeDefined();
    expect(hinotama).toBeDefined();
    expect(deSpell).toBeDefined();

    const session = new DuelMatchSession(
      'Yugi Muto',
      createYugiDeck(),
      'Seto Kaiba (Bot)',
      createKaibaDeck()
    );
    const p1Spell = makeCardInstance(CLASSIC_CARDS.POT_OF_GREED, 'p1-st-1');
    p1Spell.isFaceDown = true;
    session.player1.spellTrapZones[2] = p1Spell;

    session.endTurn(); // Bot turn
    const bot = session.player2;
    bot.lifePoints = 6000;
    bot.hand = [
      makeCardInstance(deSpell, 'bot-despell'),
      makeCardInstance(hinotama, 'bot-hinotama'),
      makeCardInstance(dianKeto, 'bot-dianketo'),
    ];

    // Act & Assert 1: GAIN_LP
    const healStep = DuelBot.evaluateNextSpellOrTrapAction(session);
    expect(healStep?.action).toBe('GAIN_LP');
    expect(healStep?.lpGained).toBe(1000);
    expect(bot.lifePoints).toBe(7000);

    // Act & Assert 2: INFLICT_DAMAGE
    const burnStep = DuelBot.evaluateNextSpellOrTrapAction(session);
    expect(burnStep?.action).toBe('INFLICT_DAMAGE');
    expect(burnStep?.damageDealt).toBe(500);
    expect(session.player1.lifePoints).toBe(7500);

    // Act & Assert 3: DESTROY_SPELL_TRAP
    const removeStep = DuelBot.evaluateNextSpellOrTrapAction(session);
    expect(removeStep?.action).toBe('DESTROY_SPELL_TRAP');
    expect(removeStep?.destroyedOpponentSpellTraps).toHaveLength(1);
    expect(removeStep?.destroyedOpponentSpellTraps[0].zoneIndex).toBe(2);

    // Act & Assert 4: Exhausted
    expect(DuelBot.evaluateNextSpellOrTrapAction(session)).toBeNull();
  });

  it('produces complete, emoji-free notifications for ALL 16 Spell/Trap catalog cards for both PLAYER and BOT', () => {
    // Arrange
    const catalog = loadCatalogCards();
    const spellAndTrapCards = catalog.filter((card) => {
      const lower = card.type.toLowerCase();
      return lower.includes('spell') || lower.includes('trap');
    });

    expect(spellAndTrapCards.length).toBeGreaterThanOrEqual(16);

    // Act & Assert
    for (const card of spellAndTrapCards) {
      const isTrap = card.type.toLowerCase().includes('trap');
      const kind = isTrap ? 'ACTIVATE_TRAP' : 'ACTIVATE_SPELL';

      for (const actor of ['PLAYER', 'BOT'] as const) {
        for (const languagePt of [true, false]) {
          const payload = buildSpellTrapNotification({
            actor,
            actorName: actor === 'BOT' ? 'Seto Kaiba (Bot)' : 'Yugi Muto',
            card,
            kind,
            languagePt,
            destroyedNames: ['Celtic Guardian'],
            targetMonsterName: 'Dark Magician',
            cardsDrawn: 2,
            value: Number(card.effectDefinition?.value ?? 500),
          });

          expect(payload.cardName.trim().length).toBeGreaterThan(0);
          expect(payload.badge.trim().length).toBeGreaterThan(0);
          expect(payload.description.trim().length).toBeGreaterThan(0);
          expect(payload.toastText.trim().length).toBeGreaterThan(0);
          expect(payload.isOpponent).toBe(actor === 'BOT');
          expect(payload.ownerLabel).toBe(
            actor === 'BOT' ? 'BOT' : languagePt ? 'VOCÊ' : 'YOU'
          );
          expect(payload.badge).toBe(
            isTrap ? (languagePt ? 'ARMADILHA' : 'TRAP') : languagePt ? 'MAGIA' : 'SPELL'
          );
          expect(EMOJI_PATTERN.test(payload.cardName)).toBe(false);
          expect(EMOJI_PATTERN.test(payload.badge)).toBe(false);
          expect(EMOJI_PATTERN.test(payload.description)).toBe(false);
          expect(EMOJI_PATTERN.test(payload.toastText)).toBe(false);
        }
      }
    }
  });

  it('never leaks Bot face-down card identity or artwork on SET_TRAP and SET_SPELL', () => {
    // Arrange
    const secretTrap: CardData = {
      ...CLASSIC_CARDS.MIRROR_FORCE,
      name: 'Mirror Force',
      namePt: 'Força Espelho',
      imageUrl: 'https://example.com/mirror-force.jpg',
    };
    const secretSpell: CardData = {
      ...CLASSIC_CARDS.DARK_HOLE,
      name: 'Dark Hole',
      namePt: 'Buraco Negro',
      imageUrl: 'https://example.com/dark-hole.jpg',
    };

    // Act
    const botTrapPt = buildSpellTrapNotification({
      actor: 'BOT',
      actorName: 'Seto Kaiba (Bot)',
      card: secretTrap,
      kind: 'SET_TRAP',
      languagePt: true,
    });
    const botSpellEn = buildSpellTrapNotification({
      actor: 'BOT',
      actorName: 'Seto Kaiba (Bot)',
      card: secretSpell,
      kind: 'SET_SPELL',
      languagePt: false,
    });
    const playerTrapPt = buildSpellTrapNotification({
      actor: 'PLAYER',
      actorName: 'Yugi Muto',
      card: secretTrap,
      kind: 'SET_TRAP',
      languagePt: true,
    });

    // Assert: Bot face-down cards stay hidden
    expect(botTrapPt.cardImage).toBeUndefined();
    expect(botTrapPt.badge).toBe('OCULTA');
    expect(botTrapPt.cardName).not.toContain('Mirror Force');
    expect(botTrapPt.cardName).not.toContain('Força Espelho');
    expect(botTrapPt.description).not.toContain('Mirror Force');
    expect(botTrapPt.description).not.toContain('Força Espelho');
    expect(botTrapPt.toastText).not.toContain('Força Espelho');

    expect(botSpellEn.cardImage).toBeUndefined();
    expect(botSpellEn.badge).toBe('SET');
    expect(botSpellEn.cardName).not.toContain('Dark Hole');
    expect(botSpellEn.toastText).not.toContain('Dark Hole');

    // Assert: Player sees their own set card
    expect(playerTrapPt.cardName).toBe('Força Espelho');
    expect(playerTrapPt.cardImage).toBe('https://example.com/mirror-force.jpg');
    expect(playerTrapPt.isOpponent).toBe(false);
  });

  it('formats HAND_TRIGGER notifications (Kuriboh) in PT-BR and EN', () => {
    // Arrange
    const kuriboh: CardData = {
      id: '40640057',
      name: 'Kuriboh',
      namePt: 'Kuriboh',
      type: 'Effect Monster',
      level: 1,
      attack: 300,
      defense: 200,
      description: 'Discard to take no battle damage.',
      imageUrl: 'https://example.com/kuriboh.jpg',
      effectDefinition: {
        trigger: 'HAND_TRIGGER',
        action: 'PREVENT_BATTLE_DAMAGE',
      },
    };

    // Act
    const pt = buildSpellTrapNotification({
      actor: 'PLAYER',
      actorName: 'Yugi Muto',
      card: kuriboh,
      kind: 'HAND_TRIGGER',
      languagePt: true,
    });
    const en = buildSpellTrapNotification({
      actor: 'PLAYER',
      actorName: 'Yugi Muto',
      card: kuriboh,
      kind: 'HAND_TRIGGER',
      languagePt: false,
    });

    // Assert
    expect(pt.badge).toBe('EFEITO');
    expect(pt.description).toContain('descartado da mão');
    expect(en.badge).toBe('EFFECT');
    expect(en.description).toContain('discarded from hand');
  });

  it('wires BOT_ACTION_DELAY_MS, banner timer cancellation, reactive lock, and Spell/Trap paths in Playmat.tsx', () => {
    // Arrange
    const playmatPath = path.resolve(__dirname, '../components/Playmat.tsx');
    const source = fs.readFileSync(playmatPath, 'utf-8');

    // Act & Assert
    expect(source).toContain('BOT_ACTION_DELAY_MS');
    expect(source).toContain('actionBannerTimerRef');
    expect(source).toContain('flipEffectBannerTimerRef');
    expect(source).toContain('isBotReacting');
    expect(source).toContain('evaluateNextSpellOrTrapAction');
    expect(source).toContain('emitSpellTrapNotification');
    expect(source).toContain('DESTROY_LOWEST_ATK_MONSTER');
    expect(source).toContain('BOOST_ATK_TRAP');
    expect(source).toContain('BOOST_DEF_TRAP');
  });
});
