import type { FMRankLetter, FMRankResult, FMRankStyle } from '@duel/forbidden-memories/rank';

/** Per-opponent Free Duel record. */
export interface FMDuelistRecord {
  wins: number;
  losses: number;
  /** Best rank letter so far (S-POW and S-TEC both count as S). */
  bestRank: { letter: FMRankLetter; style: FMRankStyle; points: number } | null;
}

/** Star Chip ranking for one nickname (spending comes later). */
export interface FMProgress {
  starchips: number;
  duels: Record<string, FMDuelistRecord>;
}

const storageKey = (nickname?: string): string => {
  const clean = nickname && nickname.trim() ? nickname.trim().toLowerCase() : 'guest';
  return `ygo_fm_progress_${clean}`;
};

const emptyProgress = (): FMProgress => ({ starchips: 0, duels: {} });

const RANK_ORDER: Record<FMRankLetter, number> = { S: 5, A: 4, B: 3, C: 2, D: 1 };

export const loadFMProgress = (nickname?: string): FMProgress => {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey(nickname));
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as Partial<FMProgress>;
    return {
      starchips: Number.isFinite(parsed.starchips) ? Math.max(0, Number(parsed.starchips)) : 0,
      duels: parsed.duels && typeof parsed.duels === 'object' ? parsed.duels : {},
    };
  } catch {
    return emptyProgress();
  }
};

export const getDuelistRecord = (progress: FMProgress, duelistId: string): FMDuelistRecord =>
  progress.duels[duelistId] ?? { wins: 0, losses: 0, bestRank: null };

/** Adds one finished duel; a win adds the rank's Star Chips. Returns the saved progress. */
export const recordFMDuel = (nickname: string | undefined, duelistId: string, rank: FMRankResult | null): FMProgress => {
  const progress = loadFMProgress(nickname);
  const record = { ...getDuelistRecord(progress, duelistId) };
  if (rank) {
    record.wins += 1;
    const best = record.bestRank;
    if (!best || RANK_ORDER[rank.letter] > RANK_ORDER[best.letter]) {
      record.bestRank = { letter: rank.letter, style: rank.style, points: rank.points };
    }
  } else {
    record.losses += 1;
  }
  const next: FMProgress = {
    starchips: progress.starchips + (rank?.starchips ?? 0),
    duels: { ...progress.duels, [duelistId]: record },
  };
  try {
    globalThis.localStorage?.setItem(storageKey(nickname), JSON.stringify(next));
  } catch {
    // Storage full or blocked: the duel result still shows on screen.
  }
  return next;
};
