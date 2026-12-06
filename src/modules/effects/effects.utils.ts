import type { CardInstance, PlayerDuelState } from '../../duel/duel-types.js';

/**
 * Checks whether a monster card matches the given race condition (e.g. race === 'Dragon').
 * Prioritizes explicit `card.data.race` metadata and ignores Spell/Trap cards.
 */
export function matchesRaceOrType(card: CardInstance, targetRace: string): boolean {
  const typeLower = (card.data.type || '').toLowerCase();
  if (
    typeLower.includes('spell') ||
    typeLower.includes('mágica') ||
    typeLower.includes('trap') ||
    typeLower.includes('armadilha')
  ) {
    return false;
  }

  const normRace = targetRace.toLowerCase();
  const race = (card.data.race || '').toLowerCase();
  if (race) {
    return race === normRace;
  }

  const name = (card.data.name || '').toLowerCase();
  return name.includes(normRace) || typeLower.includes(normRace);
}

/**
 * Clears transient on-field state when a monster leaves the field.
 */
export function resetFieldTransientState(card: CardInstance): void {
  card.isFaceDown = false;
  card.tempAtkBoost = 0;
  card.tempDefBoost = 0;
  card.equippedCards = [];
}

/**
 * Moves a monster from a player's monster zone into their graveyard and records its UID.
 */
export function sendMonsterToGraveyard(
  destroyedCardUids: string[],
  monster: CardInstance,
  owner: PlayerDuelState,
  zoneIdx: number
): void {
  destroyedCardUids.push(monster.uid);
  owner.monsterZones[zoneIdx] = null;
  resetFieldTransientState(monster);
  owner.graveyard.push(monster);
}
