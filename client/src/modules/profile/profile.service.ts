import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_SUMMONER_ICONS,
  DEFAULT_SUMMONER_ICON_ID,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  type LoadIconsResult,
  type NicknameAvailabilityResult,
  type SummonerIconModel,
  type UpdateProfileParams,
  type UpdateProfileResult,
  type UserProfileModel,
} from './profile.types';
import {
  buildUniqueFallbackNickname,
  escapeLikePattern,
  normalizeNickname,
  resolveSummonerIconById,
  resolveSummonerIconImageUrl,
  validateNickname,
} from './profile.validator';
import {
  getCachedProfile,
  migrateLocalNicknameKeys,
  saveCachedProfile,
} from './profile.cache';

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

    if (
      errText.includes('nickname_already_taken') ||
      errText.includes('23505') ||
      errText.includes('unique')
    ) {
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
