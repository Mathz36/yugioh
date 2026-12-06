/**
 * Forbidden Memories duel rank (POW/TEC) and Star Chip reward.
 *
 * Rules follow the community-documented scoring of the original game: a duel
 * starts at 50 points, the victory condition adjusts it, and ten counters add
 * or remove points by bracket. 80+ is S/A-POW, 0-19 is S/A-TEC.
 * Only the facts (brackets and values) are used; no code was copied.
 */

export type FMVictoryCondition = 'LIFE_POINTS' | 'DECK_OUT' | 'EXODIA';
export type FMRankLetter = 'S' | 'A' | 'B' | 'C' | 'D';
export type FMRankStyle = 'POW' | 'TEC';

/** Counters the player accumulates during one duel. */
export interface FMDuelStats {
  effectiveAttacks: number;
  defensiveWins: number;
  faceDownPlays: number;
  fusions: number;
  equips: number;
  pureMagics: number;
  triggeredTraps: number;
}

export const createDuelStats = (): FMDuelStats => ({
  effectiveAttacks: 0,
  defensiveWins: 0,
  faceDownPlays: 0,
  fusions: 0,
  equips: 0,
  pureMagics: 0,
  triggeredTraps: 0,
});

export interface FMRankInput extends FMDuelStats {
  turns: number;
  remainingCards: number;
  remainingLifePoints: number;
  victory: FMVictoryCondition;
}

export type FMRankCriterion =
  | 'turns'
  | 'effectiveAttacks'
  | 'defensiveWins'
  | 'faceDownPlays'
  | 'fusions'
  | 'equips'
  | 'pureMagics'
  | 'triggeredTraps'
  | 'remainingCards'
  | 'remainingLifePoints';

/** value < thresholds[i] gives points[i]; value >= the last threshold gives the last point value. */
interface Bracket {
  thresholds: [number, number, number, number];
  points: [number, number, number, number, number];
}

export const FM_RANK_BRACKETS: Readonly<Record<FMRankCriterion, Bracket>> = {
  turns: { thresholds: [5, 9, 29, 33], points: [12, 8, 0, -8, -12] },
  effectiveAttacks: { thresholds: [2, 4, 10, 20], points: [4, 2, 0, -2, -4] },
  defensiveWins: { thresholds: [2, 6, 10, 15], points: [0, -10, -20, -30, -40] },
  faceDownPlays: { thresholds: [1, 11, 21, 31], points: [0, -2, -4, -6, -8] },
  fusions: { thresholds: [1, 5, 10, 15], points: [4, 0, -4, -8, -12] },
  equips: { thresholds: [1, 5, 10, 15], points: [4, 0, -4, -8, -12] },
  pureMagics: { thresholds: [1, 4, 7, 10], points: [2, -4, -8, -12, -16] },
  triggeredTraps: { thresholds: [1, 3, 5, 7], points: [2, -8, -16, -24, -32] },
  remainingCards: { thresholds: [4, 8, 28, 32], points: [-7, -5, 0, 12, 15] },
  remainingLifePoints: { thresholds: [100, 1000, 7000, 8000], points: [-7, -5, 0, 4, 6] },
};

export const FM_RANK_BASE_POINTS = 50;

export const FM_VICTORY_POINTS: Readonly<Record<FMVictoryCondition, number>> = {
  LIFE_POINTS: 2,
  DECK_OUT: -40,
  EXODIA: 40,
};

/** Star Chips per rank letter; POW and TEC pay the same. A loss pays nothing. */
export const FM_STARCHIPS_BY_RANK: Readonly<Record<FMRankLetter, number>> = { S: 5, A: 4, B: 3, C: 2, D: 1 };

export const bracketPoints = (criterion: FMRankCriterion, value: number): number => {
  const { thresholds, points } = FM_RANK_BRACKETS[criterion];
  const index = thresholds.findIndex((limit) => value < limit);
  return points[index === -1 ? points.length - 1 : index];
};

export interface FMRankResult {
  points: number;
  letter: FMRankLetter;
  style: FMRankStyle;
  starchips: number;
  victoryPoints: number;
  breakdown: { criterion: FMRankCriterion; value: number; points: number }[];
}

/** Rank letter and style for a final score (clamped to 0..99). */
export const rankFromPoints = (points: number): { letter: FMRankLetter; style: FMRankStyle } => {
  const score = Math.max(0, Math.min(99, points));
  if (score >= 50) {
    const letter: FMRankLetter = score >= 90 ? 'S' : score >= 80 ? 'A' : score >= 70 ? 'B' : score >= 60 ? 'C' : 'D';
    return { letter, style: 'POW' };
  }
  const letter: FMRankLetter = score < 10 ? 'S' : score < 20 ? 'A' : score < 30 ? 'B' : score < 40 ? 'C' : 'D';
  return { letter, style: 'TEC' };
};

export const computeDuelRank = (input: FMRankInput): FMRankResult => {
  const criteria = Object.keys(FM_RANK_BRACKETS) as FMRankCriterion[];
  const breakdown = criteria.map((criterion) => {
    const value = input[criterion];
    return { criterion, value, points: bracketPoints(criterion, value) };
  });
  const victoryPoints = FM_VICTORY_POINTS[input.victory];
  const raw = FM_RANK_BASE_POINTS + victoryPoints + breakdown.reduce((sum, item) => sum + item.points, 0);
  const points = Math.max(0, Math.min(99, raw));
  const { letter, style } = rankFromPoints(points);
  return { points, letter, style, starchips: FM_STARCHIPS_BY_RANK[letter], victoryPoints, breakdown };
};
