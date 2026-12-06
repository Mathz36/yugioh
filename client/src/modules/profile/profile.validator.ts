import {
  DEFAULT_SUMMONER_ICONS,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  type NicknameValidationResult,
  type SummonerIconModel,
} from './profile.types';

/**
 * Allows Latin letters (including PT-BR accents), digits, spaces, underscores, and hyphens.
 * Prevents HTML/script injection and invisible control characters.
 */
const ALLOWED_NICKNAME_PATTERN = /^[A-Za-zÀ-ÖØ-öø-ÿ0-9 _-]+$/;

export function normalizeNickname(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function validateNickname(raw: string): NicknameValidationResult {
  const normalized = normalizeNickname(raw);

  if (!normalized) {
    return {
      valid: false,
      normalized,
      error: 'Informe um nickname de duelista.',
    };
  }

  if (normalized.length < NICKNAME_MIN_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `O nickname deve ter no mínimo ${NICKNAME_MIN_LENGTH} caracteres.`,
    };
  }

  if (normalized.length > NICKNAME_MAX_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `O nickname deve ter no máximo ${NICKNAME_MAX_LENGTH} caracteres.`,
    };
  }

  if (!ALLOWED_NICKNAME_PATTERN.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use apenas letras, números, espaços, hífen (-) ou sublinhado (_).',
    };
  }

  return { valid: true, normalized };
}

export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function resolveSummonerIconById(
  iconId?: string | null,
  catalog: SummonerIconModel[] = DEFAULT_SUMMONER_ICONS
): SummonerIconModel {
  const cleanId = String(iconId || '').trim();
  const found =
    catalog.find((icon) => icon.id === cleanId) ||
    DEFAULT_SUMMONER_ICONS.find((icon) => icon.id === cleanId);
  return found || catalog[0] || DEFAULT_SUMMONER_ICONS[0];
}

export function resolveSummonerIconImageUrl(
  iconId?: string | null,
  explicitAvatarUrl?: string | null,
  catalog: SummonerIconModel[] = DEFAULT_SUMMONER_ICONS
): string | null {
  const cleanExplicit = String(explicitAvatarUrl || '').trim();
  if (cleanExplicit) return cleanExplicit;

  const resolved = resolveSummonerIconById(iconId, catalog);
  const cleanCatalogUrl = String(resolved?.imageUrl || '').trim();
  return cleanCatalogUrl || null;
}

export function buildUniqueFallbackNickname(baseNick: string, userId: string): string {
  const cleanBase =
    normalizeNickname(baseNick).replace(/[^A-Za-zÀ-ÖØ-öø-ÿ0-9 _-]/g, '') || 'Duelista';
  const suffix = `_${userId.replace(/-/g, '').slice(0, 4)}`;
  const maxBaseLen = Math.max(3, NICKNAME_MAX_LENGTH - suffix.length);
  return `${cleanBase.slice(0, maxBaseLen).trim()}${suffix}`;
}
