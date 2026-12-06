import { describe, expect, it } from 'vitest';
import type { CardInstance } from '../../duel/duel-types.js';
import { planCpuFieldAction, planCpuHandPlay } from './cpu-ai.js';
import { createInstance } from './deck-generator.js';
import { findFMCardByName, fmRecordToCardData } from './fm-database.js';
import { createDuelStats } from './rank.js';
import { activateMagicFromZone, declareAttack, opponentNextAction, playFusion, type FMCardInstance, type FMMatchState, type FMPlayerState } from './session.js';

const fm = (name: string, uid = name): CardInstance => {
  const record = findFMCardByName(name);
  if (!record) throw new Error(`missing ${name}`);
  return createInstance(fmRecordToCardData(record), uid);
};
const onField = (name: string, uid = name, position: 'ATTACK' | 'DEFENSE' = 'ATTACK'): FMCardInstance => ({ ...fm(name, uid), position, isFaceDown: false });
const setCard = (name: string, uid = name): CardInstance => ({ ...fm(name, uid), isFaceDown: true });

const zones = <T,>(cards: (T | null)[]): (T | null)[] => [...cards, ...Array(5 - cards.length).fill(null)];
const side = (id: 'PLAYER' | 'OPPONENT', monsters: (FMCardInstance | null)[] = [], backRow: (CardInstance | null)[] = []): FMPlayerState => ({
  id, nickname: id, lifePoints: 8000, deck: [], hand: [], monsterZones: zones(monsters), spellTrapZones: zones(backRow), graveyard: [], hasPlayedThisTurn: false,
});
const duel = (player: FMPlayerState, opponent: FMPlayerState, activeSide: 'PLAYER' | 'OPPONENT' = 'PLAYER'): FMMatchState => ({
  matchId: 'equips-traps', opponentId: 'teana', turn: 2, activeSide, phase: 'MAIN', player, opponent,
  terrain: null, isGameOver: false, winner: null, winReason: null, log: [], seed: 7, stats: createDuelStats(),
});

describe('Traps that answer an attack', () => {
  it('springs the set trap with the lowest limit that still covers the attacker', () => {
    // Celtic Guardian: 1400 ATK. Bear Trap (1500) beats Widespread Ruin (any ATK).
    const state = duel(side('PLAYER', [onField('Celtic Guardian', 'cg')]), side('OPPONENT', [], [setCard('Widespread Ruin'), setCard('Bear Trap')]));

    const result = declareAttack(state, 0);

    expect(result.state.player.monsterZones[0]).toBeNull();
    expect(result.state.opponent.lifePoints).toBe(8000);
    expect(result.state.opponent.spellTrapZones.map((card) => card?.data.name ?? null)).toEqual(['Widespread Ruin', null, null, null, null]);
    expect(result.trap?.data.name).toBe('Bear Trap');
  });

  it('lets an attacker above every limit through', () => {
    // Celtic Guardian (1400) is above House of Adhesive Tape (500).
    const state = duel(side('PLAYER', [onField('Celtic Guardian', 'cg')]), side('OPPONENT', [], [setCard('House of Adhesive Tape')]));

    const result = declareAttack(state, 0);

    expect(result.state.opponent.lifePoints).toBe(6600);
    expect(result.state.opponent.spellTrapZones[0]?.data.name).toBe('House of Adhesive Tape');
  });

  it('spends a Fake Trap and the attack goes on', () => {
    const state = duel(side('PLAYER', [onField('Celtic Guardian', 'cg')]), side('OPPONENT', [], [setCard('Fake Trap')]));

    const result = declareAttack(state, 0);

    expect(result.state.opponent.spellTrapZones[0]).toBeNull();
    expect(result.state.opponent.lifePoints).toBe(6600);
    expect(result.state.player.monsterZones[0]).not.toBeNull();
  });

  it('counts the player’s own fired traps for the rank when the CPU attacks', () => {
    const state = duel(side('PLAYER', [], [setCard('Widespread Ruin')]), side('OPPONENT', [onField('Celtic Guardian', 'cg')]), 'OPPONENT');

    const result = opponentNextAction(state);

    expect(result.state.opponent.monsterZones[0]).toBeNull();
    expect(result.state.player.lifePoints).toBe(8000);
    expect(result.state.stats.triggeredTraps).toBe(1);
  });
});

describe('Traps that answer magic and equips', () => {
  it('Goblin Fan sends burn back to the caster', () => {
    const state = duel(side('PLAYER', [], [setCard('Hinotama')]), side('OPPONENT', [], [setCard('Goblin Fan')]));

    const result = activateMagicFromZone(state, 'PLAYER', 0);

    expect(result.state.player.lifePoints).toBe(7900);
    expect(result.state.opponent.lifePoints).toBe(8000);
  });

  it('Bad Reaction to Simochi turns a heal into damage', () => {
    const state = duel(side('PLAYER', [], [setCard('Red Medicine')]), side('OPPONENT', [], [setCard('Bad Reaction to Simochi')]));

    const result = activateMagicFromZone(state, 'PLAYER', 0);

    expect(result.state.player.lifePoints).toBe(7500);
  });

  it('Reverse Trap turns an equip raise into a drop', () => {
    const state = duel(side('PLAYER', [onField('Celtic Guardian', 'cg')], [setCard('Legendary Sword')]), side('OPPONENT', [], [setCard('Reverse Trap')]));

    const result = activateMagicFromZone(state, 'PLAYER', 0);

    expect(result.success).toBe(true);
    expect(result.state.player.monsterZones[0]?.tempAtkBoost).toBe(-500);
    expect(result.state.opponent.spellTrapZones[0]).toBeNull();
  });
});

describe('Equips', () => {
  it('a set equip raises the first monster it fits and counts for the rank', () => {
    const state = duel(side('PLAYER', [onField('Celtic Guardian', 'cg')], [setCard('Legendary Sword')]), side('OPPONENT'));

    const result = activateMagicFromZone(state, 'PLAYER', 0);

    expect(result.state.player.monsterZones[0]).toMatchObject({ tempAtkBoost: 500, tempDefBoost: 500 });
    expect(result.state.player.spellTrapZones[0]).toBeNull();
    expect(result.state.stats.equips).toBe(1);
  });

  it('refuses an equip that fits none of the monsters', () => {
    // Legendary Sword is for warriors; Baby Dragon is a dragon.
    const state = duel(side('PLAYER', [onField('Baby Dragon', 'bd')], [setCard('Legendary Sword')]), side('OPPONENT'));

    const result = activateMagicFromZone(state, 'PLAYER', 0);

    expect(result.success).toBe(false);
    expect(result.state.player.spellTrapZones[0]?.data.name).toBe('Legendary Sword');
  });

  it('an equip from the hand onto a field monster works through the fusion flow', () => {
    const state = duel(side('PLAYER', [onField('Celtic Guardian', 'cg')]), side('OPPONENT'));
    state.player.hand = [fm('Megamorph', 'mm')];

    const result = playFusion(state, { side: 'PLAYER', handIndices: [0], zoneIndex: 0 });

    expect(result.success).toBe(true);
    expect(result.state.player.monsterZones[0]).toMatchObject({ uid: 'cg', tempAtkBoost: 1000 });
    expect(result.state.player.graveyard.map((card) => card.data.name)).toEqual(['Megamorph']);
  });
});

describe('Removal magic', () => {
  it('Raigeki destroys only the rival’s monsters', () => {
    const state = duel(side('PLAYER', [onField('Celtic Guardian', 'cg')], [setCard('Raigeki')]), side('OPPONENT', [onField('Baby Dragon', 'bd'), onField('Kuriboh', 'k')]));

    const result = activateMagicFromZone(state, 'PLAYER', 0);

    expect(result.state.opponent.monsterZones.every((card) => card === null)).toBe(true);
    expect(result.state.player.monsterZones[0]).not.toBeNull();
  });

  it('Crush Card destroys monsters with a printed ATK of 1500 or more', () => {
    // Baby Dragon 1200, Celtic Guardian 1400, Flame Swordsman 1800.
    const state = duel(side('PLAYER', [], [setCard('Crush Card')]), side('OPPONENT', [onField('Baby Dragon', 'bd'), onField('Flame Swordsman', 'fs')]));

    const result = activateMagicFromZone(state, 'PLAYER', 0);

    expect(result.state.opponent.monsterZones.filter(Boolean).map((card) => card!.data.name)).toEqual(['Baby Dragon']);
  });

  it('Warrior Elimination destroys only warriors', () => {
    const state = duel(side('PLAYER', [], [setCard('Warrior Elimination')]), side('OPPONENT', [onField('Baby Dragon', 'bd'), onField('Celtic Guardian', 'cg')]));

    const result = activateMagicFromZone(state, 'PLAYER', 0);

    expect(result.state.opponent.monsterZones.filter(Boolean).map((card) => card!.data.name)).toEqual(['Baby Dragon']);
  });
});

describe('CPU use of equips, traps and removal', () => {
  it('equips a set equip onto the first own monster it fits', () => {
    const state = duel(side('PLAYER'), side('OPPONENT', [onField('Baby Dragon', 'bd'), onField('Celtic Guardian', 'cg')], [setCard('Legendary Sword')]), 'OPPONENT');

    expect(planCpuFieldAction(state)).toEqual({ kind: 'ACTIVATE', zoneIndex: 0, targetZone: 1 });
  });

  it('carries the planned equip out on its turn', () => {
    const state = duel(side('PLAYER'), side('OPPONENT', [onField('Celtic Guardian', 'cg')], [setCard('Legendary Sword')]), 'OPPONENT');

    const result = opponentNextAction(state);

    expect(result.action).toMatchObject({ kind: 'ACTIVATE', cardName: 'Legendary Sword', targetZone: 0 });
    expect(result.state.opponent.monsterZones[0]?.tempAtkBoost).toBe(500);
  });

  it('when behind with no answer, casts Raigeki', () => {
    const state = duel(side('PLAYER', [onField('Flame Swordsman', 'fs')]), side('OPPONENT'), 'OPPONENT');
    state.opponent.hand = [fm('Kuriboh', 'k'), fm('Raigeki', 'r')];

    expect(planCpuHandPlay(state)).toMatchObject({ kind: 'ACTIVATE_NOW', source: 1 });
  });

  it('when behind, prefers type removal that hits the player’s best monster', () => {
    const state = duel(side('PLAYER', [onField('Flame Swordsman', 'fs')]), side('OPPONENT'), 'OPPONENT');
    state.opponent.hand = [fm('Raigeki', 'r'), fm('Warrior Elimination', 'we')];

    expect(planCpuHandPlay(state)).toMatchObject({ kind: 'ACTIVATE_NOW', source: 1 });
  });

  it('when behind with only a trap, sets the strongest one', () => {
    const state = duel(side('PLAYER', [onField('Flame Swordsman', 'fs')]), side('OPPONENT'), 'OPPONENT');
    state.opponent.hand = [fm('Kuriboh', 'k'), fm('Fake Trap', 'f'), fm('Acid Trap Hole', 'a')];

    expect(planCpuHandPlay(state)).toMatchObject({ kind: 'BACK_ROW', source: 2, zoneIndex: 0 });
  });

  it('counts an equip from the hand as a way to beat the player', () => {
    // Celtic Guardian 1400 + Megamorph = 2400 beats the player's 1800; strategy B improves it.
    const state = duel(side('PLAYER', [onField('Flame Swordsman', 'fs')]), side('OPPONENT', [onField('Celtic Guardian', 'cg')]), 'OPPONENT');
    state.opponent.hand = [fm('Megamorph', 'mm')];
    state.opponent.lifePoints = 500;

    const plan = planCpuHandPlay(state);

    expect(plan).toMatchObject({ kind: 'FUSION', sources: [0], fieldZone: 0 });
  });
});
