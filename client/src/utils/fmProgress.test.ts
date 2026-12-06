import { beforeEach, describe, expect, it } from 'vitest';
import { getDuelistRecord, loadFMProgress, recordFMDuel } from './fmProgress';
import { computeDuelRank, createDuelStats } from '@duel/forbidden-memories/rank';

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

  it('starts empty for a new nickname', () => {
    expect(loadFMProgress('Leo')).toEqual({ starchips: 0, duels: {} });
  });

  it('adds Star Chips on a win and counts a loss without chips', () => {
    // Arrange
    const win = rankOf(3);
    // Act
    recordFMDuel('Leo', 'teana', win);
    const after = recordFMDuel('Leo', 'teana', null);
    // Assert
    expect(after.starchips).toBe(win.starchips);
    expect(getDuelistRecord(after, 'teana')).toMatchObject({ wins: 1, losses: 1, bestRank: { letter: win.letter } });
    expect(loadFMProgress('leo')).toEqual(after);
  });

  it('keeps the best rank letter', () => {
    const good = rankOf(3);
    const worse = rankOf(40);
    recordFMDuel('Leo', 'jono', good);
    const after = recordFMDuel('Leo', 'jono', worse);
    expect(getDuelistRecord(after, 'jono').bestRank?.letter).toBe(good.letter);
    expect(after.starchips).toBe(good.starchips + worse.starchips);
  });

  it('recovers from corrupted storage', () => {
    localStorage.setItem('ygo_fm_progress_leo', '{bad');
    expect(loadFMProgress('Leo')).toEqual({ starchips: 0, duels: {} });
  });
});
