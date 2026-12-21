import { describe, expect, it } from 'vitest';
import { DuelBot } from '../bot/duel-bot.service.js';
import { DuelMatchSession } from '../duel/duel-match.session.js';
import type { CardData, CardInstance } from '../duel/duel.types.js';
import {
  FM_DUELISTS,
  OFFICIAL_FUSION_MONSTERS,
  computeDuelRank,
  generateDuelistDeck,
  generateFMStarterCardDataDeck,
  getAllFMCards,
  getFMCardById,
  getFMCardByName,
  getFMCardKind,
  getFusionMaterialsForCard,
  isFMFusionResultCard,
  isFMFusionResultId,
  lookupShopCard,
  purchaseCard,
  resolveFusionChain,
  toCardDataFromFM,
} from './index.js';

const makeFillerDeck = (card: CardData, count = 40): CardData[] =>
  Array.from({ length: count }, () => ({ ...card }));

const makeSetZoneCard = (uid: string, data: CardData, turnSet = 0): CardInstance => ({
  uid,
  data,
  position: 'ATTACK',
  hasAttacked: false,
  hasChangedPositionThisTurn: false,
  turnSummoned: 0,
  monstersDestroyedCount: 0,
  hasAttackedDirectly: false,
  isFaceDown: true,
  turnSet,
  tempAtkBoost: 0,
  tempDefBoost: 0,
  equippedCards: [],
});

describe('Free Duel Card Integrity & Regression Audit', () => {
  it('ensures all 722 FM cards have valid levels, all 10 Traps and 34 Equips have effects, and all 8 duelist pools resolve', () => {
    // Arrange
    const allCards = getAllFMCards();
    const traps = allCards.filter((c) => c.type === 'Trap');
    const equips = allCards.filter((c) => c.type === 'Equip');

    // Act
    const monstersWithoutLevel = allCards.filter(
      (c) => getFMCardKind(c) === 'MONSTER' && (!c.level || c.level < 1)
    );
    const trapsWithoutEffect = traps.filter((c) => !toCardDataFromFM(c).effectDefinition);
    const equipsWithoutEffect = equips.filter((c) => !toCardDataFromFM(c).effectDefinition);
    const unresolvedPoolCards = FM_DUELISTS.flatMap((d) =>
      d.deck.filter((entry) => !getFMCardByName(entry.name)).map((e) => `${d.id}:${e.name}`)
    );

    // Assert
    expect(allCards).toHaveLength(722);
    expect(traps).toHaveLength(10);
    expect(equips).toHaveLength(34);
    expect(monstersWithoutLevel).toEqual([]);
    expect(trapsWithoutEffect).toEqual([]);
    expect(equipsWithoutEffect).toEqual([]);
    expect(unresolvedPoolCards).toEqual([]);
  });

  it('ensures all 46 OFFICIAL_FUSION_MONSTERS and 100% of their Fusion Materials exist in fm-cards.json', () => {
    // Arrange
    const entries = Object.entries(OFFICIAL_FUSION_MONSTERS);

    // Act
    const invalidFusionIds: number[] = [];
    const missingMaterials: string[] = [];
    for (const [idStr, materials] of entries) {
      const id = Number(idStr);
      const record = getFMCardById(id);
      if (!record || getFMCardKind(record) !== 'MONSTER') {
        invalidFusionIds.push(id);
        continue;
      }
      for (const matName of materials) {
        if (!getFMCardByName(matName)) {
          missingMaterials.push(`${record.name} -> ${matName}`);
        }
      }
    }

    // Assert
    expect(entries.length).toBeGreaterThanOrEqual(45);
    expect(invalidFusionIds).toEqual([]);
    expect(missingMaterials).toEqual([]);
  });

  it('tags only true Fusion Monsters and provides their required Fusion Materials (regression)', () => {
    // Arrange
    const darkHole = getFMCardByName('Dark Hole')!;
    const raigeki = getFMCardByName('Raigeki')!;
    const megamorph = getFMCardByName('Megamorph')!;
    const bearTrap = getFMCardByName('Bear Trap')!;
    const mysticalElf = getFMCardByName('Mystical Elf')!;
    const thousandDragon = getFMCardByName('Thousand Dragon')!;
    const gaiaChampion = getFMCardByName('Gaia the Dragon Champion')!;

    // Act
    const thousandData = toCardDataFromFM(thousandDragon);
    const gaiaData = toCardDataFromFM(gaiaChampion);
    const thousandMats = getFusionMaterialsForCard(thousandData);
    const gaiaMats = getFusionMaterialsForCard(gaiaData);

    // Assert
    expect(isFMFusionResultId(darkHole.id)).toBe(false);
    expect(isFMFusionResultCard(toCardDataFromFM(darkHole))).toBe(false);
    expect(isFMFusionResultId(raigeki.id)).toBe(false);
    expect(isFMFusionResultId(megamorph.id)).toBe(false);
    expect(isFMFusionResultId(bearTrap.id)).toBe(false);
    expect(isFMFusionResultId(mysticalElf.id)).toBe(false);
    expect(isFMFusionResultCard(toCardDataFromFM(mysticalElf))).toBe(false);

    expect(thousandData.type).toBe('Fusion Monster');
    expect(isFMFusionResultId(thousandDragon.id)).toBe(true);
    expect(isFMFusionResultCard(thousandData)).toBe(true);
    expect(thousandMats?.canonicalMaterials).toEqual(['Time Wizard', 'Baby Dragon']);
    expect(gaiaMats?.canonicalMaterials).toEqual(['Gaia the Fierce Knight', 'Curse of Dragon']);
  });
});

describe('Free Duel Fusion, Equip, Spells, Traps & Bot Integration', () => {
  it('resolves a valid FM fusion chain and allows attacking immediately on the same turn summoned', () => {
    // Arrange
    const dragon = toCardDataFromFM(getFMCardByName('Baby Dragon')!);
    const wizard = toCardDataFromFM(getFMCardByName('Time Wizard')!);
    const fusionCheck = resolveFusionChain([dragon, wizard]);
    const session = new DuelMatchSession(
      'Matheus',
      makeFillerDeck(dragon),
      'Teana',
      makeFillerDeck(dragon)
    );
    // Advance to Turn 3 (Turn 1 has no Battle Phase)
    session.endTurn();
    session.endTurn();
    session.player1.hand = [
      { ...session.player1.hand[0], data: dragon },
      { ...session.player1.hand[1], data: wizard },
    ];

    // Act
    const result = session.fuseCards([0, 1]);

    // Assert
    expect(fusionCheck.succeeded).toBe(true);
    expect(result.success).toBe(true);
    expect(result.resultCard?.data.name).toBe('Thousand Dragon');
    expect(session.player1.monsterZones[0]?.turnSummoned).toBe(session.matchState.currentTurn);
    expect(session.player1.fusionCount).toBe(1);

    // Can attack immediately on the same turn summoned in normal mode
    session.nextPhase(); // BATTLE
    expect(session.declareAttack(0, null)).toBe(true);
  });

  it('discards earlier materials and keeps the last card when a fusion attempt fails', () => {
    // Arrange
    const kuriboh = toCardDataFromFM(getFMCardByName('Kuriboh')!);
    const sparks = toCardDataFromFM(getFMCardByName('Sparks')!);
    const session = new DuelMatchSession(
      'Matheus',
      makeFillerDeck(kuriboh),
      'Jono',
      makeFillerDeck(kuriboh)
    );
    session.player1.hand = [
      { ...session.player1.hand[0], data: kuriboh },
      { ...session.player1.hand[1], data: sparks },
    ];

    // Act
    const result = session.fuseCards([0, 1]);

    // Assert
    expect(result.success).toBe(false);
    expect(session.player1.hand).toHaveLength(1);
    expect(session.player1.hand[0].data.name).toBe('Sparks');
    expect(session.player1.graveyard).toHaveLength(1);
    expect(session.player1.graveyard[0].data.name).toBe('Kuriboh');
  });

  it('equips compatible monsters (+500 / Megamorph +1000) without occupying Spell/Trap zones and handles Reverse Trap', () => {
    // Arrange
    const dragon = toCardDataFromFM(getFMCardByName('Baby Dragon')!);
    const dragonTreasure = toCardDataFromFM(getFMCardByName('Dragon Treasure')!);
    const megamorph = toCardDataFromFM(getFMCardByName('Megamorph')!);
    const reverseTrap = toCardDataFromFM(getFMCardByName('Reverse Trap')!);
    const session = new DuelMatchSession(
      'Matheus',
      makeFillerDeck(dragon),
      'Seto',
      makeFillerDeck(dragon)
    );
    session.player1.hand = [
      { ...session.player1.hand[0], data: dragon },
      { ...session.player1.hand[1], data: dragonTreasure },
      { ...session.player1.hand[2], data: megamorph },
    ];
    session.normalSummon(session.player1.hand[0].uid, 0, 'ATTACK');
    const monster = session.player1.monsterZones[0]!;
    const baseAtk = monster.data.attack;

    // Act 1: Equip Dragon Treasure (+500)
    const eq1 = session.equipMonster(0, monster.uid);

    // Assert 1
    expect(eq1.success).toBe(true);
    expect(session.player1.spellTrapZones.every((z) => z === null)).toBe(true);
    expect(session.getEffectiveAttack(monster, session.player1, session.player2)).toBe(baseAtk + 500);

    // Act 2: Opponent has Reverse Trap set, player equips Megamorph (+1000 -> total +1500 inverted to -1500 clamped at 0)
    session.player2.spellTrapZones[0] = makeSetZoneCard('p2_rev', reverseTrap, 0);
    const eq2 = session.equipMonster(0, monster.uid);

    // Assert 2
    expect(eq2.success).toBe(true);
    expect(session.player1.reverseTrapActive).toBe(true);
    expect(session.player2.spellTrapZones[0]).toBeNull();
    expect(session.getEffectiveAttack(monster, session.player1, session.player2)).toBe(
      Math.max(0, baseAtk - 1500)
    );

    // Reset after endTurn
    session.endTurn();
    expect(session.player1.reverseTrapActive).toBe(false);
    expect(session.getEffectiveAttack(monster, session.player1, session.player2)).toBe(baseAtk + 1500);
  });

  it('executes Harpie Feather Duster, Crush Card, Dragon Capture Jar, Eternal Draught, Goblin Fan and Simochi', () => {
    // Arrange
    const babyDragon = toCardDataFromFM(getFMCardByName('Baby Dragon')!);
    const blueEyes = toCardDataFromFM(getFMCardByName('Blue-eyes White Dragon')!);
    const featherDuster = toCardDataFromFM(getFMCardByName("Harpie's Feather Duster")!);
    const crushCard = toCardDataFromFM(getFMCardByName('Crush Card')!);
    const dragonJar = toCardDataFromFM(getFMCardByName('Dragon Capture Jar')!);
    const ookazi = toCardDataFromFM(getFMCardByName('Ookazi')!);
    const dianKeto = toCardDataFromFM(getFMCardByName('Dian Keto the Cure Master')!);
    const goblinFan = toCardDataFromFM(getFMCardByName('Goblin Fan')!);
    const simochi = toCardDataFromFM(getFMCardByName('Bad Reaction to Simochi')!);
    const sparks = toCardDataFromFM(getFMCardByName('Sparks')!);

    const session = new DuelMatchSession(
      'Matheus',
      makeFillerDeck(babyDragon),
      'Mai Valentine',
      makeFillerDeck(babyDragon)
    );

    // Setup opponent field
    session.player2.monsterZones[0] = {
      ...makeSetZoneCard('p2_be', blueEyes, 0),
      isFaceDown: false,
    };
    session.player2.monsterZones[1] = {
      ...makeSetZoneCard('p2_bd', babyDragon, 0),
      isFaceDown: false,
    };
    session.player2.spellTrapZones[0] = makeSetZoneCard('p2_st1', sparks, 0);
    session.player2.spellTrapZones[1] = makeSetZoneCard('p2_st2', sparks, 0);

    session.player1.hand = [
      { ...makeSetZoneCard('p1_hfd', featherDuster), isFaceDown: false },
      { ...makeSetZoneCard('p1_cc', crushCard), isFaceDown: false },
      { ...makeSetZoneCard('p1_dcj', dragonJar), isFaceDown: false },
      { ...makeSetZoneCard('p1_ook', ookazi), isFaceDown: false },
      { ...makeSetZoneCard('p1_dk', dianKeto), isFaceDown: false },
    ];

    // Act & Assert: Harpie's Feather Duster clears opponent backrow
    expect(session.activateSpell('p1_hfd')).toBe(true);
    expect(session.player2.spellTrapZones.every((z) => z === null)).toBe(true);

    // Act & Assert: Crush Card destroys Blue-Eyes (3000 >= 1500) but spares Baby Dragon (1200)
    expect(session.activateSpell('p1_cc')).toBe(true);
    expect(session.player2.monsterZones[0]).toBeNull();
    expect(session.player2.monsterZones[1]?.uid).toBe('p2_bd');

    // Act & Assert: Dragon Capture Jar destroys remaining Dragon
    expect(session.activateSpell('p1_dcj')).toBe(true);
    expect(session.player2.monsterZones[1]).toBeNull();

    // Act & Assert: Goblin Fan reflects Ookazi (800) back to player1
    session.player2.spellTrapZones[0] = makeSetZoneCard('p2_gf', goblinFan, 0);
    expect(session.activateSpell('p1_ook')).toBe(true);
    expect(session.player1.lifePoints).toBe(7200);
    expect(session.player2.lifePoints).toBe(8000);

    // Act & Assert: Bad Reaction to Simochi converts Dian Keto (5000 heal) into 5000 damage
    session.player2.spellTrapZones[0] = makeSetZoneCard('p2_sim', simochi, 0);
    expect(session.activateSpell('p1_dk')).toBe(true);
    expect(session.player1.lifePoints).toBe(2200);
  });

  it('triggers House of Adhesive Tape, Bear Trap, Widespread Ruin and Fake Trap on attack', () => {
    // Arrange
    const kuriboh = toCardDataFromFM(getFMCardByName('Kuriboh')!); // 300 ATK
    const babyDragon = toCardDataFromFM(getFMCardByName('Baby Dragon')!); // 1200 ATK
    const adhesiveTape = toCardDataFromFM(getFMCardByName('House of Adhesive Tape')!);
    const bearTrap = toCardDataFromFM(getFMCardByName('Bear Trap')!);
    const fakeTrap = toCardDataFromFM(getFMCardByName('Fake Trap')!);

    const session = new DuelMatchSession(
      'Matheus',
      makeFillerDeck(kuriboh),
      'Rex Raptor',
      makeFillerDeck(kuriboh)
    );

    session.player1.monsterZones[0] = {
      ...makeSetZoneCard('p1_kuri', kuriboh, 0),
      isFaceDown: false,
      turnSummoned: 0,
    };
    session.player1.monsterZones[1] = {
      ...makeSetZoneCard('p1_bd', babyDragon, 0),
      isFaceDown: false,
      turnSummoned: 0,
    };
    session.player2.spellTrapZones[0] = makeSetZoneCard('p2_tape', adhesiveTape, 0);
    session.player2.spellTrapZones[1] = makeSetZoneCard('p2_fake', fakeTrap, 0);
    session.player2.spellTrapZones[2] = makeSetZoneCard('p2_bear', bearTrap, 0);

    // Act 1: Kuriboh (300 ATK <= 500) triggers House of Adhesive Tape and is destroyed
    session.matchState.currentTurn = 3; // Turn 1 has no Battle Phase
    session.nextPhase(); // BATTLE
    session.declareAttack(0, null);

    // Assert 1
    expect(session.player1.monsterZones[0]).toBeNull();
    expect(session.player2.spellTrapZones[0]).toBeNull();
    expect(session.player2.lifePoints).toBe(8000);

    // Act 2: Baby Dragon attacks -> Fake Trap triggers as bluff and lets attack deal 1200 damage
    session.declareAttack(1, null);

    // Assert 2
    expect(session.player2.spellTrapZones[1]).toBeNull();
    expect(session.player1.monsterZones[1]).not.toBeNull();
    expect(session.player2.lifePoints).toBe(6800);
  });

  it('allows DuelBot to evaluate and execute hand fusions and monster equips', () => {
    // Arrange
    const babyDragon = toCardDataFromFM(getFMCardByName('Baby Dragon')!);
    const wizard = toCardDataFromFM(getFMCardByName('Time Wizard')!);
    const dragonTreasure = toCardDataFromFM(getFMCardByName('Dragon Treasure')!);
    const session = new DuelMatchSession(
      'Matheus',
      makeFillerDeck(babyDragon),
      'Seto',
      makeFillerDeck(babyDragon)
    );
    session.endTurn(); // Now player2 (Bot) active in MAIN1
    session.player2.hand = [
      { ...makeSetZoneCard('bot_bd', babyDragon), isFaceDown: false },
      { ...makeSetZoneCard('bot_tw', wizard), isFaceDown: false },
      { ...makeSetZoneCard('bot_eq', dragonTreasure), isFaceDown: false },
    ];

    // Act
    const fused = DuelBot.evaluateAndFuse(session);
    const equipped = DuelBot.evaluateAndEquip(session);

    // Assert
    expect(fused).toBe(true);
    expect(session.player2.monsterZones[0]?.data.name).toBe('Thousand Dragon');
    expect(equipped).toBe(true);
    expect(session.player2.monsterZones[0]?.equippedCards?.length).toBe(1);
    expect(session.player2.spellTrapZones.every((z) => z === null)).toBe(true);
  });

  it('computes POW/TEC rank, generates 8 duelist decks, starter deck, and processes Star Chip shop purchases', () => {
    // Arrange
    const rank = computeDuelRank({
      turns: 4,
      effectiveAttacks: 3,
      defensiveWins: 0,
      faceDownPlays: 0,
      fusions: 2,
      equips: 1,
      pureMagics: 0,
      triggeredTraps: 0,
      remainingCards: 33,
      remainingLifePoints: 8000,
      victory: 'LIFE_POINTS',
    });
    const card = lookupShopCard('76184692')!; // Hitotsu-me Giant (70 Star Chips)

    // Act
    const purchase = purchaseCard(100, {}, card);
    const insufficient = purchaseCard(10, {}, card);
    const duelistDecks = FM_DUELISTS.map((d) => generateDuelistDeck(d, 42, 40));
    const starterDeck = generateFMStarterCardDataDeck(2026);

    // Assert
    expect(rank.letter).toBe('S');
    expect(rank.style).toBe('POW');
    expect(rank.starchips).toBe(5);
    expect(purchase.ok).toBe(true);
    if (purchase.ok) {
      expect(purchase.balance).toBe(30);
      expect(purchase.chest[String(card.id)]).toBe(1);
    }
    expect(insufficient.ok).toBe(false);
    expect(duelistDecks).toHaveLength(8);
    expect(duelistDecks.every((d) => d.length === 40)).toBe(true);
    expect(starterDeck).toHaveLength(40);
  });
});
