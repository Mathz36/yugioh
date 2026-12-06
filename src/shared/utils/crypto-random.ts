/**
 * Cryptographically-backed randomness and deterministic-contract utilities
 * with zero external I/O dependencies.
 */

/**
 * Generates an integer in [0, maxExclusive).
 * Uses Web Crypto API when available, falling back to Math.random.
 */
export function getRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(`maxExclusive must be a positive integer, received ${maxExclusive}.`);
  }

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return buffer[0] % maxExclusive;
  }

  return Math.floor(Math.random() * maxExclusive);
}

/**
 * Returns a shuffled shallow copy of the array using multi-pass Fisher-Yates
 * backed by high-entropy randomness (simulating competitive riffle/wash shuffles).
 */
export function shuffleWithEntropy<T>(array: readonly T[], passes = 3): T[] {
  const arr = [...array];
  const safePasses = Math.max(1, Math.floor(passes));

  for (let pass = 0; pass < safePasses; pass++) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = getRandomInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  return arr;
}

/**
 * Generates a RFC-4122 v4 UUID string using crypto.randomUUID when available.
 */
export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
