import { describe, it, expect } from 'vitest';
import { DuelMatchSession } from './duel-match.session.js';
import { createKaibaDeck, createYugiDeck, CLASSIC_CARDS } from '../catalog/index.js';

describe('Regression Suite: Smart Targeting & FLIP Battle Consistency', () => {
  it('Teste 1 (Soldado Pinguim em Combate - Não Morre e Devolve Atacante)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Kaiba ataca com Blue-Eyes (3000 ATK)
    kaiba.monsterZones[0] = {
      uid: 'kaiba_blue_eyes_lunge_atk',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Yugi defende com Soldado Pinguim (500 DEF) virado para baixo
    yugi.monsterZones[0] = {
      uid: 'yugi_penguin_soldier_combat',
      data: CLASSIC_CARDS.PENGUIN_SOLDIER,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'BATTLE';

    // Act
    const attackSuccess = session.declareAttack(0, 0);

    // Assert
    // 1. O ataque tem sucesso e dispara o efeito FLIP
    expect(attackSuccess).toBe(true);

    // 2. Blue-Eyes sai do campo e é adicionado à mão de Kaiba
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_blue_eyes_lunge_atk')).toBe(true);
    expect(kaiba.graveyard.some((c) => c.uid === 'kaiba_blue_eyes_lunge_atk')).toBe(false);

    // 3. O Soldado Pinguim PERMANECE VIVO na zona de Yugi e isFaceDown === false
    expect(yugi.monsterZones[0]).not.toBeNull();
    expect(yugi.monsterZones[0]?.uid).toBe('yugi_penguin_soldier_combat');
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(false);
    expect(yugi.graveyard.some((c) => c.uid === 'yugi_penguin_soldier_combat')).toBe(false);

    // 4. Yugi não sofre nenhum dano aos Life Points
    expect(yugi.lifePoints).toBe(8000);
    expect(kaiba.lifePoints).toBe(8000);
  });

  it('Teste 2 (Smart Targeting do Soldado Pinguim - <= 2 alvos é Automático)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Oponente possui exatamente 2 monstros em campo
    kaiba.monsterZones[0] = {
      uid: 'kaiba_beater_1',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[1] = {
      uid: 'kaiba_beater_2',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Soldado Pinguim é flipado sem passar alvos manuais
    yugi.monsterZones[0] = {
      uid: 'yugi_penguin_auto_2',
      data: CLASSIC_CARDS.PENGUIN_SOLDIER,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: Executa o efeito FLIP sem passar alvos manuais
    const changeResult = session.changeMonsterPosition(0);

    // Assert
    expect(changeResult.success).toBe(true);
    expect(changeResult.flipped).toBe(true);
    expect(changeResult.flipEffect?.action).toBe('RETURN_TO_HAND');
    // Ambos os monstros do oponente retornam automaticamente para a mão sem estado de interação pendente
    expect(changeResult.flipEffect?.targetCardUids).toEqual(['kaiba_beater_1', 'kaiba_beater_2']);
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_beater_1')).toBe(true);
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_beater_2')).toBe(true);
  });

  it('Teste 3 (Smart Targeting do Soldado Pinguim - > 2 alvos é Seletivo)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Oponente possui 3 monstros (Monstro A, Monstro B, Monstro C)
    kaiba.monsterZones[0] = {
      uid: 'monster_A',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[1] = {
      uid: 'monster_B',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[2] = {
      uid: 'monster_C',
      data: CLASSIC_CARDS.BATTLE_OX,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Soldado Pinguim no campo de Yugi
    yugi.monsterZones[0] = {
      uid: 'yugi_penguin_selective',
      data: CLASSIC_CARDS.PENGUIN_SOLDIER,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: Executa o efeito com os alvos selecionados [uidA, uidB]
    const changeResult = session.changeMonsterPosition(0, ['monster_A', 'monster_B']);

    // Assert
    expect(changeResult.success).toBe(true);
    expect(changeResult.flipped).toBe(true);
    expect(changeResult.flipEffect?.targetCardUids).toEqual(['monster_A', 'monster_B']);

    // Apenas os monstros A e B retornam para a mão
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.hand.some((c) => c.uid === 'monster_A')).toBe(true);
    expect(kaiba.hand.some((c) => c.uid === 'monster_B')).toBe(true);

    // O Monstro C permanece intacto no campo
    expect(kaiba.monsterZones[2]).not.toBeNull();
    expect(kaiba.monsterZones[2]?.uid).toBe('monster_C');
    expect(kaiba.hand.some((c) => c.uid === 'monster_C')).toBe(false);
  });

  it('Teste 4 (Smart Targeting do Man-Eater Bug - Destruição de 1 Alvo Escolhido)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Oponente possui 2 monstros (Vorse Raider e Blue-Eyes)
    const vorseUid = 'kaiba_vorse_spared';
    const blueEyesUid = 'kaiba_blue_eyes_chosen_target';

    kaiba.monsterZones[0] = {
      uid: vorseUid,
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    kaiba.monsterZones[1] = {
      uid: blueEyesUid,
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Yugi possui Man-Eater Bug virado para baixo do turno anterior
    yugi.monsterZones[0] = {
      uid: 'yugi_meb_selective',
      data: CLASSIC_CARDS.MAN_EATER_BUG,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: Yugi flipa Man-Eater Bug escolhendo blueEyesUid
    const changeResult = session.changeMonsterPosition(0, [blueEyesUid]);

    // Assert
    expect(changeResult.success).toBe(true);
    expect(changeResult.flipped).toBe(true);
    expect(changeResult.flipEffect?.action).toBe('DESTROY_MONSTER');
    expect(changeResult.flipEffect?.targetCardUid).toBe(blueEyesUid);

    // O Blue-Eyes é destruído e enviado ao cemitério
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === blueEyesUid)).toBe(true);

    // O Vorse Raider permanece intacto no campo
    expect(kaiba.monsterZones[0]).not.toBeNull();
    expect(kaiba.monsterZones[0]?.uid).toBe(vorseUid);
    expect(kaiba.graveyard.some((c) => c.uid === vorseUid)).toBe(false);
  });

  it('Teste 5 (Flip Manual do Man-Eater Bug)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi tem Man-Eater Bug virado para baixo do turno anterior
    yugi.monsterZones[0] = {
      uid: 'yugi_meb_manual',
      data: CLASSIC_CARDS.MAN_EATER_BUG,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Kaiba tem Vorse Raider em campo
    const vorseRaiderUid = 'kaiba_vorse_victim';
    kaiba.monsterZones[0] = {
      uid: vorseRaiderUid,
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 2,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act
    const changeResult = session.changeMonsterPosition(0);

    // Assert
    // Retorna { success: true, flipped: true, flipEffect: { action: 'DESTROY_MONSTER', targetCardUid: vorseRaiderUid } }
    expect(changeResult.success).toBe(true);
    expect(changeResult.flipped).toBe(true);
    expect(changeResult.flipEffect).toBeDefined();
    expect(changeResult.flipEffect?.action).toBe('DESTROY_MONSTER');
    expect(changeResult.flipEffect?.targetCardUid).toBe(vorseRaiderUid);

    // Vorse Raider vai para o cemitério de Kaiba
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === vorseRaiderUid)).toBe(true);
  });
});

describe('Regression Suite: Multi-Target Selection & Smart Targeting Logic', () => {
  it('Teste 1 (Soldado Pinguim contra 5 monstros exige e respeita a seleção de 2 alvos)', () => {
    // Arrange: Oponente possui 5 monstros em campo (Zonas 0 a 4). O jogador ativa o Soldado Pinguim (maxTargets = 2)
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Preenche as 5 zonas de monstros do oponente (Kaiba)
    const monster0 = {
      uid: 'kaiba_slot_0',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const monster1 = {
      uid: 'kaiba_slot_1_target',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const monster2 = {
      uid: 'kaiba_slot_2',
      data: CLASSIC_CARDS.LA_JINN,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const monster3 = {
      uid: 'kaiba_slot_3_target',
      data: CLASSIC_CARDS.OPTICLOPS,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const monster4 = {
      uid: 'kaiba_slot_4',
      data: CLASSIC_CARDS.BATTLE_OX,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    kaiba.monsterZones[0] = monster0;
    kaiba.monsterZones[1] = monster1;
    kaiba.monsterZones[2] = monster2;
    kaiba.monsterZones[3] = monster3;
    kaiba.monsterZones[4] = monster4;

    // Yugi possui Soldado Pinguim virado para baixo do turno anterior
    yugi.monsterZones[0] = {
      uid: 'yugi_penguin_multi_5',
      data: CLASSIC_CARDS.PENGUIN_SOLDIER,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: O jogador fornece a seleção explícita de 2 alvos: [monster1.uid, monster3.uid]
    const changeResult = session.changeMonsterPosition(0, [monster1.uid, monster3.uid]);

    // Assert:
    expect(changeResult.success).toBe(true);
    expect(changeResult.flipped).toBe(true);
    expect(changeResult.flipEffect?.action).toBe('RETURN_TO_HAND');
    expect(changeResult.flipEffect?.targetCardUids).toEqual([monster1.uid, monster3.uid]);

    // Exatamente os 2 monstros escolhidos retornam para a mão do oponente
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.monsterZones[3]).toBeNull();
    expect(kaiba.hand.some((c) => c.uid === monster1.uid)).toBe(true);
    expect(kaiba.hand.some((c) => c.uid === monster3.uid)).toBe(true);

    // As zonas 0, 2 e 4 continuam ocupadas pelos seus respectivos monstros
    expect(kaiba.monsterZones[0]?.uid).toBe(monster0.uid);
    expect(kaiba.monsterZones[2]?.uid).toBe(monster2.uid);
    expect(kaiba.monsterZones[4]?.uid).toBe(monster4.uid);

    // Nenhuma carta foi devolvida arbitrariamente pelo motor
    expect(kaiba.hand.some((c) => c.uid === monster0.uid)).toBe(false);
    expect(kaiba.hand.some((c) => c.uid === monster2.uid)).toBe(false);
    expect(kaiba.hand.some((c) => c.uid === monster4.uid)).toBe(false);
  });

  it('Teste 2 (Inseto Come-Homem contra múltiplos monstros destrói apenas o 1 alvo selecionado)', () => {
    // Arrange: Oponente possui 3 monstros em campo. Man-Eater Bug (maxTargets = 1) é ativado selecionando o monstro da zona 1.
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    const monsterZone0 = {
      uid: 'kaiba_m0',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const monsterZone1 = {
      uid: 'kaiba_m1_target_destroy',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const monsterZone2 = {
      uid: 'kaiba_m2',
      data: CLASSIC_CARDS.BATTLE_OX,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    kaiba.monsterZones[0] = monsterZone0;
    kaiba.monsterZones[1] = monsterZone1;
    kaiba.monsterZones[2] = monsterZone2;

    // Yugi possui Man-Eater Bug virado para baixo do turno anterior
    yugi.monsterZones[0] = {
      uid: 'yugi_meb_target_1',
      data: CLASSIC_CARDS.MAN_EATER_BUG,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: Executa a destruição com targetUid = monsterZone1.uid
    const changeResult = session.changeMonsterPosition(0, [monsterZone1.uid]);

    // Assert:
    expect(changeResult.success).toBe(true);
    expect(changeResult.flipped).toBe(true);
    expect(changeResult.flipEffect?.action).toBe('DESTROY_MONSTER');
    expect(changeResult.flipEffect?.targetCardUid).toBe(monsterZone1.uid);

    // Apenas o monstro da zona 1 é enviado ao cemitério
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === monsterZone1.uid)).toBe(true);

    // Os monstros da zona 0 e 2 permanecem intactos no campo
    expect(kaiba.monsterZones[0]?.uid).toBe(monsterZone0.uid);
    expect(kaiba.monsterZones[2]?.uid).toBe(monsterZone2.uid);
    expect(kaiba.graveyard.some((c) => c.uid === monsterZone0.uid)).toBe(false);
    expect(kaiba.graveyard.some((c) => c.uid === monsterZone2.uid)).toBe(false);
  });

  it('Teste 3 (Auto-resolução quando a mesa tem <= limite do efeito)', () => {
    // Arrange & Act Parte A: Soldado Pinguim (maxTargets = 2) contra exatamente 2 monstros
    const sessionA = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugiA = sessionA.player1;
    const kaibaA = sessionA.player2;

    const cardA1 = {
      uid: 'kaiba_auto_p1',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const cardA2 = {
      uid: 'kaiba_auto_p2',
      data: CLASSIC_CARDS.LA_JINN,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    kaibaA.monsterZones[0] = cardA1;
    kaibaA.monsterZones[1] = cardA2;

    yugiA.monsterZones[0] = {
      uid: 'penguin_auto_resolve',
      data: CLASSIC_CARDS.PENGUIN_SOLDIER,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    sessionA.matchState.currentTurn = 3;
    sessionA.matchState.activePlayerId = yugiA.id;
    sessionA.matchState.phase = 'MAIN1';

    // Act Parte A: Ativação do Soldado Pinguim sem array de seleção prévia
    const resA = sessionA.changeMonsterPosition(0);

    // Assert Parte A:
    expect(resA.success).toBe(true);
    expect(resA.flipped).toBe(true);
    expect(resA.flipEffect?.action).toBe('RETURN_TO_HAND');
    expect(resA.flipEffect?.targetCardUids).toEqual([cardA1.uid, cardA2.uid]);
    expect(kaibaA.monsterZones[0]).toBeNull();
    expect(kaibaA.monsterZones[1]).toBeNull();
    expect(kaibaA.hand.some((c) => c.uid === cardA1.uid)).toBe(true);
    expect(kaibaA.hand.some((c) => c.uid === cardA2.uid)).toBe(true);

    // Arrange & Act Parte B: Inseto Come-Homem (maxTargets = 1) contra exatamente 1 monstro
    const sessionB = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugiB = sessionB.player1;
    const kaibaB = sessionB.player2;

    const cardB1 = {
      uid: 'kaiba_single_target',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaibaB.monsterZones[0] = cardB1;

    yugiB.monsterZones[0] = {
      uid: 'meb_auto_resolve',
      data: CLASSIC_CARDS.MAN_EATER_BUG,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    sessionB.matchState.currentTurn = 3;
    sessionB.matchState.activePlayerId = yugiB.id;
    sessionB.matchState.phase = 'MAIN1';

    // Act Parte B: Ativação do Man-Eater Bug sem array de seleção prévia
    const resB = sessionB.changeMonsterPosition(0);

    // Assert Parte B:
    expect(resB.success).toBe(true);
    expect(resB.flipped).toBe(true);
    expect(resB.flipEffect?.action).toBe('DESTROY_MONSTER');
    expect(resB.flipEffect?.targetCardUid).toBe(cardB1.uid);
    expect(kaibaB.monsterZones[0]).toBeNull();
    expect(kaibaB.graveyard.some((c) => c.uid === cardB1.uid)).toBe(true);
  });
});

describe('Regression Suite: Smart Multi-Target Selection on Combat & Flip', () => {
  it('Teste 1 (Soldado Pinguim atacado com 5 monstros na mesa do oponente)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Oponente tem 5 monstros em campo (zonas 0 a 4), sendo a zona 0 o atacante (Blue-Eyes)
    const m0 = {
      uid: 'combat_blue_eyes_attacker',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const m1 = {
      uid: 'combat_m1_target_return',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const m2 = {
      uid: 'combat_m2_stay',
      data: CLASSIC_CARDS.LA_JINN,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const m3 = {
      uid: 'combat_m3_stay',
      data: CLASSIC_CARDS.OPTICLOPS,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const m4 = {
      uid: 'combat_m4_stay',
      data: CLASSIC_CARDS.BATTLE_OX,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    kaiba.monsterZones[0] = m0;
    kaiba.monsterZones[1] = m1;
    kaiba.monsterZones[2] = m2;
    kaiba.monsterZones[3] = m3;
    kaiba.monsterZones[4] = m4;

    // O jogador defende com Soldado Pinguim virado para baixo
    yugi.monsterZones[0] = {
      uid: 'yugi_penguin_combat_defense',
      data: CLASSIC_CARDS.PENGUIN_SOLDIER,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'BATTLE';

    // Act: O ataque ocorre passando a seleção dos 2 alvos desejados pelo defensor: [m0.uid, m1.uid]
    const attackSuccess = session.declareAttack(0, 0, [m0.uid, m1.uid]);

    // Assert:
    expect(attackSuccess).toBe(true);

    // Exatamente os 2 alvos selecionados retornam para a mão do oponente
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.hand.some((c) => c.uid === m0.uid)).toBe(true);
    expect(kaiba.hand.some((c) => c.uid === m1.uid)).toBe(true);

    // Os outros 3 monstros permanecem no campo
    expect(kaiba.monsterZones[2]?.uid).toBe(m2.uid);
    expect(kaiba.monsterZones[3]?.uid).toBe(m3.uid);
    expect(kaiba.monsterZones[4]?.uid).toBe(m4.uid);
    expect(kaiba.hand.some((c) => c.uid === m2.uid)).toBe(false);
    expect(kaiba.hand.some((c) => c.uid === m3.uid)).toBe(false);
    expect(kaiba.hand.some((c) => c.uid === m4.uid)).toBe(false);

    // Como o atacante foi um dos devolvidos, o combate foi cancelado e o Soldado Pinguim permaneceu vivo
    expect(yugi.monsterZones[0]).not.toBeNull();
    expect(yugi.monsterZones[0]?.uid).toBe('yugi_penguin_combat_defense');
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(false);
    expect(yugi.graveyard.some((c) => c.uid === 'yugi_penguin_combat_defense')).toBe(false);
    expect(yugi.lifePoints).toBe(8000);
    expect(kaiba.lifePoints).toBe(8000);
  });

  it('Teste 2 (Soldado Pinguim atacado com <= 2 monstros na mesa)', () => {
    // Arrange: Oponente tem apenas 2 monstros no total
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    const atk0 = {
      uid: 'kaiba_pair_atk0',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const atk1 = {
      uid: 'kaiba_pair_atk1',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    kaiba.monsterZones[0] = atk0;
    kaiba.monsterZones[1] = atk1;

    yugi.monsterZones[0] = {
      uid: 'yugi_penguin_auto_def',
      data: CLASSIC_CARDS.PENGUIN_SOLDIER,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'BATTLE';

    // Act: Ataque ocorre sem seleção prévia
    const attackSuccess = session.declareAttack(0, 0);

    // Assert:
    expect(attackSuccess).toBe(true);

    // Todos os monstros presentes (2) retornam automaticamente
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.hand.some((c) => c.uid === atk0.uid)).toBe(true);
    expect(kaiba.hand.some((c) => c.uid === atk1.uid)).toBe(true);

    // Soldado Pinguim permanece vivo
    expect(yugi.monsterZones[0]?.uid).toBe('yugi_penguin_auto_def');
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(false);
    expect(yugi.lifePoints).toBe(8000);
    expect(kaiba.lifePoints).toBe(8000);
  });

  it('Teste 3 (Inseto Come-Homem com múltiplos monstros destrói apenas o alvo escolhido)', () => {
    // Arrange: Oponente tem 3 monstros. Inseto Come-Homem é virado e o jogador escolhe especificamente a zona 2
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    const zone0Mon = {
      uid: 'target_zone_0_monster',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const zone1Mon = {
      uid: 'target_zone_1_monster',
      data: CLASSIC_CARDS.LA_JINN,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const zone2Mon = {
      uid: 'target_zone_2_monster',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    kaiba.monsterZones[0] = zone0Mon;
    kaiba.monsterZones[1] = zone1Mon;
    kaiba.monsterZones[2] = zone2Mon;

    yugi.monsterZones[0] = {
      uid: 'meb_picker',
      data: CLASSIC_CARDS.MAN_EATER_BUG,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      isFaceDown: true,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: Efeito resolve com o targetUid escolhido (zona 2)
    const changeResult = session.changeMonsterPosition(0, [zone2Mon.uid]);

    // Assert:
    expect(changeResult.success).toBe(true);
    expect(changeResult.flipped).toBe(true);
    expect(changeResult.flipEffect?.action).toBe('DESTROY_MONSTER');
    expect(changeResult.flipEffect?.targetCardUid).toBe(zone2Mon.uid);

    // Apenas o monstro da zona 2 é enviado ao cemitério
    expect(kaiba.monsterZones[2]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === zone2Mon.uid)).toBe(true);

    // As zonas 0 e 1 permanecem ocupadas
    expect(kaiba.monsterZones[0]?.uid).toBe(zone0Mon.uid);
    expect(kaiba.monsterZones[1]?.uid).toBe(zone1Mon.uid);
    expect(kaiba.graveyard.some((c) => c.uid === zone0Mon.uid)).toBe(false);
    expect(kaiba.graveyard.some((c) => c.uid === zone1Mon.uid)).toBe(false);
  });
});
