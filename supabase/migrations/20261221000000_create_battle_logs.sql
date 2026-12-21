-- Migration: Detailed Per-User Battle Logs & Structured Action Timeline
-- Records every duel against bots (Normal / Free Duel / FM DLC), including both
-- player and bot actions, fusions, tribute sacrifices, equips, spells, traps,
-- combat damage, rank (POW/TEC), score points, Star Chips, and chronological logs.

-- 1. Battle Logs (Match Summary & Rank/Score Header)
CREATE TABLE IF NOT EXISTS public.battle_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id TEXT NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    player_nickname TEXT NOT NULL,
    player_deck_name TEXT,
    game_mode TEXT NOT NULL CHECK (game_mode IN ('FREE_DUEL', 'CLASSIC_BOT', 'FM_DLC')),
    bot_id TEXT NOT NULL,
    bot_name TEXT NOT NULL,
    outcome TEXT NOT NULL CHECK (outcome IN ('WIN', 'LOSS', 'SURRENDER')),
    winner_side TEXT NOT NULL CHECK (winner_side IN ('PLAYER', 'BOT')),
    win_reason TEXT NOT NULL DEFAULT '',
    total_turns INTEGER NOT NULL DEFAULT 1 CHECK (total_turns >= 1),
    duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
    player_final_lp INTEGER NOT NULL DEFAULT 0 CHECK (player_final_lp >= 0),
    bot_final_lp INTEGER NOT NULL DEFAULT 0 CHECK (bot_final_lp >= 0),
    player_remaining_deck INTEGER NOT NULL DEFAULT 0 CHECK (player_remaining_deck >= 0),
    bot_remaining_deck INTEGER NOT NULL DEFAULT 0 CHECK (bot_remaining_deck >= 0),
    rank_letter TEXT CHECK (rank_letter IN ('S', 'A', 'B', 'C', 'D')),
    rank_style TEXT CHECK (rank_style IN ('POW', 'TEC')),
    rank_code TEXT,
    rank_points INTEGER CHECK (rank_points >= 0 AND rank_points <= 99),
    starchips_earned INTEGER NOT NULL DEFAULT 0 CHECK (starchips_earned >= 0),
    rank_breakdown JSONB NOT NULL DEFAULT '[]'::JSONB,
    summary_stats JSONB NOT NULL DEFAULT '{}'::JSONB,
    raw_log JSONB NOT NULL DEFAULT '[]'::JSONB,
    started_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW()),
    ended_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW()),
    CONSTRAINT uq_battle_logs_user_match UNIQUE (user_id, match_id)
);

CREATE INDEX IF NOT EXISTS idx_battle_logs_user_created
    ON public.battle_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_battle_logs_user_bot
    ON public.battle_logs (user_id, bot_id);
CREATE INDEX IF NOT EXISTS idx_battle_logs_user_mode
    ON public.battle_logs (user_id, game_mode);

-- 2. Battle Log Events (Full Chronological Player & Bot Action Timeline)
CREATE TABLE IF NOT EXISTS public.battle_log_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    battle_log_id UUID NOT NULL REFERENCES public.battle_logs(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    sequence_no INTEGER NOT NULL CHECK (sequence_no >= 1),
    turn_number INTEGER NOT NULL CHECK (turn_number >= 1),
    phase TEXT NOT NULL,
    actor_side TEXT NOT NULL CHECK (actor_side IN ('PLAYER', 'BOT', 'SYSTEM')),
    actor_name TEXT NOT NULL,
    action_type TEXT NOT NULL,
    card_id TEXT,
    card_name TEXT,
    target_card_id TEXT,
    target_card_name TEXT,
    details JSONB NOT NULL DEFAULT '{}'::JSONB,
    player_lp_after INTEGER NOT NULL DEFAULT 0 CHECK (player_lp_after >= 0),
    bot_lp_after INTEGER NOT NULL DEFAULT 0 CHECK (bot_lp_after >= 0),
    message TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW()),
    CONSTRAINT uq_battle_log_event_seq UNIQUE (battle_log_id, sequence_no)
);

CREATE INDEX IF NOT EXISTS idx_battle_log_events_log_seq
    ON public.battle_log_events (battle_log_id, sequence_no ASC);
CREATE INDEX IF NOT EXISTS idx_battle_log_events_user_action
    ON public.battle_log_events (user_id, action_type);

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.battle_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_log_events ENABLE ROW LEVEL SECURITY;

-- 4. Strict User-Scoped RLS Policies
DROP POLICY IF EXISTS "Users can view own battle logs" ON public.battle_logs;
CREATE POLICY "Users can view own battle logs"
    ON public.battle_logs FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own battle logs" ON public.battle_logs;
CREATE POLICY "Users can insert own battle logs"
    ON public.battle_logs FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own battle logs" ON public.battle_logs;
CREATE POLICY "Users can update own battle logs"
    ON public.battle_logs FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own battle log events" ON public.battle_log_events;
CREATE POLICY "Users can view own battle log events"
    ON public.battle_log_events FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own battle log events" ON public.battle_log_events;
CREATE POLICY "Users can insert own battle log events"
    ON public.battle_log_events FOR INSERT
    WITH CHECK (
        auth.uid() = user_id
        AND EXISTS (
            SELECT 1
            FROM public.battle_logs bl
            WHERE bl.id = battle_log_events.battle_log_id
              AND bl.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Users can update own battle log events" ON public.battle_log_events;
CREATE POLICY "Users can update own battle log events"
    ON public.battle_log_events FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
