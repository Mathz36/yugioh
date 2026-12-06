import { describe, expect, it } from 'vitest';
import {
  GUARDIAN_STARS,
  GUARDIAN_STAR_BONUS,
  getGuardianStarAdvantage,
  getGuardianStarBonus,
  type GuardianStar,
} from './guardian-stars.js';

const FOUR_CYCLE: GuardianStar[] = ['Sun', 'Moon', 'Venus', 'Mercury'];
const SIX_CYCLE: GuardianStar[] = ['Mars', 'Jupiter', 'Saturn', 'Uranus', 'Pluto', 'Neptune'];

describe('Guardian Stars', () => {
  it.each([
    ['Sun', 'Moon'], ['Moon', 'Venus'], ['Venus', 'Mercury'], ['Mercury', 'Sun'],
    ['Mars', 'Jupiter'], ['Jupiter', 'Saturn'], ['Saturn', 'Uranus'],
    ['Uranus', 'Pluto'], ['Pluto', 'Neptune'], ['Neptune', 'Mars'],
  ] as [GuardianStar, GuardianStar][])('%s has the advantage over %s and gets +500', (strong, weak) => {
    // Arrange / Act / Assert
    expect(getGuardianStarAdvantage(strong, weak)).toBe('ADVANTAGE');
    expect(getGuardianStarBonus(strong, weak)).toBe(500);
  });

  it.each([
    ['Moon', 'Sun'], ['Sun', 'Mercury'], ['Jupiter', 'Mars'], ['Mars', 'Neptune'],
  ] as [GuardianStar, GuardianStar][])('%s is at a disadvantage against %s and gets no bonus or penalty', (weak, strong) => {
    expect(getGuardianStarAdvantage(weak, strong)).toBe('DISADVANTAGE');
    expect(getGuardianStarBonus(weak, strong)).toBe(0);
  });

  it('treats identical stars as a tie', () => {
    for (const star of GUARDIAN_STARS) {
      expect(getGuardianStarAdvantage(star, star)).toBe('NEUTRAL');
      expect(getGuardianStarBonus(star, star)).toBe(0);
    }
  });

  it('never relates stars from different cycles', () => {
    for (const a of FOUR_CYCLE) {
      for (const b of SIX_CYCLE) {
        expect(getGuardianStarAdvantage(a, b)).toBe('NEUTRAL');
        expect(getGuardianStarAdvantage(b, a)).toBe('NEUTRAL');
      }
    }
  });

  it('treats non-opposite stars of the same cycle as neutral', () => {
    expect(getGuardianStarAdvantage('Sun', 'Venus')).toBe('NEUTRAL');
    expect(getGuardianStarAdvantage('Mars', 'Uranus')).toBe('NEUTRAL');
  });

  it('gives every star exactly one strength and one weakness', () => {
    for (const star of GUARDIAN_STARS) {
      expect(GUARDIAN_STARS.filter((other) => getGuardianStarAdvantage(star, other) === 'ADVANTAGE')).toHaveLength(1);
      expect(GUARDIAN_STARS.filter((other) => getGuardianStarAdvantage(star, other) === 'DISADVANTAGE')).toHaveLength(1);
    }
  });

  it('is neutral when a star is missing (non-monster or unknown card)', () => {
    expect(getGuardianStarAdvantage(undefined, 'Sun')).toBe('NEUTRAL');
    expect(getGuardianStarBonus('Sun', null)).toBe(0);
    expect(GUARDIAN_STAR_BONUS).toBe(500);
  });
});

describe('getGuardianStarRelations', () => {
  it('returns what a star beats and what beats it', async () => {
    const { getGuardianStarRelations } = await import('./guardian-stars.js');
    expect(getGuardianStarRelations('Sun')).toEqual({ beats: 'Moon', losesTo: 'Mercury' });
    expect(getGuardianStarRelations('Mars')).toEqual({ beats: 'Jupiter', losesTo: 'Neptune' });
  });
});
