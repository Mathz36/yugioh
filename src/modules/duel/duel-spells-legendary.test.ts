import { describe, it, expect } from 'vitest';
import { DuelMatchSession } from './duel-match.session.js';
import { createKaibaDeck, createYugiDeck, CLASSIC_CARDS } from '../catalog/index.js';
import type { CardInstance } from './duel.types.js';

describe('Sub-Wave 2A Spells Suite: LP Recovery, Direct Damage, and Spell/Trap Removal', () => {
  it('1. Teste de Ativação de Magia com GAIN_LP (Dian Keto the Cure Master): recupera 1000 LP e envia para o cemitério', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const player = session.player1;
    player.lifePoints = 7000;

    const dianKeto: CardInstance = {
      uid: 'dian_keto_cure_master_uid',
      data: {
        id: '84257639',
        name: 'Dian Keto the Cure Master',
        namePt: 'Dian Keto, a Mestra da Cura',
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
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    player.hand.push(dianKeto);

    // Act
    const activated = session.activateSpell(dianKeto.uid);

    // Assert
    expect(activated).toBe(true);
    expect(player.lifePoints).toBe(8000);
    expect(player.hand.some((c) => c.uid === dianKeto.uid)).toBe(false);
    expect(player.graveyard.some((c) => c.uid === dianKeto.uid)).toBe(true);
  });

  it('2. Teste de Ativação de Magia com INFLICT_DAMAGE (Hinotama / Ookazi): causa dano direto e declara vitória ao zerar LPs', () => {
    // Arrange 1: Dano direto padrão (8000 -> 7500) com Hinotama
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const player = session.player1;
    const opponent = session.player2;
    expect(opponent.lifePoints).toBe(8000);

    const hinotama: CardInstance = {
      uid: 'hinotama_burn_500_uid',
      data: {
        id: '46130346',
        name: 'Hinotama',
        namePt: 'Hinotama',
        type: 'Spell Card',
        level: 0,
        attack: 0,
        defense: 0,
        description: 'Inflict 500 points of damage to your opponent.',
        effectDefinition: {
          action: 'INFLICT_DAMAGE',
          value: 500,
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
    player.hand.push(hinotama);

    // Act 1
    const activated1 = session.activateSpell(hinotama.uid);

    // Assert 1: Oponente recebe 500 de dano e a carta vai para o cemitério
    expect(activated1).toBe(true);
    expect(opponent.lifePoints).toBe(7500);
    expect(player.hand.some((c) => c.uid === hinotama.uid)).toBe(false);
    expect(player.graveyard.some((c) => c.uid === hinotama.uid)).toBe(true);
    expect(session.matchState.isGameOver).toBe(false);

    // Arrange 2: Dano fatal com Ookazi quando oponente tem <= 800 LP
    opponent.lifePoints = 400;
    const ookazi: CardInstance = {
      uid: 'ookazi_burn_800_uid',
      data: {
        id: '19523799',
        name: 'Ookazi',
        namePt: 'Ookazi',
        type: 'Spell Card',
        level: 0,
        attack: 0,
        defense: 0,
        description: 'Inflict 800 points of damage to your opponent.',
        effectDefinition: {
          action: 'INFLICT_DAMAGE',
          value: 800,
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
    player.hand.push(ookazi);

    // Act 2
    const activated2 = session.activateSpell(ookazi.uid);

    // Assert 2: LPs do oponente zeram e vitória é declarada para o jogador ativo
    expect(activated2).toBe(true);
    expect(opponent.lifePoints).toBe(0);
    expect(session.matchState.isGameOver).toBe(true);
    expect(session.matchState.winnerPlayerId).toBe(player.id);
    expect(session.matchState.winReason).toContain(opponent.nickname);
    expect(player.graveyard.some((c) => c.uid === ookazi.uid)).toBe(true);
  });

  it('3. Teste de Ativação de Magia com DESTROY_SPELL_TRAP (De-Spell): destrói a carta na zona de M/A do oponente', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const player = session.player1;
    const opponent = session.player2;

    // Coloque uma carta na zona de magia/armadilha do oponente (p2.spellTrapZones[0])
    const opponentSetTrap: CardInstance = {
      uid: 'target_opponent_trap_uid',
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
    opponent.spellTrapZones[0] = opponentSetTrap;

    const deSpell: CardInstance = {
      uid: 'de_spell_remover_uid',
      data: {
        id: '19159413',
        name: 'De-Spell',
        namePt: 'Desfazer Feitiço',
        type: 'Spell Card',
        level: 0,
        attack: 0,
        defense: 0,
        description: 'Target 1 face-up Spell Card or 1 Set Spell/Trap Card on the field; destroy that target.',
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
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    player.hand.push(deSpell);

    // Act: Ativar De-Spell fornecendo selectedTargetUids: [opponentSetTrap.uid]
    const activated = session.activateSpell(deSpell.uid, undefined, [opponentSetTrap.uid]);

    // Assert:
    expect(activated).toBe(true);
    // Carta do oponente destruída e removida da zona 0
    expect(opponent.spellTrapZones[0]).toBeNull();
    // Carta do oponente enviada para o cemitério dele (com isFaceDown desmarcado)
    expect(opponent.graveyard.some((c) => c.uid === opponentSetTrap.uid)).toBe(true);
    expect(opponent.graveyard.find((c) => c.uid === opponentSetTrap.uid)?.isFaceDown).toBe(false);
    // De-Spell removido da mão e enviado para o cemitério do jogador
    expect(player.hand.some((c) => c.uid === deSpell.uid)).toBe(false);
    expect(player.graveyard.some((c) => c.uid === deSpell.uid)).toBe(true);
  });

  it('4. Teste de Ativação direta de Magias da Sub-Onda 2A de CLASSIC_CARDS: Sparks (-200), Raimei (-300), Final Flame (-600) e Dian Keto (+1000)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const player = session.player1;
    const opponent = session.player2;
    player.lifePoints = 5000;
    opponent.lifePoints = 8000;

    const sparks: CardInstance = {
      uid: 'sparks_card_uid',
      data: CLASSIC_CARDS.SPARKS,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const raimei: CardInstance = {
      uid: 'raimei_card_uid',
      data: CLASSIC_CARDS.RAIMEI,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const finalFlame: CardInstance = {
      uid: 'final_flame_card_uid',
      data: CLASSIC_CARDS.FINAL_FLAME,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const dianKeto: CardInstance = {
      uid: 'dian_keto_classic_uid',
      data: CLASSIC_CARDS.DIAN_KETO,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };

    player.hand.push(sparks, raimei, finalFlame, dianKeto);

    // Act & Assert 1: Sparks (-200)
    expect(session.activateSpell(sparks.uid)).toBe(true);
    expect(opponent.lifePoints).toBe(7800);

    // Act & Assert 2: Raimei (-300)
    expect(session.activateSpell(raimei.uid)).toBe(true);
    expect(opponent.lifePoints).toBe(7500);

    // Act & Assert 3: Final Flame (-600)
    expect(session.activateSpell(finalFlame.uid)).toBe(true);
    expect(opponent.lifePoints).toBe(6900);

    // Act & Assert 4: Dian Keto (+1000)
    expect(session.activateSpell(dianKeto.uid)).toBe(true);
    expect(player.lifePoints).toBe(6000);

    // All 4 spells resolved into graveyard
    expect(player.graveyard.some((c) => c.uid === sparks.uid)).toBe(true);
    expect(player.graveyard.some((c) => c.uid === raimei.uid)).toBe(true);
    expect(player.graveyard.some((c) => c.uid === finalFlame.uid)).toBe(true);
    expect(player.graveyard.some((c) => c.uid === dianKeto.uid)).toBe(true);
  });
});

describe('Legendary Cards Suite - Group A: Raigeki, Mirror Force, and Waboku (AAA Pattern)', () => {
  it('1. Teste de Raigeki (DESTROY_OPPONENT_MONSTERS): destrói todos os monstros do oponente e preserva os do jogador', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const player = session.player1;
    const opponent = session.player2;

    // Coloque 2 monstros no campo do jogador
    const pMonster1: CardInstance = {
      uid: 'player_mon_1_dark_magician',
      data: CLASSIC_CARDS.DARK_MAGICIAN,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const pMonster2: CardInstance = {
      uid: 'player_mon_2_celtic_guardian',
      data: CLASSIC_CARDS.CELTIC_GUARDIAN,
      position: 'DEFENSE',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    player.monsterZones[0] = pMonster1;
    player.monsterZones[1] = pMonster2;

    // Coloque 3 monstros no campo do oponente (zonas 0, 1 e 2)
    const oppMonster1: CardInstance = {
      uid: 'opp_mon_1_blue_eyes',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const oppMonster2: CardInstance = {
      uid: 'opp_mon_2_battle_ox',
      data: CLASSIC_CARDS.BATTLE_OX,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const oppMonster3: CardInstance = {
      uid: 'opp_mon_3_la_jinn',
      data: CLASSIC_CARDS.LA_JINN,
      position: 'DEFENSE',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    opponent.monsterZones[0] = oppMonster1;
    opponent.monsterZones[1] = oppMonster2;
    opponent.monsterZones[2] = oppMonster3;

    // Adicione Raigeki (effectDefinition: { action: 'DESTROY_OPPONENT_MONSTERS' }) na mão do jogador
    const raigeki: CardInstance = {
      uid: 'raigeki_legendary_uid',
      data: {
        id: '12580477',
        name: 'Raigeki',
        namePt: 'Raigeki',
        type: 'Spell Card',
        level: 0,
        attack: 0,
        defense: 0,
        description: 'Destroy all monsters your opponent controls.',
        effectDefinition: {
          action: 'DESTROY_OPPONENT_MONSTERS',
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
    player.hand.push(raigeki);

    // Act
    const activated = session.activateSpell(raigeki.uid);

    // Assert
    expect(activated).toBe(true);

    // TODOS os monstros do oponente vão para o cemitério dele
    expect(opponent.monsterZones[0]).toBeNull();
    expect(opponent.monsterZones[1]).toBeNull();
    expect(opponent.monsterZones[2]).toBeNull();
    expect(opponent.graveyard.some((c) => c.uid === oppMonster1.uid)).toBe(true);
    expect(opponent.graveyard.some((c) => c.uid === oppMonster2.uid)).toBe(true);
    expect(opponent.graveyard.some((c) => c.uid === oppMonster3.uid)).toBe(true);

    // Monstros do jogador permanecem intactos no campo
    expect(player.monsterZones[0]).not.toBeNull();
    expect(player.monsterZones[0]?.uid).toBe(pMonster1.uid);
    expect(player.monsterZones[1]).not.toBeNull();
    expect(player.monsterZones[1]?.uid).toBe(pMonster2.uid);
    expect(player.graveyard.some((c) => c.uid === pMonster1.uid)).toBe(false);
    expect(player.graveyard.some((c) => c.uid === pMonster2.uid)).toBe(false);

    // Raigeki vai para o cemitério do jogador
    expect(player.hand.some((c) => c.uid === raigeki.uid)).toBe(false);
    expect(player.graveyard.some((c) => c.uid === raigeki.uid)).toBe(true);
  });

  it('2. Teste de Mirror Force (Força Espelho - Reação ao Ataque): destrói atacantes em ATTACK, poupa DEFENSE e interrompe o ataque', () => {
    // Arrange
    const session = new DuelMatchSession('Kaiba', createKaibaDeck(), 'Yugi', createYugiDeck());
    const attacker = session.player1;
    const defender = session.player2;

    // Coloque 2 monstros do atacante em Posição de Ataque e 1 em Posição de Defesa
    const atkMon1: CardInstance = {
      uid: 'attacker_mon_1_blue_eyes',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const atkMon2: CardInstance = {
      uid: 'attacker_mon_2_battle_ox',
      data: CLASSIC_CARDS.BATTLE_OX,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    const defMon3: CardInstance = {
      uid: 'attacker_mon_3_kaiser_def',
      data: CLASSIC_CARDS.RUDE_KAISER,
      position: 'DEFENSE',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    attacker.monsterZones[0] = atkMon1;
    attacker.monsterZones[1] = atkMon2;
    attacker.monsterZones[2] = defMon3;

    // O defensor possui Mirror Force baixada virada para baixo em turno anterior
    const mirrorForce: CardInstance = {
      uid: 'mirror_force_trap_uid',
      data: {
        id: '44095762',
        name: 'Mirror Force',
        namePt: 'Força Espelho',
        type: 'Trap Card',
        level: 0,
        attack: 0,
        defense: 0,
        description: "When an opponent's monster declares an attack: Destroy all your opponent's Attack Position monsters.",
        effectDefinition: {
          action: 'DESTROY_ATTACK_POSITION_MONSTERS',
        },
      },
      position: 'ATTACK',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    defender.spellTrapZones[0] = mirrorForce;

    // Avança para o turno 3 do atacante na fase de Batalha (BATTLE)
    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = attacker.id;
    session.matchState.phase = 'BATTLE';

    // Act 1: Valide canActivateMirrorForce(defenderId)
    const mirrorCheck = session.canActivateMirrorForce(defender.id);
    expect(mirrorCheck.canActivate).toBe(true);
    expect(mirrorCheck.trapZoneIndex).toBe(0);

    // Act 2: Ao ativar activateMirrorForce(defenderId, trapZoneIndex) em resposta à declaração de ataque
    const activated = session.activateMirrorForce(defender.id, mirrorCheck.trapZoneIndex);

    // Assert
    expect(activated).toBe(true);

    // a) A Mirror Force vai para o cemitério do defensor
    expect(defender.spellTrapZones[0]).toBeNull();
    expect(defender.graveyard.some((c) => c.uid === mirrorForce.uid)).toBe(true);

    // b) Todos os monstros do oponente que estavam em 'ATTACK' são destruídos e vão para o cemitério
    expect(attacker.monsterZones[0]).toBeNull();
    expect(attacker.monsterZones[1]).toBeNull();
    expect(attacker.graveyard.some((c) => c.uid === atkMon1.uid)).toBe(true);
    expect(attacker.graveyard.some((c) => c.uid === atkMon2.uid)).toBe(true);

    // c) O monstro que estava em 'DEFENSE' permanece vivo
    expect(attacker.monsterZones[2]).not.toBeNull();
    expect(attacker.monsterZones[2]?.uid).toBe(defMon3.uid);
    expect(attacker.graveyard.some((c) => c.uid === defMon3.uid)).toBe(false);

    // d) O ataque é interrompido imediatamente sem causar dano
    expect(defender.lifePoints).toBe(8000);
    const attackAttempt = session.declareAttack(0, 0);
    expect(attackAttempt).toBe(false);
    expect(defender.lifePoints).toBe(8000);
  });

  it('3. Teste de Waboku (Prevenção Total de Dano de Batalha): monstro defensor não é destruído e dano aos LPs é 0', () => {
    // Arrange
    const session = new DuelMatchSession('Kaiba', createKaibaDeck(), 'Yugi', createYugiDeck());
    const attacker = session.player1;
    const defender = session.player2;

    // Atacante com 3000 ATK (Blue-Eyes White Dragon) em Modo de Ataque
    const attackerMonster: CardInstance = {
      uid: 'kaiba_blue_eyes_3000_atk',
      data: CLASSIC_CARDS.BLUE_EYES, // 3000 ATK
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    attacker.monsterZones[0] = attackerMonster;

    // Monstro defensor de 1000 ATK em Posição de Ataque
    const defenderMonster: CardInstance = {
      uid: 'yugi_mon_1000_atk_pos',
      data: {
        id: 'mock_defender_1000_atk',
        name: 'Kuriboh Fighter',
        type: 'Normal Monster',
        level: 3,
        attack: 1000,
        defense: 800,
        description: 'A 1000 ATK monster.',
      },
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    defender.monsterZones[0] = defenderMonster;

    // Defensor possui Waboku baixada virada para baixo em turno anterior
    const waboku: CardInstance = {
      uid: 'waboku_trap_legendary_uid',
      data: {
        id: '12607053',
        name: 'Waboku',
        namePt: 'Waboku',
        type: 'Trap Card',
        level: 0,
        attack: 0,
        defense: 0,
        description: 'You take no battle damage this turn. Your monsters cannot be destroyed by battle this turn.',
        effectDefinition: {
          action: 'PREVENT_BATTLE_DAMAGE_TURN',
        },
      },
      position: 'ATTACK',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    defender.spellTrapZones[0] = waboku;

    // Configura turno 3 de Batalha do atacante
    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = attacker.id;
    session.matchState.phase = 'BATTLE';

    // Act 1: Defensor ativa Waboku
    const wabokuCheck = session.canActivateWaboku(defender.id);
    expect(wabokuCheck.canActivate).toBe(true);
    const activated = session.activateWaboku(defender.id, wabokuCheck.trapZoneIndex);
    expect(activated).toBe(true);
    expect(session.isWabokuActiveForPlayerId).toBe(defender.id);

    // Act 2: Atacante com 3000 ATK ataca monstro de 1000 ATK em ataque
    const attackSuccess = session.declareAttack(0, 0);

    // Assert
    expect(attackSuccess).toBe(true);

    // Assegure que o monstro defensor NÃO seja destruído
    expect(defender.monsterZones[0]).not.toBeNull();
    expect(defender.monsterZones[0]?.uid).toBe(defenderMonster.uid);
    expect(defender.graveyard.some((c) => c.uid === defenderMonster.uid)).toBe(false);

    // Assegure que o jogador defensor sofra 0 de dano aos seus Pontos de Vida (8000 LP intactos)
    expect(defender.lifePoints).toBe(8000);
  });

  it('4. Teste de Mirror Force integrada via parâmetro triggerMirrorForceTrapIndex em declareAttack', () => {
    // Arrange
    const session = new DuelMatchSession('Kaiba', createKaibaDeck(), 'Yugi', createYugiDeck());
    const attacker = session.player1;
    const defender = session.player2;

    // Atacante com Blue-Eyes em ATTACK
    const blueEyes: CardInstance = {
      uid: 'kaiba_be_integrated_atk',
      data: CLASSIC_CARDS.BLUE_EYES,
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    attacker.monsterZones[0] = blueEyes;

    // Defensor com monstro em DEFENSE
    const celticGuardian: CardInstance = {
      uid: 'yugi_celtic_def',
      data: CLASSIC_CARDS.CELTIC_GUARDIAN,
      position: 'DEFENSE',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    defender.monsterZones[0] = celticGuardian;

    // Defensor possui Mirror Force setada na zona 0 em turno anterior
    const mirrorForce: CardInstance = {
      uid: 'trap_mf_integrated',
      data: CLASSIC_CARDS.MIRROR_FORCE,
      position: 'ATTACK',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    defender.spellTrapZones[0] = mirrorForce;

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = attacker.id;
    session.matchState.phase = 'BATTLE';

    // Act: Kaiba declara ataque passando o trap index 0 do defensor para ativar Mirror Force
    const attackRes = session.declareAttack(0, 0, undefined, 0);

    // Assert
    expect(attackRes).toBe(true);
    // Mirror Force vai para o cemitério
    expect(defender.spellTrapZones[0]).toBeNull();
    expect(defender.graveyard.some((c) => c.uid === 'trap_mf_integrated')).toBe(true);

    // Atacante (Blue-Eyes) foi destruído pela Mirror Force
    expect(attacker.monsterZones[0]).toBeNull();
    expect(attacker.graveyard.some((c) => c.uid === 'kaiba_be_integrated_atk')).toBe(true);

    // Defensor (Celtic Guardian) permaneceu intacto no campo
    expect(defender.monsterZones[0]?.uid).toBe('yugi_celtic_def');
    expect(defender.graveyard.some((c) => c.uid === 'yugi_celtic_def')).toBe(false);
    expect(defender.lifePoints).toBe(8000);
  });

  it('5. Teste de Waboku: o escudo expira ao fim do turno (endTurn)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    session.isWabokuActiveForPlayerId = session.player1.id;

    expect(session.isWabokuActiveForPlayerId).toBe(session.player1.id);

    // Act
    session.endTurn();

    // Assert: a imunidade deve ser limpa
    expect(session.isWabokuActiveForPlayerId).toBeNull();
  });

  it('6. Teste de Reinforcements (+500 ATK) e Castle Walls (+500 DEF)', () => {
    // Arrange
    const session = new DuelMatchSession('Yugi', createYugiDeck(), 'Kaiba', createKaibaDeck());
    const p1 = session.player1;

    // Monstro de teste no campo (Celtic Guardian: 1400 ATK / 1200 DEF)
    const monster: CardInstance = {
      uid: 'target_celtic_guardian',
      data: { ...CLASSIC_CARDS.CELTIC_GUARDIAN },
      position: 'ATTACK',
      isFaceDown: false,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    p1.monsterZones[0] = monster;

    // Reinforcements setado
    const reinforcements: CardInstance = {
      uid: 'trap_reinf_uid',
      data: CLASSIC_CARDS.REINFORCEMENTS,
      position: 'ATTACK',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    p1.spellTrapZones[0] = reinforcements;

    // Castle Walls setado
    const castleWalls: CardInstance = {
      uid: 'trap_cw_uid',
      data: CLASSIC_CARDS.CASTLE_WALLS,
      position: 'ATTACK',
      isFaceDown: true,
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 1,
      turnSet: 1,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
    };
    p1.spellTrapZones[1] = castleWalls;

    session.matchState.currentTurn = 3;
    session.matchState.activePlayerId = p1.id;

    // Act 1: Ativar Reinforcements (+500 ATK temporário, sem mutar card.data base)
    const reinfSuccess = session.activateTrap(reinforcements.uid, monster.uid);
    expect(reinfSuccess).toBe(true);
    expect(monster.data.attack).toBe(1400);
    expect(session.getEffectiveAttack(monster, p1, session.player2)).toBe(1900);
    expect(p1.spellTrapZones[0]).toBeNull();
    expect(p1.graveyard.some((c) => c.uid === reinforcements.uid)).toBe(true);

    // Act 2: Ativar Castle Walls (+500 DEF temporário, sem mutar card.data base)
    const cwSuccess = session.activateTrap(castleWalls.uid, monster.uid);
    expect(cwSuccess).toBe(true);
    expect(monster.data.defense).toBe(1200);
    expect(session.getEffectiveDefense(monster)).toBe(1700);
    expect(p1.spellTrapZones[1]).toBeNull();
    expect(p1.graveyard.some((c) => c.uid === castleWalls.uid)).toBe(true);

    // Act 3: Ao encerrar o turno, ambos os bônus expiram
    session.endTurn();
    expect(session.getEffectiveAttack(monster, p1, session.player2)).toBe(1400);
    expect(session.getEffectiveDefense(monster)).toBe(1200);
  });
});
