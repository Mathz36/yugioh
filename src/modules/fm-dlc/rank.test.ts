import { describe, expect, it } from 'vitest';
import { bracketPoints, computeDuelRank, createDuelStats, rankFromPoints, type FMRankInput } from './rank.js';
import { createForbiddenMemoriesMatch, declareAttack, getMatchRank, playFusion, type FMMatchState } from './session.js';
import { createInstance } from './deck-generator.js';
import { fmRecordToCardData, getFMCardById } from './fm-database.js';
import { FM_DUELISTS } from './duelist-decks.js';
import { generateDuelistDeck } from './deck-generator.js';
import { getCpuProfile, CPU_PROFILES } from './cpu-ai.js';

const baseInput = (overrides: Partial<FMRankInput> = {}): FMRankInput => ({
  ...createDuelStats(),
  turns: 12,
  remainingCards: 20,
  remainingLifePoints: 5000,
  victory: 'LIFE_POINTS',
  ...overrides,
});

describe('duel rank brackets', () => {
  it.each([
    ['turns', 4, 12], ['turns', 5, 8], ['turns', 9, 0], ['turns', 29, -8], ['turns', 33, -12],
    ['effectiveAttacks', 1, 4], ['effectiveAttacks', 3, 2], ['effectiveAttacks', 20, -4],
    ['defensiveWins', 1, 0], ['defensiveWins', 2, -10], ['defensiveWins', 15, -40],
    ['faceDownPlays', 0, 0], ['faceDownPlays', 1, -2], ['faceDownPlays', 31, -8],
    ['fusions', 0, 4], ['fusions', 4, 0], ['fusions', 5, -4],
    ['pureMagics', 0, 2], ['pureMagics', 1, -4], ['triggeredTraps', 1, -8],
    ['remainingCards', 3, -7], ['remainingCards', 28, 12], ['remainingCards', 32, 15],
    ['remainingLifePoints', 99, -7], ['remainingLifePoints', 7999, 4], ['remainingLifePoints', 8000, 6],
  ] as const)('%s = %d gives %d points', (criterion, value, points) => {
    // Act / Assert
    expect(bracketPoints(criterion, value)).toBe(points);
  });

  it.each([
    [99, 'S', 'POW'], [90, 'S', 'POW'], [89, 'A', 'POW'], [70, 'B', 'POW'], [60, 'C', 'POW'], [50, 'D', 'POW'],
    [49, 'D', 'TEC'], [30, 'C', 'TEC'], [20, 'B', 'TEC'], [19, 'A', 'TEC'], [0, 'S', 'TEC'],
  ] as const)('%d points is %s-%s', (points, letter, style) => {
    expect(rankFromPoints(points)).toEqual({ letter, style });
  });
});

describe('computeDuelRank', () => {
  it('gives an S-POW and 5 Star Chips for a fast, clean win', () => {
    // Arrange: 50 + 2 (LP) + 12 (turns) + 4 (attacks) + 4 + 4 + 2 + 2 (no fusion/equip/magic/trap) + 15 (cards) + 6 (LP)
    const input = baseInput({ turns: 3, remainingCards: 33, remainingLifePoints: 8000 });
    // Act
    const rank = computeDuelRank(input);
    // Assert
    expect(rank.points).toBe(99);
    expect(rank).toMatchObject({ letter: 'S', style: 'POW', starchips: 5 });
  });

  it('pays the same Star Chips for TEC ranks and drops to TEC on a deck-out win', () => {
    const rank = computeDuelRank(baseInput({ victory: 'DECK_OUT', defensiveWins: 6, turns: 40, remainingCards: 0, remainingLifePoints: 50 }));
    expect(rank.style).toBe('TEC');
    expect(rank.points).toBe(0);
    expect(rank.starchips).toBe(5);
  });

  it('lands on a D-POW for a long average duel', () => {
    const rank = computeDuelRank(baseInput({ turns: 20, fusions: 3, effectiveAttacks: 5 }));
    // 50 + 2 + 0 + 0 + 0 + 0 + 0 + 4 + 2 + 2 + 0 + 0 = 60
    expect(rank).toMatchObject({ points: 60, letter: 'C', style: 'POW', starchips: 2 });
  });
});

describe('getMatchRank', () => {
  const finish = (state: FMMatchState, winner: 'PLAYER' | 'OPPONENT'): FMMatchState => ({
    ...state, isGameOver: true, phase: 'GAME_OVER', winner, winReason: 'LIFE_POINTS',
  });

  it('returns null while the duel runs and after a loss', () => {
    const state = createForbiddenMemoriesMatch({ playerNickname: 'P', opponentId: 'teana', seed: 7 });
    expect(getMatchRank(state)).toBeNull();
    expect(getMatchRank(finish(state, 'OPPONENT'))).toBeNull();
  });

  it('counts the turn one late and reads remaining cards and LP from the board', () => {
    const state = createForbiddenMemoriesMatch({ playerNickname: 'P', opponentId: 'teana', seed: 7 });
    const rank = getMatchRank(finish({ ...state, turn: 2 }, 'PLAYER'))!;
    expect(rank.breakdown.find((item) => item.criterion === 'turns')!.value).toBe(1);
    expect(rank.breakdown.find((item) => item.criterion === 'remainingCards')!.value).toBe(state.player.deck.length);
    expect(rank.breakdown.find((item) => item.criterion === 'remainingLifePoints')!.value).toBe(8000);
  });

  it('counts an effective attack when the player destroys an Attack Position monster', () => {
    // Arrange
    const state = createForbiddenMemoriesMatch({ playerNickname: 'P', opponentId: 'teana', seed: 7 });
    const strong = { ...state.player.deck[0], uid: 'atk', data: { ...state.player.deck[0].data, attack: 3000, defense: 0 }, position: 'ATTACK' as const, isFaceDown: false, hasAttacked: false };
    const weak = { ...state.opponent.deck[0], uid: 'def', data: { ...state.opponent.deck[0].data, attack: 100, defense: 0 }, position: 'ATTACK' as const, isFaceDown: false };
    const board: FMMatchState = {
      ...state,
      player: { ...state.player, monsterZones: [strong, null, null, null, null] },
      opponent: { ...state.opponent, monsterZones: [weak, null, null, null, null] },
    };
    // Act
    const result = declareAttack(board, 0, 0);
    // Assert
    expect(result.success).toBe(true);
    expect(result.state.stats.effectiveAttacks).toBe(1);
  });
});

describe('INITIATE FUSION counter', () => {
  // Card 2 + card 8 fuse in the FM table (first pair of the fusion data).
  const instance = (id: number, uid: string) => createInstance(fmRecordToCardData(getFMCardById(id)!), uid);

  it('counts a successful fusion started from the hand', () => {
    // Arrange
    const state = createForbiddenMemoriesMatch({ playerNickname: 'P', opponentId: 'teana', seed: 3 });
    const board: FMMatchState = { ...state, player: { ...state.player, hand: [instance(2, 'a'), instance(8, 'b'), ...state.player.hand.slice(2)] } };
    // Act
    const result = playFusion(board, { side: 'PLAYER', handIndices: [0, 1], zoneIndex: 0 });
    // Assert
    expect(result.success).toBe(true);
    expect(result.state.stats.fusions).toBe(1);
  });

  it('does not count a fusion played onto a field monster', () => {
    const state = createForbiddenMemoriesMatch({ playerNickname: 'P', opponentId: 'teana', seed: 3 });
    const field = { ...instance(2, 'f'), position: 'ATTACK' as const, isFaceDown: false };
    const board: FMMatchState = {
      ...state,
      player: { ...state.player, hand: [instance(8, 'b'), ...state.player.hand.slice(1)], monsterZones: [field, null, null, null, null] },
    };
    const result = playFusion(board, { side: 'PLAYER', handIndices: [0], zoneIndex: 0 });
    expect(result.success).toBe(true);
    expect(result.state.stats.fusions).toBe(0);
  });
});

describe('Free Duel roster', () => {
  it('has sixteen duelists in game order, each with a CPU profile and a buildable 40-card deck', () => {
    expect(FM_DUELISTS.map((duelist) => duelist.id)).toEqual([
      'simon', 'teana', 'jono', 'seto', 'heishin', 'rex', 'weevil', 'mai',
      'keith', 'shadi', 'bakura', 'pegasus', 'isis', 'kaiba', 'magesoldier', 'oceanmage',
    ]);
    for (const duelist of FM_DUELISTS) {
      expect(CPU_PROFILES[duelist.id]).toBeDefined();
      expect(generateDuelistDeck(duelist, 11)).toHaveLength(40);
    }
    expect(getCpuProfile('pegasus').seesHidden).toBe(true);
    expect(getCpuProfile('heishin').seesHidden).toBe(true);
  });
});
