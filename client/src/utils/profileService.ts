import type { SupabaseClient } from '@supabase/supabase-js';

export const NICKNAME_MIN_LENGTH = 3;
export const NICKNAME_MAX_LENGTH = 24;
export const DEFAULT_SUMMONER_ICON_ID = 'yami-yugi';
export const KAIBA_BOT_ICON_ID = 'seto-kaiba';

/**
 * Allows Latin letters (including PT-BR accents), digits, spaces, underscores, and hyphens.
 * Prevents HTML/script injection and invisible control characters.
 */
const ALLOWED_NICKNAME_PATTERN = /^[A-Za-zÀ-ÖØ-öø-ÿ0-9 _-]+$/;

export interface SummonerIconModel {
  id: string;
  name: string;
  namePt: string;
  description: string;
  category: string;
  imageUrl: string;
  storageImagePath?: string | null;
  isDefault?: boolean;
  sortOrder?: number;
}

export interface UserProfileModel {
  id: string;
  nickname: string;
  summonerIconId: string;
  avatarUrl: string | null;
  updatedAt?: string;
}

export interface NicknameValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export interface NicknameAvailabilityResult {
  available: boolean;
  normalized: string;
  isCurrentNickname?: boolean;
  error?: string;
}

export interface LoadIconsResult {
  icons: SummonerIconModel[];
  source: 'cloud' | 'fallback';
}

export interface UpdateProfileParams {
  userId: string;
  currentNickname: string;
  nextNickname: string;
  nextIconId: string;
  availableIcons?: SummonerIconModel[];
}

export interface UpdateProfileResult {
  success: boolean;
  profile?: UserProfileModel;
  error?: string;
  nicknameTaken?: boolean;
}

/**
 * Official baseline summoner icons mirroring the 7 synced assets in Supabase
 * Storage ('summoner-icons') and 'public.summoner_icons'.
 */
export const DEFAULT_SUMMONER_ICONS: SummonerIconModel[] = [
  {
    id: 'yami-yugi',
    name: 'Yami Yugi',
    namePt: 'Yami Yugi',
    description: 'O Rei dos Jogos, portador do Enigma do Milênio.',
    category: 'DUELIST',
    imageUrl: '/icons/summoner/yami-yugi.png',
    isDefault: true,
    sortOrder: 1,
  },
  {
    id: 'seto-kaiba',
    name: 'Seto Kaiba',
    namePt: 'Seto Kaiba',
    description: 'Presidente da KaibaCorp e mestre dos Dragões Brancos.',
    category: 'DUELIST',
    imageUrl: '/icons/summoner/seto-kaiba.png',
    isDefault: false,
    sortOrder: 2,
  },
  {
    id: 'dark-magician',
    name: 'Dark Magician',
    namePt: 'Mago Negro',
    description: 'O mago definitivo em termos de ataque e defesa.',
    category: 'MONSTER',
    imageUrl: '/icons/summoner/dark-magician.png',
    isDefault: false,
    sortOrder: 3,
  },
  {
    id: 'blue-eyes-white-dragon',
    name: 'Blue-Eyes White Dragon',
    namePt: 'Dragão Branco de Olhos Azuis',
    description: 'Este dragão lendário é uma poderosa máquina de destruição.',
    category: 'MONSTER',
    imageUrl: '/icons/summoner/blue-eyes-white-dragon.png',
    isDefault: false,
    sortOrder: 4,
  },
  {
    id: 'slifer-the-sky-dragon',
    name: 'Slifer the Sky Dragon',
    namePt: 'Slifer, o Dragão Celeste',
    description: 'Os céus se tornam escuros e o trovão ruge com sua chegada.',
    category: 'DIVINE',
    imageUrl: '/icons/summoner/slifer-the-sky-dragon.png',
    isDefault: false,
    sortOrder: 5,
  },
  {
    id: 'obelisk-the-tormentor',
    name: 'Obelisk the Tormentor',
    namePt: 'Obelisco, o Atormentador',
    description: 'Sua descida faz a terra tremer e os ventos uivarem.',
    category: 'DIVINE',
    imageUrl: '/icons/summoner/obelisk-the-tormentor.png',
    isDefault: false,
    sortOrder: 6,
  },
  {
    id: 'winged-dragon-of-ra',
    name: 'The Winged Dragon of Ra',
    namePt: 'O Dragão Alado de Rá',
    description: 'A divindade solar suprema entre os Deuses Egípcios.',
    category: 'DIVINE',
    imageUrl: '/icons/summoner/winged-dragon-of-ra.png',
    isDefault: false,
    sortOrder: 7,
  },
];

/**
 * Resolves the best available image URL for a given summoner icon ID.
 * Prioritizes explicit cloud avatarUrl, then catalog imageUrl, then bundled baseline fallback.
 */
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

/**
 * Normalizes a nickname by trimming outer whitespace and collapsing repeated inner spaces.
 */
export function normalizeNickname(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Validates a duelist nickname strictly for length and allowed character set.
 */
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

/**
 * Escapes LIKE wildcard characters so exact case-insensitive ilike queries match literally.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * Resolves a SummonerIconModel by ID from the provided catalog or baseline fallback.
 */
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

/**
 * Caches the loaded profile in localStorage for instant rendering across reloads.
 */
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

/**
 * Migrates per-nickname localStorage caches (decks and settings) when a user changes nickname
 * so custom decks and preferences remain intact.
 */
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

/**
 * Loads the active summoner icons catalog from Supabase `public.summoner_icons`.
 * Falls back gracefully to DEFAULT_SUMMONER_ICONS when offline or before migration runs.
 */
export async function loadSummonerIcons(
  client: Pick<SupabaseClient, 'from'> | null
): Promise<LoadIconsResult> {
  if (!client) {
    return { icons: [...DEFAULT_SUMMONER_ICONS], source: 'fallback' };
  }

  try {
    const { data, error } = await client
      .from('summoner_icons')
      .select('id, name, name_pt, description, category, image_url, storage_image_path, is_default, sort_order')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    if (error || !Array.isArray(data) || data.length === 0) {
      return { icons: [...DEFAULT_SUMMONER_ICONS], source: 'fallback' };
    }

    const mapped: SummonerIconModel[] = data.map((row: any) => ({
      id: String(row.id),
      name: String(row.name || row.id),
      namePt: String(row.name_pt || row.name || row.id),
      description: String(row.description || ''),
      category: String(row.category || 'CLASSIC').toUpperCase(),
      imageUrl: String(row.image_url || '').trim(),
      storageImagePath: row.storage_image_path ?? null,
      isDefault: Boolean(row.is_default),
      sortOrder: typeof row.sort_order === 'number' ? row.sort_order : 0,
    }));

    return { icons: mapped, source: 'cloud' };
  } catch {
    return { icons: [...DEFAULT_SUMMONER_ICONS], source: 'fallback' };
  }
}

/**
 * Checks globally (case-insensitive) whether a nickname is available in `public.profiles`.
 * Excludes the caller's own profile when `currentUserId` is provided.
 */
export async function checkNicknameAvailability(
  client: Pick<SupabaseClient, 'from' | 'rpc'> | null,
  candidateNickname: string,
  currentUserId?: string,
  currentNickname?: string
): Promise<NicknameAvailabilityResult> {
  const validation = validateNickname(candidateNickname);
  if (!validation.valid) {
    return {
      available: false,
      normalized: validation.normalized,
      error: validation.error,
    };
  }

  if (
    currentNickname &&
    normalizeNickname(currentNickname).toLowerCase() === validation.normalized.toLowerCase()
  ) {
    return {
      available: true,
      normalized: validation.normalized,
      isCurrentNickname: true,
    };
  }

  if (!client) {
    return {
      available: false,
      normalized: validation.normalized,
      error: 'Conexão com o banco indisponível para verificar o nickname.',
    };
  }

  // Primary path: SECURITY DEFINER RPC (works both before and after login, case-insensitive)
  try {
    const { data, error } = await client.rpc('is_nickname_available', {
      candidate_nickname: validation.normalized,
    });

    if (!error && typeof data === 'boolean') {
      return {
        available: data,
        normalized: validation.normalized,
        error: data ? undefined : 'Este nickname já está em uso por outro duelista.',
      };
    }
  } catch {
    // Fall through to direct table check
  }

  // Resilient fallback if migration RPC is not yet deployed on the remote database
  try {
    let query = client
      .from('profiles')
      .select('id')
      .ilike('nickname', escapeLikePattern(validation.normalized))
      .limit(1);

    if (currentUserId) {
      query = query.neq('id', currentUserId);
    }

    const { data, error } = await query;
    if (error) {
      return {
        available: false,
        normalized: validation.normalized,
        error: 'Não foi possível validar a disponibilidade do nickname agora.',
      };
    }

    const isTaken = Array.isArray(data) && data.length > 0;
    return {
      available: !isTaken,
      normalized: validation.normalized,
      error: isTaken ? 'Este nickname já está em uso por outro duelista.' : undefined,
    };
  } catch {
    return {
      available: false,
      normalized: validation.normalized,
      error: 'Erro de conexão ao verificar disponibilidade do nickname.',
    };
  }
}

function buildUniqueFallbackNickname(baseNick: string, userId: string): string {
  const cleanBase = normalizeNickname(baseNick).replace(/[^A-Za-zÀ-ÖØ-öø-ÿ0-9 _-]/g, '') || 'Duelista';
  const suffix = `_${userId.replace(/-/g, '').slice(0, 4)}`;
  const maxBaseLen = Math.max(3, NICKNAME_MAX_LENGTH - suffix.length);
  return `${cleanBase.slice(0, maxBaseLen).trim()}${suffix}`;
}

/**
 * Loads the authenticated user's profile from `public.profiles`.
 * If no profile record exists yet in the database, automatically persists one so the user's
 * nickname is guaranteed to be saved in the database.
 */
export async function loadOrEnsureUserProfile(
  client: Pick<SupabaseClient, 'from' | 'rpc'> | null,
  userId: string,
  fallbackNickname: string
): Promise<UserProfileModel> {
  const cached = getCachedProfile(userId);
  const safeFallbackNick = validateNickname(fallbackNickname).valid
    ? normalizeNickname(fallbackNickname)
    : buildUniqueFallbackNickname(fallbackNickname || 'Duelista', userId);

  if (!client || !userId) {
    return (
      cached || {
        id: userId,
        nickname: safeFallbackNick,
        summonerIconId: DEFAULT_SUMMONER_ICON_ID,
        avatarUrl: null,
      }
    );
  }

  try {
    const { data, error } = await client
      .from('profiles')
      .select('id, nickname, summoner_icon_id, avatar_url, updated_at')
      .eq('id', userId)
      .maybeSingle();

    if (!error && data && data.nickname) {
      const iconId = String(data.summoner_icon_id || DEFAULT_SUMMONER_ICON_ID);
      let resolvedAvatarUrl: string | null = data.avatar_url ?? null;

      // Hydrate cloud image_url from summoner_icons if profile has iconId without cached avatar_url
      if (!resolvedAvatarUrl && iconId) {
        const { data: iconRow } = await client
          .from('summoner_icons')
          .select('image_url')
          .eq('id', iconId)
          .maybeSingle();
        if (iconRow?.image_url) {
          resolvedAvatarUrl = String(iconRow.image_url).trim();
        }
      }

      const profile: UserProfileModel = {
        id: String(data.id),
        nickname: String(data.nickname),
        summonerIconId: iconId,
        avatarUrl: resolveSummonerIconImageUrl(iconId, resolvedAvatarUrl),
        updatedAt: data.updated_at,
      };
      saveCachedProfile(profile);
      return profile;
    }

    // Legacy fallback if column summoner_icon_id does not exist yet on remote DB
    if (error && String(error.message || '').toLowerCase().includes('summoner_icon_id')) {
      const legacyRes = await client
        .from('profiles')
        .select('id, nickname, avatar_url, updated_at')
        .eq('id', userId)
        .maybeSingle();

      if (!legacyRes.error && legacyRes.data && legacyRes.data.nickname) {
        const profile: UserProfileModel = {
          id: String(legacyRes.data.id),
          nickname: String(legacyRes.data.nickname),
          summonerIconId: cached?.summonerIconId || DEFAULT_SUMMONER_ICON_ID,
          avatarUrl: legacyRes.data.avatar_url ?? null,
          updatedAt: legacyRes.data.updated_at,
        };
        saveCachedProfile(profile);
        return profile;
      }
    }

    // Profile missing in DB: ensure it is saved now (resolving collisions with a short suffix)
    const availability = await checkNicknameAvailability(client, safeFallbackNick, userId);
    const nickToPersist = availability.available
      ? safeFallbackNick
      : buildUniqueFallbackNickname(safeFallbackNick, userId);

    const { data: rpcRows, error: rpcError } = await client.rpc('upsert_my_profile', {
      new_nickname: nickToPersist,
      new_icon_id: DEFAULT_SUMMONER_ICON_ID,
    });

    if (!rpcError && Array.isArray(rpcRows) && rpcRows[0]) {
      const row = rpcRows[0];
      const ensured: UserProfileModel = {
        id: String(row.id),
        nickname: String(row.nickname),
        summonerIconId: String(row.summoner_icon_id || DEFAULT_SUMMONER_ICON_ID),
        avatarUrl: row.avatar_url ?? null,
        updatedAt: row.updated_at,
      };
      saveCachedProfile(ensured);
      return ensured;
    }

    // Fallback direct upsert when RPC is not deployed or fails (always persists summoner_icon_id)
    const fallbackAvatarUrl = resolveSummonerIconImageUrl(DEFAULT_SUMMONER_ICON_ID);
    await client.from('profiles').upsert(
      {
        id: userId,
        nickname: nickToPersist,
        summoner_icon_id: DEFAULT_SUMMONER_ICON_ID,
        avatar_url: fallbackAvatarUrl,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    const ensuredFallback: UserProfileModel = {
      id: userId,
      nickname: nickToPersist,
      summonerIconId: cached?.summonerIconId || DEFAULT_SUMMONER_ICON_ID,
      avatarUrl: cached?.avatarUrl ?? fallbackAvatarUrl,
    };
    saveCachedProfile(ensuredFallback);
    return ensuredFallback;
  } catch {
    return (
      cached || {
        id: userId,
        nickname: safeFallbackNick,
        summonerIconId: DEFAULT_SUMMONER_ICON_ID,
        avatarUrl: null,
      }
    );
  }
}

/**
 * Updates the authenticated user's nickname and summoner icon atomically in Supabase,
 * enforcing global case-insensitive nickname uniqueness and migrating local caches.
 */
export async function updateUserProfile(
  client: Pick<SupabaseClient, 'from' | 'rpc' | 'auth'> | null,
  params: UpdateProfileParams
): Promise<UpdateProfileResult> {
  if (!client || !params.userId) {
    return {
      success: false,
      error: 'Faça login em uma conta na nuvem para editar seu perfil.',
    };
  }

  const validation = validateNickname(params.nextNickname);
  if (!validation.valid) {
    return {
      success: false,
      error: validation.error,
    };
  }

  const cleanNick = validation.normalized;
  const cleanIconId = String(params.nextIconId || DEFAULT_SUMMONER_ICON_ID).trim();
  const iconCatalog = params.availableIcons || DEFAULT_SUMMONER_ICONS;
  const selectedIcon = resolveSummonerIconById(cleanIconId, iconCatalog);
  const resolvedAvatarUrl = selectedIcon.imageUrl || null;

  // Pre-check uniqueness before mutating
  const availability = await checkNicknameAvailability(
    client,
    cleanNick,
    params.userId,
    params.currentNickname
  );
  if (!availability.available) {
    return {
      success: false,
      nicknameTaken: availability.error?.includes('já está em uso') ?? false,
      error: availability.error || 'Este nickname já está em uso por outro duelista.',
    };
  }

  let savedProfile: UserProfileModel | null = null;

  // Primary atomic RPC path
  const rpcResult = await client.rpc('upsert_my_profile', {
    new_nickname: cleanNick,
    new_icon_id: cleanIconId,
  });

  if (!rpcResult.error && Array.isArray(rpcResult.data) && rpcResult.data[0]) {
    const row = rpcResult.data[0];
    savedProfile = {
      id: String(row.id),
      nickname: String(row.nickname),
      summonerIconId: String(row.summoner_icon_id || cleanIconId),
      avatarUrl: row.avatar_url ?? resolvedAvatarUrl,
      updatedAt: row.updated_at,
    };
  } else if (rpcResult.error) {
    const errText = `${rpcResult.error.code || ''} ${rpcResult.error.message || ''}`.toLowerCase();

    if (errText.includes('nickname_already_taken') || errText.includes('23505') || errText.includes('unique')) {
      return {
        success: false,
        nicknameTaken: true,
        error: 'Este nickname já está em uso por outro duelista. Escolha outro nome.',
      };
    }

    if (errText.includes('invalid_nickname_length')) {
      return {
        success: false,
        error: `O nickname deve ter entre ${NICKNAME_MIN_LENGTH} e ${NICKNAME_MAX_LENGTH} caracteres.`,
      };
    }

    if (errText.includes('invalid_summoner_icon')) {
      return {
        success: false,
        error: 'O ícone de invocador selecionado não está disponível no catálogo.',
      };
    }

    // Fallback direct upsert (always writes summoner_icon_id + avatar_url to public.profiles)
    let directRes = await client
      .from('profiles')
      .upsert(
        {
          id: params.userId,
          nickname: cleanNick,
          summoner_icon_id: cleanIconId,
          avatar_url: resolvedAvatarUrl,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select('id, nickname, summoner_icon_id, avatar_url, updated_at')
      .single();

    // Legacy retry only if remote DB genuinely lacks the summoner_icon_id column
    if (
      directRes.error &&
      String(directRes.error.message || '').toLowerCase().includes('summoner_icon_id')
    ) {
      directRes = await client
        .from('profiles')
        .upsert(
          {
            id: params.userId,
            nickname: cleanNick,
            avatar_url: resolvedAvatarUrl,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        )
        .select('id, nickname, avatar_url, updated_at')
        .single();
    }

    if (directRes.error) {
      const directErr = `${directRes.error.code || ''} ${directRes.error.message || ''}`.toLowerCase();
      if (directErr.includes('23505') || directErr.includes('unique')) {
        return {
          success: false,
          nicknameTaken: true,
          error: 'Este nickname já está em uso por outro duelista. Escolha outro nome.',
        };
      }
      return {
        success: false,
        error: 'Não foi possível salvar seu perfil no banco de dados. Tente novamente.',
      };
    }

    savedProfile = {
      id: String(directRes.data?.id || params.userId),
      nickname: String(directRes.data?.nickname || cleanNick),
      summonerIconId: String((directRes.data as any)?.summoner_icon_id || cleanIconId),
      avatarUrl: directRes.data?.avatar_url ?? resolvedAvatarUrl,
      updatedAt: directRes.data?.updated_at,
    };
  }

  if (!savedProfile) {
    return {
      success: false,
      error: 'Resposta inesperada ao atualizar o perfil.',
    };
  }

  // Sync auth metadata so session refreshes reflect the new nickname & summoner icon
  try {
    await client.auth.updateUser({
      data: {
        nickname: savedProfile.nickname,
        summoner_icon_id: savedProfile.summonerIconId,
        avatar_url: savedProfile.avatarUrl,
      },
    });
  } catch {
    // Non-blocking: DB profile is the source of truth
  }

  migrateLocalNicknameKeys(params.currentNickname, savedProfile.nickname);
  saveCachedProfile(savedProfile);

  return {
    success: true,
    profile: savedProfile,
  };
}
