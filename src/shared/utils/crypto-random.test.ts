import { describe, expect, it } from 'vitest';
import {
  generateUuid,
  getRandomInt,
  shuffleWithEntropy,
} from './crypto-random.js';

describe('crypto-random shared utilities', () => {
  it('getRandomInt returns integers strictly within [0, maxExclusive)', () => {
    // Arrange
    const maxExclusive = 10;
    const samples: number[] = [];

    // Act
    for (let i = 0; i < 50; i++) {
      samples.push(getRandomInt(maxExclusive));
    }

    // Assert
    for (const value of samples) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(maxExclusive);
    }
  });

  it('getRandomInt throws RangeError when maxExclusive is not a positive integer', () => {
    // Arrange
    const invalidInputs = [0, -5, 1.5, Number.NaN];

    // Act & Assert
    for (const invalid of invalidInputs) {
      expect(() => getRandomInt(invalid)).toThrow(RangeError);
    }
  });

  it('shuffleWithEntropy preserves all elements without mutating the original array', () => {
    // Arrange
    const original = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const snapshot = [...original];

    // Act
    const shuffled = shuffleWithEntropy(original, 3);

    // Assert
    expect(original).toEqual(snapshot);
    expect(shuffled).not.toBe(original);
    expect(shuffled).toHaveLength(original.length);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(original);
  });

  it('generateUuid returns a valid RFC-4122 v4 UUID', () => {
    // Arrange
    const uuidV4Regex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    // Act
    const first = generateUuid();
    const second = generateUuid();

    // Assert
    expect(first).toMatch(uuidV4Regex);
    expect(second).toMatch(uuidV4Regex);
    expect(first).not.toBe(second);
  });
});
