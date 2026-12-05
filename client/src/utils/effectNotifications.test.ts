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
    expect(source).toContain('selectableTargetUids');
    expect(source).toContain('\\u{2300}-\\u{23FF}');
  });

  describe('Spell & Trap rule regression fixes (AAA)', () => {
    it('isolates Reinforcements and Castle Walls boosts from other copies, applies them in combat, and expires them on endTurn', () => {
      // Arrange: shared CardData object passed into deck (reproduces previous mutation leak)
      const sharedFish: CardData = {
        id: '23771716',
        name: '7 Colored Fish',
        type: 'Normal Monster',
        level: 4,
        attack: 1800,
        defense: 800,
        description: 'Test fish',
      };
      const deck = [sharedFish, sharedFish, sharedFish, sharedFish, sharedFish, sharedFish];
      const session = new DuelMatchSession('Yugi', deck, 'Kaiba', createKaibaDeck());
      const fishA = session.player1.hand[0];
      const fishB = session.player1.hand[1];
      session.player1.monsterZones[0] = fishA;
      fishA.position = 'DEFENSE';
      fishA.isFaceDown = false;
      fishA.turnSummoned = 1;

      const reinf = makeCardInstance(CLASSIC_CARDS.REINFORCEMENTS, 'reinf-1');
      reinf.isFaceDown = true;
      reinf.turnSet = 1;
      const cw = makeCardInstance(CLASSIC_CARDS.CASTLE_WALLS, 'cw-1');
      cw.isFaceDown = true;
      cw.turnSet = 1;
      session.player1.spellTrapZones[0] = reinf;
      session.player1.spellTrapZones[1] = cw;
      session.matchState.currentTurn = 2;
      session.matchState.activePlayerId = session.player2.id;
      session.matchState.phase = 'BATTLE';

      // Opponent monster with 1200 ATK attacking DEF 800 (+500 = 1300) fishA
      const oppAttacker = makeCardInstance(CLASSIC_CARDS.CELTIC_GUARDIAN, 'opp-1');
      oppAttacker.data.attack = 1200;
      oppAttacker.turnSummoned = 1;
      session.player2.monsterZones[0] = oppAttacker;

      // Act
      expect(session.activateTrap(cw.uid, fishA.uid)).toBe(true);
      expect(session.activateTrap(reinf.uid, fishA.uid)).toBe(true);

      // Assert: base CardData and copy fishB stay untouched; effective stats boosted
      expect(sharedFish.attack).toBe(1800);
      expect(sharedFish.defense).toBe(800);
      expect(fishB.data.attack).toBe(1800);
      expect(fishB.data.defense).toBe(800);
      expect(session.getEffectiveAttack(fishA, session.player1, session.player2)).toBe(2300);
      expect(session.getEffectiveDefense(fishA)).toBe(1300);

      // Combat uses effective DEF (1300 > 1200 -> fishA survives, Kaiba takes 100 recoil!)
      expect(session.declareAttack(0, 0)).toBe(true);
      expect(session.player1.monsterZones[0]?.uid).toBe(fishA.uid);
      expect(session.player2.lifePoints).toBe(7900);

      // Act 2: End turn -> boosts expire strictly
      session.endTurn();
      expect(session.getEffectiveAttack(fishA, session.player1, session.player2)).toBe(1800);
      expect(session.getEffectiveDefense(fishA)).toBe(800);
    });

    it('blocks wasting Dark Hole, Raigeki, Fissure, Pot of Greed (<2 cards), De-Spell, and Boost Traps without valid targets', () => {
      // Arrange
      const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
      const p1 = session.player1;
      const p2 = session.player2;
      p1.monsterZones.fill(null);
      p2.monsterZones.fill(null);
      p2.spellTrapZones.fill(null);

      const darkHole = makeCardInstance(CLASSIC_CARDS.DARK_HOLE, 'dh-empty');
      const raigeki = makeCardInstance(CLASSIC_CARDS.RAIGEKI, 'rg-empty');
      const fissure = makeCardInstance(CLASSIC_CARDS.FISSURE, 'fs-empty');
      const pot = makeCardInstance(CLASSIC_CARDS.POT_OF_GREED, 'pot-low');
      const deSpell = makeCardInstance(CLASSIC_CARDS.DE_SPELL, 'ds-empty');
      const reinf = makeCardInstance(CLASSIC_CARDS.REINFORCEMENTS, 'rf-empty');
      reinf.isFaceDown = true;
      reinf.turnSet = 0;

      p1.hand.push(darkHole, raigeki, fissure, pot, deSpell);
      p1.spellTrapZones[0] = reinf;
      p1.deck = [makeCardInstance(CLASSIC_CARDS.CELTIC_GUARDIAN, 'only-1-left')];

      // Act & Assert: All rejected without consuming cards
      expect(session.activateSpell(darkHole.uid)).toBe(false);
      expect(session.activateSpell(raigeki.uid)).toBe(false);
      expect(session.activateSpell(fissure.uid)).toBe(false);
      expect(session.activateSpell(pot.uid)).toBe(false);
      expect(session.activateSpell(deSpell.uid)).toBe(false);
      expect(session.activateTrap(reinf.uid)).toBe(false);

      // Face-down opponent monster still blocks Fissure
      const fdOpp = makeCardInstance(CLASSIC_CARDS.CELTIC_GUARDIAN, 'opp-fd');
      fdOpp.isFaceDown = true;
      p2.monsterZones[0] = fdOpp;
      expect(session.activateSpell(fissure.uid)).toBe(false);

      // De-Spell rejects invalid monster UID even when opponent HAS a Spell/Trap set
      const oppSetTrap = makeCardInstance(CLASSIC_CARDS.TRAP_HOLE, 'opp-st-real');
      oppSetTrap.isFaceDown = true;
      p2.spellTrapZones[1] = oppSetTrap;
      expect(session.activateSpell(deSpell.uid, undefined, [fdOpp.uid])).toBe(false);
      expect(p2.spellTrapZones[1]?.uid).toBe('opp-st-real');
      expect(p1.hand.some((c) => c.uid === deSpell.uid)).toBe(true);

      // All rejected cards preserved
      expect(p1.hand.some((c) => c.uid === darkHole.uid)).toBe(true);
      expect(p1.hand.some((c) => c.uid === raigeki.uid)).toBe(true);
      expect(p1.hand.some((c) => c.uid === fissure.uid)).toBe(true);
      expect(p1.hand.some((c) => c.uid === pot.uid)).toBe(true);
      expect(p1.spellTrapZones[0]?.uid).toBe(reinf.uid);
    });

    it('allows activating set Normal Spells on the same turn (official rule) and respects Fissure tie-break selection', () => {
      // Arrange
      const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
      const m0 = makeCardInstance(CLASSIC_CARDS.CELTIC_GUARDIAN, 'tie-0'); // 1400 ATK
      const m1 = makeCardInstance(CLASSIC_CARDS.CELTIC_GUARDIAN, 'tie-1'); // 1400 ATK
      const m2 = makeCardInstance(CLASSIC_CARDS.BLUE_EYES, 'high-2'); // 3000 ATK
      session.player2.monsterZones[0] = m0;
      session.player2.monsterZones[1] = m1;
      session.player2.monsterZones[2] = m2;

      const fissure = makeCardInstance(CLASSIC_CARDS.FISSURE, 'fs-same-turn');
      session.player1.hand.push(fissure);
      expect(session.setSpellTrap(fissure.uid, 0)).toBe(true);

      // Act: query lowest ATK tie and activate set Fissure on the SAME turn choosing tie-1
      const tied = session.getLowestAtkOpponentMonsters(session.player1.id);
      expect(tied.map((t) => t.card.uid)).toEqual(['tie-0', 'tie-1']);
      expect(session.activateSpell(fissure.uid, 0, ['tie-1'])).toBe(true);

      // Assert: specifically tie-1 destroyed, tie-0 & high-2 survive
      expect(session.player2.monsterZones[0]?.uid).toBe('tie-0');
      expect(session.player2.monsterZones[1]).toBeNull();
      expect(session.player2.monsterZones[2]?.uid).toBe('high-2');
      expect(session.player2.graveyard.find((c) => c.uid === 'tie-1')?.isFaceDown).toBe(false);
    });

    it('strictly validates exact trapZoneIndex in activateTrapHole/activateMirrorForce and rejects face-down monsters or legacy Gate Guardian ID', () => {
      // Arrange
      const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
      const fakeWaboku = makeCardInstance(
        {
          id: '25833572',
          name: 'Gate Guardian',
          type: 'Trap Card',
          level: 0,
          attack: 0,
          defense: 0,
          description: 'Legacy bad id check',
        },
        'fake-waboku'
      );
      fakeWaboku.isFaceDown = true;
      fakeWaboku.turnSet = 1;

      const realMirror = makeCardInstance(CLASSIC_CARDS.MIRROR_FORCE, 'real-mf');
      realMirror.isFaceDown = true;
      realMirror.turnSet = 1;

      const realTrapHole = makeCardInstance(CLASSIC_CARDS.TRAP_HOLE, 'real-th');
      realTrapHole.isFaceDown = true;
      realTrapHole.turnSet = 1;

      session.player1.spellTrapZones[0] = realMirror;
      session.player1.spellTrapZones[1] = realTrapHole;
      session.player1.spellTrapZones[2] = fakeWaboku;

      const oppFaceDown = makeCardInstance(CLASSIC_CARDS.BLUE_EYES, 'opp-fd-be');
      oppFaceDown.isFaceDown = true;
      session.player2.monsterZones[0] = oppFaceDown;

      session.matchState.currentTurn = 2;

      // Act & Assert
      expect(session.activateWaboku(session.player1.id, 2)).toBe(false);
      expect(session.canActivateTrapHole(oppFaceDown, session.player1.id).canActivate).toBe(false);

      // Flip monster face-up: slot 0 holds Mirror Force so activateTrapHole(slot 0) MUST fail!
      oppFaceDown.isFaceDown = false;
      expect(session.activateTrapHole(session.player1.id, 0, 0)).toBe(false);
      expect(session.player1.spellTrapZones[0]?.uid).toBe('real-mf');

      // Slot 1 holds Trap Hole so activateMirrorForce(slot 1) MUST fail!
      expect(session.activateMirrorForce(session.player1.id, 1)).toBe(false);
      expect(session.player1.spellTrapZones[1]?.uid).toBe('real-th');

      // Correct slot works cleanly
      expect(session.activateTrapHole(session.player1.id, 1, 0)).toBe(true);
      expect(session.player2.monsterZones[0]).toBeNull();
    });

    it('updates De-Spell catalog text to match simplified rule (destroys any Spell or Trap)', () => {
      // Arrange
      const catalog = loadCatalogCards();
      const deSpell = catalog.find((c) => c.id === '19159413')!;

      // Assert
      expect(deSpell.descriptionPt).toContain('Mágica ou Armadilha');
      expect(deSpell.descriptionPt).not.toContain('se for uma Magia');
    });

    it('evaluates Bot reactive Waboku and Boost Traps on incoming Player attack', () => {
      // Arrange
      const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
      const p1Mon = makeCardInstance(CLASSIC_CARDS.SUMMONED_SKULL, 'p1-atk'); // 2500 ATK
      p1Mon.turnSummoned = 1;
      const p2Mon = makeCardInstance(CLASSIC_CARDS.CELTIC_GUARDIAN, 'p2-def'); // 1400 ATK -> set to 2100
      p2Mon.data.attack = 2100;
      p2Mon.position = 'ATTACK';
      p2Mon.isFaceDown = false;
      p2Mon.turnSummoned = 1;

      session.player1.monsterZones[0] = p1Mon;
      session.player2.monsterZones[0] = p2Mon;

      const botReinf = makeCardInstance(CLASSIC_CARDS.REINFORCEMENTS, 'bot-rf');
      botReinf.isFaceDown = true;
      botReinf.turnSet = 1;
      const botWaboku = makeCardInstance(CLASSIC_CARDS.WABOKU, 'bot-wb');
      botWaboku.isFaceDown = true;
      botWaboku.turnSet = 1;
      session.player2.spellTrapZones[0] = botReinf;
      session.player2.spellTrapZones[1] = botWaboku;

      session.matchState.currentTurn = 3;

      // Act
      const boostDecision = DuelBot.findBotBoostTrapReaction(session, 0, 0);
      const wabokuDecision = DuelBot.shouldBotActivateWaboku(session, 0, 0);

      // Assert
      expect(boostDecision.shouldActivate).toBe(true);
      expect(boostDecision.action).toBe('BOOST_ATK_TRAP');
      expect(wabokuDecision.shouldActivate).toBe(true);
      expect(wabokuDecision.trapZoneIndex).toBe(1);
    });
  });
});
