import { describe, expect, it } from 'vitest';
import type { CardInstance } from '../../duel/duel-types.js';
import { matchesRaceOrType, resetFieldTransientState } from './effects.utils.js';

function createCardInstance(overrides: Partial<CardInstance['data']> = {}): CardInstance {
  return {
    uid: 'test_card_1',
    data: {
      id: '89631139',
      name: 'Blue-Eyes White Dragon',
      type: 'Normal Monster',
      race: 'Dragon',
      level: 8,
      attack: 3000,
      defense: 2500,
      description: 'Legendary dragon.',
      ...overrides,
    },
    position: 'ATTACK',
    hasAttacked: false,
    hasChangedPositionThisTurn: false,
    turnSummoned: 1,
    monstersDestroyedCount: 0,
    hasAttackedDirectly: false,
    isFaceDown: true,
    tempAtkBoost: 500,
    tempDefBoost: 500,
  };
}

describe('effects.utils pure helpers', () => {
  it('matchesRaceOrType matches monster race accurately and ignores spells/traps', () => {
    // Arrange
    const dragon = createCardInstance({ race: 'Dragon', type: 'Normal Monster' });
    const spell = createCardInstance({
      name: 'Dragon Treasure',
      race: 'Equip',
      type: 'Spell Card',
    });

    // Act & Assert
    expect(matchesRaceOrType(dragon, 'Dragon')).toBe(true);
    expect(matchesRaceOrType(dragon, 'Spellcaster')).toBe(false);
    expect(matchesRaceOrType(spell, 'Dragon')).toBe(false);
  });

  it('resetFieldTransientState clears face-down and temporary stat boosts', () => {
    // Arrange
    const card = createCardInstance();

    // Act
    resetFieldTransientState(card);

    // Assert
    expect(card.isFaceDown).toBe(false);
    expect(card.tempAtkBoost).toBe(0);
    expect(card.tempDefBoost).toBe(0);
  });
});
