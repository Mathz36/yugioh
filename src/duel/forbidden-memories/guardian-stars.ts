/**
 * Forbidden Memories Guardian Stars.
 *
 * Relationships: sg4e/YGOFM-gamedata `GuardianStar.java` (MIT), identical to the
 * chart in wallasace/yugioh-fm-fusion `data/guardian-stars.js` (MIT). Two
 * independent cycles; each star beats exactly one star of its own cycle:
 *   Sun > Moon > Venus > Mercury > Sun
 *   Mars > Jupiter > Saturn > Uranus > Pluto > Neptune > Mars
 * Stars from different cycles never interact.
 *
 * Bonus: the monster whose star beats the opponent's gets +500 ATK and +500 DEF
 * for that battle only; the other monster receives no separate penalty
 * (wallasace/yugioh-fm-fusion `data/FUSION_RULES.md`, section c).
 */

export type GuardianStar =
  | 'Sun' | 'Moon' | 'Venus' | 'Mercury'
  | 'Mars' | 'Jupiter' | 'Saturn' | 'Uranus' | 'Pluto' | 'Neptune';

export type GuardianStarAdvantage = 'ADVANTAGE' | 'DISADVANTAGE' | 'NEUTRAL';

export const GUARDIAN_STARS: readonly GuardianStar[] = [
  'Sun', 'Moon', 'Venus', 'Mercury', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Pluto', 'Neptune',
];

export const GUARDIAN_STAR_BONUS = 500;

const BEATS: Readonly<Record<GuardianStar, GuardianStar>> = {
  Sun: 'Moon',
  Moon: 'Venus',
  Venus: 'Mercury',
  Mercury: 'Sun',
  Mars: 'Jupiter',
  Jupiter: 'Saturn',
  Saturn: 'Uranus',
  Uranus: 'Pluto',
  Pluto: 'Neptune',
  Neptune: 'Mars',
};

export const isGuardianStar = (value: unknown): value is GuardianStar =>
  typeof value === 'string' && (GUARDIAN_STARS as readonly string[]).includes(value);

/** Relationship of `own` against `rival`. Missing stars (non-monsters, unknown cards) are neutral. */
export const getGuardianStarAdvantage = (
  own: GuardianStar | null | undefined,
  rival: GuardianStar | null | undefined
): GuardianStarAdvantage => {
  if (!own || !rival) return 'NEUTRAL';
  if (BEATS[own] === rival) return 'ADVANTAGE';
  if (BEATS[rival] === own) return 'DISADVANTAGE';
  return 'NEUTRAL';
};

/** Battle-only bonus applied to both ATK and DEF of the monster holding `own`. */
export const getGuardianStarBonus = (
  own: GuardianStar | null | undefined,
  rival: GuardianStar | null | undefined
): number => (getGuardianStarAdvantage(own, rival) === 'ADVANTAGE' ? GUARDIAN_STAR_BONUS : 0);

/** The star that `star` beats and the star it loses to (for HUD display). */
export const getGuardianStarRelations = (star: GuardianStar): { beats: GuardianStar; losesTo: GuardianStar } => ({
  beats: BEATS[star],
  losesTo: GUARDIAN_STARS.find((other) => BEATS[other] === star)!,
});
