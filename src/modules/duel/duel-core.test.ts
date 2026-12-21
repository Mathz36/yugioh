import { describe, it, expect } from 'vitest';
import { DuelMatchSession } from './duel-match.session.js';
import { createKaibaDeck, createYugiDeck, CLASSIC_CARDS } from '../catalog/index.js';
import { DuelBot } from '../bot/index.js';
import type { CardInstance } from './duel.types.js';

function ensureLevel1To4InHand(session: DuelMatchSession): CardInstance {
  const existing = session.player1.hand.find((c) => c.data.level >= 1 && c.data.level <= 4);
  if (existing) return existing;
  const deckIdx = session.player1.deck.findIndex((c) => c.data.level >= 1 && c.data.level <= 4);
  expect(deckIdx).toBeGreaterThanOrEqual(0);
  const [drawn] = session.player1.deck.splice(deckIdx, 1);
  session.player1.hand.push(drawn!);
  return drawn!;
}

describe('DuelMatchSession & DuelBot Integration', () => {
  it('should initialize a match with 8000 LP, 5 cards in hand, and start directly in MAIN1', () => {
    // Arrange & Act
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());

    // Assert
    expect(session.player1.lifePoints).toBe(8000);
    expect(session.player2.lifePoints).toBe(8000);
    expect(session.player1.hand.length).toBe(5);
    expect(session.player2.hand.length).toBe(5);
    expect(session.player1.deck.length).toBe(35);
    expect(session.player2.deck.length).toBe(35);
    // Starts directly in MAIN1 to enable instant summon without bug
    expect(session.matchState.phase).toBe('MAIN1');
  });

  it('should skip Battle Phase on Turn 1 and transition through MAIN1 -> BATTLE -> MAIN2 from Turn 2 onward', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());

    // Act & Assert 1: Turn 1 has no Battle Phase — nextPhase() skips straight to Turn 2
    expect(session.matchState.currentTurn).toBe(1);
    expect(session.matchState.phase).toBe('MAIN1');
    session.nextPhase();
    expect(session.matchState.currentTurn).toBe(2);
    expect(session.matchState.activePlayerId).toBe(session.player2.id);
    expect(session.matchState.phase).toBe('MAIN1');

    // Act & Assert 2: From Turn 2 onward, MAIN1 -> BATTLE -> MAIN2 works normally
    session.nextPhase();
    expect(session.matchState.phase).toBe('BATTLE');
    session.nextPhase();
    expect(session.matchState.phase).toBe('MAIN2');
  });

  it('should block declareAttack on Turn 1 even if phase is forced to BATTLE', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const lvl4Card = ensureLevel1To4InHand(session);
    session.normalSummon(lvl4Card.uid, 0, 'ATTACK', []);
    session.matchState.phase = 'BATTLE';

    // Act
    const attackedOnTurn1 = session.declareAttack(0, null);

    // Assert
    expect(attackedOnTurn1).toBe(false);
    expect(session.player2.lifePoints).toBe(8000);
  });

  it('should allow normal summon in DEFENSE position', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const lvl4Card = ensureLevel1To4InHand(session);

    // Act
    const summoned = session.normalSummon(lvl4Card.uid, 0, 'DEFENSE', []);

    // Assert
    expect(summoned).toBe(true);
    expect(session.player1.monsterZones[0]?.position).toBe('DEFENSE');
  });

  it('should allow changing position freely during Main Phase, but prevent it during Battle Phase or opponent turn', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const lvl4Card = ensureLevel1To4InHand(session);
    session.normalSummon(lvl4Card.uid, 0, 'ATTACK', []);

    // Act 1: Monstro entra em ATTACK por padrão
    expect(session.player1.monsterZones[0]?.position).toBe('ATTACK');

    // Act 2: Mudar para DEFENSE na Main Phase (mesmo no turno em que foi invocado) -> sucesso
    const changeToDef = session.changeMonsterPosition(0);
    expect(changeToDef.success).toBe(true);
    expect(changeToDef.flipped).toBe(false);
    expect(session.player1.monsterZones[0]?.position).toBe('DEFENSE');

    // Act 3: Mudar de volta para ATTACK ilimitadamente na Main Phase -> sucesso
    const changeBackToAtk = session.changeMonsterPosition(0);
    expect(changeBackToAtk.success).toBe(true);
    expect(changeBackToAtk.flipped).toBe(false);
    expect(session.player1.monsterZones[0]?.position).toBe('ATTACK');

    // Act 4: Mudar novamente para DEFENSE antes da Batalha (Turno 3) -> sucesso
    session.changeMonsterPosition(0);
    expect(session.player1.monsterZones[0]?.position).toBe('DEFENSE');

    // Avança para o Turno 3 do jogador (Turno 1 não tem Fase de Batalha)
    session.endTurn(); // Bot Turn 2
    session.endTurn(); // Player Turn 3

    // Act 5: Avançar para Fase de Batalha
    session.nextPhase();
    expect(session.matchState.phase).toBe('BATTLE');

    // Act 6: Tentar mudar de posição durante a Fase de Batalha -> DEVE FALHAR
    const changeDuringBattle = session.changeMonsterPosition(0);
    expect(changeDuringBattle.success).toBe(false);
    expect(session.player1.monsterZones[0]?.position).toBe('DEFENSE'); // Permanece a posição fixada

    // Act 7: Passar o turno para o oponente -> a posição de DEFENSE prevalece
    session.endTurn();
    expect(session.player1.monsterZones[0]?.position).toBe('DEFENSE');
  });

  it('should allow player to surrender and declare opponent as winner', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());

    // Act
    session.surrender(session.player1.id);

    // Assert
    expect(session.matchState.isGameOver).toBe(true);
    expect(session.matchState.winnerPlayerId).toBe(session.player2.id);
    expect(session.matchState.winReason).toContain('rendeu-se');
  });

  it('should allow DuelBot to automatically execute its turn', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Seto Kaiba (Bot)', createKaibaDeck());
    session.endTurn(); // Pass Yugi turn to bot

    expect(session.getActivePlayer().id).toBe(session.player2.id);

    // Act
    DuelBot.executeTurn(session);

    // Assert: Bot must have attempted to summon or attack and passed turn back to player 1
    expect(session.getActivePlayer().id).toBe(session.player1.id);
    expect(session.player2.monsterZones.some((z) => z !== null)).toBe(true);
  });

  it('should require exactly 1 tribute for level 5-6 monsters and 2 tributes for level 7+ monsters', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;

    // Coloca 2 monstros nível 4 no campo para servirem de tributo
    const lvl4Cards = p1.deck.filter((c) => c.data.level <= 4);
    p1.monsterZones[0] = { ...lvl4Cards[0], uid: 'tribute_1' };
    p1.monsterZones[1] = { ...lvl4Cards[1], uid: 'tribute_2' };

    // Cartas de teste garantidas
    const lvl6Data = CLASSIC_CARDS.SUMMONED_SKULL;
    const lvl7Data = CLASSIC_CARDS.DARK_MAGICIAN;
    const lvl6Card: CardInstance = {
      uid: 'summon_lvl6',
      data: lvl6Data,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const lvl7Card: CardInstance = {
      uid: 'summon_lvl7',
      data: lvl7Data,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    p1.hand.push(lvl6Card, lvl7Card);

    // Act 1: Tentar invocar monstro nível 6 sem tributos -> deve falhar
    p1.hasNormalSummonedThisTurn = false;
    const failLvl6NoTribute = session.normalSummon(lvl6Card.uid, 2, 'ATTACK', []);
    expect(failLvl6NoTribute).toBe(false);

    // Act 2: Invocar monstro nível 6 com exatamente 1 tributo -> deve ter sucesso
    const successLvl6 = session.normalSummon(lvl6Card.uid, 0, 'ATTACK', [0]);
    expect(successLvl6).toBe(true);
    expect(p1.graveyard.some((c) => c.uid === 'tribute_1')).toBe(true);
    expect(p1.monsterZones[0]?.uid).toBe('summon_lvl6');

    // Prepara para o teste de nível 7+
    p1.hasNormalSummonedThisTurn = false;
    p1.monsterZones[2] = { ...lvl4Cards[2], uid: 'tribute_3' }; // Agora tem zona 0, 1 e 2 ocupadas

    // Act 3: Tentar invocar nível 7+ com apenas 1 tributo -> deve falhar
    const failLvl7With1Tribute = session.normalSummon(lvl7Card.uid, 3, 'ATTACK', [1]);
    expect(failLvl7With1Tribute).toBe(false);

    // Act 4: Invocar nível 7+ com 2 tributos -> deve ter sucesso
    const successLvl7 = session.normalSummon(lvl7Card.uid, 1, 'ATTACK', [1, 2]);
    expect(successLvl7).toBe(true);
    expect(p1.graveyard.some((c) => c.uid === 'tribute_2')).toBe(true);
    expect(p1.graveyard.some((c) => c.uid === 'tribute_3')).toBe(true);
    expect(p1.monsterZones[1]?.uid).toBe('summon_lvl7');
  });

  it('should allow a monster summoned on the current turn (Turn 2+) to attack immediately in Battle Phase (and only once per turn)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    // Advance to Turn 3 (Turn 1 has no Battle Phase)
    session.endTurn();
    session.endTurn();
    const p1 = session.player1;
    const lvl4Card = ensureLevel1To4InHand(session);

    // Summon on Turn 3
    session.normalSummon(lvl4Card.uid, 0, 'ATTACK', []);
    expect(p1.monsterZones[0]?.turnSummoned).toBe(3);

    // Move to Battle Phase (Turn 3)
    session.nextPhase();
    expect(session.matchState.phase).toBe('BATTLE');

    // Act 1: Attack immediately on the same turn summoned -> MUST SUCCEED
    const attackOnSameTurn = session.declareAttack(0, null);
    expect(attackOnSameTurn).toBe(true);
    expect(p1.monsterZones[0]?.hasAttacked).toBe(true);
    expect(session.player2.lifePoints).toBe(8000 - lvl4Card.data.attack);

    // Act 2: Second attack with the same monster on the same turn -> MUST FAIL
    const secondAttackSameTurn = session.declareAttack(0, null);
    expect(secondAttackSameTurn).toBe(false);
  });

  it('should allow DuelBot to attack immediately with a monster summoned on the same turn', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    session.endTurn(); // Bot turn (Turn 2)
    const bot = session.getActivePlayer();
    const attacker = {
      ...bot.hand[0],
      uid: 'bot_same_turn_attacker',
      data: {
        id: '14898066',
        name: 'Vorse Raider',
        type: 'Normal Monster',
        level: 4,
        attack: 1900,
        defense: 1200,
        description: 'Warrior',
        imageUrl: '',
      },
    };
    bot.hand = [attacker];

    // Act
    DuelBot.evaluateAndSummon(session);
    session.nextPhase(); // BATTLE
    DuelBot.executeAttacks(session);

    // Assert
    expect(bot.monsterZones[0]?.hasAttacked).toBe(true);
    expect(session.player1.lifePoints).toBe(8000 - attacker.data.attack);
  });

  it('should ensure DuelBot summons an eligible Level <= 4 monster even when higher ATK tribute monsters exist in hand (Regression Fix)', () => {
    // Arrange: Simulates Kaiba bot having Blue-Eyes (3000 ATK, Level 8) and Vorse Raider (1900 ATK, Level 4)
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    session.endTurn(); // Pass to Kaiba (turn 2)

    const bot = session.getActivePlayer();
    // Clear hand and set specific cards to recreate the bug condition
    bot.hand = [
      {
        uid: 'kaiba_blue_eyes',
        data: {
          id: '89631139',
          name: 'Blue-Eyes White Dragon',
          type: 'Normal Monster',
          level: 8,
          attack: 3000,
          defense: 2500,
          description: 'Legendary dragon',
          imageUrl: '',
        },
        position: 'ATTACK',
        hasAttacked: false,
        hasChangedPositionThisTurn: false,
        turnSummoned: 0,
        monstersDestroyedCount: 0,
        hasAttackedDirectly: false,
      },
      {
        uid: 'kaiba_vorse_raider',
        data: {
          id: '14898066',
          name: 'Vorse Raider',
          type: 'Normal Monster',
          level: 4,
          attack: 1900,
          defense: 1200,
          description: 'Warrior',
          imageUrl: '',
        },
        position: 'ATTACK',
        hasAttacked: false,
        hasChangedPositionThisTurn: false,
        turnSummoned: 0,
        monstersDestroyedCount: 0,
        hasAttackedDirectly: false,
      },
    ];

    // Act
    const result = DuelBot.evaluateAndSummon(session);

    // Assert: Bot must not be blocked by Blue-Eyes and must successfully summon Vorse Raider
    expect(result).not.toBeNull();
    expect(result?.summonedCard.uid).toBe('kaiba_vorse_raider');
    expect(bot.monsterZones[0]?.uid).toBe('kaiba_vorse_raider');
    expect(bot.monsterZones[0]?.position).toBe('ATTACK');
    expect(bot.hasNormalSummonedThisTurn).toBe(true);
  });

  it('should allow Level 5-6 tribute summon occupying the EXACT SAME zone vacated by the sacrificed monster (Regression Fix)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;

    // Fill zone 0 with a Level 4 monster to be sacrificed
    const lvl4Card = [...p1.deck, ...p1.hand].find((c) => c.data.level >= 1 && c.data.level <= 4)!;
    p1.monsterZones[0] = { ...lvl4Card, uid: 'tribute_zone_0_monster' };

    // Prepare a Level 6 monster in hand
    const lvl6Card = { ...[...p1.deck, ...p1.hand].find((c) => c.data.level === 6)!, uid: 'summon_lvl6_in_same_zone' };
    p1.hand.push(lvl6Card);
    p1.hasNormalSummonedThisTurn = false;

    // Act: Summon Level 6 into targetZoneIndex 0 sacrificing zone 0
    const summonSuccess = session.normalSummon(lvl6Card.uid, 0, 'ATTACK', [0]);

    // Assert
    expect(summonSuccess).toBe(true);
    expect(p1.graveyard.some((c) => c.uid === 'tribute_zone_0_monster')).toBe(true);
    expect(p1.monsterZones[0]?.uid).toBe('summon_lvl6_in_same_zone');
    expect(p1.monsterZones[0]?.position).toBe('ATTACK');
    expect(p1.hasNormalSummonedThisTurn).toBe(true);
  });

  it('should allow Level 7+ tribute summon occupying the EXACT SAME zone of one of the sacrificed monsters (Regression Fix)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;

    // Fill zones 1 and 2 with monsters to be sacrificed
    const lvl4Cards = [...p1.deck, ...p1.hand].filter((c) => c.data.level >= 1 && c.data.level <= 4);
    p1.monsterZones[1] = { ...lvl4Cards[0], uid: 'tribute_zone_1' };
    p1.monsterZones[2] = { ...lvl4Cards[1], uid: 'tribute_zone_2' };

    // Prepare Level 7+ monster in hand
    const lvl7Card = { ...[...p1.deck, ...p1.hand].find((c) => c.data.level >= 7)!, uid: 'summon_lvl7_in_same_zone' };
    p1.hand.push(lvl7Card);
    p1.hasNormalSummonedThisTurn = false;

    // Act: Summon Level 7+ into targetZoneIndex 1 sacrificing zones [1, 2]
    const summonSuccess = session.normalSummon(lvl7Card.uid, 1, 'ATTACK', [1, 2]);

    // Assert
    expect(summonSuccess).toBe(true);
    expect(p1.graveyard.some((c) => c.uid === 'tribute_zone_1')).toBe(true);
    expect(p1.graveyard.some((c) => c.uid === 'tribute_zone_2')).toBe(true);
    expect(p1.monsterZones[1]?.uid).toBe('summon_lvl7_in_same_zone');
    expect(p1.monsterZones[1]?.position).toBe('ATTACK');
    expect(p1.monsterZones[2]).toBeNull();
    expect(p1.hasNormalSummonedThisTurn).toBe(true);
  });

  it('should ensure DuelBot attacks favorable targets when opponent field has monsters', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const bot = session.player2;
    const opponent = session.player1;

    // Set opponent with a weaker attack monster in zone 0
    opponent.monsterZones[0] = {
      uid: 'yugi_kuriboh',
      data: {
        id: '40640057',
        name: 'Kuriboh',
        type: 'Effect Monster',
        level: 1,
        attack: 300,
        defense: 200,
        description: 'Kuriboh',
        imageUrl: '',
      },
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Set bot active turn
    session.matchState.activePlayerId = bot.id;
    session.matchState.currentTurn = 2;
    session.matchState.phase = 'BATTLE';

    // Place a strong bot monster summoned in turn 1 (ready to attack)
    bot.monsterZones[0] = {
      uid: 'kaiba_vorse_raider_atk',
      data: {
        id: '14898066',
        name: 'Vorse Raider',
        type: 'Normal Monster',
        level: 4,
        attack: 1900,
        defense: 1200,
        description: 'Warrior',
        imageUrl: '',
      },
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1, // Summoned in previous turn
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Act
    DuelBot.executeAttacks(session);

    // Assert: Kuriboh destroyed, Vorse Raider marked as hasAttacked, damage inflicted to opponent
    expect(opponent.monsterZones[0]).toBeNull();
    expect(opponent.graveyard.some((c) => c.uid === 'yugi_kuriboh')).toBe(true);
    expect(bot.monsterZones[0]?.hasAttacked).toBe(true);
    expect(opponent.lifePoints).toBe(8000 - (1900 - 300)); // 6400 LP
  });

  it('should dynamically boost Buster Blader ATK by 500 for each Dragon on opponent field or graveyard', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    const busterBlader: CardInstance = {
      uid: 'buster_blader_1',
      data: {
        id: '78193831',
        name: 'Buster Blader',
        type: 'Effect Monster',
        race: 'Warrior',
        level: 7,
        attack: 2600,
        defense: 2300,
        description: 'Gains 500 ATK for each Dragon monster on your opponent side of the field or in their GY.',
        imageUrl: '',
        effectType: 'CONTINUOUS',
        effectDefinition: { action: 'BOOST_ATK', value: 500, condition: 'OPPONENT_DRAGON' },
      },
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    yugi.monsterZones[0] = busterBlader;

    // Base attack with 0 Dragons
    expect(session.getEffectiveAttack(busterBlader, yugi, kaiba)).toBe(2600);

    // Add 1 Dragon on opponent field (Blue-Eyes)
    kaiba.monsterZones[0] = {
      uid: 'blue_eyes_1',
      data: {
        id: '89631139',
        name: 'Blue-Eyes White Dragon',
        type: 'Normal Monster',
        race: 'Dragon',
        level: 8,
        attack: 3000,
        defense: 2500,
        description: 'Dragon monster',
        imageUrl: '',
      },
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Should gain +500 -> 3100
    expect(session.getEffectiveAttack(busterBlader, yugi, kaiba)).toBe(3100);

    // Add 1 Dragon in opponent graveyard (Koumori Dragon)
    kaiba.graveyard.push({
      uid: 'koumori_dragon_gy',
      data: {
        id: '67724855',
        name: 'Koumori Dragon',
        type: 'Normal Monster',
        race: 'Dragon',
        level: 4,
        attack: 1500,
        defense: 1200,
        description: 'Dragon monster',
        imageUrl: '',
      },
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    });

    // Should gain +1000 total -> 3600
    expect(session.getEffectiveAttack(busterBlader, yugi, kaiba)).toBe(3600);

    // Act: Buster Blader attacks Blue-Eyes White Dragon
    session.matchState.phase = 'BATTLE';
    session.matchState.currentTurn = 3; // Eligible to attack
    busterBlader.turnSummoned = 1;

    const attackSuccess = session.declareAttack(0, 0);

    // Assert: Blue-Eyes (3000 ATK) destroyed by Buster Blader (3600 effective ATK), 600 damage to Kaiba
    expect(attackSuccess).toBe(true);
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === 'blue_eyes_1')).toBe(true);
    expect(kaiba.lifePoints).toBe(8000 - 600);
  });

  it('should trigger Man-Eater Bug FLIP effect to destroy the attacking monster when attacked in DEFENSE position', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    const manEaterBug: CardInstance = {
      uid: 'man_eater_bug_1',
      data: {
        id: '54652250',
        name: 'Man-Eater Bug',
        type: 'Flip Effect Monster',
        race: 'Insect',
        level: 2,
        attack: 450,
        defense: 600,
        description: 'FLIP: Target 1 monster on the field; destroy that target.',
        imageUrl: '',
        effectType: 'FLIP',
        effectDefinition: {
          trigger: 'FLIP',
          action: 'DESTROY_MONSTER',
          target: { scope: 'OPPONENT_MONSTERS', minTargets: 1, maxTargets: 1 },
        },
      },
      position: 'DEFENSE',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    kaiba.monsterZones[0] = manEaterBug;

    const attacker: CardInstance = {
      uid: 'summoned_skull_1',
      data: {
        id: '70781052',
        name: 'Summoned Skull',
        type: 'Normal Monster',
        race: 'Fiend',
        level: 6,
        attack: 2500,
        defense: 1200,
        description: 'Fiend monster',
        imageUrl: '',
      },
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[0] = attacker;

    session.matchState.phase = 'BATTLE';
    session.matchState.currentTurn = 3;

    // Act: Summoned Skull attacks face-down/DEFENSE Man-Eater Bug
    const attackSuccess = session.declareAttack(0, 0);

    // Assert:
    // 1. Attack succeeded
    // 2. FLIP effect destroyed the attacker Summoned Skull and sent it to Yugi GY
    // 3. Attack was interrupted before damage calculation: Man-Eater Bug stays alive on field!
    expect(attackSuccess).toBe(true);
    expect(kaiba.monsterZones[0]?.uid).toBe('man_eater_bug_1');
    expect(yugi.monsterZones[0]).toBeNull();
    expect(yugi.graveyard.some((c) => c.uid === 'summoned_skull_1')).toBe(true);
    expect(kaiba.graveyard.some((c) => c.uid === 'man_eater_bug_1')).toBe(false);
  });

  it('should trigger Penguin Soldier FLIP effect to return the attacking monster to hand when attacked in DEFENSE position', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    const penguinSoldier: CardInstance = {
      uid: 'penguin_soldier_1',
      data: {
        id: '93920745',
        name: 'Penguin Soldier',
        type: 'Flip Effect Monster',
        race: 'Aqua',
        level: 2,
        attack: 750,
        defense: 500,
        description: 'FLIP: Target up to 2 monsters on the field; return those targets to the hand.',
        imageUrl: '',
        effectType: 'FLIP',
        effectDefinition: {
          trigger: 'FLIP',
          action: 'RETURN_TO_HAND',
          target: { scope: 'OPPONENT_MONSTERS', minTargets: 1, maxTargets: 2 },
        },
      },
      position: 'DEFENSE',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    kaiba.monsterZones[0] = penguinSoldier;

    const attacker: CardInstance = {
      uid: 'dark_magician_1',
      data: {
        id: '46986414',
        name: 'Dark Magician',
        type: 'Normal Monster',
        race: 'Spellcaster',
        level: 7,
        attack: 2500,
        defense: 2100,
        description: 'The ultimate wizard in terms of attack and defense.',
        imageUrl: '',
      },
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[0] = attacker;

    session.matchState.phase = 'BATTLE';
    session.matchState.currentTurn = 3;

    // Act: Dark Magician attacks Penguin Soldier
    const attackSuccess = session.declareAttack(0, 0);

    // Assert:
    // 1. Attack succeeded
    // 2. FLIP effect returned Dark Magician to Yugi hand (NOT graveyard, NOT on field)
    // 3. Attack was interrupted: Penguin Soldier stays alive on field!
    expect(attackSuccess).toBe(true);
    expect(yugi.monsterZones[0]).toBeNull();
    expect(yugi.hand.some((c) => c.uid === 'dark_magician_1')).toBe(true);
    expect(yugi.graveyard.some((c) => c.uid === 'dark_magician_1')).toBe(false);
    expect(kaiba.monsterZones[0]?.uid).toBe('penguin_soldier_1');
    expect(kaiba.graveyard.some((c) => c.uid === 'penguin_soldier_1')).toBe(false);
  });
});
