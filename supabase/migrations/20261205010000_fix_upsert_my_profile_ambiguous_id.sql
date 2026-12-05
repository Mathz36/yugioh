-- Migration: Fix PostgreSQL 42702 ambiguous "id" in upsert_my_profile RPC
-- Author: engineer-backend
-- Created At: 2026-12-05

CREATE OR REPLACE FUNCTION public.upsert_my_profile(
    new_nickname TEXT,
    new_icon_id TEXT DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    nickname TEXT,
    summoner_icon_id TEXT,
    avatar_url TEXT,
    updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
    caller_id UUID := auth.uid();
    clean_nick TEXT;
    resolved_icon_id TEXT;
    resolved_avatar_url TEXT;
BEGIN
    IF caller_id IS NULL THEN
        RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
    END IF;

    clean_nick := regexp_replace(BTRIM(COALESCE(new_nickname, '')), '\s+', ' ', 'g');

    IF char_length(clean_nick) < 3 OR char_length(clean_nick) > 24 THEN
        RAISE EXCEPTION 'INVALID_NICKNAME_LENGTH';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE LOWER(BTRIM(p.nickname)) = LOWER(clean_nick)
          AND p.id <> caller_id
    ) THEN
        RAISE EXCEPTION 'NICKNAME_ALREADY_TAKEN';
    END IF;

    IF new_icon_id IS NOT NULL AND BTRIM(new_icon_id) <> '' THEN
        SELECT si.id, NULLIF(BTRIM(si.image_url), '')
        INTO resolved_icon_id, resolved_avatar_url
        FROM public.summoner_icons si
        WHERE si.id = BTRIM(new_icon_id)
          AND si.is_active = true;

        IF resolved_icon_id IS NULL THEN
            RAISE EXCEPTION 'INVALID_SUMMONER_ICON';
        END IF;
    ELSE
        SELECT p.summoner_icon_id, p.avatar_url
        INTO resolved_icon_id, resolved_avatar_url
        FROM public.profiles p
        WHERE p.id = caller_id;

        IF resolved_icon_id IS NULL THEN
            resolved_icon_id := 'yami-yugi';
        END IF;
    END IF;

    INSERT INTO public.profiles (id, nickname, summoner_icon_id, avatar_url, updated_at)
    VALUES (caller_id, clean_nick, resolved_icon_id, resolved_avatar_url, TIMEZONE('utc'::text, NOW()))
    ON CONFLICT ON CONSTRAINT profiles_pkey DO UPDATE
    SET nickname = EXCLUDED.nickname,
        summoner_icon_id = EXCLUDED.summoner_icon_id,
        avatar_url = EXCLUDED.avatar_url,
        updated_at = TIMEZONE('utc'::text, NOW());

    RETURN QUERY
    SELECT p.id, p.nickname, p.summoner_icon_id, p.avatar_url, p.updated_at
    FROM public.profiles p
    WHERE p.id = caller_id;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_my_profile(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_my_profile(TEXT, TEXT) TO authenticated;
