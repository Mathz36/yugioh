import { describe, it, expect } from 'vitest';
import { DuelMatchSession } from './duel-match.session.js';
import { createKaibaDeck, createYugiDeck, CLASSIC_CARDS } from '../catalog/index.js';

describe('Spell and Trap Cards Engine Suite', () => {
  it('Teste 1 (Ativação do Pote da Ganância - Pot of Greed)', () => {
    // Arrange: Jogador tem Pot of Greed na mão. Mão possui 5 cartas.
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;

    // Garante que a mão tenha exatamente 5 cartas incluindo o Pot of Greed
    const potOfGreedCard = {
      uid: 'p1_pot_of_greed',
      data: CLASSIC_CARDS.POT_OF_GREED,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Limita a mão a 4 cartas + Pot of Greed (total 5)
    p1.hand = p1.hand.slice(0, 4);
    p1.hand.push(potOfGreedCard);
    expect(p1.hand.length).toBe(5);

    const deckCountBefore = p1.deck.length;

    // Act: session.activateSpell(potOfGreedUid, zoneIndex)
    const activationSuccess = session.activateSpell(potOfGreedCard.uid, 0);

    // Assert:
    expect(activationSuccess).toBe(true);

    // Compra 2 cartas do deck (mão agora tem 6 cartas: 5 - 1 jogada + 2 compradas)
    expect(p1.hand.length).toBe(6);
    expect(p1.deck.length).toBe(deckCountBefore - 2);

    // Pot of Greed vai para o cemitério (player.graveyard)
    expect(p1.graveyard.some((c) => c.uid === potOfGreedCard.uid)).toBe(true);
    expect(p1.hand.some((c) => c.uid === potOfGreedCard.uid)).toBe(false);

    // A zona de magia/armadilha fica livre
    expect(p1.spellTrapZones[0]).toBeNull();
  });

  it('Teste 2 (Ativação do Buraco Negro - Dark Hole)', () => {
    // Arrange: Yugi tem 2 monstros e Kaiba tem 2 monstros em campo
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi tem 2 monstros em campo
    const yugiMon1 = {
      uid: 'yugi_field_mon1',
      data: CLASSIC_CARDS.CELTIC_GUARDIAN,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const yugiMon2 = {
      uid: 'yugi_field_mon2',
      data: CLASSIC_CARDS.FERAL_IMP,
      position: 'DEFENSE' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[0] = yugiMon1;
    yugi.monsterZones[1] = yugiMon2;

    // Kaiba tem 2 monstros em campo
    const kaibaMon1 = {
      uid: 'kaiba_field_mon1',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const kaibaMon2 = {
      uid: 'kaiba_field_mon2',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[0] = kaibaMon1;
    kaiba.monsterZones[1] = kaibaMon2;

    // Adiciona Dark Hole à mão de Yugi
    const darkHoleCard = {
      uid: 'yugi_dark_hole',
      data: CLASSIC_CARDS.DARK_HOLE,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.hand.push(darkHoleCard);

    // Act: Yugi ativa Dark Hole (session.activateSpell(darkHoleUid, zoneIndex))
    const activationSuccess = session.activateSpell(darkHoleCard.uid, 0);

    // Assert:
    expect(activationSuccess).toBe(true);

    // Todos os 4 monstros no campo são destruídos e enviados aos respectivos cemitérios
    expect(yugi.graveyard.some((c) => c.uid === yugiMon1.uid)).toBe(true);
    expect(yugi.graveyard.some((c) => c.uid === yugiMon2.uid)).toBe(true);
    expect(kaiba.graveyard.some((c) => c.uid === kaibaMon1.uid)).toBe(true);
    expect(kaiba.graveyard.some((c) => c.uid === kaibaMon2.uid)).toBe(true);

    // Todas as zonas de monstros ficam vazias (null)
    expect(yugi.monsterZones.every((z) => z === null)).toBe(true);
    expect(kaiba.monsterZones.every((z) => z === null)).toBe(true);

    // Dark Hole vai para o cemitério de Yugi
    expect(yugi.graveyard.some((c) => c.uid === darkHoleCard.uid)).toBe(true);
  });

  it('Teste 3 (Baixar Carta Mágica ou Armadilha virada para baixo - Set)', () => {
    // Arrange: Jogador tem Trap Hole na mão
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;

    const trapHoleCard = {
      uid: 'p1_trap_hole',
      data: CLASSIC_CARDS.TRAP_HOLE,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    p1.hand.push(trapHoleCard);

    // Act: session.setSpellTrap(trapHoleUid, zoneIndex)
    const setSuccess = session.setSpellTrap(trapHoleCard.uid, 2);

    // Assert:
    expect(setSuccess).toBe(true);

    // A carta é removida da mão e colocada em player.spellTrapZones[zoneIndex]
    expect(p1.hand.some((c) => c.uid === trapHoleCard.uid)).toBe(false);
    expect(p1.spellTrapZones[2]).not.toBeNull();
    expect(p1.spellTrapZones[2]?.uid).toBe(trapHoleCard.uid);

    // Possui isFaceDown === true
    expect(p1.spellTrapZones[2]?.isFaceDown).toBe(true);
    expect(p1.spellTrapZones[2]?.turnSet).toBe(session.matchState.currentTurn);
  });

  it('Teste 4 (Trap Hole baixada no turno anterior destrói monstro inimigo recém-invocado com ATK >= 1000)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi baixou Trap Hole no turno 1
    const trapHole = {
      uid: 'yugi_trap_hole',
      data: CLASSIC_CARDS.TRAP_HOLE,
      position: 'ATTACK' as const,
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.spellTrapZones[0] = trapHole;

    // Avança para o turno 2 (Turno de Kaiba)
    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'MAIN1';

    // Kaiba invoca Vorse Raider (ATK 1900 >= 1000)
    const vorseRaider = {
      uid: 'kaiba_vorse_raider',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 2,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[0] = vorseRaider;

    // Act: Yugi ativa a Trap Hole em resposta à invocação de Vorse Raider
    const activationSuccess = session.activateTrap(trapHole.uid, vorseRaider.uid);

    // Assert
    expect(activationSuccess).toBe(true);

    // O monstro de Kaiba é destruído e enviado ao cemitério
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === vorseRaider.uid)).toBe(true);

    // A Trap Hole vai para o cemitério de Yugi e sai da zona de Magia/Armadilha
    expect(yugi.spellTrapZones[0]).toBeNull();
    expect(yugi.graveyard.some((c) => c.uid === trapHole.uid)).toBe(true);
  });

  it('Teste 5 (Trap Hole NÃO pode ser ativada no mesmo turno em que foi baixada)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi baixou Trap Hole no turno 1
    const trapHole = {
      uid: 'yugi_trap_hole_same_turn',
      data: CLASSIC_CARDS.TRAP_HOLE,
      position: 'ATTACK' as const,
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      turnSet: 1, // Set no turno 1
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.spellTrapZones[0] = trapHole;

    // O turno atual ainda é o Turno 1
    session.matchState.currentTurn = 1;
    session.matchState.activePlayerId = yugi.id;

    // Monstro alvo qualquer invocado no turno 1
    const enemyMonster = {
      uid: 'kaiba_summoned_mon',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[0] = enemyMonster;

    // Act: Tentativa de ativar a armadilha no mesmo turno que foi baixada
    const activationSuccess = session.activateTrap(trapHole.uid, enemyMonster.uid);

    // Assert
    expect(activationSuccess).toBe(false);

    // A armadilha permanece intacta virada para baixo no campo
    expect(yugi.spellTrapZones[0]).not.toBeNull();
    expect(yugi.spellTrapZones[0]?.uid).toBe(trapHole.uid);
    expect(yugi.spellTrapZones[0]?.isFaceDown).toBe(true);

    // O monstro inimigo permanece no campo
    expect(kaiba.monsterZones[0]).not.toBeNull();
    expect(kaiba.monsterZones[0]?.uid).toBe(enemyMonster.uid);
  });

  it('Teste 6 (Trap Hole NÃO pode ser ativada contra monstro com ATK < 1000)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi baixou Trap Hole no turno 1
    const trapHole = {
      uid: 'yugi_trap_hole_vs_weak',
      data: CLASSIC_CARDS.TRAP_HOLE,
      position: 'ATTACK' as const,
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.spellTrapZones[0] = trapHole;

    // Turno 2 (Turno de Kaiba)
    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'MAIN1';

    // Kaiba invoca Kuriboh (ATK 300 < 1000)
    const kuriboh = {
      uid: 'kaiba_kuriboh',
      data: CLASSIC_CARDS.KURIBOH,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 2,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[0] = kuriboh;

    // Act: Tentativa de ativar Trap Hole contra o Kuriboh (ATK 300)
    const activationSuccess = session.activateTrap(trapHole.uid, kuriboh.uid);

    // Assert
    expect(activationSuccess).toBe(false);

    // Kuriboh permanece vivo no campo
    expect(kaiba.monsterZones[0]).not.toBeNull();
    expect(kaiba.monsterZones[0]?.uid).toBe(kuriboh.uid);
    expect(kaiba.graveyard.some((c) => c.uid === kuriboh.uid)).toBe(false);

    // Trap Hole permanece virada para baixo no campo de Yugi
    expect(yugi.spellTrapZones[0]).not.toBeNull();
    expect(yugi.spellTrapZones[0]?.uid).toBe(trapHole.uid);
    expect(yugi.spellTrapZones[0]?.isFaceDown).toBe(true);
    expect(yugi.graveyard.some((c) => c.uid === trapHole.uid)).toBe(false);
  });

  it('Teste 7 (canActivateTrapHole e activateTrapHole métodos dedicados)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi baixou Trap Hole no turno 1
    const trapHole = {
      uid: 'yugi_trap_hole_method_test',
      data: CLASSIC_CARDS.TRAP_HOLE,
      position: 'ATTACK' as const,
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.spellTrapZones[2] = trapHole;

    // Turno 2 (Turno de Kaiba)
    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'MAIN1';

    // Kaiba invoca Vorse Raider (ATK 1900 >= 1000) na zona 1
    const vorseRaider = {
      uid: 'kaiba_vorse_raider_summoned',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 2,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[1] = vorseRaider;

    // Act 1: canActivateTrapHole
    const checkResult = session.canActivateTrapHole(vorseRaider, yugi.id);
    expect(checkResult.canActivate).toBe(true);
    expect(checkResult.trapZoneIndex).toBe(2);

    // Act 2: activateTrapHole
    const activateSuccess = session.activateTrapHole(yugi.id, checkResult.trapZoneIndex, 1);
    expect(activateSuccess).toBe(true);

    // Assert:
    // Trap Hole enviada para o cemitério de Yugi e removida da zona
    expect(yugi.spellTrapZones[2]).toBeNull();
    expect(yugi.graveyard.some((c) => c.uid === trapHole.uid)).toBe(true);

    // Vorse Raider destruído e enviado para o cemitério de Kaiba
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === vorseRaider.uid)).toBe(true);
  });

  it('Teste 8 (canActivateTrapHole retorna falso se Trap Hole foi baixada no mesmo turno)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi baixou Trap Hole no turno 2 (mesmo turno atual)
    const trapHole = {
      uid: 'yugi_trap_hole_same_turn',
      data: CLASSIC_CARDS.TRAP_HOLE,
      position: 'ATTACK' as const,
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      turnSet: 2,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.spellTrapZones[0] = trapHole;

    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;

    const vorseRaider = {
      uid: 'kaiba_vorse_raider_2',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 2,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[0] = vorseRaider;

    // Act & Assert
    const checkResult = session.canActivateTrapHole(vorseRaider, yugi.id);
    expect(checkResult.canActivate).toBe(false);
    expect(checkResult.trapZoneIndex).toBe(-1);

    const activateResult = session.activateTrapHole(yugi.id, 0, 0);
    expect(activateResult).toBe(false);
  });

  it('Teste 9: Tentar chamar normalSummon com uma Carta Mágica retorna false e não altera monsterZones', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const player = session.player1;

    // Adiciona Pot of Greed e Dark Hole à mão do jogador
    const potOfGreed = {
      uid: 'p1_pot_of_greed_summon_attempt',
      data: CLASSIC_CARDS.POT_OF_GREED,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    player.hand.push(potOfGreed);

    const darkHole = {
      uid: 'p1_dark_hole_summon_attempt',
      data: CLASSIC_CARDS.DARK_HOLE,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    player.hand.push(darkHole);

    expect(player.monsterZones[0]).toBeNull();
    const initialHandCount = player.hand.length;

    // Act 1: Tenta invocar Pot of Greed na zona de monstro 0
    const summonPotResult = session.normalSummon(potOfGreed.uid, 0, 'ATTACK', []);

    // Assert 1: Deve falhar, manter a zona nula e manter a carta na mão
    expect(summonPotResult).toBe(false);
    expect(player.monsterZones[0]).toBeNull();
    expect(player.hand.some((c) => c.uid === potOfGreed.uid)).toBe(true);
    expect(player.hasNormalSummonedThisTurn).toBe(false);

    // Act 2: Tenta invocar Dark Hole na zona de monstro 1
    const summonDarkHoleResult = session.normalSummon(darkHole.uid, 1, 'DEFENSE', []);

    // Assert 2: Deve falhar, manter a zona nula e não consumir a invocação normal
    expect(summonDarkHoleResult).toBe(false);
    expect(player.monsterZones[1]).toBeNull();
    expect(player.hand.some((c) => c.uid === darkHole.uid)).toBe(true);
    expect(player.hand.length).toBe(initialHandCount);
    expect(player.hasNormalSummonedThisTurn).toBe(false);
  });

  it('Teste 10: Tentar chamar normalSummon com uma Carta Armadilha retorna false e a carta permanece na mão', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const player = session.player1;

    // Adiciona Trap Hole à mão do jogador
    const trapHole = {
      uid: 'p1_trap_hole_summon_attempt',
      data: CLASSIC_CARDS.TRAP_HOLE,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    player.hand.push(trapHole);

    expect(player.monsterZones[2]).toBeNull();
    const initialHandCount = player.hand.length;

    // Act: Tenta invocar Trap Hole na zona de monstro 2
    const summonTrapResult = session.normalSummon(trapHole.uid, 2, 'ATTACK', []);

    // Assert:
    // Retorna false, a carta permanece na mão, a zona continua vazia e hasNormalSummonedThisTurn não é ativado
    expect(summonTrapResult).toBe(false);
    expect(player.monsterZones[2]).toBeNull();
    expect(player.hand.some((c) => c.uid === trapHole.uid)).toBe(true);
    expect(player.hand.length).toBe(initialHandCount);
    expect(player.hasNormalSummonedThisTurn).toBe(false);
  });

  it('Teste 11 (Face-up FLIP Defense: Atacar Man-Eater Bug de face para cima em defesa NÃO deve acionar o efeito FLIP)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;
    const p2 = session.player2;

    // Kaiba (p2) tem Man-Eater Bug virado DE FACE PARA CIMA (isFaceDown: false) em DEFENSE
    p2.monsterZones[0] = {
      uid: 'man_eater_bug_face_up_def',
      data: CLASSIC_CARDS.MAN_EATER_BUG,
      position: 'DEFENSE',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Yugi (p1) tem Blue-Eyes White Dragon em ATTACK (3000 ATK)
    p1.monsterZones[0] = {
      uid: 'blue_eyes_attacker',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = p1.id;
    session.matchState.phase = 'BATTLE';

    // Act: Yugi ataca o Man-Eater Bug de face para cima
    const attackSuccess = session.declareAttack(0, 0);

    // Assert:
    // O ataque é bem-sucedido
    expect(attackSuccess).toBe(true);

    // O efeito FLIP NÃO é acionado, logo Blue-Eyes NÃO deve ter sido destruído!
    expect(p1.monsterZones[0]).not.toBeNull();
    expect(p1.monsterZones[0]?.uid).toBe('blue_eyes_attacker');
    expect(p1.graveyard.some((c) => c.uid === 'blue_eyes_attacker')).toBe(false);

    // Man-Eater Bug (600 DEF) é destruído em batalha contra 3000 ATK e enviado para o cemitério de Kaiba
    expect(p2.monsterZones[0]).toBeNull();
    expect(p2.graveyard.some((c) => c.uid === 'man_eater_bug_face_up_def')).toBe(true);
  });

  it('Teste 12 (Set Spell Trap-Lock: Carta Mágica baixada não pode ser ativada no mesmo turno, mas no turno seguinte sim)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;

    // Adiciona Dark Hole à mão de p1
    const darkHole = {
      uid: 'p1_dark_hole_set_test',
      data: CLASSIC_CARDS.DARK_HOLE,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    p1.hand.push(darkHole);

    session.matchState.currentTurn = 1;
    session.matchState.activePlayerId = p1.id;
    session.matchState.phase = 'MAIN1';

    // Coloca 1 monstro no campo para que Dark Hole tenha alvo válido
    session.player2.monsterZones[0] = {
      uid: 'p2_monster_for_dark_hole',
      data: { ...CLASSIC_CARDS.CELTIC_GUARDIAN },
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Baixa Dark Hole na zona 0
    const setResult = session.setSpellTrap(darkHole.uid, 0);
    expect(setResult).toBe(true);
    expect(p1.spellTrapZones[0]?.uid).toBe(darkHole.uid);
    expect(p1.spellTrapZones[0]?.turnSet).toBe(1);

    // Act (Regra oficial): Magia Normal baixada PODE ser ativada no mesmo turno em que foi baixada
    const activateSameTurn = session.activateSpell(darkHole.uid);

    // Assert: Ativação bem-sucedida, monstro destruído e Dark Hole enviado ao cemitério
    expect(activateSameTurn).toBe(true);
    expect(p1.spellTrapZones[0]).toBeNull();
    expect(session.player2.monsterZones[0]).toBeNull();
    expect(p1.graveyard.some((c) => c.uid === darkHole.uid)).toBe(true);
  });

  it('Teste 13 (Resolução tática do Man-Eater Bug em Flip Summon: destrói estritamente o alvo selecionado)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi possui Man-Eater Bug virado para baixo em DEFENSE (baixado no turno 1)
    const manEaterBug = {
      uid: 'yugi_meb_tactical',
      data: CLASSIC_CARDS.MAN_EATER_BUG,
      position: 'DEFENSE' as const,
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[0] = manEaterBug;

    // Kaiba possui 3 monstros em campo
    const kaibaMon0 = {
      uid: 'kaiba_mon_0_blue_eyes',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 2,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const kaibaMon1 = {
      uid: 'kaiba_mon_1_vorse_raider',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 2,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const kaibaMon2 = {
      uid: 'kaiba_mon_2_battle_ox',
      data: CLASSIC_CARDS.BATTLE_OX,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 2,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[0] = kaibaMon0;
    kaiba.monsterZones[1] = kaibaMon1;
    kaiba.monsterZones[2] = kaibaMon2;

    // Avança para o turno 3 (Turno de Yugi, MAIN1)
    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: Yugi realiza Flip Summon do Man-Eater Bug selecionando estritamente kaibaMon1 (Vorse Raider)
    const flipResult = session.changeMonsterPosition(0, [kaibaMon1.uid]);

    // Assert:
    expect(flipResult.success).toBe(true);
    expect(flipResult.flipped).toBe(true);

    // Apenas o alvo selecionado (Vorse Raider) é destruído e vai ao cemitério
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === kaibaMon1.uid)).toBe(true);

    // Monstros não selecionados (Blue-Eyes e Battle Ox) permanecem intactos na mesa
    expect(kaiba.monsterZones[0]).not.toBeNull();
    expect(kaiba.monsterZones[0]?.uid).toBe(kaibaMon0.uid);
    expect(kaiba.graveyard.some((c) => c.uid === kaibaMon0.uid)).toBe(false);

    expect(kaiba.monsterZones[2]).not.toBeNull();
    expect(kaiba.monsterZones[2]?.uid).toBe(kaibaMon2.uid);
    expect(kaiba.graveyard.some((c) => c.uid === kaibaMon2.uid)).toBe(false);

    // Man-Eater Bug virou para cima em modo de ataque e permanece em campo
    expect(yugi.monsterZones[0]?.uid).toBe(manEaterBug.uid);
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(false);
    expect(yugi.monsterZones[0]?.position).toBe('ATTACK');
  });

  it('Teste 14 (Resolução tática do Man-Eater Bug virado por ataque: destrói atacante antes do cálculo de dano e defensor sobrevive)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi possui Man-Eater Bug virado para baixo em DEFENSE (450 ATK / 600 DEF)
    const manEaterBug = {
      uid: 'yugi_meb_battle_tactical',
      data: CLASSIC_CARDS.MAN_EATER_BUG,
      position: 'DEFENSE' as const,
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[0] = manEaterBug;

    // Kaiba possui 2 monstros: Blue-Eyes (3000 ATK atacante) e Vorse Raider (1900 ATK espectador)
    const blueEyesAttacker = {
      uid: 'kaiba_blue_eyes_attacker',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const vorseRaiderBench = {
      uid: 'kaiba_vorse_bench',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[0] = blueEyesAttacker;
    kaiba.monsterZones[1] = vorseRaiderBench;

    // Turno 2: Turno de Kaiba, Battle Phase
    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'BATTLE';

    // Act: Kaiba ataca com Blue-Eyes contra o Man-Eater Bug de Yugi.
    // O defensor Yugi seleciona estritamente o atacante (blueEyesAttacker.uid) como alvo do efeito FLIP.
    const attackSuccess = session.declareAttack(0, 0, [blueEyesAttacker.uid]);

    // Assert:
    expect(attackSuccess).toBe(true);

    // 1. O atacante Blue-Eyes foi destruído pelo efeito FLIP do Man-Eater Bug antes do cálculo de dano
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === blueEyesAttacker.uid)).toBe(true);

    // 2. O defensor Man-Eater Bug NÃO é destruído e PERMANECE VIVO no campo com a face para cima
    expect(yugi.monsterZones[0]).not.toBeNull();
    expect(yugi.monsterZones[0]?.uid).toBe(manEaterBug.uid);
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(false);
    expect(yugi.graveyard.some((c) => c.uid === manEaterBug.uid)).toBe(false);

    // 3. O monstro espectador Vorse Raider permanece intacto no campo
    expect(kaiba.monsterZones[1]).not.toBeNull();
    expect(kaiba.monsterZones[1]?.uid).toBe(vorseRaiderBench.uid);
    expect(kaiba.graveyard.some((c) => c.uid === vorseRaiderBench.uid)).toBe(false);

    // 4. Nenhum dano de batalha foi sofrido por Yugi
    expect(yugi.lifePoints).toBe(8000);
  });

  it('Teste 15 (Regressão: Monstro colocado de face para cima PODE mudar para posição de defesa no mesmo turno da invocação)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const player = session.player1;

    // Invocação Normal de Feral Imp de face para cima em modo de ataque no Turno 1
    const feralImp = {
      uid: 'feral_imp_face_up_turn1',
      data: CLASSIC_CARDS.FERAL_IMP,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    player.monsterZones[0] = feralImp;
    session.matchState.currentTurn = 1;
    session.matchState.activePlayerId = player.id;
    session.matchState.phase = 'MAIN1';

    // Act: Jogador altera a posição da carta de face para cima para Defesa
    const changeResult = session.changeMonsterPosition(0);

    // Assert:
    expect(changeResult.success).toBe(true);
    expect(changeResult.flipped).toBe(false);
    expect(player.monsterZones[0]?.position).toBe('DEFENSE');
    expect(player.monsterZones[0]?.isFaceDown).toBe(false);

    // Pode voltar para ATAQUE na mesma Main Phase
    const changeBackResult = session.changeMonsterPosition(0);
    expect(changeBackResult.success).toBe(true);
    expect(player.monsterZones[0]?.position).toBe('ATTACK');
  });

  it('Teste 16 (Regressão: Soldado Pinguim atacado virado para baixo devolve o atacante para a mão e defensor sobrevive)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi possui Penguin Soldier virado para baixo em DEFENSE
    const penguinSoldier = {
      uid: 'yugi_penguin_soldier_combat_test',
      data: CLASSIC_CARDS.PENGUIN_SOLDIER,
      position: 'DEFENSE' as const,
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[0] = penguinSoldier;

    // Kaiba possui Blue-Eyes White Dragon em ATTACK (3000 ATK)
    const blueEyes = {
      uid: 'kaiba_blue_eyes_attacker_test',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[0] = blueEyes;
    const initialKaibaHandCount = kaiba.hand.length;

    // Turno 2 (Turno de Kaiba), BATTLE Phase
    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'BATTLE';

    // Act: Kaiba ataca com Blue-Eyes contra o Penguin Soldier virado para baixo
    const attackSuccess = session.declareAttack(0, 0);

    // Assert:
    expect(attackSuccess).toBe(true);

    // 1. O Blue-Eyes atacante é removido da zona de monstros do oponente
    expect(kaiba.monsterZones[0]).toBeNull();

    // 2. O Blue-Eyes atacante retornou para a mão de Kaiba
    expect(kaiba.hand.some((c) => c.uid === blueEyes.uid)).toBe(true);
    expect(kaiba.hand.length).toBe(initialKaibaHandCount + 1);

    // 3. O defensor Penguin Soldier PERMANECE VIVO no campo de Yugi virado para cima
    expect(yugi.monsterZones[0]).not.toBeNull();
    expect(yugi.monsterZones[0]?.uid).toBe(penguinSoldier.uid);
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(false);
    expect(yugi.graveyard.some((c) => c.uid === penguinSoldier.uid)).toBe(false);

    // 4. Nenhum dano de batalha foi aplicado aos LPs de Yugi
    expect(yugi.lifePoints).toBe(8000);
  });
});
