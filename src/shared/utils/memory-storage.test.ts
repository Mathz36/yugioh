import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './memory-storage.js';

describe('MemoryStorage shared utility', () => {
  it('stores, retrieves, and removes key-value entries accurately', () => {
    // Arrange
    const storage = new MemoryStorage();

    // Act
    const initial = storage.getItem('deck_key');
    storage.setItem('deck_key', '{"activeDeckId":"yugi"}');
    const saved = storage.getItem('deck_key');
    storage.removeItem('deck_key');
    const afterRemove = storage.getItem('deck_key');

    // Assert
    expect(initial).toBeNull();
    expect(saved).toBe('{"activeDeckId":"yugi"}');
    expect(afterRemove).toBeNull();
  });

  it('isolates data between distinct MemoryStorage instances', () => {
    // Arrange
    const storageA = new MemoryStorage();
    const storageB = new MemoryStorage();

    // Act
    storageA.setItem('shared_key', 'value_a');

    // Assert
    expect(storageA.getItem('shared_key')).toBe('value_a');
    expect(storageB.getItem('shared_key')).toBeNull();
  });
});
