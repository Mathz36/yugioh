import { describe, it, expect } from 'vitest';
import { DuelMatchSession } from '../duel/duel-match.session.js';
import { createKaibaDeck, createYugiDeck, CLASSIC_CARDS } from '../catalog/index.js';
import { DuelBot } from '../bot/index.js';
import type { CardInstance } from '../duel/duel.types.js';

describe('Architecture Audit Regression Suite (D1, D2, D4, D5, D8)', () => {
  it('D1: activateKuriboh arms a battle damage shield so declareAttack destroys the weaker monster while dealing 0 LP damage', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    yugi.monsterZones[0] = {
      uid: 'yugi_celtic_guardian',
      data: CLASSIC_CARDS.CELTIC_GUARDIAN, // 1400 ATK
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.hand.push({
      uid: 'yugi_kuriboh_shield',
      data: CLASSIC_CARDS.KURIBOH,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    });

    kaiba.monsterZones[0] = {
      uid: 'kaiba_vorse_raider',
      data: CLASSIC_CARDS.VORSE_RAIDER, // 1900 ATK
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'BATTLE';

    // Act: Yugi activates Kuriboh before declareAttack resolves
    const shielded = session.activateKuriboh(yugi.id);
    const attackResolved = session.declareAttack(0, 0);

    // Assert: Celtic Guardian is destroyed, Vorse Raider is marked hasAttacked, and Yugi takes 0 LP damage
    expect(shielded).toBe(true);
    expect(attackResolved).toBe(true);
    expect(yugi.monsterZones[0]).toBeNull();
    expect(yugi.graveyard.some((c) => c.uid === 'yugi_celtic_guardian')).toBe(true);
    expect(kaiba.monsterZones[0]?.hasAttacked).toBe(true);
    expect(yugi.lifePoints).toBe(8000);
  });

  it('D2: DuelBot evaluates and plays Pot of Greed, Fissure, sets Trap Hole, and triggers Trap Hole on opponent summon', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi has a face-up monster on field
    yugi.monsterZones[0] = {
      uid: 'yugi_feral_imp',
      data: CLASSIC_CARDS.FERAL_IMP,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Turn 2: Kaiba's Main Phase 1 with Pot of Greed, Fissure, and Trap Hole in hand
    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'MAIN1';
    kaiba.deck = [
      {
        uid: 'draw_card_1',
        data: CLASSIC_CARDS.BLUE_EYES,
        position: 'ATTACK',
        hasAttacked: false,
        hasChangedPositionThisTurn: false,
        turnSummoned: 0,
        monstersDestroyedCount: 0,
        hasAttackedDirectly: false,
      },
      {
        uid: 'draw_card_2',
        data: CLASSIC_CARDS.BATTLE_OX,
        position: 'ATTACK',
        hasAttacked: false,
        hasChangedPositionThisTurn: false,
        turnSummoned: 0,
        monstersDestroyedCount: 0,
        hasAttackedDirectly: false,
      },
    ];
    kaiba.hand = [
      {
        uid: 'bot_pot',
        data: CLASSIC_CARDS.POT_OF_GREED,
        position: 'ATTACK',
        hasAttacked: false,
        hasChangedPositionThisTurn: false,
        turnSummoned: 0,
        monstersDestroyedCount: 0,
        hasAttackedDirectly: false,
      },
      {
        uid: 'bot_fissure',
        data: CLASSIC_CARDS.FISSURE,
        position: 'ATTACK',
        hasAttacked: false,
        hasChangedPositionThisTurn: false,
        turnSummoned: 0,
        monstersDestroyedCount: 0,
        hasAttackedDirectly: false,
      },
      {
        uid: 'bot_trap_hole',
        data: CLASSIC_CARDS.TRAP_HOLE,
        position: 'ATTACK',
        hasAttacked: false,
        hasChangedPositionThisTurn: false,
        turnSummoned: 0,
        monstersDestroyedCount: 0,
        hasAttackedDirectly: false,
      },
    ];

    // Act 1: Bot plays Spells & sets Trap Hole
    DuelBot.evaluateAndPlaySpellsAndTraps(session);

    // Assert 1: Pot of Greed & Fissure were activated, Feral Imp was destroyed, and Trap Hole was set
    expect(kaiba.graveyard.some((c) => c.uid === 'bot_pot')).toBe(true);
    expect(kaiba.graveyard.some((c) => c.uid === 'bot_fissure')).toBe(true);
    expect(yugi.monsterZones[0]).toBeNull();
    expect(kaiba.spellTrapZones.some((c) => c?.uid === 'bot_trap_hole' && c.isFaceDown)).toBe(true);

    // Act 2: Advance to Turn 3 (Yugi's turn); Yugi summons La Jinn (1800 ATK) and Bot triggers Trap Hole
    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';
    yugi.hasNormalSummonedThisTurn = false;
    yugi.hand.push({
      uid: 'yugi_la_jinn',
      data: CLASSIC_CARDS.LA_JINN,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    });

    const summoned = session.normalSummon('yugi_la_jinn', 0, 'ATTACK');
    const trapTriggered = DuelBot.tryActivateTrapHoleOnSummon(session, kaiba.id, 0);

    // Assert 2: La Jinn was destroyed by Bot's Trap Hole
    expect(summoned).toBe(true);
    expect(trapTriggered).toBe(true);
    expect(yugi.monsterZones[0]).toBeNull();
    expect(yugi.graveyard.some((c) => c.uid === 'yugi_la_jinn')).toBe(true);
  });

  it('D4 & D5: Buster Blader counts Hyozanryu (race Dragon), ignores face-down opponent Dragons, and non-BOOST_ATK CONTINUOUS monsters get no Dragon bonus', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    const busterBlader = {
      uid: 'yugi_bb',
      data: CLASSIC_CARDS.BUSTER_BLADER, // 2600 ATK
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const genericContinuousMonster = {
      uid: 'yugi_other_continuous',
      data: {
        ...CLASSIC_CARDS.DARK_MAGICIAN,
        effectType: 'CONTINUOUS' as const,
        effectDefinition: undefined,
      },
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[0] = busterBlader;
    yugi.monsterZones[1] = genericContinuousMonster;

    // Kaiba has 1 face-up Hyozanryu ('Dragon' race, even though name lacks 'Dragon') and 1 face-downoum Dragon
    kaiba.monsterZones[0] = {
      uid: 'kaiba_hyozanryu_faceup',
      data: CLASSIC_CARDS.HYOZANRYU,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[1] = {
      uid: 'kaiba_koumori_facedown',
      data: CLASSIC_CARDS.KOUMORI_DRAGON,
      position: 'DEFENSE',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Act
    const bbEffectiveAtk = session.getEffectiveAttack(busterBlader, yugi, kaiba);
    const otherContinuousAtk = session.getEffectiveAttack(genericContinuousMonster, yugi, kaiba);

    // Assert: Buster Blader gets +500 only from face-up Hyozanryu (2600 + 500 = 3100), not from face-down Koumori Dragon;
    // and genericContinuousMonster remains at base 2500 ATK
    expect(bbEffectiveAtk).toBe(3100);
    expect(otherContinuousAtk).toBe(2500);
  });

  it('D8: normalSummon rejects malformed monster cards with level < 1 gracefully without throwing', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    yugi.hand.push({
      uid: 'malformed_lvl0_monster',
      data: {
        ...CLASSIC_CARDS.KURIBOH,
        level: 0,
      },
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    });

    // Act & Assert
    expect(() => session.normalSummon('malformed_lvl0_monster', 0, 'ATTACK')).not.toThrow();
    expect(session.normalSummon('malformed_lvl0_monster', 0, 'ATTACK')).toBe(false);
  });
});

describe('Declarative & Generic Card Effects Resolution Suite (AAA Pattern)', () => {
  it('1. Efeito FLIP Declarativo Genérico (Destruição com Alvo Escolhido): apenas o alvo selecionado é destruído', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Carta mock sem nome específico (ex: "Generic Destroyer Bug") com effectType FLIP e effectDefinition declarativa
    const genericDestroyerBug: CardInstance = {
      uid: 'generic_destroyer_bug_uid',
      data: {
        id: 'mock_flip_destroy_999',
        name: 'Generic Destroyer Bug',
        type: 'Flip Effect Monster',
        level: 2,
        attack: 500,
        defense: 500,
        description: 'FLIP: Target 1 monster on the field; destroy it.',
        effectType: 'FLIP',
        effectDefinition: {
          action: 'DESTROY_MONSTER',
          target: {
            scope: 'OPPONENT_MONSTERS',
            maxTargets: 1,
          },
        },
      },
      position: 'DEFENSE',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[0] = genericDestroyerBug;

    // Invoque 2 monstros no oponente (Kaiba)
    const opponentMonster1: CardInstance = {
      uid: 'opponent_mon_1_uid',
      data: CLASSIC_CARDS.CELTIC_GUARDIAN,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const opponentMonster2: CardInstance = {
      uid: 'opponent_mon_2_uid',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[0] = opponentMonster1;
    kaiba.monsterZones[1] = opponentMonster2;

    // Avança para o turno 3 (Turno de Yugi, MAIN1)
    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: Mude a posição para ataque com selectedTargetUids: [monstro_2.uid]
    const changePosResult = session.changeMonsterPosition(0, [opponentMonster2.uid]);

    // Assert:
    expect(changePosResult.success).toBe(true);
    expect(changePosResult.flipped).toBe(true);
    expect(changePosResult.flipEffect?.action).toBe('DESTROY_MONSTER');

    // Estritamente o monstro_2 é destruído e enviado ao cemitério
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === opponentMonster2.uid)).toBe(true);

    // Monstro_1 permanece intacto no campo e fora do cemitério
    expect(kaiba.monsterZones[0]).not.toBeNull();
    expect(kaiba.monsterZones[0]?.uid).toBe(opponentMonster1.uid);
    expect(kaiba.graveyard.some((c) => c.uid === opponentMonster1.uid)).toBe(false);

    // O monstro com efeito FLIP agora está com a face para cima em modo de ataque
    expect(yugi.monsterZones[0]?.uid).toBe(genericDestroyerBug.uid);
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(false);
    expect(yugi.monsterZones[0]?.position).toBe('ATTACK');
  });

  it('2. Teste de Efeito FLIP Declarativo Genérico (Múltiplos Alvos / Retorno para Mão): ambos os alvos voltam para a mão', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Carta mock genérica com RETURN_TO_HAND e maxTargets: 2
    const genericBouncer: CardInstance = {
      uid: 'generic_bouncer_uid',
      data: {
        id: 'mock_flip_return_888',
        name: 'Generic Bouncer',
        type: 'Flip Effect Monster',
        level: 2,
        attack: 400,
        defense: 400,
        description: 'FLIP: Target up to 2 monsters on the field; return them to the hand.',
        effectType: 'FLIP',
        effectDefinition: {
          action: 'RETURN_TO_HAND',
          target: {
            scope: 'OPPONENT_MONSTERS',
            maxTargets: 2,
          },
        },
      },
      position: 'DEFENSE',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[0] = genericBouncer;

    // Kaiba possui 3 monstros no campo
    const targetMon1: CardInstance = {
      uid: 'target_mon_1_uid',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const targetMon2: CardInstance = {
      uid: 'target_mon_2_uid',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const safeMon3: CardInstance = {
      uid: 'safe_mon_3_uid',
      data: CLASSIC_CARDS.BATTLE_OX,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[0] = targetMon1;
    kaiba.monsterZones[1] = targetMon2;
    kaiba.monsterZones[2] = safeMon3;

    const initialKaibaHandCount = kaiba.hand.length;

    // Avança para o turno 3 (Turno de Yugi, MAIN1)
    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: Disparar efeito virando a carta com 2 alvos selecionados: [targetMon1.uid, targetMon2.uid]
    const changePosResult = session.changeMonsterPosition(0, [targetMon1.uid, targetMon2.uid]);

    // Assert:
    expect(changePosResult.success).toBe(true);
    expect(changePosResult.flipped).toBe(true);
    expect(changePosResult.flipEffect?.action).toBe('RETURN_TO_HAND');

    // Ambos os alvos selecionados voltam para a mão do oponente
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.hand.some((c) => c.uid === targetMon1.uid)).toBe(true);
    expect(kaiba.hand.some((c) => c.uid === targetMon2.uid)).toBe(true);
    expect(kaiba.hand.length).toBe(initialKaibaHandCount + 2);

    // O terceiro monstro (não selecionado) permanece intacto no campo
    expect(kaiba.monsterZones[2]).not.toBeNull();
    expect(kaiba.monsterZones[2]?.uid).toBe(safeMon3.uid);
    expect(kaiba.hand.some((c) => c.uid === safeMon3.uid)).toBe(false);
  });

  it('3. Teste de Efeito Contínuo Declarativo (Boost de ATK condicional por Raça): adiciona +500 por cada Dragão no campo/cemitério dinamicamente', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Carta mock genérica SEM checagem de nome 'Buster Blader'
    const genericDragonSlayer: CardInstance = {
      uid: 'generic_dragon_slayer_uid',
      data: {
        id: 'mock_continuous_boost_777',
        name: 'Generic Dragon Slayer Warrior',
        type: 'Effect Monster',
        level: 7,
        attack: 2000,
        defense: 1500,
        description: 'Gains 500 ATK for each Dragon monster on your opponent field or GY.',
        effectType: 'CONTINUOUS',
        effectDefinition: {
          action: 'BOOST_ATK',
          value: 500,
          condition: {
            target_race: 'Dragon',
          },
        },
      },
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[0] = genericDragonSlayer;

    // Estado 0: Nenhum Dragão no oponente -> ATK base 2000
    expect(session.getEffectiveAttack(genericDragonSlayer, yugi, kaiba)).toBe(2000);

    // Estado 1: 1 Dragão face-up no campo do oponente (Blue-Eyes)
    kaiba.monsterZones[0] = {
      uid: 'kaiba_field_dragon_1',
      data: CLASSIC_CARDS.BLUE_EYES, // race: 'Dragon'
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Act & Assert 1: 2000 + 500 = 2500 ATK
    expect(session.getEffectiveAttack(genericDragonSlayer, yugi, kaiba)).toBe(2500);

    // Estado 2: Adiciona 1 Dragão no cemitério do oponente (Curse of Dragon)
    kaiba.graveyard.push({
      uid: 'kaiba_gy_dragon_2',
      data: CLASSIC_CARDS.CURSE_OF_DRAGON, // race: 'Dragon'
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    });

    // Act & Assert 2: 2000 + (2 * 500) = 3000 ATK
    expect(session.getEffectiveAttack(genericDragonSlayer, yugi, kaiba)).toBe(3000);

    // Estado 3: Adiciona mais 1 Dragão no cemitério (Baby Dragon)
    kaiba.graveyard.push({
      uid: 'kaiba_gy_dragon_3',
      data: CLASSIC_CARDS.BABY_DRAGON, // race: 'Dragon'
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    });

    // Act & Assert 3: 2000 + (3 * 500) = 3500 ATK
    expect(session.getEffectiveAttack(genericDragonSlayer, yugi, kaiba)).toBe(3500);

    // Assegure que monstros virados para baixo ou monstros de outras raças não dão bônus
    kaiba.monsterZones[1] = {
      uid: 'kaiba_field_dragon_facedown',
      data: CLASSIC_CARDS.LUSTER_DRAGON,
      position: 'DEFENSE',
      isFaceDown: true, // Face-down não revela raça
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[2] = {
      uid: 'kaiba_field_non_dragon',
      data: CLASSIC_CARDS.CELTIC_GUARDIAN, // race: 'Warrior'
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Mantém os 3500 ATK (3 dragões válidos: 1 no campo revelado + 2 no cemitério)
    expect(session.getEffectiveAttack(genericDragonSlayer, yugi, kaiba)).toBe(3500);
  });

  it('4. Teste de Handler Genérico GAIN_LP: incrementa os Pontos de Vida do jogador declarativamente', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    yugi.lifePoints = 6500;

    const healingSpell: CardInstance = {
      uid: 'generic_healing_spell_uid',
      data: {
        id: 'mock_spell_heal_101',
        name: 'Generic Healing Potion',
        type: 'Spell Card',
        level: 0,
        attack: 0,
        defense: 0,
        description: 'Increase your Life Points by 1000.',
        effectDefinition: {
          action: 'GAIN_LP',
          value: 1000,
        },
      },
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.hand.push(healingSpell);

    // Act
    const activated = session.activateSpell('generic_healing_spell_uid');

    // Assert
    expect(activated).toBe(true);
    expect(yugi.lifePoints).toBe(7500);
    expect(yugi.graveyard.some((c) => c.uid === 'generic_healing_spell_uid')).toBe(true);
  });

  it('5. Teste de Handler Genérico INFLICT_DAMAGE: decrementa os Pontos de Vida do oponente declarativamente', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;
    kaiba.lifePoints = 8000;

    const burnSpell: CardInstance = {
      uid: 'generic_burn_spell_uid',
      data: {
        id: 'mock_spell_burn_202',
        name: 'Generic Fireball',
        type: 'Spell Card',
        level: 0,
        attack: 0,
        defense: 0,
        description: 'Inflict 800 damage to your opponent.',
        effectDefinition: {
          action: 'INFLICT_DAMAGE',
          value: 800,
        },
      },
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.hand.push(burnSpell);

    // Act
    const activated = session.activateSpell('generic_burn_spell_uid');

    // Assert
    expect(activated).toBe(true);
    expect(kaiba.lifePoints).toBe(7200);
    expect(yugi.graveyard.some((c) => c.uid === 'generic_burn_spell_uid')).toBe(true);
  });

  it('6. Teste de Handler Genérico DESTROY_SPELL_TRAP: destrói carta mágica/armadilha do oponente e envia ao cemitério', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    const opponentSetTrap: CardInstance = {
      uid: 'opponent_set_trap_uid',
      data: CLASSIC_CARDS.TRAP_HOLE,
      position: 'ATTACK',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.spellTrapZones[2] = opponentSetTrap;

    const spellRemovalCard: CardInstance = {
      uid: 'generic_st_destroyer_uid',
      data: {
        id: 'mock_spell_st_destroy_303',
        name: 'Generic Typhoon',
        type: 'Spell Card',
        level: 0,
        attack: 0,
        defense: 0,
        description: 'Destroy 1 Spell/Trap Card your opponent controls.',
        effectDefinition: {
          action: 'DESTROY_SPELL_TRAP',
          target: {
            scope: 'OPPONENT_SPELL_TRAPS',
            maxTargets: 1,
          },
        },
      },
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.hand.push(spellRemovalCard);

    // Act
    const activated = session.activateSpell('generic_st_destroyer_uid', undefined, ['opponent_set_trap_uid']);

    // Assert
    expect(activated).toBe(true);
    expect(kaiba.spellTrapZones[2]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === 'opponent_set_trap_uid')).toBe(true);
    expect(yugi.graveyard.some((c) => c.uid === 'generic_st_destroyer_uid')).toBe(true);
  });
});
