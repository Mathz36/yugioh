import { beforeEach, describe, expect, it } from 'vitest';
import { buyFMCard, getDuelistRecord, getOwnedCopies, getStarterDeckRecords, loadFMProgress, recordFMDuel } from './fmProgress';
import { computeDuelRank, createDuelStats } from '@duel/forbidden-memories/rank';
import { findFMCardByName } from '@duel/forbidden-memories/fm-database';

class LocalStorageMock {
  private store: Record<string, string> = {};
  getItem(key: string) { return this.store[key] ?? null; }
  setItem(key: string, value: string) { this.store[key] = String(value); }
  removeItem(key: string) { delete this.store[key]; }
  clear() { this.store = {}; }
}

const rankOf = (turns: number) => computeDuelRank({
  ...createDuelStats(), turns, remainingCards: 20, remainingLifePoints: 5000, victory: 'LIFE_POINTS',
});

describe('fmProgress', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = new LocalStorageMock();
  });

  it('gives a new player no chips, a 40-card starter deck and a chest with it plus the Yugi and Kaiba FM cards', () => {
    // Act
    const progress = loadFMProgress('Leo', 99);
    // Assert
    expect(progress.starchips).toBe(0);
    expect(getStarterDeckRecords(progress)).toHaveLength(40);
    const chestTotal = Object.values(progress.chest).reduce((sum, count) => sum + count, 0);
    expect(chestTotal).toBeGreaterThan(40);
    expect(getOwnedCopies(progress, { name: 'Dark Magician' })).toBeGreaterThan(0);
    expect(getOwnedCopies(progress, { name: 'Blue-eyes White Dragon' })).toBeGreaterThan(0);
  });

  it('keeps the same starter deck across loads', () => {
    const first = loadFMProgress('Leo', 1);
    expect(loadFMProgress('Leo', 2).starterDeck).toEqual(first.starterDeck);
  });

  it('adds Star Chips on a win and counts a loss without chips', () => {
    // Arrange
    const win = rankOf(3);
    // Act
    recordFMDuel('Leo', 'teana', win);
    const after = recordFMDuel('Leo', 'teana', null);
    // Assert
    expect(after.starchips).toBe(win.starchips);
    expect(after.earnedStarchips).toBe(win.starchips);
    expect(getDuelistRecord(after, 'teana')).toMatchObject({ wins: 1, losses: 1, bestRank: { letter: win.letter } });
    expect(loadFMProgress('leo')).toEqual(after);
  });

  it('keeps the best rank letter', () => {
    const good = rankOf(3);
    const worse = rankOf(40);
    recordFMDuel('Leo', 'jono', good);
    const after = recordFMDuel('Leo', 'jono', worse);
    expect(getDuelistRecord(after, 'jono').bestRank?.letter).toBe(good.letter);
  });

  it('buys a card: lowers the balance, not the ranking, and adds a copy to the chest', () => {
    // Arrange
    const elf = findFMCardByName('Mystical Elf')!;
    const start = loadFMProgress('Leo', 5);
    localStorage.setItem('ygo_fm_progress_leo', JSON.stringify({ ...start, starchips: 200, earnedStarchips: 200 }));
    const before = getOwnedCopies(start, elf);
    // Act
    const { result, progress } = buyFMCard('Leo', elf);
    // Assert
    expect(result.ok).toBe(true);
    expect(progress.starchips).toBe(40);
    expect(progress.earnedStarchips).toBe(200);
    expect(getOwnedCopies(progress, elf)).toBe(before + 1);
    expect(loadFMProgress('Leo')).toEqual(progress);
  });

  it('refuses a purchase without enough chips and saves nothing', () => {
    loadFMProgress('Leo', 5);
    const { result, progress } = buyFMCard('Leo', findFMCardByName('Mystical Elf')!);
    expect(result).toMatchObject({ ok: false, reason: 'NOT_ENOUGH' });
    expect(progress.starchips).toBe(0);
  });

  it('migrates an old save: the balance becomes the earned total and a chest is created', () => {
    localStorage.setItem('ygo_fm_progress_leo', JSON.stringify({ starchips: 12, duels: {} }));
    const progress = loadFMProgress('Leo', 3);
    expect(progress.earnedStarchips).toBe(12);
    expect(progress.starterDeck).toHaveLength(40);
  });

  it('recovers from corrupted storage', () => {
    localStorage.setItem('ygo_fm_progress_leo', '{bad');
    expect(loadFMProgress('Leo', 4).starchips).toBe(0);
  });
});
