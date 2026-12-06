import { describe, expect, it } from 'vitest';
import { createDuelStats } from './rank.js';
import type { CardInstance } from '../../duel/duel-types.js';
import { createInstance } from './deck-generator.js';
import { findFMCardByName, fmRecordToCardData } from './fm-database.js';
import {
  CPU_KEEP_POSITION_MONSTERS,
  CPU_WALL_MONSTERS,
  planCpuAttack,
  planCpuFieldAction,
  planCpuHandPlay,
  shouldCpuSetFaceDown,
} from './cpu-ai.js';
import { endPlayerTurn, startOpponentTurn, type FMCardInstance, type FMMatchState, type FMPlayerState } from './session.js';
import type { GuardianStar } from './guardian-stars.js';

const monster = (uid: string, name: string, attack: number, defense: number, position: 'ATTACK' | 'DEFENSE' = 'ATTACK'): FMCardInstance => ({
  uid,
  data: { id: uid, name, type: 'Normal Monster', level: 0, attack, defense, description: '', race: 'Warrior' },
  position,
  hasAttacked: false,
  hasChangedPositionThisTurn: false,
  turnSummoned: 1,
  monstersDestroyedCount: 0,
  hasAttackedDirectly: false,
});
const star = (card: FMCardInstance, guardianStar: GuardianStar): FMCardInstance => ({ ...card, guardianStar });
const hidden = (card: FMCardInstance): FMCardInstance => ({ ...card, isFaceDown: true, position: 'DEFENSE' });

/** Real FM card from the dataset. */
const fm = (name: string, uid = name): CardInstance => {
  const record = findFMCardByName(name);
  if (!record) throw new Error(`missing ${name}`);
  return createInstance(fmRecordToCardData(record), uid);
};

const zones = <T,>(cards: (T | null)[]): (T | null)[] => [...cards, ...Array(5 - cards.length).fill(null)];
const side = (id: 'PLAYER' | 'OPPONENT', field: (FMCardInstance | null)[] = []): FMPlayerState => ({
  id, nickname: id, lifePoints: 8000, deck: [], hand: [], monsterZones: zones(field),
  spellTrapZones: zones<CardInstance>([]), graveyard: [], hasPlayedThisTurn: false,
});
/** CPU (OPPONENT) to act, with the given monsters on each side. */
const cpuTurn = (cpu: (FMCardInstance | null)[], player: (FMCardInstance | null)[], opponentId = 'teana'): FMMatchState => ({
  matchId: 'cpu', opponentId, turn: 2, activeSide: 'OPPONENT', phase: 'MAIN',
  player: side('PLAYER', player), opponent: side('OPPONENT', cpu),
  terrain: null, isGameOver: false, winner: null, winReason: null, log: [], seed: 7, stats: createDuelStats(),
});

describe('CPU field phase: attacks (retail priority order)', () => {
  it('does not attack when every battle is lost', () => {
    expect(planCpuAttack(cpuTurn([monster('c', 'Weak', 600, 300)], [monster('p', 'Strong', 1200, 1500)]))).toBeNull();
  });

  it('never attacks a Defense Position monster it cannot break', () => {
    expect(planCpuAttack(cpuTurn([monster('c', 'C', 1400, 300)], [monster('p', 'Wall', 500, 2000, 'DEFENSE')]))).toBeNull();
  });

  it('targets the strongest beatable Attack Position monster with the weakest attacker that wins', () => {
    const state = cpuTurn(
      [monster('c0', 'Big', 2600, 100), monster('c1', 'Mid', 2100, 100), monster('c2', 'Small', 900, 100)],
      [monster('p0', 'Small', 800, 100), monster('p1', 'Strong', 2000, 100)],
    );
    expect(planCpuAttack(state)).toEqual({ attackerZone: 1, targetZone: 1 });
  });

  it('does not trade on equal power', () => {
    expect(planCpuAttack(cpuTurn([monster('c', 'C', 1500, 100)], [monster('p', 'P', 1500, 100)]))).toBeNull();
  });

  it('counts the Guardian Star bonus in the matchup', () => {
    expect(planCpuAttack(cpuTurn([star(monster('c', 'C', 1000, 0), 'Sun')], [star(monster('p', 'P', 1200, 0), 'Moon')])))
      .toEqual({ attackerZone: 0, targetZone: 0 });
    expect(planCpuAttack(cpuTurn([star(monster('c', 'C', 1300, 0), 'Moon')], [star(monster('p', 'P', 1000, 0), 'Sun')]))).toBeNull();
  });

  it('checks Attack Position targets before Defense Position targets', () => {
    const state = cpuTurn([monster('c', 'C', 2000, 0)], [monster('p0', 'Def', 0, 1800, 'DEFENSE'), monster('p1', 'Atk', 1000, 0)]);
    expect(planCpuAttack(state)).toEqual({ attackerZone: 0, targetZone: 1 });
  });

  it('takes a lethal attack first', () => {
    const state = cpuTurn([monster('c0', 'Mid', 1600, 0), monster('c1', 'Big', 3000, 0)], [monster('p0', 'Weak', 500, 0), monster('p1', 'Mid', 1500, 0)]);
    state.player.lifePoints = 2500;
    expect(planCpuAttack(state)).toEqual({ attackerZone: 1, targetZone: 0 });
  });

  it('attacks directly with the strongest monster on an empty field', () => {
    expect(planCpuAttack(cpuTurn([monster('c0', 'A', 500, 0), monster('c1', 'B', 900, 0)], []))).toEqual({ attackerZone: 1, targetZone: null });
  });

  it('can attack from Defense Position', () => {
    expect(planCpuAttack(cpuTurn([monster('c', 'C', 1500, 0, 'DEFENSE')], [monster('p', 'P', 1000, 0)]))).toEqual({ attackerZone: 0, targetZone: 0 });
  });

  it('attacks a face-down monster only on the blind-attack roll, with the strongest monster', () => {
    const state = cpuTurn([monster('c0', 'A', 500, 0), monster('c1', 'B', 1800, 0)], [hidden(monster('p', 'Hidden', 0, 100))]);
    // Teana's blind-attack chance is 25%.
    expect(planCpuAttack(state, () => 0.1)).toEqual({ attackerZone: 1, targetZone: 0 });
    expect(planCpuAttack(state, () => 0.5)).toBeNull();
    expect(planCpuAttack({ ...state, opponentId: 'jono' }, () => 0.5)).toEqual({ attackerZone: 1, targetZone: 0 });
  });

  it('never blind-attacks with a monster below the minimum power, even on a successful roll', () => {
    // Arrange: Weevil's only monster has 0 ATK and the player's card is face-down.
    const state = cpuTurn([monster('c0', 'Zero', 0, 0)], [hidden(monster('p', 'Hidden', 0, 100))], 'weevil');
    // Act / Assert
    expect(planCpuAttack(state, () => 0)).toBeNull();
    expect(planCpuAttack(cpuTurn([monster('c0', 'Strong', 1000, 0)], [hidden(monster('p', 'Hidden', 0, 100))], 'weevil'), () => 0))
      .toEqual({ attackerZone: 0, targetZone: 0 });
  });
});

describe('CPU field phase: positions', () => {
  it('sends a monster that cannot win to Defense instead of leaving it in Attack', () => {
    const state = cpuTurn([monster('c', 'Weak', 600, 900)], [monster('p', 'Strong', 1800, 1500)]);
    expect(planCpuFieldAction(state)).toEqual({ kind: 'DEFENSE', zoneIndex: 0 });
  });

  it('sends wall monsters to Defense before considering attacks', () => {
    const elf = { ...fm('Mystical Elf'), position: 'ATTACK' } as FMCardInstance;
    const state = cpuTurn([elf], []);
    expect(planCpuFieldAction(state)).toEqual({ kind: 'DEFENSE', zoneIndex: 0 });
  });

  it('keeps the eight boss monsters in their position', () => {
    const blueEyes = { ...fm('Blue-eyes White Dragon'), position: 'ATTACK' } as FMCardInstance;
    const state = cpuTurn([blueEyes], [monster('p', 'Huge', 4000, 4000)]);
    expect(planCpuFieldAction(state)).toEqual({ kind: 'PASS', zoneIndex: 0 });
  });

  it('ends the turn with the weak monster in Defense', () => {
    const state = cpuTurn([monster('c', 'Weak', 600, 900)], [monster('p', 'Strong', 1800, 1500)]);
    state.activeSide = 'PLAYER';
    state.opponent.hand = Array.from({ length: 5 }, (_, index) => fm('Hinotama', `h${index}`));
    state.opponent.deck = Array.from({ length: 10 }, (_, index) => fm('Hinotama', `d${index}`));
    const after = endPlayerTurn(state).state;
    expect(after.opponent.monsterZones[0]?.position).toBe('DEFENSE');
    expect(after.player.monsterZones[0]).not.toBeNull();
  });

  it('every wall and boss name exists in the FM card list', () => {
    for (const name of [...CPU_WALL_MONSTERS, ...CPU_KEEP_POSITION_MONSTERS]) expect(findFMCardByName(name), name).toBeDefined();
  });
});

describe('CPU field phase: back-row activations', () => {
  it('uses a burn card only when behind on LP', () => {
    const state = cpuTurn([], []);
    state.opponent.spellTrapZones[0] = fm('Ookazi');
    expect(planCpuFieldAction(state)).toBeNull();
    state.opponent.lifePoints = 5000;
    expect(planCpuFieldAction(state)).toEqual({ kind: 'ACTIVATE', zoneIndex: 0 });
  });

  it('uses Dark Hole only against a stronger and larger player field', () => {
    const state = cpuTurn([monster('c', 'C', 1000, 0)], [monster('p0', 'P', 2000, 0), monster('p1', 'Q', 500, 0)]);
    state.opponent.spellTrapZones[2] = fm('Dark Hole');
    expect(planCpuFieldAction(state)).toEqual({ kind: 'ACTIVATE', zoneIndex: 2 });
    state.player.monsterZones[1] = null;
    expect(planCpuFieldAction(state)).not.toEqual({ kind: 'ACTIVATE', zoneIndex: 2 });
  });
});

describe('CPU hand phase', () => {
  it('plays a lethal burn card when the player has no back row', () => {
    const state = cpuTurn([], [monster('p', 'P', 3000, 0)]);
    // Hinotama deals 100.
    state.player.lifePoints = 100;
    state.opponent.hand = [fm('Mystical Elf', 'h0'), fm('Hinotama', 'h1')];
    expect(planCpuHandPlay(state)).toMatchObject({ kind: 'ACTIVATE_NOW', source: 1 });
  });

  it('when behind, plays a monster that reaches the player’s best', () => {
    const state = cpuTurn([], [monster('p', 'P', 1300, 0)]);
    state.opponent.hand = [fm('Mystical Elf', 'h0'), fm('Hinotama', 'h1')];
    // Mystical Elf: 800/2000, and the comparison uses the higher of ATK/DEF.
    expect(planCpuHandPlay(state)).toMatchObject({ kind: 'MONSTER', source: 0 });
  });

  it('when behind, finds a fusion that uses an upcoming deck card and swaps it into the hand', () => {
    const filler = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => fm('Hinotama', `${prefix}${index}`));
    const state = cpuTurn([], [monster('p', 'Huge', 3000, 0)], 'seto');
    state.activeSide = 'PLAYER';
    state.opponent.hand = [fm('Red-eyes B. Dragon', 'red'), ...filler('hand', 4)];
    state.opponent.deck = [fm('Meteor Dragon', 'meteor'), ...filler('deck', 39)];
    const plan = planCpuHandPlay({ ...state, activeSide: 'OPPONENT' });
    expect(plan).toMatchObject({ kind: 'FUSION', sources: [0, 5], fieldZone: null });

    const after = endPlayerTurn(state).state;
    expect(after.opponent.monsterZones.some((card) => card?.data.name === 'Meteor B. Dragon')).toBe(true);
    // The first unreserved hand card (hand0) took the deck position of Meteor Dragon.
    expect(after.opponent.deck[0].uid).toBe('hand0');
    expect(after.opponent.deck.some((card) => card.uid === 'meteor')).toBe(false);
  });
});

describe('CPU face-down placement', () => {
  const cpuWithHand = (player: FMCardInstance[], handName: string): FMMatchState => {
    const state = cpuTurn([], player);
    state.activeSide = 'PLAYER';
    state.opponent.hand = [fm(handName, 'pick'), ...Array.from({ length: 4 }, (_, index) => fm('Hinotama', `h${index}`))];
    state.opponent.deck = Array.from({ length: 10 }, (_, index) => fm('Hinotama', `d${index}`));
    return state;
  };

  it('sets a monster that cannot win face-down in Defense, without revealing it in the log', () => {
    const after = endPlayerTurn(cpuWithHand([monster('p', 'Strong', 1800, 1500)], 'Mystical Elf')).state;
    const placed = after.opponent.monsterZones.find((card) => card?.uid === 'pick');
    expect(placed).toMatchObject({ isFaceDown: true, position: 'DEFENSE' });
    expect(after.log.some((line) => line.includes('Mystical Elf'))).toBe(false);
    expect(after.log).toContain('OPPONENT colocou um monstro virado para baixo.');
  });

  it('places face-up in Attack when it can beat a visible monster or the field is empty', () => {
    const state = cpuTurn([], [monster('p', 'Weak', 500, 500)]);
    expect(shouldCpuSetFaceDown(state, fm('Mystical Elf'))).toBe(false);
    expect(shouldCpuSetFaceDown(cpuTurn([], []), fm('Mystical Elf'))).toBe(false);
    expect(shouldCpuSetFaceDown(cpuTurn([], [monster('p', 'Big', 2000, 2000)]), fm('Mystical Elf'))).toBe(true);
  });

  it('only sees face-down player monsters as unknown', () => {
    expect(shouldCpuSetFaceDown(cpuTurn([], [hidden(monster('p', 'Tiny', 0, 0))]), fm('Mystical Elf'))).toBe(true);
  });

  it('always places the boss monsters face-up', () => {
    expect(shouldCpuSetFaceDown(cpuTurn([], [monster('p', 'Huge', 4000, 4000)]), fm('Blue-eyes White Dragon'))).toBe(false);
  });

  it('a face-down monster that can win later flips and attacks', () => {
    const elf = { ...fm('Mystical Elf'), position: 'DEFENSE', isFaceDown: true } as FMCardInstance;
    const state = cpuTurn([elf], [monster('p', 'Weak', 500, 0)]);
    state.opponent.spellTrapZones = zones<CardInstance>([]);
    expect(planCpuFieldAction(state)).toEqual({ kind: 'ATTACK', attackerZone: 0, targetZone: 0 });
  });
});

describe('CPU play info for the UI', () => {
  it('reports the play and the state before it, hiding face-down cards', () => {
    const state = cpuTurn([], [monster('p', 'Strong', 1800, 1500)]);
    state.activeSide = 'PLAYER';
    state.opponent.hand = [fm('Mystical Elf', 'pick'), ...Array.from({ length: 4 }, (_, index) => fm('Hinotama', `h${index}`))];
    state.opponent.deck = Array.from({ length: 10 }, (_, index) => fm('Hinotama', `d${index}`));

    const began = startOpponentTurn(state);

    expect(began.play).toEqual({ kind: 'MONSTER', zoneIndex: 0, card: null, faceDown: true });
    expect(began.drawn?.opponent.monsterZones[0]).toBeNull();
    expect(began.state.opponent.monsterZones[0]?.uid).toBe('pick');
  });

  it('reports fusion materials in resolution order', () => {
    const filler = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => fm('Hinotama', `${prefix}${index}`));
    const state = cpuTurn([], [monster('p', 'Huge', 3000, 0)], 'seto');
    state.activeSide = 'PLAYER';
    state.opponent.hand = [fm('Red-eyes B. Dragon', 'red'), ...filler('hand', 4)];
    state.opponent.deck = [fm('Meteor Dragon', 'meteor'), ...filler('deck', 39)];

    const began = startOpponentTurn(state);

    expect(began.play?.kind).toBe('FUSION');
    expect(began.play?.kind === 'FUSION' && began.play.materials.map((card) => card.uid)).toEqual(['red', 'meteor']);
  });
});
