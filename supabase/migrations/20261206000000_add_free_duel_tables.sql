-- Migration: Free Duel (Forbidden Memories rules without Guardian Stars)
-- Persists FM card metadata, fusion pairs, equip compatibility pairs, and per-user Star Chips / chest progress.

-- 1. FM Cards Metadata (linked to public.cards when password matches YGOPRODeck ID)
CREATE TABLE IF NOT EXISTS public.fm_cards (
    fm_id INTEGER PRIMARY KEY,
    card_id BIGINT REFERENCES public.cards(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    card_type TEXT NOT NULL,
    atk INTEGER NOT NULL DEFAULT 0,
    def INTEGER NOT NULL DEFAULT 0,
    level INTEGER,
    password TEXT,
    description TEXT NOT NULL DEFAULT '',
    starchip_cost INTEGER,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_fm_cards_card_id ON public.fm_cards (card_id);
CREATE INDEX IF NOT EXISTS idx_fm_cards_password ON public.fm_cards (password);
CREATE INDEX IF NOT EXISTS idx_fm_cards_name ON public.fm_cards (name);

-- 2. FM Fusion Pairs
CREATE TABLE IF NOT EXISTS public.fm_fusions (
    material_a_id INTEGER NOT NULL REFERENCES public.fm_cards(fm_id) ON DELETE CASCADE,
    material_b_id INTEGER NOT NULL REFERENCES public.fm_cards(fm_id) ON DELETE CASCADE,
    result_id INTEGER NOT NULL REFERENCES public.fm_cards(fm_id) ON DELETE CASCADE,
    PRIMARY KEY (material_a_id, material_b_id)
);

CREATE INDEX IF NOT EXISTS idx_fm_fusions_result_id ON public.fm_fusions (result_id);

-- 3. FM Equip Compatibility Pairs
CREATE TABLE IF NOT EXISTS public.fm_equips (
    equip_id INTEGER NOT NULL REFERENCES public.fm_cards(fm_id) ON DELETE CASCADE,
    monster_id INTEGER NOT NULL REFERENCES public.fm_cards(fm_id) ON DELETE CASCADE,
    PRIMARY KEY (equip_id, monster_id)
);

CREATE INDEX IF NOT EXISTS idx_fm_equips_monster_id ON public.fm_equips (monster_id);

-- 4. User Free Duel Progress (Star Chips, Chest Cards, Duelist Win/Loss Stats)
CREATE TABLE IF NOT EXISTS public.user_fm_progress (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    star_chips INTEGER NOT NULL DEFAULT 0 CHECK (star_chips >= 0),
    chest_card_ids BIGINT[] NOT NULL DEFAULT '{}'::BIGINT[],
    duelist_stats JSONB NOT NULL DEFAULT '{}'::JSONB,
    starter_deck_seed INTEGER,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 5. Enable Row Level Security
ALTER TABLE public.fm_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fm_fusions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fm_equips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_fm_progress ENABLE ROW LEVEL SECURITY;

-- Public read policies for reference tables
CREATE POLICY "FM cards are viewable by everyone"
    ON public.fm_cards FOR SELECT
    USING (true);

CREATE POLICY "FM fusions are viewable by everyone"
    ON public.fm_fusions FOR SELECT
    USING (true);

CREATE POLICY "FM equips are viewable by everyone"
    ON public.fm_equips FOR SELECT
    USING (true);

-- User-scoped policies for Free Duel progress
CREATE POLICY "Users can view own FM progress"
    ON public.user_fm_progress FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own FM progress"
    ON public.user_fm_progress FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own FM progress"
    ON public.user_fm_progress FOR UPDATE
    USING (auth.uid() = user_id);
