import { DEFAULT_SUMMONER_ICON_ID, type UserProfileModel } from './profile.types';
import { normalizeNickname } from './profile.validator';

export function saveCachedProfile(profile: UserProfileModel): void {
  if (typeof window === 'undefined' || !window.localStorage || !profile?.id) return;
  try {
    window.localStorage.setItem(`ygo_profile_cache_${profile.id}`, JSON.stringify(profile));
    window.localStorage.setItem('ygo_last_nickname', profile.nickname);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCachedProfile(userId?: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage || !userId) return;
  try {
    window.localStorage.removeItem(`ygo_profile_cache_${userId}`);
  } catch {
    // Ignore storage access errors
  }
}

export function getCachedProfile(userId?: string | null): UserProfileModel | null {
  if (typeof window === 'undefined' || !window.localStorage || !userId) return null;
  try {
    const raw = window.localStorage.getItem(`ygo_profile_cache_${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfileModel>;
    if (!parsed || typeof parsed.nickname !== 'string') return null;
    return {
      id: userId,
      nickname: parsed.nickname,
      summonerIconId: parsed.summonerIconId || DEFAULT_SUMMONER_ICON_ID,
      avatarUrl: parsed.avatarUrl ?? null,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export function migrateLocalNicknameKeys(oldNickname: string, newNickname: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;

  const oldKey = normalizeNickname(oldNickname).toLowerCase();
  const newKey = normalizeNickname(newNickname).toLowerCase();
  if (!oldKey || !newKey || oldKey === newKey) return;

  const prefixes = ['ygo_decks_', 'ygo_settings_'];
  for (const prefix of prefixes) {
    try {
      const fromKey = `${prefix}${oldKey}`;
      const toKey = `${prefix}${newKey}`;
      const existingData = window.localStorage.getItem(fromKey);
      if (existingData !== null && window.localStorage.getItem(toKey) === null) {
        window.localStorage.setItem(toKey, existingData);
        window.localStorage.removeItem(fromKey);
      }
    } catch {
      // Ignore storage access errors
    }
  }
}
