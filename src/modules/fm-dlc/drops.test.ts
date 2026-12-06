import { describe, expect, it } from 'vitest';
import { FM_DUELISTS } from './duelist-decks.js';
import { getDropPool, getDropPoolType, rollFMDrop } from './drops.js';

describe('Forbidden Memories card drops', () => {
  it('picks the pool by rank band, as in the original', () => {
    expect(getDropPoolType({ letter: 'S', style: 'POW' })).toBe('SAPow');
    expect(getDropPoolType({ letter: 'A', style: 'POW' })).toBe('SAPow');
    expect(getDropPoolType({ letter: 'S', style: 'TEC' })).toBe('SATec');
    expect(getDropPoolType({ letter: 'B', style: 'POW' })).toBe('BCD');
    expect(getDropPoolType({ letter: 'D', style: 'TEC' })).toBe('BCD');
  });

  it('has the three pools of every Free Duel opponent, each weighing 2048', () => {
    for (const duelist of FM_DUELISTS) {
      for (const type of ['SAPow', 'BCD', 'SATec'] as const) {
        const total = getDropPool(duelist.id, type).reduce((sum, item) => sum + item.weight, 0);
        expect([duelist.id, type, total]).toEqual([duelist.id, type, 2048]);
      }
    }
  });

  it('draws by weight: the first and last slots of the pool', () => {
    const pool = getDropPool('teana', 'BCD');
    expect(rollFMDrop('teana', { letter: 'C', style: 'POW' }, () => 0)?.id).toBe(pool[0].card.id);
    expect(rollFMDrop('teana', { letter: 'C', style: 'POW' }, () => 0.999999)?.id).toBe(pool[pool.length - 1].card.id);
  });
});
