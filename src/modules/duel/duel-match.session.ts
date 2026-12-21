import { getRandomInt, shuffleWithEntropy } from '../../shared/utils/crypto-random.js';
import {
  getFMEquipBonus,
  isFMEquipCompatible,
  resolveFMCard,
} from '../free-duel/fm-database.js';
import { consumeReadyFMReactiveTrap } from '../free-duel/fm-traps.js';
import { resolveFusionChain } from '../free-duel/fusion.js';
import type {
  BattleCardSnapshot,
  BattleLogEventInput,
  BattlePosition,
  CardData,
  CardInstance,
  DuelPhase,
  DuelSessionContext,
  MatchTurnState,
  PlayerDuelState,
  PositionChangeResult,
} from './duel.types.js';
import {
  calculateEffectiveAttack,
  calculateEffectiveDefense,
  findLowestAtkOpponentMonsters,
} from './services/stats.service.js';
import { executeNormalSummon } from './services/summon.service.js';
import {
  executeActivateSpell,
  executeSetSpellTrap,
} from './services/spell.service.js';
import {
  checkCanActivateBoostTrap,
  checkCanActivateMirrorForce,
  checkCanActivateTrapHole,
  checkCanActivateWaboku,
  executeActivateMirrorForce,
  executeActivateTrap,
  executeActivateTrapHole,
  executeActivateWaboku,
} from './services/trap.service.js';
import { executeChangeMonsterPosition } from './services/position.service.js';
import {
  checkCanActivateKuriboh,
  executeActivateKuriboh,
  executeActivateTimeWizard,
} from './services/monster-effect.service.js';
import { executeDeclareAttack } from './services/combat.service.js';

/**
 * Match session state machine orchestrating turn lifecycle and delegating
 * domain actions to cohesive Vertical Slice sub-services.
 */
export class DuelMatchSession {
  public matchState: MatchTurnState;
  public player1: PlayerDuelState;
  public player2: PlayerDuelState;
  private instanceCounter = 0;
  private pendingDamageShieldForPlayerId: string | null = null;
  public isWabokuActiveForPlayerId: string | null = null;

  constructor(
    p1Name: string,
    p1DeckData: CardData[],
    p2Name: string,
    p2DeckData: CardData[]
  ) {
    this.player1 = this.initializePlayer('player_1', p1Name, p1DeckData);
    this.player2 = this.initializePlayer('player_2', p2Name, p2DeckData);

    const startedAtIso = new Date().toISOString();
    this.matchState = {
      matchId: `match_${Date.now()}_${this.getRandomInt(100000)}`,
      currentTurn: 1,
      activePlayerId: this.player1.id,
      phase: 'MAIN1',
      isGameOver: false,
      winnerPlayerId: null,
      winReason: null,
      log: ['O Duelo começou! Ambos os jogadores iniciam com 8000 Pontos de Vida (LP).'],
      events: [],
      startedAtIso,
    };

    this.drawInitialHands();
    this.recordEvent({
      actorSide: 'SYSTEM',
      actorName: 'SYSTEM',
      actionType: 'MATCH_START',
      details: {
        playerNickname: this.player1.nickname,
        botNickname: this.player2.nickname,
        playerStartingHand: this.player1.hand.map((c) => this.snapshotCard(c)),
        botStartingHand: this.player2.hand.map((c) => this.snapshotCard(c)),
        playerDeckSize: this.player1.deck.length + this.player1.hand.length,
        botDeckSize: this.player2.deck.length + this.player2.hand.length,
      },
      message: `O Duelo começou: ${this.player1.nickname} vs ${this.player2.nickname} (8000 LP cada).`,
    });
    this.log(`--- Turno 1: Fase Principal 1 de ${this.player1.nickname} ---`);
  }

  private initializePlayer(
    id: string,
    nickname: string,
    deckData: CardData[]
  ): PlayerDuelState {
    const deck: CardInstance[] = this.shuffle(
      deckData.map((data) => ({
        uid: `${id}_card_${++this.instanceCounter}`,
        data: {
          ...data,
          effectDefinition: data.effectDefinition ? { ...data.effectDefinition } : undefined,
        },
        position: 'ATTACK',
        hasAttacked: false,
        hasChangedPositionThisTurn: false,
        turnSummoned: 0,
        monstersDestroyedCount: 0,
        hasAttackedDirectly: false,
        hasUsedEffectThisTurn: false,
        isFaceDown: false,
        turnSet: 0,
        tempAtkBoost: 0,
        tempDefBoost: 0,
        equippedCards: [],
      }))
    );

    return {
      id,
      nickname,
      lifePoints: 8000,
      deck,
      hand: [],
      monsterZones: [null, null, null, null, null],
      spellTrapZones: [null, null, null, null, null],
      graveyard: [],
      hasNormalSummonedThisTurn: false,
      reverseTrapActive: false,
      fusionCount: 0,
    };
  }

  private getRandomInt(maxExclusive: number): number {
    return getRandomInt(maxExclusive);
  }

  private shuffle<T>(array: T[]): T[] {
    return shuffleWithEntropy(array, 3);
  }

  private drawInitialHands(): void {
    for (let i = 0; i < 5; i++) {
      this.drawCard(this.player1, false);
      this.drawCard(this.player2, false);
    }
  }

  public getActivePlayer(): PlayerDuelState {
    return this.matchState.activePlayerId === this.player1.id
      ? this.player1
      : this.player2;
  }

  public getOpponentPlayer(): PlayerDuelState {
    return this.matchState.activePlayerId === this.player1.id
      ? this.player2
      : this.player1;
  }

  public drawCard(player: PlayerDuelState, logDraw = true): boolean {
    if (player.deck.length === 0) {
      this.declareGameOver(
        player.id === this.player1.id ? this.player2.id : this.player1.id,
        `${player.nickname} ficou sem cartas no Deck (Deck Out)!`
      );
      return false;
    }
    const card = player.deck.pop()!;
    player.hand.push(card);
    if (logDraw) {
      this.log(`${player.nickname} comprou uma carta.`);
      const cardName = card.data.namePt || card.data.name;
      this.recordEvent({
        actorSide: player.id === this.player1.id ? 'PLAYER' : 'BOT',
        actorName: player.nickname,
        actionType: 'DRAW_CARD',
        cardId: card.data.id,
        cardName,
        details: {
          card: this.snapshotCard(card),
          deckRemaining: player.deck.length,
          handSize: player.hand.length,
        },
        message: `${player.nickname} comprou ${cardName} (${player.deck.length} cartas restantes no deck).`,
      });
    }
    return true;
  }

  public nextPhase(): DuelPhase {
    if (this.matchState.isGameOver) return this.matchState.phase;
    const previousPhase = this.matchState.phase;
    const activePlayer = this.getActivePlayer();
    const actorSide = activePlayer.id === this.player1.id ? 'PLAYER' : 'BOT';

    switch (this.matchState.phase) {
      case 'DRAW':
      case 'STANDBY':
        this.matchState.phase = 'MAIN1';
        this.log(
          `--- Turno ${this.matchState.currentTurn}: Fase Principal 1 de ${activePlayer.nickname} ---`
        );
        this.recordEvent({
          actorSide,
          actorName: activePlayer.nickname,
          actionType: 'PHASE_CHANGE',
          details: { fromPhase: previousPhase, toPhase: 'MAIN1' },
          message: `${activePlayer.nickname} entrou na Fase Principal 1.`,
        });
        break;
      case 'MAIN1':
        if (this.matchState.currentTurn === 1) {
          this.log(
            `⏳ Não há Fase de Batalha no 1º turno do duelo! Encerrando turno de ${activePlayer.nickname}.`
          );
          this.endTurn();
          return this.matchState.phase;
        }
        this.matchState.phase = 'BATTLE';
        this.log(`⚔️ ${activePlayer.nickname} entrou na Fase de Batalha!`);
        this.recordEvent({
          actorSide,
          actorName: activePlayer.nickname,
          actionType: 'PHASE_CHANGE',
          details: { fromPhase: previousPhase, toPhase: 'BATTLE' },
          message: `${activePlayer.nickname} entrou na Fase de Batalha.`,
        });
        break;
      case 'BATTLE':
        this.matchState.phase = 'MAIN2';
        this.log(`🛡️ ${activePlayer.nickname} entrou na Fase Principal 2.`);
        this.recordEvent({
          actorSide,
          actorName: activePlayer.nickname,
          actionType: 'PHASE_CHANGE',
          details: { fromPhase: previousPhase, toPhase: 'MAIN2' },
          message: `${activePlayer.nickname} entrou na Fase Principal 2.`,
        });
        break;
      case 'MAIN2':
      case 'END':
        this.endTurn();
        break;
    }
    return this.matchState.phase;
  }

  public normalSummon(
    cardUid: string,
    targetZoneIndex: number,
    position: BattlePosition = 'ATTACK',
    tributeZoneIndices: number[] = [],
    isFaceDown: boolean = false
  ): boolean {
    return executeNormalSummon(
      this.createContext(),
      cardUid,
      targetZoneIndex,
      position,
      tributeZoneIndices,
      isFaceDown
    );
  }

  public activateSpell(
    cardUid: string,
    zoneIndex?: number,
    selectedTargetUids?: string[]
  ): boolean {
    return executeActivateSpell(this.createContext(), cardUid, zoneIndex, selectedTargetUids);
  }

  public setSpellTrap(cardUid: string, zoneIndex: number): boolean {
    return executeSetSpellTrap(this.createContext(), cardUid, zoneIndex);
  }

  public getLowestAtkOpponentMonsters(
    casterPlayerId: string
  ): { card: CardInstance; zoneIndex: number; effectiveAtk: number }[] {
    return findLowestAtkOpponentMonsters(this.createContext(), casterPlayerId);
  }

  public canActivateTrapHole(
    targetMonster: CardInstance,
    defenderPlayerId: string
  ): { canActivate: boolean; trapZoneIndex: number } {
    return checkCanActivateTrapHole(this.createContext(), targetMonster, defenderPlayerId);
  }

  public activateTrapHole(
    defenderPlayerId: string,
    trapZoneIndex: number,
    summonedMonsterZoneIndex: number
  ): boolean {
    return executeActivateTrapHole(
      this.createContext(),
      defenderPlayerId,
      trapZoneIndex,
      summonedMonsterZoneIndex
    );
  }

  public canActivateMirrorForce(
    defenderPlayerId: string
  ): { canActivate: boolean; trapZoneIndex: number } {
    return checkCanActivateMirrorForce(this.createContext(), defenderPlayerId);
  }

  public activateMirrorForce(defenderPlayerId: string, trapZoneIndex: number): boolean {
    return executeActivateMirrorForce(this.createContext(), defenderPlayerId, trapZoneIndex);
  }

  public canActivateWaboku(
    playerId: string
  ): { canActivate: boolean; trapZoneIndex: number } {
    return checkCanActivateWaboku(this.createContext(), playerId);
  }

  public activateWaboku(playerId: string, trapZoneIndex: number): boolean {
    return executeActivateWaboku(this.createContext(), playerId, trapZoneIndex);
  }

  public canActivateBoostTrap(
    playerId: string,
    boostAction: 'BOOST_ATK_TRAP' | 'BOOST_DEF_TRAP'
  ): { canActivate: boolean; trapZoneIndex: number; card?: CardInstance } {
    return checkCanActivateBoostTrap(this.createContext(), playerId, boostAction);
  }

  public activateTrap(trapCardUid: string, targetMonsterUid?: string): boolean {
    return executeActivateTrap(this.createContext(), trapCardUid, targetMonsterUid);
  }

  public changeMonsterPosition(
    zoneIndex: number,
    selectedTargetUids?: string[]
  ): PositionChangeResult {
    return executeChangeMonsterPosition(this.createContext(), zoneIndex, selectedTargetUids);
  }

  public getEffectiveAttack(
    cardInstance: CardInstance,
    owner: PlayerDuelState,
    opponent: PlayerDuelState
  ): number {
    return calculateEffectiveAttack(cardInstance, owner, opponent);
  }

  public getEffectiveDefense(cardInstance: CardInstance): number {
    const owner = this.player1.monsterZones.some((m) => m?.uid === cardInstance.uid)
      ? this.player1
      : this.player2.monsterZones.some((m) => m?.uid === cardInstance.uid)
        ? this.player2
        : undefined;
    return calculateEffectiveDefense(cardInstance, owner);
  }

  public canActivateKuriboh(playerId: string): boolean {
    return checkCanActivateKuriboh(this.createContext(), playerId);
  }

  public activateKuriboh(playerId: string): boolean {
    return executeActivateKuriboh(this.createContext(), playerId);
  }

  public activateTimeWizard(zoneIndex: number): {
    success: boolean;
    outcome: 'HEADS' | 'TAILS';
    destroyedUids: string[];
    burnDamage: number;
  } {
    return executeActivateTimeWizard(this.createContext(), zoneIndex);
  }

  public declareAttack(
    attackerZoneIndex: number,
    targetZoneIndex: number | null,
    selectedDefenderTargetUids?: string[],
    triggerMirrorForceTrapIndex?: number
  ): boolean {
    return executeDeclareAttack(
      this.createContext(),
      attackerZoneIndex,
      targetZoneIndex,
      selectedDefenderTargetUids,
      triggerMirrorForceTrapIndex
    );
  }

  /**
   * Attempts a Forbidden Memories-style fusion of 2+ cards from the active player's hand.
   * No prior hint is exposed; respects the user's turn-summoned no-attack rule.
   */
  public fuseCards(
    handIndices: number[],
    targetZoneIndex?: number
  ): { success: boolean; resultCard?: CardInstance; message: string } {
    if (this.matchState.isGameOver) {
      return { success: false, message: 'O duelo já terminou.' };
    }
    if (this.matchState.phase !== 'MAIN1' && this.matchState.phase !== 'MAIN2') {
      return { success: false, message: 'Fusões só podem ser realizadas na Fase Principal.' };
    }

    const player = this.getActivePlayer();
    const uniqueIndices = [...new Set(handIndices)];
    if (
      uniqueIndices.length < 2 ||
      uniqueIndices.some((i) => i < 0 || i >= player.hand.length)
    ) {
      return { success: false, message: 'Selecione ao menos 2 cartas válidas da mão para fundir.' };
    }

    const zoneIdx =
      typeof targetZoneIndex === 'number' &&
      targetZoneIndex >= 0 &&
      targetZoneIndex < 5 &&
      player.monsterZones[targetZoneIndex] === null
        ? targetZoneIndex
        : player.monsterZones.findIndex((z) => z === null);

    if (zoneIdx === -1) {
      return { success: false, message: 'Não há zona de monstro livre para invocar a fusão.' };
    }

    const orderedCards = handIndices.map((i) => player.hand[i]);
    const materialSnapshots = orderedCards.map((c) => this.snapshotCard(c));
    const outcome = resolveFusionChain(orderedCards.map((c) => c.data));
    const actorSide = player.id === this.player1.id ? 'PLAYER' : 'BOT';

    if (!outcome.succeeded || !outcome.resultCard) {
      // Failed fusion in FM style: earlier materials go to graveyard, last card remains in hand
      const keptCard = orderedCards[orderedCards.length - 1];
      const discardedSnapshots = orderedCards.slice(0, -1).map((c) => this.snapshotCard(c));
      const toDiscard = new Set(handIndices.slice(0, -1));
      const sortedDiscard = [...toDiscard].sort((a, b) => b - a);
      for (const idx of sortedDiscard) {
        const [discarded] = player.hand.splice(idx, 1);
        if (discarded) player.graveyard.push(discarded);
      }
      const msg = '💥 A tentativa de fusão falhou! Os materiais anteriores foram para o Cemitério.';
      this.log(msg);
      this.recordEvent({
        actorSide,
        actorName: player.nickname,
        actionType: 'FUSION_FAIL',
        cardId: keptCard?.data.id,
        cardName: keptCard ? keptCard.data.namePt || keptCard.data.name : undefined,
        details: {
          attemptedMaterials: materialSnapshots,
          discardedMaterials: discardedSnapshots,
          keptCard: keptCard ? this.snapshotCard(keptCard) : null,
        },
        message: `${player.nickname} tentou fundir [${materialSnapshots.map((m) => m.name).join(' + ')}], mas a fusão falhou; descartados ao Cemitério: [${discardedSnapshots.map((d) => d.name).join(', ')}].`,
      });
      return { success: false, message: msg };
    }

    // Remove all consumed material cards from hand (descending order)
    const sortedRemove = [...uniqueIndices].sort((a, b) => b - a);
    for (const idx of sortedRemove) {
      const [material] = player.hand.splice(idx, 1);
      if (material) player.graveyard.push(material);
    }

    const resultInstance: CardInstance = {
      uid: `${player.id}_card_${++this.instanceCounter}`,
      data: outcome.resultCard,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: this.matchState.currentTurn,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
      hasUsedEffectThisTurn: false,
      isFaceDown: false,
      turnSet: 0,
      tempAtkBoost: 0,
      tempDefBoost: 0,
      equippedCards: [],
    };

    player.monsterZones[zoneIdx] = resultInstance;
    player.fusionCount = (player.fusionCount ?? 0) + 1;

    const resultName = resultInstance.data.namePt || resultInstance.data.name;
    const msg = `⚡ FUSÃO! ${player.nickname} fundiu ${orderedCards.length} cartas e invocou ${resultName} (${resultInstance.data.attack}/${resultInstance.data.defense})!`;
    this.log(msg);
    this.recordEvent({
      actorSide,
      actorName: player.nickname,
      actionType: 'FUSION_SUCCESS',
      cardId: resultInstance.data.id,
      cardName: resultName,
      details: {
        zoneIndex: zoneIdx,
        fusionCount: player.fusionCount,
        fusionMaterials: materialSnapshots,
        fusionResult: this.snapshotCard(resultInstance, zoneIdx),
      },
      message: `${player.nickname} realizou fusão de [${materialSnapshots.map((m) => m.name).join(' + ')}] -> ${resultName} (${resultInstance.data.attack}/${resultInstance.data.defense}) na zona ${zoneIdx + 1}.`,
    });
    return { success: true, resultCard: resultInstance, message: msg };
  }

  /**
   * Equips an Equip Spell directly onto a monster on the field without occupying a Spell/Trap zone.
   */
  public equipMonster(
    handIndex: number,
    targetMonsterUid: string
  ): { success: boolean; message: string } {
    if (this.matchState.isGameOver) {
      return { success: false, message: 'O duelo já terminou.' };
    }
    if (this.matchState.phase !== 'MAIN1' && this.matchState.phase !== 'MAIN2') {
      return { success: false, message: 'Equipamentos só podem ser usados na Fase Principal.' };
    }

    const player = this.getActivePlayer();
    const opponent = this.getOpponentPlayer();
    if (handIndex < 0 || handIndex >= player.hand.length) {
      return { success: false, message: 'Carta de equipamento inválida.' };
    }

    const equipCard = player.hand[handIndex];
    const targetMonster = player.monsterZones.find((m) => m?.uid === targetMonsterUid && !m.isFaceDown);
    if (!targetMonster) {
      return { success: false, message: 'Escolha um monstro seu com a face para cima para equipar.' };
    }

    const equipFm = resolveFMCard(equipCard.data);
    const monsterFm = resolveFMCard(targetMonster.data);
    if (equipFm && monsterFm && !isFMEquipCompatible(equipFm.id, monsterFm.id)) {
      return {
        success: false,
        message: `${equipCard.data.namePt || equipCard.data.name} não é compatível com ${targetMonster.data.namePt || targetMonster.data.name}.`,
      };
    }

    const bonus = Number(
      equipCard.data.effectDefinition?.value ?? getFMEquipBonus(equipCard.data.name)
    );

    player.hand.splice(handIndex, 1);
    targetMonster.equippedCards = targetMonster.equippedCards ?? [];
    targetMonster.equippedCards.push({
      uid: equipCard.uid,
      id: equipCard.data.id,
      name: equipCard.data.name,
      namePt: equipCard.data.namePt,
      atkBonus: bonus,
      defBonus: bonus,
    });

    const reverseTrap = consumeReadyFMReactiveTrap(
      this.createContext(),
      opponent,
      'FM_REVERSE_EQUIP_TRAP'
    );
    if (reverseTrap) {
      player.reverseTrapActive = true;
      const reverseName = reverseTrap.data.namePt || reverseTrap.data.name;
      this.log(
        `🔄 ${reverseName} disparou! Os bônus de equipamento de ${player.nickname} foram invertidos neste turno!`
      );
      this.recordEvent({
        actorSide: opponent.id === this.player1.id ? 'PLAYER' : 'BOT',
        actorName: opponent.nickname,
        actionType: 'ACTIVATE_TRAP',
        cardId: reverseTrap.data.id,
        cardName: reverseName,
        targetCardId: targetMonster.data.id,
        targetCardName: targetMonster.data.namePt || targetMonster.data.name,
        details: {
          effectAction: 'FM_REVERSE_EQUIP_TRAP',
          reversedPlayer: player.nickname,
        },
        message: `${opponent.nickname} disparou ${reverseName}, invertendo bônus de equipamento de ${player.nickname}.`,
      });
    }

    const equipName = equipCard.data.namePt || equipCard.data.name;
    const targetName = targetMonster.data.namePt || targetMonster.data.name;
    const msg = `🛡️ ${equipName} equipado em ${targetName} (+${bonus} ATK/DEF)!`;
    this.log(msg);
    this.recordEvent({
      actorSide: player.id === this.player1.id ? 'PLAYER' : 'BOT',
      actorName: player.nickname,
      actionType: 'EQUIP_MONSTER',
      cardId: equipCard.data.id,
      cardName: equipName,
      targetCardId: targetMonster.data.id,
      targetCardName: targetName,
      details: {
        atkBonus: bonus,
        defBonus: bonus,
        reverseTrapActive: Boolean(player.reverseTrapActive),
        effectiveAtkAfter: this.getEffectiveAttack(targetMonster, player, opponent),
        effectiveDefAfter: this.getEffectiveDefense(targetMonster),
      },
      message: `${player.nickname} equipou ${equipName} em ${targetName} (${player.reverseTrapActive ? `-${bonus}` : `+${bonus}`} ATK/DEF).`,
    });
    return { success: true, message: msg };
  }

  public surrender(surrenderingPlayerId: string): void {
    const winnerId =
      surrenderingPlayerId === this.player1.id ? this.player2.id : this.player1.id;
    const loser =
      surrenderingPlayerId === this.player1.id ? this.player1 : this.player2;
    this.recordEvent({
      actorSide: loser.id === this.player1.id ? 'PLAYER' : 'BOT',
      actorName: loser.nickname,
      actionType: 'SURRENDER',
      details: { surrenderingPlayerId },
      message: `${loser.nickname} rendeu-se da partida.`,
    });
    this.declareGameOver(winnerId, `${loser.nickname} rendeu-se da partida.`);
  }

  public endTurn(): void {
    if (this.matchState.isGameOver) return;
    this.pendingDamageShieldForPlayerId = null;
    this.isWabokuActiveForPlayerId = null;

    const player = this.getActivePlayer();
    player.hasNormalSummonedThisTurn = false;
    player.reverseTrapActive = false;
    player.monsterZones.forEach((m) => {
      if (m) {
        m.hasAttacked = false;
        m.hasChangedPositionThisTurn = false;
        m.hasUsedEffectThisTurn = false;
      }
    });
    for (const p of [this.player1, this.player2]) {
      p.monsterZones.forEach((m) => {
        if (m) {
          m.tempAtkBoost = 0;
          m.tempDefBoost = 0;
        }
      });
    }

    const previousPlayer = this.getActivePlayer();
    this.recordEvent({
      actorSide: previousPlayer.id === this.player1.id ? 'PLAYER' : 'BOT',
      actorName: previousPlayer.nickname,
      actionType: 'TURN_END',
      details: { turnEnded: this.matchState.currentTurn },
      message: `${previousPlayer.nickname} encerrou o turno ${this.matchState.currentTurn}.`,
    });

    this.matchState.activePlayerId =
      this.matchState.activePlayerId === this.player1.id
        ? this.player2.id
        : this.player1.id;

    this.matchState.currentTurn++;

    const newActivePlayer = this.getActivePlayer();
    this.log(`⏳ ${previousPlayer.nickname} passou o turno para ${newActivePlayer.nickname}.`);
    this.log(
      `\n=================== Turno ${this.matchState.currentTurn}: Turno de ${newActivePlayer.nickname} ===================`
    );

    this.matchState.phase = 'MAIN1';
    this.recordEvent({
      actorSide: newActivePlayer.id === this.player1.id ? 'PLAYER' : 'BOT',
      actorName: newActivePlayer.nickname,
      actionType: 'TURN_START',
      details: { turnNumber: this.matchState.currentTurn },
      message: `Início do Turno ${this.matchState.currentTurn}: vez de ${newActivePlayer.nickname}.`,
    });

    this.drawCard(newActivePlayer);
  }

  private createContext(): DuelSessionContext {
    const session = this;
    return {
      matchState: this.matchState,
      player1: this.player1,
      player2: this.player2,
      get isWabokuActiveForPlayerId() {
        return session.isWabokuActiveForPlayerId;
      },
      set isWabokuActiveForPlayerId(value: string | null) {
        session.isWabokuActiveForPlayerId = value;
      },
      getPendingDamageShield: () => this.pendingDamageShieldForPlayerId,
      setPendingDamageShield: (playerId) => {
        this.pendingDamageShieldForPlayerId = playerId;
      },
      getActivePlayer: () => this.getActivePlayer(),
      getOpponentPlayer: () => this.getOpponentPlayer(),
      getEffectiveAttack: (c, own, opp) => this.getEffectiveAttack(c, own, opp),
      getEffectiveDefense: (c) => this.getEffectiveDefense(c),
      getRandomIntValue: (max) => this.getRandomInt(max),
      declareGameOver: (winnerId, reason) => this.declareGameOver(winnerId, reason),
      log: (msg) => this.log(msg),
      recordEvent: (ev) => this.recordEvent(ev),
    };
  }

  private snapshotCard(card: CardInstance, zoneIndex?: number): BattleCardSnapshot {
    return {
      id: card.data.id,
      name: card.data.namePt || card.data.name,
      type: card.data.type,
      level: card.data.level,
      attack: card.data.attack,
      defense: card.data.defense,
      zoneIndex,
      position: card.position,
      isFaceDown: Boolean(card.isFaceDown),
    };
  }

  private recordEvent(input: BattleLogEventInput): void {
    this.matchState.events.push({
      sequenceNo: this.matchState.events.length + 1,
      turn: this.matchState.currentTurn,
      phase: this.matchState.isGameOver ? 'GAME_OVER' : this.matchState.phase,
      actorSide: input.actorSide,
      actorName: input.actorName,
      actionType: input.actionType,
      cardId: input.cardId,
      cardName: input.cardName,
      targetCardId: input.targetCardId,
      targetCardName: input.targetCardName,
      details: input.details,
      playerLpAfter: this.player1.lifePoints,
      botLpAfter: this.player2.lifePoints,
      message: input.message,
      timestampIso: new Date().toISOString(),
    });
  }

  private declareGameOver(winnerId: string, reason: string): void {
    this.matchState.isGameOver = true;
    this.matchState.winnerPlayerId = winnerId;
    this.matchState.winReason = reason;
    const winnerSide = winnerId === this.player1.id ? 'PLAYER' : 'BOT';
    const winnerName =
      winnerId === this.player1.id ? this.player1.nickname : this.player2.nickname;
    this.log(`🏆 VITÓRIA NO DUELO! ${winnerName} venceu! Motivo: ${reason}`);
    this.recordEvent({
      actorSide: winnerSide,
      actorName: winnerName,
      actionType: 'GAME_OVER',
      details: {
        winnerSide,
        winnerName,
        winReason: reason,
        playerFinalLp: this.player1.lifePoints,
        botFinalLp: this.player2.lifePoints,
        playerRemainingDeck: this.player1.deck.length,
        botRemainingDeck: this.player2.deck.length,
      },
      message: `Fim de duelo: ${winnerName} venceu (${reason}).`,
    });
  }

  private log(message: string): void {
    this.matchState.log.push(message);
  }
}
