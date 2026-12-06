import { describe, expect, it } from 'vitest';
import { createDuelStats } from './rank.js';
import type { CardInstance } from '../../duel/duel-types.js';
import { FM_DUELISTS } from './duelist-decks.js';
import { createInstance, expandUserDeck, generateDuelistDeck, toFMCardData } from './deck-generator.js';
import { activateMagicFromZone, changeMonsterPosition, createForbiddenMemoriesMatch, declareAttack, endPlayerTurn, finishOpponentTurn, getGuardianStarOptions, opponentNextAction, previewBattle, startOpponentTurn, playCardFromHand, playFusion, previewFusion, type FMCardInstance, type FMMatchState, type FMPlayerState } from './session.js';
import type { GuardianStar } from './guardian-stars.js';

const makeMonster = (uid: string, name: string, attack: number, defense: number, position: 'ATTACK' | 'DEFENSE' = 'ATTACK'): CardInstance => ({
  uid,
  data: {
    id: uid,
    name,
    type: 'Normal Monster',
    level: 0,
    attack,
    defense,
    description: '',
    race: 'Warrior',
  },
  position,
  hasAttacked: false,
  hasChangedPositionThisTurn: false,
  turnSummoned: 1,
  monstersDestroyedCount: 0,
  hasAttackedDirectly: false,
});

const makePlayer = (id: 'PLAYER' | 'OPPONENT', monster?: CardInstance): FMPlayerState => ({
  id,
  nickname: id,
  lifePoints: 8000,
  deck: [],
  hand: [],
  monsterZones: [monster || null, null, null, null, null],
  spellTrapZones: [null, null, null, null, null],
  graveyard: [],
  hasPlayedThisTurn: false,
});

const makeBattleState = (attacker: CardInstance, defender?: CardInstance): FMMatchState => ({
  matchId: 'test',
  opponentId: 'teana',
  turn: 1,
  activeSide: 'PLAYER',
  phase: 'MAIN',
  player: makePlayer('PLAYER', attacker),
  opponent: makePlayer('OPPONENT', defender),
  terrain: null,
  isGameOver: false,
  winner: null,
  winReason: null,
  log: [],
  seed: 1,
  stats: createDuelStats(),
});

describe('Forbidden Memories Free Duel base', () => {
  it('contains source weighted pools for all sixteen Free Duel opponents', () => {
    expect(FM_DUELISTS.map((duelist) => [duelist.id, duelist.deck.length])).toEqual([
      ['simon', 32],
      ['teana', 21],
      ['jono', 23],
      ['seto', 81],
      ['heishin', 64],
      ['rex', 83],
      ['weevil', 157],
      ['mai', 120],
      ['keith', 124],
      ['shadi', 118],
      ['bakura', 128],
      ['pegasus', 100],
      ['isis', 101],
      ['kaiba', 99],
      ['magesoldier', 150],
      ['oceanmage', 87],
    ]);
    expect(FM_DUELISTS.every((duelist) => duelist.deck.every((entry) => entry.weight > 0))).toBe(true);
  });

  it('generates reproducible 40-card NPC decks and respects the three-copy limit', () => {
    for (const id of ['teana', 'jono', 'seto']) {
      const a = generateDuelistDeck(id, 12345);
      const b = generateDuelistDeck(id, 12345);
      const counts = new Map<string, number>();
      for (const card of a) counts.set(card.data.id, (counts.get(card.data.id) ?? 0) + 1);

      expect(a).toHaveLength(40);
      expect(a.map((card) => card.data.id)).toEqual(b.map((card) => card.data.id));
      expect(Math.max(...counts.values())).toBeLessThanOrEqual(3);
    }
  });

  it('normalizes imported player decks to the 40-card and three-copy limits', () => {
    const repeatedCard = {
      id: 'duplicate-test', name: 'Kuriboh', type: 'Normal Monster', level: 1,
      attack: 1000, defense: 1000, description: '',
    };
    const deck = expandUserDeck(Array.from({ length: 40 }, () => repeatedCard), 9876);
    const counts = new Map<string, number>();
    for (const card of deck) counts.set(card.data.name, (counts.get(card.data.name) ?? 0) + 1);

    expect(deck).toHaveLength(40);
    expect(counts.get('Kuriboh')).toBe(3);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(3);
  });

  it('keeps only Forbidden Memories cards in the player deck, with FM names and stats', () => {
    const tcgRedEyes = {
      id: '74677422', name: 'Red-Eyes Black Dragon', type: 'Normal Monster', level: 7,
      attack: 2400, defense: 2000, description: '',
    };
    const notInFM = {
      id: '44095762', name: 'Mirror Force', type: 'Trap Card', level: 0,
      attack: 0, defense: 0, description: '',
    };
    const deck = expandUserDeck([tcgRedEyes, notInFM], 42);

    expect(deck).toHaveLength(40);
    expect(deck[0].data.name).toBe('Red-eyes B. Dragon');
    expect(deck[0].data.level).toBe(7);
    expect(deck.some((card) => card.data.name === 'Mirror Force')).toBe(false);
  });

  it('limits each Exodia piece to one copy in imported decks', () => {
    const exodiaArm = {
      id: 'right-arm', name: 'Right Arm of the Forbidden One', type: 'Normal Monster',
      level: 1, attack: 200, defense: 300, description: '',
    };
    const deck = expandUserDeck(Array.from({ length: 40 }, () => exodiaArm), 111);
    expect(deck.filter((card) => card.data.name === exodiaArm.name)).toHaveLength(1);
  });

  it('sets a face-down spell without resolving it, then activates it from the field', () => {
    const match = createForbiddenMemoriesMatch({ playerNickname: 'Tester', opponentId: 'teana', seed: 777 });
    const spell: CardInstance = {
      ...createInstance({
        id: 'hinotama', name: 'Hinotama', type: 'Spell Card', level: 0,
        attack: 0, defense: 0, description: '',
      }, 'hinotama-test'),
    };
    match.player.hand = [spell];

    const setResult = playCardFromHand(match, {
      side: 'PLAYER', handIndex: 0, zoneType: 'SPELL_TRAP', zoneIndex: 0, faceDown: true,
    });
    expect(setResult.success).toBe(true);
    expect(setResult.state.opponent.lifePoints).toBe(8000);
    expect(setResult.state.player.spellTrapZones[0]?.isFaceDown).toBe(true);

    const activation = activateMagicFromZone(setResult.state, 'PLAYER', 0);
    expect(activation.success).toBe(true);
    // Hinotama deals 100, as in Forbidden Memories.
    expect(activation.state.opponent.lifePoints).toBe(7900);
    expect(activation.state.player.spellTrapZones[0]).toBeNull();
    expect(activation.state.player.graveyard[0]?.data.name).toBe('Hinotama');
  });

  it('starts both duelists with 5 cards and 8000 LP', () => {
    const match = createForbiddenMemoriesMatch({ playerNickname: 'Tester', opponentId: 'teana', seed: 123 });
    expect(match.player.lifePoints).toBe(8000);
    expect(match.opponent.lifePoints).toBe(8000);
    expect(match.player.hand).toHaveLength(5);
    expect(match.opponent.hand).toHaveLength(5);
    expect(match.player.deck).toHaveLength(35);
    expect(match.opponent.deck).toHaveLength(35);
  });

  it('allows only one card play per turn', () => {
    const match = createForbiddenMemoriesMatch({ playerNickname: 'Tester', opponentId: 'jono', seed: 555 });
    const monsterIndex = match.player.hand.findIndex((card) => card.data.type.includes('Monster'));
    const card = match.player.hand[monsterIndex];
    const first = playCardFromHand(match, { side: 'PLAYER', handIndex: monsterIndex, zoneType: 'MONSTER', zoneIndex: 0 });
    expect(first.success).toBe(true);
    expect(first.state.player.hasPlayedThisTurn).toBe(true);
    const second = playCardFromHand(first.state, { side: 'PLAYER', handIndex: 0, zoneType: 'MONSTER', zoneIndex: 1 });
    expect(second.success).toBe(false);
    expect(card).toBeDefined();
  });

  it('resolves Attack Position combat and applies the ATK difference to LP', () => {
    const attacker = makeMonster('a', 'Attacker', 1700, 1000);
    const defender = makeMonster('d', 'Defender', 1500, 900);
    const result = declareAttack(makeBattleState(attacker, defender), 0, 0);
    expect(result.success).toBe(true);
    expect(result.state.opponent.lifePoints).toBe(7800);
    expect(result.state.opponent.monsterZones[0]).toBeNull();
    expect(result.state.player.monsterZones[0]?.hasAttacked).toBe(true);
  });

  it('flips a face-down monster face-up when changing it to Attack Position', () => {
    const hiddenMonster = { ...makeMonster('hidden', 'Hidden Monster', 1000, 1000, 'DEFENSE'), isFaceDown: true };
    const match = makeBattleState(hiddenMonster);
    const result = changeMonsterPosition(match, 'PLAYER', 0);

    expect(result.success).toBe(true);
    expect(result.state.player.monsterZones[0]?.position).toBe('ATTACK');
    expect(result.state.player.monsterZones[0]?.isFaceDown).toBe(false);
  });

  it('applies DEF battle damage without destroying a stronger defender', () => {
    const attacker = makeMonster('a', 'Attacker', 1000, 1000);
    const defender = makeMonster('d', 'Defender', 1500, 1500, 'DEFENSE');
    const result = declareAttack(makeBattleState(attacker, defender), 0, 0);
    expect(result.state.player.lifePoints).toBe(7500);
    expect(result.state.player.monsterZones[0]).not.toBeNull();
    expect(result.state.opponent.monsterZones[0]).not.toBeNull();
  });

  it('declares an Exodia victory when all five pieces are in a hand', () => {
    const match = createForbiddenMemoriesMatch({ playerNickname: 'Tester', opponentId: 'teana', seed: 919 });
    const names = [
      'Right Arm of the Forbidden One',
      'Left Arm of the Forbidden One',
      'Right Leg of the Forbidden One',
      'Left Leg of the Forbidden One',
      'Exodia the Forbidden One',
    ];
    match.player.hand = names.map((name, index) => createInstance({
      id: `exodia-${index}`, name, type: 'Normal Monster', level: 1,
      attack: 200, defense: 300, description: '',
    }, `exodia-${index}`));

    const result = endPlayerTurn(match);
    expect(result.state.isGameOver).toBe(true);
    expect(result.state.winner).toBe('PLAYER');
    expect(result.state.winReason).toBe('EXODIA');
  });

  it('handles direct attacks when the opponent has no monsters', () => {
    const attacker = makeMonster('a', 'Attacker', 1200, 1000);
    const result = declareAttack(makeBattleState(attacker), 0);
    expect(result.state.opponent.lifePoints).toBe(6800);
  });

  it('uses the imported FM level for pool cards and zero only for unknown cards', () => {
    const entry = FM_DUELISTS.find((duelist) => duelist.id === 'teana')!.deck[0];
    expect(toFMCardData(entry).level).toBe(1); // Zone Eater
    expect(toFMCardData({ name: 'Not An FM Card', kind: 'MONSTER', attack: 0, defense: 0, weight: 1 }).level).toBe(0);
    expect((createInstance(toFMCardData(entry), 'test').data as any).fmKind).toBe('MONSTER');
  });
});

const handCard = (uid: string, name: string, attack = 0, defense = 0, kind: 'MONSTER' | 'MAGIC' | 'EQUIP' = 'MONSTER'): CardInstance =>
  createInstance(toFMCardData({ name, kind, attack, defense, weight: 1 }), uid);
const withStar = (card: CardInstance, guardianStar: GuardianStar): FMCardInstance => ({ ...card, guardianStar });

describe('Forbidden Memories Guardian Stars in the session', () => {
  it('stores the chosen Guardian Star when a monster is placed', () => {
    const match = makeBattleState(makeMonster('x', 'X', 0, 0));
    match.player.hand = [handCard('bd', 'Baby Dragon', 1200, 700)];

    const result = playCardFromHand(match, { side: 'PLAYER', handIndex: 0, zoneType: 'MONSTER', zoneIndex: 1, guardianStar: 'Sun' });

    expect(result.success).toBe(true);
    expect((result.state.player.monsterZones[1] as FMCardInstance).guardianStar).toBe('Sun');
  });

  it('defaults to the first printed star and rejects a star the card does not have', () => {
    const match = makeBattleState(makeMonster('x', 'X', 0, 0));
    match.player.hand = [handCard('bd', 'Baby Dragon', 1200, 700)];
    expect(getGuardianStarOptions(match.player.hand[0])).toEqual(['Uranus', 'Sun']);

    const invalid = playCardFromHand(match, { side: 'PLAYER', handIndex: 0, zoneType: 'MONSTER', zoneIndex: 1, guardianStar: 'Mars' });
    const placed = playCardFromHand(match, { side: 'PLAYER', handIndex: 0, zoneType: 'MONSTER', zoneIndex: 1 });

    expect(invalid.success).toBe(false);
    expect((placed.state.player.monsterZones[1] as FMCardInstance).guardianStar).toBe('Uranus');
  });

  it('keeps the star after a position change', () => {
    const match = makeBattleState(withStar(makeMonster('a', 'A', 1000, 1000), 'Moon'));
    const result = changeMonsterPosition(match, 'PLAYER', 0);
    expect((result.state.player.monsterZones[0] as FMCardInstance).guardianStar).toBe('Moon');
  });

  it('adds +500 ATK to an attacker with the advantage', () => {
    // 1000 + 500 beats 1200 in Attack Position: 300 damage.
    const attacker = withStar(makeMonster('a', 'A', 1000, 1000), 'Sun');
    const defender = withStar(makeMonster('d', 'D', 1200, 1000), 'Moon');
    const result = declareAttack(makeBattleState(attacker, defender), 0, 0);

    expect(result.state.opponent.monsterZones[0]).toBeNull();
    expect(result.state.opponent.lifePoints).toBe(7700);
  });

  it('adds +500 DEF to a defender with the advantage', () => {
    // 1600 ATK against 1200 + 500 DEF: attacker takes 100.
    const attacker = withStar(makeMonster('a', 'A', 1600, 1000), 'Moon');
    const defender = withStar(makeMonster('d', 'D', 500, 1200, 'DEFENSE'), 'Sun');
    const result = declareAttack(makeBattleState(attacker, defender), 0, 0);

    expect(result.state.opponent.monsterZones[0]).not.toBeNull();
    expect(result.state.player.lifePoints).toBe(7900);
  });

  it('applies no bonus on a tie or across cycles', () => {
    const same = declareAttack(makeBattleState(
      withStar(makeMonster('a', 'A', 1000, 1000), 'Mars'),
      withStar(makeMonster('d', 'D', 1000, 1000), 'Mars'),
    ), 0, 0);
    const crossCycle = declareAttack(makeBattleState(
      withStar(makeMonster('a', 'A', 1000, 1000), 'Sun'),
      withStar(makeMonster('d', 'D', 1200, 1000), 'Mars'),
    ), 0, 0);

    expect(same.state.player.monsterZones[0]).toBeNull();
    expect(same.state.opponent.monsterZones[0]).toBeNull();
    expect(crossCycle.state.player.lifePoints).toBe(7800);
  });

  it('CPU places monsters with their first printed star and gets the bonus when attacking', () => {
    // Kuriboh (300 ATK, first star Mercury) attacks a 600 ATK Sun monster: 300 + 500 wins by 200.
    const trap = (uid: string) => createInstance(toFMCardData({ name: 'Filler Ritual', kind: 'RITUAL', attack: 0, defense: 0, weight: 1 }), uid);
    const state = makeBattleState(withStar(makeMonster('p', 'P', 600, 600), 'Sun'));
    state.opponent.hand = [handCard('k', 'Kuriboh', 300, 200), trap('t1'), trap('t2'), trap('t3'), trap('t4')];
    state.opponent.deck = [trap('t5')];
    state.player.deck = Array.from({ length: 5 }, (_, index) => trap(`pd${index}`));

    const result = endPlayerTurn(state);

    const cpuMonster = result.state.opponent.monsterZones.find(Boolean) as FMCardInstance;
    expect(cpuMonster.data.name).toBe('Kuriboh');
    expect(cpuMonster.guardianStar).toBe('Mercury');
    expect(result.state.player.monsterZones[0]).toBeNull();
    expect(result.state.player.lifePoints).toBe(7800);
  });

  it('applies no bonus to direct attacks', () => {
    const result = declareAttack(makeBattleState(withStar(makeMonster('a', 'A', 1000, 1000), 'Sun')), 0);
    expect(result.state.opponent.lifePoints).toBe(7000);
  });
});

describe('Forbidden Memories fusion in the session', () => {
  const fusionState = (hand: CardInstance[], field?: CardInstance): FMMatchState => {
    const state = makeBattleState(makeMonster('placeholder', 'Placeholder', 0, 0));
    state.player.monsterZones = [field || null, null, null, null, null];
    state.player.hand = hand;
    return state;
  };

  it('fuses hand cards in sequence into an empty zone as the single play of the turn', () => {
    const state = fusionState([handCard('h0', 'Baby Dragon', 1200, 700), handCard('h1', 'Hinotama', 0, 0, 'MAGIC'), handCard('h2', 'Bolt Penguin', 1100, 800)]);

    const result = playFusion(state, { side: 'PLAYER', handIndices: [0, 2], zoneIndex: 2, guardianStar: 'Jupiter' });

    const placed = result.state.player.monsterZones[2] as FMCardInstance;
    expect(result.success).toBe(true);
    expect(placed.data.name).toBe('Thunder Dragon');
    expect(placed.data.attack).toBe(1600);
    expect(placed.guardianStar).toBe('Jupiter');
    expect(placed.isFaceDown).toBe(false);
    expect(result.state.player.hand.map((card) => card.data.name)).toEqual(['Hinotama']);
    expect(result.state.player.graveyard.map((card) => card.uid).sort()).toEqual(['h0', 'h2']);
    expect(result.state.player.hasPlayedThisTurn).toBe(true);
    expect(result.state.log.some((entry) => entry.includes('Baby Dragon + Bolt Penguin = Thunder Dragon'))).toBe(true);
    expect(playFusion(result.state, { side: 'PLAYER', handIndices: [0], zoneIndex: 2 }).success).toBe(false);
  });

  it('fuses a hand card played onto an occupied own monster zone (field monster first)', () => {
    const field = { ...handCard('f', 'Kuriboh', 300, 200), hasAttacked: false };
    const state = fusionState([handCard('h0', 'Skull Servant', 300, 200)], field);

    const result = playCardFromHand(state, { side: 'PLAYER', handIndex: 0, zoneType: 'MONSTER', zoneIndex: 0 });

    expect(result.success).toBe(true);
    expect(result.state.player.monsterZones[0]?.data.name).toBe('Shadow Specter');
    expect((result.state.player.monsterZones[0] as FMCardInstance).guardianStar).toBe('Moon');
    expect(result.state.player.hand).toHaveLength(0);
    expect(result.state.player.graveyard.map((card) => card.uid).sort()).toEqual(['f', 'h0']);
  });

  it('on a failed pair onto the field, sends the field monster to the graveyard and places the hand card', () => {
    const state = fusionState([handCard('h0', 'Zone Eater', 250, 200)], handCard('f', 'Dancing Elf', 300, 200));

    const result = playCardFromHand(state, { side: 'PLAYER', handIndex: 0, zoneType: 'MONSTER', zoneIndex: 0 });

    expect(result.success).toBe(true);
    expect(result.state.player.monsterZones[0]?.uid).toBe('h0');
    expect(result.state.player.graveyard.map((card) => card.uid)).toEqual(['f']);
  });

  it('does not grant a second attack when fusing onto a monster that already attacked', () => {
    const field = { ...handCard('f', 'Kuriboh', 300, 200), hasAttacked: true };
    const state = fusionState([handCard('h0', 'Skull Servant', 300, 200)], field);
    const result = playFusion(state, { side: 'PLAYER', handIndices: [0], zoneIndex: 0 });
    expect(result.state.player.monsterZones[0]?.hasAttacked).toBe(true);
  });

  it('previews without changing state; a failed monster + magic pair keeps the monster', () => {
    const state = fusionState([handCard('h0', 'Kuriboh', 300, 200), handCard('h1', 'Hinotama', 0, 0, 'MAGIC')]);

    const preview = previewFusion(state, { side: 'PLAYER', handIndices: [0, 1], zoneIndex: 1 });
    const result = playFusion(state, { side: 'PLAYER', handIndices: [0, 1], zoneIndex: 1 });

    expect(preview).toMatchObject({ ok: true, fused: false, discardedMaterialIndices: [1] });
    expect(state.player.hand).toHaveLength(2);
    expect(result.success).toBe(true);
    expect(result.state.player.monsterZones[1]?.data.name).toBe('Kuriboh');
    expect(result.state.player.graveyard.map((card) => card.data.name)).toContain('Hinotama');
  });

  it('refuses a sequence whose final card is not a monster', () => {
    const state = fusionState([handCard('h0', 'Flame Swordsman', 1800, 1600), handCard('h1', 'Umi', 0, 0, 'MAGIC')]);
    const result = playFusion(state, { side: 'PLAYER', handIndices: [0, 1], zoneIndex: 1 });
    expect(result.success).toBe(false);
    expect(result.state.player.hand).toHaveLength(2);
  });

  it('rejects duplicated or invalid hand indices', () => {
    const state = fusionState([handCard('h0', 'Kuriboh', 300, 200), handCard('h1', 'Skull Servant', 300, 200)]);
    expect(playFusion(state, { side: 'PLAYER', handIndices: [0, 0], zoneIndex: 1 }).success).toBe(false);
    expect(playFusion(state, { side: 'PLAYER', handIndices: [0, 7], zoneIndex: 1 }).success).toBe(false);
    expect(playFusion(state, { side: 'PLAYER', handIndices: [0, 1], zoneIndex: 9 }).success).toBe(false);
  });

  it('a placed fusion monster fights with its chosen Guardian Star', () => {
    const state = fusionState([handCard('h0', 'Kuriboh', 300, 200), handCard('h1', 'Skull Servant', 300, 200)]);
    state.opponent.monsterZones[0] = withStar(makeMonster('d', 'D', 700, 500), 'Venus');
    const fused = playFusion(state, { side: 'PLAYER', handIndices: [0, 1], zoneIndex: 1, guardianStar: 'Moon' });

    // Shadow Specter 500 + 500 (Moon beats Venus) against 700 ATK.
    const battle = declareAttack(fused.state, 1, 0);

    expect(battle.state.opponent.monsterZones[0]).toBeNull();
    expect(battle.state.opponent.lifePoints).toBe(7700);
  });
});

describe('Forbidden Memories step-by-step CPU turn', () => {
  it('gives the same result as endPlayerTurn', () => {
    for (const seed of [11, 222, 3333]) {
      let match = createForbiddenMemoriesMatch({ playerNickname: 'Tester', opponentId: 'seto', seed });
      const monsterIndex = match.player.hand.findIndex((card) => card.data.type.includes('Monster'));
      if (monsterIndex >= 0) match = playCardFromHand(match, { side: 'PLAYER', handIndex: monsterIndex, zoneType: 'MONSTER', zoneIndex: 0 }).state;
      for (let turn = 0; turn < 4 && !match.isGameOver; turn++) {
        const expected = endPlayerTurn(match).state;
        let stepped = startOpponentTurn(match).state;
        let actions = 0;
        for (;;) {
          const next = opponentNextAction(stepped);
          if (!next.action) break;
          stepped = next.state;
          actions++;
        }
        stepped = finishOpponentTurn(stepped).state;
        expect(stepped).toEqual(expected);
        expect(actions).toBeLessThanOrEqual(15);
        match = expected;
      }
    }
  });

  it('previews combat values with the Guardian Star bonus', () => {
    const state = makeBattleState(withStar(makeMonster('a', 'A', 1000, 1000), 'Sun'), withStar(makeMonster('d', 'D', 900, 1500, 'DEFENSE'), 'Moon'));
    expect(previewBattle(state, 0, 0)).toEqual({
      attackerPower: 1500, defenderPower: 1500, attackerStarBonus: 500, defenderStarBonus: 0, defenderPosition: 'DEFENSE',
    });
    expect(previewBattle(makeBattleState(makeMonster('a', 'A', 1000, 1000)), 0)?.attackerPower).toBe(1000);
  });
});
