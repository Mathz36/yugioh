import { describe, expect, it } from 'vitest';
import {
  canonicalizeStarterDeckId,
  isStarterDeckId,
  isSupabaseEligibleUserId,
  normalizeUserId,
  validateAndSanitizeDeckName,
} from './decks.validator.js';
import {
  LEGACY_STARTER_KAIBA_ID,
  LEGACY_STARTER_YUGI_ID,
  STARTER_KAIBA_DECK_ID,
  STARTER_YUGI_DECK_ID,
} from './decks.types.js';

describe('decks.validator pure functions', () => {
  it('normalizes blank user IDs to guest and trims valid ones', () => {
    // Arrange & Act & Assert
    expect(normalizeUserId('   ')).toBe('guest');
    expect(normalizeUserId('  duelist-42  ')).toBe('duelist-42');
  });

  it('canonicalizes legacy starter deck IDs and identifies starter decks', () => {
    // Arrange & Act & Assert
    expect(canonicalizeStarterDeckId(LEGACY_STARTER_YUGI_ID)).toBe(STARTER_YUGI_DECK_ID);
    expect(canonicalizeStarterDeckId(LEGACY_STARTER_KAIBA_ID)).toBe(STARTER_KAIBA_DECK_ID);
    expect(isStarterDeckId(LEGACY_STARTER_YUGI_ID)).toBe(true);
    expect(isStarterDeckId('custom-deck-1')).toBe(false);
  });

  it('allows Supabase only for valid non-guest UUIDs', () => {
    // Arrange
    const validUuid = '123e4567-e89b-42d3-a456-426614174000';

    // Act & Assert
    expect(isSupabaseEligibleUserId(validUuid)).toBe(true);
    expect(isSupabaseEligibleUserId('guest')).toBe(false);
    expect(isSupabaseEligibleUserId('guest-123')).toBe(false);
    expect(isSupabaseEligibleUserId('not-a-uuid')).toBe(false);
  });

  it('sanitizes control characters and rejects empty or overly long deck names', () => {
    // Arrange
    const dirtyName = '  \u0000Dark\u001F Deck  ';
    const longName = 'A'.repeat(61);

    // Act & Assert
    expect(validateAndSanitizeDeckName(dirtyName)).toBe('Dark Deck');
    expect(() => validateAndSanitizeDeckName('   ')).toThrow();
    expect(() => validateAndSanitizeDeckName(longName)).toThrow();
  });
});
