import { describe, it, expect, vi } from 'vitest';
import { DuelMatchSession } from './duel-match.session.js';
import { createKaibaDeck, createYugiDeck, CLASSIC_CARDS } from '../catalog/index.js';
import type { CardInstance } from './duel.types.js';

describe('Card Effects: Continuous and Flip Effects', () => {
  it('Teste 1: Buster Blader ganha 500 de ATK para cada Blue-Eyes no campo/cemitério do oponente', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;
    const p2 = session.player2;

    // Equip player 1 with Buster Blader (Base ATK: 2600)
    const busterBladerInstance = {
      uid: 'buster_blader_p1',
      data: CLASSIC_CARDS.BUSTER_BLADER,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    p1.monsterZones[0] = busterBladerInstance;

    // Base: sem dragões do oponente, ATK efetivo é 2600
    expect(session.getEffectiveAttack(busterBladerInstance, p1, p2)).toBe(2600);

    // Coloca 1 Blue-Eyes no campo do oponente
    const blueEyesField = {
      uid: 'blue_eyes_field',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    p2.monsterZones[0] = blueEyesField;

    // Coloca 1 Blue-Eyes no cemitério do oponente
    const blueEyesGraveyard = {
      uid: 'blue_eyes_gy',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    p2.graveyard.push(blueEyesGraveyard);

    // Act
    const effectiveAtkWithTwoDragons = session.getEffectiveAttack(busterBladerInstance, p1, p2);

    // Assert
    // 2600 (base) + 500 (campo) + 500 (cemitério) = 3600 ATK
    expect(effectiveAtkWithTwoDragons).toBe(3600);

    // Adiciona mais um dragão no cemitério do oponente (total 3 dragões)
    const blueEyesGY2 = {
      uid: 'blue_eyes_gy_2',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    p2.graveyard.push(blueEyesGY2);

    const effectiveAtkWithThreeDragons = session.getEffectiveAttack(busterBladerInstance, p1, p2);
    expect(effectiveAtkWithThreeDragons).toBe(4100);
  });

  it('Teste 2: Atacar Man-Eater Bug virado em defesa destrói o atacante através do efeito FLIP', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;
    const p2 = session.player2;

    // Kaiba (p2) tem Man-Eater Bug em DEFENSE (ATK 450, DEF 600) virado para baixo
    p2.monsterZones[0] = {
      uid: 'man_eater_bug_p2',
      data: CLASSIC_CARDS.MAN_EATER_BUG,
      position: 'DEFENSE',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Yugi (p1) tem Celtic Guardian em ATTACK (ATK 1400, DEF 1200) convocado no turno anterior
    p1.monsterZones[0] = {
      uid: 'celtic_guardian_p1',
      data: CLASSIC_CARDS.CELTIC_GUARDIAN,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = p1.id;
    session.matchState.phase = 'BATTLE';

    // Act
    const attackSuccess = session.declareAttack(0, 0);

    // Assert
    expect(attackSuccess).toBe(true);
    // Man-Eater Bug destrói o atacante Celtic Guardian
    expect(p1.monsterZones[0]).toBeNull();
    expect(p1.graveyard.some((c) => c.uid === 'celtic_guardian_p1')).toBe(true);

    // Como o efeito FLIP interrompe o ataque antes do cálculo de dano,
    // o Man-Eater Bug permanece vivo no campo e NÃO vai para o cemitério
    expect(p2.monsterZones[0]?.uid).toBe('man_eater_bug_p2');
    expect(p2.graveyard.some((c) => c.uid === 'man_eater_bug_p2')).toBe(false);
  });

  it('Teste 3: Atacar Penguin Soldier virado em defesa devolve o monstro atacante para a mão do dono', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;
    const p2 = session.player2;

    // Kaiba (p2) tem Penguin Soldier em DEFENSE (DEF 500) virado para baixo
    p2.monsterZones[0] = {
      uid: 'penguin_soldier_p2',
      data: CLASSIC_CARDS.PENGUIN_SOLDIER,
      position: 'DEFENSE',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Yugi (p1) tem Summoned Skull em ATTACK (ATK 2500)
    p1.monsterZones[0] = {
      uid: 'summoned_skull_p1',
      data: CLASSIC_CARDS.SUMMONED_SKULL,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    const initialP1HandCount = p1.hand.length;

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = p1.id;
    session.matchState.phase = 'BATTLE';

    // Act
    const attackSuccess = session.declareAttack(0, 0);

    // Assert
    expect(attackSuccess).toBe(true);

    // O monstro atacante (Summoned Skull) deve ser devolvido para a mão do dono (P1)
    expect(p1.monsterZones[0]).toBeNull();
    expect(p1.hand.some((c) => c.uid === 'summoned_skull_p1')).toBe(true);
    expect(p1.hand.length).toBe(initialP1HandCount + 1);
    expect(p1.graveyard.some((c) => c.uid === 'summoned_skull_p1')).toBe(false);

    // O ataque foi interrompido antes do cálculo de dano: Penguin Soldier permanece no campo!
    expect(p2.monsterZones[0]?.uid).toBe('penguin_soldier_p2');
    expect(p2.graveyard.some((c) => c.uid === 'penguin_soldier_p2')).toBe(false);
  });

  it('Teste 4: canActivateKuriboh e activateKuriboh descartam Kuriboh da mão para o cemitério e anulam dano', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;

    // Limpa a mão e insere Kuriboh
    p1.hand = [];
    expect(session.canActivateKuriboh(p1.id)).toBe(false);

    const kuribohCard: CardInstance = {
      uid: 'kuriboh_hand_1',
      data: CLASSIC_CARDS.KURIBOH,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
      hasUsedEffectThisTurn: false,
    };
    p1.hand.push(kuribohCard);

    // Act 1: Verificar se pode ativar Kuriboh
    expect(session.canActivateKuriboh(p1.id)).toBe(true);

    // Act 2: Ativar Kuriboh
    const activated = session.activateKuriboh(p1.id);

    // Assert
    expect(activated).toBe(true);
    expect(p1.hand.some((c) => c.uid === 'kuriboh_hand_1')).toBe(false);
    expect(p1.graveyard.some((c) => c.uid === 'kuriboh_hand_1')).toBe(true);
    expect(session.canActivateKuriboh(p1.id)).toBe(false);
  });

  it('Teste 5: Time Wizard com resultado HEADS destrói todos os monstros do oponente', () => {
    // Arrange
    const session = new DuelMatchSession('Joey', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const joey = session.player1;
    const kaiba = session.player2;

    // Coloca Time Wizard no campo de Joey na zona 0
    const timeWizard: CardInstance = {
      uid: 'time_wizard_joey',
      data: CLASSIC_CARDS.TIME_WIZARD,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
      hasUsedEffectThisTurn: false,
    };
    joey.monsterZones[0] = timeWizard;

    // Coloca 2 monstros no campo de Kaiba (Blue-Eyes e Battle Ox)
    kaiba.monsterZones[0] = {
      uid: 'blue_eyes_kaiba',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
      hasUsedEffectThisTurn: false,
    };
    kaiba.monsterZones[1] = {
      uid: 'battle_ox_kaiba',
      data: CLASSIC_CARDS.BATTLE_OX,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
      hasUsedEffectThisTurn: false,
    };

    session.matchState.phase = 'MAIN1';
    session.matchState.activePlayerId = joey.id;

    // Mock de getRandomInt para garantir HEADS (0)
    vi.spyOn(session as any, 'getRandomInt').mockReturnValue(0);

    // Act
    const result = session.activateTimeWizard(0);

    // Assert
    expect(result.success).toBe(true);
    expect(result.outcome).toBe('HEADS');
    expect(result.destroyedUids).toEqual(['blue_eyes_kaiba', 'battle_ox_kaiba']);
    expect(result.burnDamage).toBe(0);

    // Monstros do oponente devem ser destruídos e enviados ao cemitério
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === 'blue_eyes_kaiba')).toBe(true);
    expect(kaiba.graveyard.some((c) => c.uid === 'battle_ox_kaiba')).toBe(true);

    // Joey ainda mantém seu Time Wizard e LP intactos
    expect(joey.monsterZones[0]?.uid).toBe('time_wizard_joey');
    expect(joey.monsterZones[0]?.hasUsedEffectThisTurn).toBe(true);
    expect(joey.lifePoints).toBe(8000);

    // Não pode ativar uma segunda vez no mesmo turno
    const secondActivation = session.activateTimeWizard(0);
    expect(secondActivation.success).toBe(false);

    // Ao passar o turno e voltar para Joey, hasUsedEffectThisTurn reseta
    session.endTurn(); // Kaiba turn
    session.endTurn(); // Joey turn
    expect(joey.monsterZones[0]?.hasUsedEffectThisTurn).toBe(false);
  });

  it('Teste 6: Time Wizard com resultado TAILS destrói os monstros do jogador e aplica metade do ATK como burn dano', () => {
    // Arrange
    const session = new DuelMatchSession('Joey', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const joey = session.player1;

    // Coloca Time Wizard (ATK 500) e Summoned Skull (ATK 2500) no campo de Joey (Total ATK = 3000)
    const timeWizard: CardInstance = {
      uid: 'time_wizard_joey',
      data: CLASSIC_CARDS.TIME_WIZARD,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
      hasUsedEffectThisTurn: false,
    };
    const summonedSkull: CardInstance = {
      uid: 'skull_joey',
      data: CLASSIC_CARDS.SUMMONED_SKULL,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
      hasUsedEffectThisTurn: false,
    };
    joey.monsterZones[0] = timeWizard;
    joey.monsterZones[1] = summonedSkull;

    session.matchState.phase = 'MAIN1';
    session.matchState.activePlayerId = joey.id;

    // Mock de getRandomInt para garantir TAILS (1)
    vi.spyOn(session as any, 'getRandomInt').mockReturnValue(1);

    // Act
    const result = session.activateTimeWizard(0);

    // Assert
    expect(result.success).toBe(true);
    expect(result.outcome).toBe('TAILS');
    expect(result.destroyedUids).toEqual(['time_wizard_joey', 'skull_joey']);
    // Dano = metade de 3000 = 1500
    expect(result.burnDamage).toBe(1500);

    // Monstros do próprio Joey devem ter sido destruídos e enviados ao cemitério
    expect(joey.monsterZones[0]).toBeNull();
    expect(joey.monsterZones[1]).toBeNull();
    expect(joey.graveyard.some((c) => c.uid === 'time_wizard_joey')).toBe(true);
    expect(joey.graveyard.some((c) => c.uid === 'skull_joey')).toBe(true);

    // Joey sofre 1500 de dano: 8000 - 1500 = 6500 LP
    expect(joey.lifePoints).toBe(6500);
  });

  it('Teste 7: Bloqueio de flip manual no mesmo turno em que o monstro foi baixado', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;

    // Localiza uma carta na mão para baixar virada para baixo
    const card = p1.hand.find((c) => c.data.level >= 1 && c.data.level <= 4)!;
    const summonSuccess = session.normalSummon(card.uid, 0, 'DEFENSE', [], true);

    expect(summonSuccess).toBe(true);
    expect(p1.monsterZones[0]?.isFaceDown).toBe(true);
    expect(p1.monsterZones[0]?.turnSet).toBe(1);

    // Act: Tentar flipar manualmente no mesmo turno (Turno 1)
    const flipOnSameTurn = session.changeMonsterPosition(0);

    // Assert: Deve ser bloqueado
    expect(flipOnSameTurn.success).toBe(false);
    expect(flipOnSameTurn.flipped).toBe(false);
    expect(p1.monsterZones[0]?.isFaceDown).toBe(true);
    expect(p1.monsterZones[0]?.position).toBe('DEFENSE');
  });

  it('Teste 8: Flip manual liberado nos turnos subsequentes disparando o efeito FLIP e retornando dados do efeito', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;
    const p2 = session.player2;

    // Coloca Man-Eater Bug virado para baixo no Turno 1
    p1.monsterZones[0] = {
      uid: 'man_eater_p1',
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

    // Oponente tem Blue-Eyes White Dragon no campo
    p2.monsterZones[0] = {
      uid: 'blue_eyes_p2',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Avança o turno para o turno 3 do jogador
    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = p1.id;
    session.matchState.phase = 'MAIN1';

    // Act: Virar manualmente para cima (Flip Summon)
    const flipResult = session.changeMonsterPosition(0);

    // Assert
    expect(flipResult.success).toBe(true);
    expect(flipResult.flipped).toBe(true);
    expect(flipResult.flipEffect).toBeDefined();
    expect(flipResult.flipEffect?.action).toBe('DESTROY_MONSTER');
    expect(flipResult.flipEffect?.cardName).toBe('Inseto Come-Homem');
    expect(flipResult.flipEffect?.targetCardUid).toBe('blue_eyes_p2');
    expect(flipResult.flipEffect?.targetName).toBe('Dragão Branco de Olhos Azuis');

    expect(p1.monsterZones[0]?.isFaceDown).toBe(false);
    expect(p1.monsterZones[0]?.position).toBe('ATTACK');
    expect(p1.monsterZones[0]?.hasChangedPositionThisTurn).toBe(true);

    // Efeito FLIP destruiu o monstro mais forte do oponente (Blue-Eyes)
    expect(p2.monsterZones[0]).toBeNull();
    expect(p2.graveyard.some((c) => c.uid === 'blue_eyes_p2')).toBe(true);
  });

  it('Teste 9: Flip por combate interrompe o ataque do agressor antes do cálculo de dano e mantém o defensor vivo', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Kaiba possui Man-Eater Bug virado para baixo em DEFENSE (DEF 600)
    kaiba.monsterZones[0] = {
      uid: 'meb_face_down',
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

    // Yugi possui Blue-Eyes White Dragon em ATTACK (ATK 3000)
    yugi.monsterZones[0] = {
      uid: 'blue_eyes_attacker',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.phase = 'BATTLE';
    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;

    // Act: Blue-Eyes ataca o Man-Eater Bug virado para baixo
    const attackSuccess = session.declareAttack(0, 0);

    // Assert:
    // 1. O ataque é declarado com sucesso
    expect(attackSuccess).toBe(true);
    // 2. O monstro virado para baixo foi revelado
    expect(kaiba.monsterZones[0]?.isFaceDown).toBe(false);
    // 3. Efeito FLIP destruiu o atacante Blue-Eyes White Dragon (enviado ao cemitério de Yugi)
    expect(yugi.monsterZones[0]).toBeNull();
    expect(yugi.graveyard.some((c) => c.uid === 'blue_eyes_attacker')).toBe(true);
    // 4. Ataque foi INTERROMPIDO: Man-Eater Bug não sofre dano e permanece VIVO no campo!
    expect(kaiba.monsterZones[0]?.uid).toBe('meb_face_down');
    expect(kaiba.graveyard.some((c) => c.uid === 'meb_face_down')).toBe(false);
    // 5. Nenhum dano de batalha foi aplicado aos LPs
    expect(kaiba.lifePoints).toBe(8000);
    expect(yugi.lifePoints).toBe(8000);
  });
});

describe('Regression Tests: FLIP Effects & Face-Down State Consistency', () => {
  it('Teste 1: Soldado Pinguim não é destruído e devolve atacante', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Kaiba possui Blue-Eyes White Dragon (3000 ATK) em ATTACK
    kaiba.monsterZones[0] = {
      uid: 'kaiba_blue_eyes_attacker',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Yugi possui Penguin Soldier virado para baixo (isFaceDown = true) em DEFENSE
    yugi.monsterZones[0] = {
      uid: 'yugi_penguin_soldier',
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

    // Configura turno de ataque de Kaiba (Turno 2, Battle Phase)
    session.matchState.currentTurn = 2;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'BATTLE';

    // Act: Kaiba declara ataque contra o Penguin Soldier (zona 0)
    const attackSuccess = session.declareAttack(0, 0);

    // Assert
    // 1. O ataque tem sucesso e dispara o efeito FLIP
    expect(attackSuccess).toBe(true);

    // 2. O atacante (Blue-Eyes) é removido da zona de monstros e adicionado à mão do Kaiba
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_blue_eyes_attacker')).toBe(true);
    expect(kaiba.graveyard.some((c) => c.uid === 'kaiba_blue_eyes_attacker')).toBe(false);

    // 3. O defensor (Penguin Soldier) PERMANECE VIVO na zona de monstro de Yugi e com isFaceDown === false
    expect(yugi.monsterZones[0]).not.toBeNull();
    expect(yugi.monsterZones[0]?.uid).toBe('yugi_penguin_soldier');
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(false);
    expect(yugi.graveyard.some((c) => c.uid === 'yugi_penguin_soldier')).toBe(false);

    // 4. Nenhum dano de batalha é aplicado aos LPs de Yugi
    expect(yugi.lifePoints).toBe(8000);
    expect(kaiba.lifePoints).toBe(8000);
  });

  it('Teste 2: Flip manual do Man-Eater Bug ativa efeito e retorna dados do alvo', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi baixa Man-Eater Bug no Turno 1 em DEFENSE virado para baixo
    const mebCard = {
      uid: 'yugi_meb_set_1',
      data: CLASSIC_CARDS.MAN_EATER_BUG,
      position: 'ATTACK' as const,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.hand.push(mebCard);

    // Invocação set (Face-Down) no Turno 1 por Yugi
    const summonSuccess = session.normalSummon(mebCard.uid, 0, 'DEFENSE', [], true);
    expect(summonSuccess).toBe(true);
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(true);
    expect(yugi.monsterZones[0]?.turnSet).toBe(1);

    // Kaiba possui Vorse Raider (1900 ATK) em campo
    kaiba.monsterZones[0] = {
      uid: 'kaiba_vorse_raider_target',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 2,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Simula o avanço de turno para o Turno 3 (turno de Yugi, Main Phase 1)
    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: Yugi clica para mudar a posição (Flip Manual / Invocação por Virar)
    const changeResult = session.changeMonsterPosition(0);

    // Assert
    // 1. O método retorna { success: true, flipped: true, flipEffect: { action: 'DESTROY_MONSTER', ... } }
    expect(changeResult.success).toBe(true);
    expect(changeResult.flipped).toBe(true);
    expect(changeResult.flipEffect).toBeDefined();
    expect(changeResult.flipEffect?.action).toBe('DESTROY_MONSTER');
    expect(changeResult.flipEffect?.targetCardUid).toBe('kaiba_vorse_raider_target');

    // 2. O Man-Eater Bug é revelado (isFaceDown === false) em ATTACK
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(false);
    expect(yugi.monsterZones[0]?.position).toBe('ATTACK');

    // 3. O Vorse Raider do Kaiba é removido do campo e enviado ao cemitério
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.graveyard.some((c) => c.uid === 'kaiba_vorse_raider_target')).toBe(true);
  });

  it('Teste 3: Soldado Pinguim devolve automaticamente todos os monstros se oponente tiver <= 2 monstros', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Yugi tem Penguin Soldier virado para baixo no Turno 1
    yugi.monsterZones[0] = {
      uid: 'penguin_yugi',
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

    // Kaiba tem exatamente 2 monstros no campo (Blue-Eyes e Vorse Raider)
    kaiba.monsterZones[0] = {
      uid: 'kaiba_blue_eyes',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[1] = {
      uid: 'kaiba_vorse',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: Flip manual do Penguin Soldier (sem passar alvos específicos)
    const res = session.changeMonsterPosition(0);

    // Assert: Ambos os 2 monstros devem ser devolvidos para a mão de Kaiba
    expect(res.success).toBe(true);
    expect(res.flipped).toBe(true);
    expect(res.flipEffect?.action).toBe('RETURN_TO_HAND');
    expect(res.flipEffect?.targetCardUids).toEqual(['kaiba_blue_eyes', 'kaiba_vorse']);

    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_blue_eyes')).toBe(true);
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_vorse')).toBe(true);
  });

  it('Teste 4: Soldado Pinguim devolve exatamente os alvos especificados quando oponente tiver > 2 monstros', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    yugi.monsterZones[0] = {
      uid: 'penguin_yugi',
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

    // Kaiba tem 3 monstros no campo: Blue-Eyes (3000), Vorse Raider (1900), Battle Ox (1700)
    kaiba.monsterZones[0] = {
      uid: 'kaiba_blue_eyes',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[1] = {
      uid: 'kaiba_vorse',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[2] = {
      uid: 'kaiba_ox',
      data: CLASSIC_CARDS.BATTLE_OX,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = yugi.id;
    session.matchState.phase = 'MAIN1';

    // Act: Usuário seleciona especificamente Vorse Raider e Battle Ox para devolver
    const res = session.changeMonsterPosition(0, ['kaiba_vorse', 'kaiba_ox']);

    // Assert
    expect(res.success).toBe(true);
    expect(res.flipped).toBe(true);
    expect(res.flipEffect?.targetCardUids).toEqual(['kaiba_vorse', 'kaiba_ox']);

    expect(kaiba.monsterZones[0]?.uid).toBe('kaiba_blue_eyes'); // Permaneceu no campo!
    expect(kaiba.monsterZones[1]).toBeNull(); // Devolvido!
    expect(kaiba.monsterZones[2]).toBeNull(); // Devolvido!
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_vorse')).toBe(true);
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_ox')).toBe(true);
  });

  it('Teste 5: Soldado Pinguim seleciona automaticamente os 2 monstros de maior ATK se oponente tiver > 2 monstros e nenhum alvo for fornecido (Bot)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const kaiba = session.player2;
    const yugi = session.player1;

    // Bot (Kaiba) tem Penguin Soldier
    kaiba.monsterZones[0] = {
      uid: 'penguin_kaiba',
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

    // Yugi tem 3 monstros: Dark Magician (2500), Summoned Skull (2500), Beaver Warrior (1200)
    yugi.monsterZones[0] = {
      uid: 'yugi_dark_magician',
      data: CLASSIC_CARDS.DARK_MAGICIAN,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[1] = {
      uid: 'yugi_beaver',
      data: CLASSIC_CARDS.BEAVER_WARRIOR,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    yugi.monsterZones[2] = {
      uid: 'yugi_skull',
      data: CLASSIC_CARDS.SUMMONED_SKULL,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    session.matchState.currentTurn = 4;
    session.matchState.activePlayerId = kaiba.id;
    session.matchState.phase = 'MAIN1';

    // Act: Flip pelo Bot sem selectedTargetUids
    const res = session.changeMonsterPosition(0);

    // Assert: Deve devolver os 2 maiores (Dark Magician e Summoned Skull, ambos 2500), deixando o Beaver Warrior (1200)
    expect(res.success).toBe(true);
    expect(res.flipped).toBe(true);
    expect(res.flipEffect?.targetCardUids).toContain('yugi_dark_magician');
    expect(res.flipEffect?.targetCardUids).toContain('yugi_skull');
    expect(res.flipEffect?.targetCardUids).not.toContain('yugi_beaver');

    expect(yugi.monsterZones[0]).toBeNull();
    expect(yugi.monsterZones[2]).toBeNull();
    expect(yugi.monsterZones[1]?.uid).toBe('yugi_beaver');
  });

  it('Teste A (Auto-resolução com <= 2 monstros): Oponente ataca com Blue-Eyes e retorna automaticamente para a mão', () => {
    // Arrange: Oponente (Kaiba) tem 1 monstro atacante (Blue-Eyes). O jogador (Yugi) defende com Soldado Pinguim virado para baixo.
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Oponente tem 1 monstro atacante (Blue-Eyes, 3000 ATK) em ATTACK
    kaiba.monsterZones[0] = {
      uid: 'kaiba_blue_eyes_single_atk',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Jogador (Yugi) defende com Soldado Pinguim virado para baixo em DEFENSE
    yugi.monsterZones[0] = {
      uid: 'yugi_penguin_soldier_auto',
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

    // Act: Oponente ataca
    const attackSuccess = session.declareAttack(0, 0);

    // Assert:
    // O ataque foi declarado e o efeito FLIP executado
    expect(attackSuccess).toBe(true);
    // O Blue-Eyes retorna automaticamente para a mão sem requerer interação pendente
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_blue_eyes_single_atk')).toBe(true);
    expect(kaiba.graveyard.some((c) => c.uid === 'kaiba_blue_eyes_single_atk')).toBe(false);
    // Soldado Pinguim permanece em campo
    expect(yugi.monsterZones[0]).not.toBeNull();
    expect(yugi.monsterZones[0]?.uid).toBe('yugi_penguin_soldier_auto');
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(false);
    expect(yugi.graveyard.some((c) => c.uid === 'yugi_penguin_soldier_auto')).toBe(false);
    // Sem dano aos LPs
    expect(yugi.lifePoints).toBe(8000);
    expect(kaiba.lifePoints).toBe(8000);
  });

  it('Teste B (Seleção quando > 2 monstros): Efeito do Soldado Pinguim é acionado com seleção de alvos [Blue-Eyes, Vorse Raider]', () => {
    // Arrange: Oponente (Kaiba) tem 3 monstros em campo (Blue-Eyes, Vorse Raider e Battle Ox)
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const yugi = session.player1;
    const kaiba = session.player2;

    // Kaiba possui 3 monstros no campo
    kaiba.monsterZones[0] = {
      uid: 'kaiba_blue_eyes_target_1',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[1] = {
      uid: 'kaiba_vorse_raider_target_2',
      data: CLASSIC_CARDS.VORSE_RAIDER,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    kaiba.monsterZones[2] = {
      uid: 'kaiba_battle_ox_remain',
      data: CLASSIC_CARDS.BATTLE_OX,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    // Yugi possui Soldado Pinguim baixado no Turno 1 virado para baixo
    yugi.monsterZones[0] = {
      uid: 'yugi_penguin_manual_selection',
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

    // Act: Efeito do Soldado Pinguim é acionado com seleção de alvos [Blue-Eyes, Vorse Raider]
    const changeResult = session.changeMonsterPosition(0, [
      'kaiba_blue_eyes_target_1',
      'kaiba_vorse_raider_target_2',
    ]);

    // Assert:
    expect(changeResult.success).toBe(true);
    expect(changeResult.flipped).toBe(true);
    expect(changeResult.flipEffect?.action).toBe('RETURN_TO_HAND');
    expect(changeResult.flipEffect?.targetCardUids).toEqual([
      'kaiba_blue_eyes_target_1',
      'kaiba_vorse_raider_target_2',
    ]);

    // Exatamente os 2 alvos selecionados retornam para a mão do oponente
    expect(kaiba.monsterZones[0]).toBeNull();
    expect(kaiba.monsterZones[1]).toBeNull();
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_blue_eyes_target_1')).toBe(true);
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_vorse_raider_target_2')).toBe(true);

    // O terceiro (Battle Ox) permanece em campo!
    expect(kaiba.monsterZones[2]).not.toBeNull();
    expect(kaiba.monsterZones[2]?.uid).toBe('kaiba_battle_ox_remain');
    expect(kaiba.hand.some((c) => c.uid === 'kaiba_battle_ox_remain')).toBe(false);

    // Soldado Pinguim permanece no campo em posição de ATTACK revelado
    expect(yugi.monsterZones[0]?.uid).toBe('yugi_penguin_manual_selection');
    expect(yugi.monsterZones[0]?.position).toBe('ATTACK');
    expect(yugi.monsterZones[0]?.isFaceDown).toBe(false);
  });
});
