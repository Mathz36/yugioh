import { getRandomInt, shuffleWithEntropy } from '../../shared/utils/crypto-random.js';
import type {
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

    this.matchState = {
      matchId: `match_${Date.now()}`,
      currentTurn: 1,
      activePlayerId: this.player1.id,
      phase: 'MAIN1',
      isGameOver: false,
      winnerPlayerId: null,
      winReason: null,
      log: ['O Duelo começou! Ambos os jogadores iniciam com 8000 Pontos de Vida (LP).'],
    };

    this.drawInitialHands();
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
    }
    return true;
  }

  public nextPhase(): DuelPhase {
    if (this.matchState.isGameOver) return this.matchState.phase;

    switch (this.matchState.phase) {
      case 'DRAW':
      case 'STANDBY':
        this.matchState.phase = 'MAIN1';
        this.log(
          `--- Turno ${this.matchState.currentTurn}: Fase Principal 1 de ${this.getActivePlayer().nickname} ---`
        );
        break;
      case 'MAIN1':
        this.matchState.phase = 'BATTLE';
        this.log(`⚔️ ${this.getActivePlayer().nickname} entrou na Fase de Batalha!`);
        break;
      case 'BATTLE':
        this.matchState.phase = 'MAIN2';
        this.log(`🛡️ ${this.getActivePlayer().nickname} entrou na Fase Principal 2.`);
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
    return calculateEffectiveDefense(cardInstance);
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

  public surrender(surrenderingPlayerId: string): void {
    const winnerId =
      surrenderingPlayerId === this.player1.id ? this.player2.id : this.player1.id;
    const loserName =
      surrenderingPlayerId === this.player1.id
        ? this.player1.nickname
        : this.player2.nickname;
    this.declareGameOver(winnerId, `${loserName} rendeu-se da partida.`);
  }

  public endTurn(): void {
    if (this.matchState.isGameOver) return;
    this.pendingDamageShieldForPlayerId = null;
    this.isWabokuActiveForPlayerId = null;

    const player = this.getActivePlayer();
    player.hasNormalSummonedThisTurn = false;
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

    this.drawCard(newActivePlayer);
    this.matchState.phase = 'MAIN1';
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
    };
  }

  private declareGameOver(winnerId: string, reason: string): void {
    this.matchState.isGameOver = true;
    this.matchState.winnerPlayerId = winnerId;
    this.matchState.winReason = reason;
    const winnerName =
      winnerId === this.player1.id ? this.player1.nickname : this.player2.nickname;
    this.log(`🏆 VITÓRIA NO DUELO! ${winnerName} venceu! Motivo: ${reason}`);
  }

  private log(message: string): void {
    this.matchState.log.push(message);
  }
}
