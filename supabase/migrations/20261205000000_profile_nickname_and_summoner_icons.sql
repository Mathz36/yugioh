-- Migration: Unique Nicknames in Profiles & League-style Summoner Icons Catalog
-- Author: engineer-backend & cybersecurity
-- Created At: 2026-12-05

-- 1. Summoner Icons Catalog Table (Same architecture pattern as public.cards)
CREATE TABLE IF NOT EXISTS public.summoner_icons (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_pt TEXT NOT NULL,
    description TEXT,
    category TEXT NOT NULL DEFAULT 'CLASSIC',
    image_url TEXT NOT NULL DEFAULT '',
    storage_image_path TEXT,
    is_default BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_summoner_icons_active_order
    ON public.summoner_icons (is_active, sort_order, name);

ALTER TABLE public.summoner_icons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Summoner icons are viewable by everyone" ON public.summoner_icons;
CREATE POLICY "Summoner icons are viewable by everyone"
    ON public.summoner_icons FOR SELECT
    USING (is_active = true);

-- 2. Storage bucket for summoner icon images (mirrors 'card-images' bucket)
INSERT INTO storage.buckets (id, name, public)
VALUES ('summoner-icons', 'summoner-icons', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public Access for Summoner Icons" ON storage.objects;
CREATE POLICY "Public Access for Summoner Icons"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'summoner-icons');

-- 3. Seed baseline classic icons (image_url can be updated when custom PNG/WebP assets are uploaded)
INSERT INTO public.summoner_icons (id, name, name_pt, description, category, image_url, is_default, is_active, sort_order)
VALUES
    ('millennium-eye', 'Millennium Eye', 'Olho do Milênio', 'Símbolo ancestral do Reino dos Duelistas.', 'MILLENNIUM', '', true, true, 1),
    ('duelist-blades', 'Duelist Blades', 'Lâminas do Duelista', 'Insígnia de combate dos duelistas veteranos.', 'CLASSIC', '', false, true, 2),
    ('sacred-shield', 'Sacred Shield', 'Escudo Sagrado', 'Proteção inabalável na linha de defesa.', 'CLASSIC', '', false, true, 3),
    ('crimson-flame', 'Crimson Flame', 'Chama Carmesim', 'Espírito ardente dos invocadores ofensivos.', 'CLASSIC', '', false, true, 4),
    ('arcane-spark', 'Arcane Spark', 'Centelha Arcana', 'Domínio sobre magias e feitiços antigos.', 'MAGIC', '', false, true, 5),
    ('champion-crown', 'Champion Crest', 'Brasão do Campeão', 'Emblema reservado aos mestres da arena.', 'LEGENDARY', '', false, true, 6)
ON CONFLICT (id) DO NOTHING;

-- 4. Ensure public.profiles exists (self-contained even if 20261126000000 was not executed yet)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    nickname TEXT NOT NULL,
    avatar_url TEXT,
    summoner_icon_id TEXT REFERENCES public.summoner_icons(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_id ON public.profiles(id);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public profiles are viewable by authenticated users" ON public.profiles;
CREATE POLICY "Public profiles are viewable by authenticated users"
    ON public.profiles FOR SELECT
    USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile"
    ON public.profiles FOR INSERT
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id);

-- Upgrade existing public.profiles with summoner_icon_id and global case-insensitive unique nickname
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS summoner_icon_id TEXT REFERENCES public.summoner_icons(id) ON DELETE SET NULL;

-- Ensure existing profiles have valid trimmed non-empty nicknames and deduplicate any legacy collisions
DO $$
DECLARE
    dup_rec RECORD;
    suffix TEXT;
BEGIN
    -- Fix blank or too-short legacy nicknames
    UPDATE public.profiles
    SET nickname = 'Duelista_' || substr(replace(id::text, '-', ''), 1, 6),
        updated_at = TIMEZONE('utc'::text, NOW())
    WHERE char_length(BTRIM(COALESCE(nickname, ''))) < 3;

    -- Trim whitespace
    UPDATE public.profiles
    SET nickname = left(BTRIM(nickname), 24)
    WHERE nickname <> left(BTRIM(nickname), 24);

    -- Deduplicate any existing case-insensitive collisions keeping the oldest account intact
    FOR dup_rec IN
        SELECT id, nickname
        FROM (
            SELECT
                id,
                nickname,
                ROW_NUMBER() OVER (PARTITION BY LOWER(BTRIM(nickname)) ORDER BY created_at ASC, id ASC) AS rn
            FROM public.profiles
        ) ranked
        WHERE rn > 1
    LOOP
        suffix := '_' || substr(replace(dup_rec.id::text, '-', ''), 1, 4);
        UPDATE public.profiles
        SET nickname = left(BTRIM(dup_rec.nickname), 24 - char_length(suffix)) || suffix,
            updated_at = TIMEZONE('utc'::text, NOW())
        WHERE id = dup_rec.id;
    END LOOP;
END $$;

-- Backfill profiles safely for any existing auth.users rows that do not have a profile yet
DO $$
DECLARE
    usr RECORD;
    base_nick TEXT;
    final_nick TEXT;
    suffix TEXT;
BEGIN
    FOR usr IN
        SELECT u.id, u.email, u.raw_user_meta_data
        FROM auth.users u
        LEFT JOIN public.profiles existing ON existing.id = u.id
        WHERE existing.id IS NULL
        ORDER BY u.created_at ASC, u.id ASC
    LOOP
        base_nick := COALESCE(
            NULLIF(BTRIM(usr.raw_user_meta_data->>'nickname'), ''),
            split_part(usr.email, '@', 1),
            'Duelista'
        );
        base_nick := left(regexp_replace(base_nick, '\s+', ' ', 'g'), 24);

        IF char_length(base_nick) < 3 THEN
            base_nick := 'Duelista_' || substr(replace(usr.id::text, '-', ''), 1, 5);
        END IF;

        final_nick := base_nick;

        IF EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE LOWER(BTRIM(p.nickname)) = LOWER(BTRIM(final_nick))
        ) THEN
            suffix := '_' || substr(replace(usr.id::text, '-', ''), 1, 4);
            final_nick := left(base_nick, 24 - char_length(suffix)) || suffix;
        END IF;

        INSERT INTO public.profiles (id, nickname, summoner_icon_id)
        VALUES (usr.id, final_nick, 'millennium-eye')
        ON CONFLICT (id) DO NOTHING;
    END LOOP;
END $$;

-- Backfill default icon on profiles missing one
UPDATE public.profiles
SET summoner_icon_id = 'millennium-eye'
WHERE summoner_icon_id IS NULL;

-- Enforce case-insensitive unique nickname across all duelists
CREATE UNIQUE INDEX IF NOT EXISTS uq_profiles_nickname_lower
    ON public.profiles (LOWER(BTRIM(nickname)));

-- Enforce nickname length constraint
ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS chk_profiles_nickname_length;
ALTER TABLE public.profiles
    ADD CONSTRAINT chk_profiles_nickname_length
    CHECK (char_length(BTRIM(nickname)) BETWEEN 3 AND 24);

-- 5. Update trigger handle_new_user() to safely handle unique nicknames and default summoner icon
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    base_nick TEXT;
    final_nick TEXT;
    suffix TEXT;
BEGIN
    base_nick := COALESCE(
        NULLIF(BTRIM(new.raw_user_meta_data->>'nickname'), ''),
        split_part(new.email, '@', 1),
        'Duelista'
    );

    -- Collapse repeated spaces and clamp length
    base_nick := left(regexp_replace(base_nick, '\s+', ' ', 'g'), 24);

    IF char_length(base_nick) < 3 THEN
        base_nick := 'Duelista_' || substr(replace(new.id::text, '-', ''), 1, 5);
    END IF;

    final_nick := base_nick;

    IF EXISTS (
        SELECT 1 FROM public.profiles
        WHERE LOWER(BTRIM(nickname)) = LOWER(BTRIM(final_nick))
          AND id <> new.id
    ) THEN
        suffix := '_' || substr(replace(new.id::text, '-', ''), 1, 4);
        final_nick := left(base_nick, 24 - char_length(suffix)) || suffix;
    END IF;

    INSERT INTO public.profiles (id, nickname, summoner_icon_id)
    VALUES (new.id, final_nick, 'millennium-eye')
    ON CONFLICT (id) DO UPDATE
    SET nickname = EXCLUDED.nickname,
        updated_at = TIMEZONE('utc'::text, NOW());

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. RPC: Check nickname availability globally (case-insensitive, excludes caller's own profile)
CREATE OR REPLACE FUNCTION public.is_nickname_available(candidate_nickname TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    clean_nick TEXT;
BEGIN
    clean_nick := regexp_replace(BTRIM(COALESCE(candidate_nickname, '')), '\s+', ' ', 'g');

    IF char_length(clean_nick) < 3 OR char_length(clean_nick) > 24 THEN
        RETURN false;
    END IF;

    RETURN NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE LOWER(BTRIM(nickname)) = LOWER(clean_nick)
          AND (auth.uid() IS NULL OR id <> auth.uid())
    );
END;
$$;

REVOKE ALL ON FUNCTION public.is_nickname_available(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_nickname_available(TEXT) TO anon, authenticated;

-- 7. RPC: Atomically create or update the authenticated user's profile with strict uniqueness check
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
