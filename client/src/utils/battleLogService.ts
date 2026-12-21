import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  BattleActionType,
  BattleActorSide,
  BattleLogEventRecord,
  CardInstance,
} from '../../../src/modules/duel/duel.types.js';
import type { DuelMatchSession } from '../../../src/modules/duel/duel-match.session.js';
import type { FMDuelStats, FMRankResult } from '../../../src/modules/free-duel/rank.js';
import type { FMMatchState } from '../../../src/modules/fm-dlc/session.js';
import type { FMRankResult as FMDlcRankResult } from '../../../src/modules/fm-dlc/rank.js';
import { supabase } from '../supabase';

export type BattleGameMode = 'FREE_DUEL' | 'CLASSIC_BOT' | 'FM_DLC';
export type BattleOutcome = 'WIN' | 'LOSS' | 'SURRENDER';

export interface BattleSideSummary {
  nickname: string;
  summons: number;
  tributeSummons: number;
  sacrificedCardsCount: number;
  sacrificedCards: Array<{ id?: string; name: string; attack?: number; defense?: number }>;
  fusionsAttempted: number;
  fusionsSucceeded: number;
  fusionsFailed: number;
  fusions: Array<{ materials: string[]; result: string | null; succeeded: boolean }>;
  equips: number;
  spellsActivated: number;
  trapsActivated: number;
  attacksDeclared: number;
  directAttacks: number;
  monstersDestroyed: number;
  totalDamageDealt: number;
  finalFieldMonsters: Array<{ id: string; name: string; attack: number; defense: number; position: string }>;
  finalGraveyardCount: number;
}

export interface BattleLogSummaryStats {
  player: BattleSideSummary;
  bot: BattleSideSummary;
  totalEvents: number;
  droppedCard?: { id: number; name: string } | null;
}

export interface BattleLogPayload {
  matchId: string;
  userId: string;
  playerNickname: string;
  playerDeckName: string | null;
  gameMode: BattleGameMode;
  botId: string;
  botName: string;
  outcome: BattleOutcome;
  winnerSide: 'PLAYER' | 'BOT';
  winReason: string;
  totalTurns: number;
  durationSeconds: number;
  playerFinalLp: number;
  botFinalLp: number;
  playerRemainingDeck: number;
  botRemainingDeck: number;
  rankLetter: 'S' | 'A' | 'B' | 'C' | 'D' | null;
  rankStyle: 'POW' | 'TEC' | null;
  rankCode: string | null;
  rankPoints: number | null;
  starchipsEarned: number;
  rankBreakdown: Array<{ criterion: string; value: number; points: number }>;
  summaryStats: BattleLogSummaryStats;
  rawLog: string[];
  events: BattleLogEventRecord[];
  startedAtIso: string;
  endedAtIso: string;
}

export interface PersistBattleLogResult {
  ok: boolean;
  battleLogId?: string;
  eventsSaved: number;
  error?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENTS_BATCH_SIZE = 200;

let activeBattleLogSupabaseClient: SupabaseClient | null = supabase;

export const setBattleLogSupabaseClient = (client: SupabaseClient | null): void => {
  activeBattleLogSupabaseClient = client;
};

export const getBattleLogSupabaseClient = (): SupabaseClient | null =>
  activeBattleLogSupabaseClient;

async function resolveAuthenticatedUserId(
  client: SupabaseClient,
  expectedUserId: string
): Promise<string | null> {
  if (!expectedUserId || expectedUserId.trim().toLowerCase() === 'guest') return null;
  try {
    let authUserId: string | null = null;
    if (typeof client.auth?.getSession === 'function') {
      const { data } = await client.auth.getSession();
      authUserId = data?.session?.user?.id ?? null;
    }
    if (!authUserId && typeof client.auth?.getUser === 'function') {
      const { data } = await client.auth.getUser();
      authUserId = data?.user?.id ?? null;
    }
    if (!authUserId) return null;
    if (UUID_REGEX.test(expectedUserId.trim())) {
      if (expectedUserId.trim().toLowerCase() !== authUserId.toLowerCase()) {
        return null;
      }
    }
    return authUserId;
  } catch {
    return null;
  }
}

/**
 * Computes true FMDuelStats from structured DuelMatchSession battle events
 * so POW/TEC rank and score points reflect every actual play made in the match.
 */
export const computeDuelStatsFromEvents = (
  events: readonly BattleLogEventRecord[]
): FMDuelStats => {
  const stats: FMDuelStats = {
    effectiveAttacks: 0,
    defensiveWins: 0,
    faceDownPlays: 0,
    fusions: 0,
    equips: 0,
    pureMagics: 0,
    triggeredTraps: 0,
  };

  for (const ev of events) {
    if (ev.actorSide === 'PLAYER') {
      if (ev.actionType === 'ATTACK_DIRECT') {
        if (Number(ev.details.damageDealt ?? 0) > 0) {
          stats.effectiveAttacks += 1;
        }
      } else if (ev.actionType === 'ATTACK_MONSTER') {
        if (
          Boolean(ev.details.defenderDestroyed) ||
          Number(ev.details.damageToBot ?? 0) > 0
        ) {
          stats.effectiveAttacks += 1;
        }
      } else if (ev.actionType === 'SET_MONSTER' || ev.actionType === 'SET_SPELL_TRAP') {
        stats.faceDownPlays += 1;
      } else if (ev.actionType === 'FUSION_SUCCESS') {
        stats.fusions += 1;
      } else if (ev.actionType === 'EQUIP_MONSTER') {
        stats.equips += 1;
      } else if (ev.actionType === 'ACTIVATE_SPELL') {
        stats.pureMagics += 1;
      } else if (ev.actionType === 'ACTIVATE_TRAP') {
        stats.triggeredTraps += 1;
      }
    } else if (ev.actorSide === 'BOT') {
      // Defensive win for player: bot attacked a DEFENSE-position player monster and took rebound damage
      if (
        ev.actionType === 'ATTACK_MONSTER' &&
        ev.details.defenderPosition === 'DEFENSE' &&
        !Boolean(ev.details.defenderDestroyed) &&
        Number(ev.details.damageToBot ?? 0) > 0
      ) {
        stats.defensiveWins += 1;
      }
    }
  }

  return stats;
};

const createEmptySideSummary = (
  nickname: string,
  fieldMonsters: (CardInstance | null)[],
  graveyardCount: number
): BattleSideSummary => ({
  nickname,
  summons: 0,
  tributeSummons: 0,
  sacrificedCardsCount: 0,
  sacrificedCards: [],
  fusionsAttempted: 0,
  fusionsSucceeded: 0,
  fusionsFailed: 0,
  fusions: [],
  equips: 0,
  spellsActivated: 0,
  trapsActivated: 0,
  attacksDeclared: 0,
  directAttacks: 0,
  monstersDestroyed: 0,
  totalDamageDealt: 0,
  finalFieldMonsters: fieldMonsters
    .filter((m): m is CardInstance => m !== null)
    .map((m) => ({
      id: m.data.id,
      name: m.data.namePt || m.data.name,
      attack: m.data.attack,
      defense: m.data.defense,
      position: m.position,
    })),
  finalGraveyardCount: graveyardCount,
});

export const buildBattleSummaryStats = (
  events: readonly BattleLogEventRecord[],
  playerNickname: string,
  botNickname: string,
  playerField: (CardInstance | null)[],
  botField: (CardInstance | null)[],
  playerGraveyardCount: number,
  botGraveyardCount: number,
  droppedCard?: { id: number; name: string } | null
): BattleLogSummaryStats => {
  const player = createEmptySideSummary(playerNickname, playerField, playerGraveyardCount);
  const bot = createEmptySideSummary(botNickname, botField, botGraveyardCount);

  for (const ev of events) {
    if (ev.actorSide !== 'PLAYER' && ev.actorSide !== 'BOT') continue;
    const side = ev.actorSide === 'PLAYER' ? player : bot;

    switch (ev.actionType) {
      case 'NORMAL_SUMMON':
      case 'SET_MONSTER':
        side.summons += 1;
        break;
      case 'TRIBUTE_SUMMON': {
        side.summons += 1;
        side.tributeSummons += 1;
        const sacrificed = Array.isArray(ev.details.sacrificedCards)
          ? (ev.details.sacrificedCards as Array<{
              id?: string;
              name?: string;
              attack?: number;
              defense?: number;
            }>)
          : [];
        side.sacrificedCardsCount += sacrificed.length;
        for (const s of sacrificed) {
          side.sacrificedCards.push({
            id: s.id,
            name: String(s.name || 'Desconhecida'),
            attack: s.attack,
            defense: s.defense,
          });
        }
        break;
      }
      case 'FUSION_SUCCESS': {
        side.fusionsAttempted += 1;
        side.fusionsSucceeded += 1;
        const mats = Array.isArray(ev.details.fusionMaterials)
          ? (ev.details.fusionMaterials as Array<{ name?: string }>).map((m) =>
              String(m.name || 'Carta')
            )
          : [];
        side.fusions.push({
          materials: mats,
          result: ev.cardName ?? null,
          succeeded: true,
        });
        break;
      }
      case 'FUSION_FAIL': {
        side.fusionsAttempted += 1;
        side.fusionsFailed += 1;
        const mats = Array.isArray(ev.details.attemptedMaterials)
          ? (ev.details.attemptedMaterials as Array<{ name?: string }>).map((m) =>
              String(m.name || 'Carta')
            )
          : [];
        side.fusions.push({
          materials: mats,
          result: null,
          succeeded: false,
        });
        break;
      }
      case 'EQUIP_MONSTER':
        side.equips += 1;
        break;
      case 'ACTIVATE_SPELL': {
        side.spellsActivated += 1;
        const oppDelta = Number(ev.details.opponentLpDelta ?? 0);
        if (oppDelta < 0) side.totalDamageDealt += Math.abs(oppDelta);
        const removed = Array.isArray(ev.details.removedOpponentCards)
          ? ev.details.removedOpponentCards.length
          : 0;
        side.monstersDestroyed += removed;
        break;
      }
      case 'ACTIVATE_TRAP': {
        side.trapsActivated += 1;
        if (Array.isArray(ev.details.destroyedMonsters)) {
          side.monstersDestroyed += ev.details.destroyedMonsters.length;
        } else if (ev.details.destroyedTargetAtk || ev.details.destroyedAttackerAtk) {
          side.monstersDestroyed += 1;
        }
        break;
      }
      case 'ATTACK_DIRECT': {
        side.attacksDeclared += 1;
        side.directAttacks += 1;
        side.totalDamageDealt += Math.max(0, Number(ev.details.damageDealt ?? 0));
        break;
      }
      case 'ATTACK_MONSTER': {
        side.attacksDeclared += 1;
        if (Boolean(ev.details.defenderDestroyed)) {
          side.monstersDestroyed += 1;
        }
        const dmgToOpp =
          ev.actorSide === 'PLAYER'
            ? Number(ev.details.damageToBot ?? 0)
            : Number(ev.details.damageToPlayer ?? 0);
        side.totalDamageDealt += Math.max(0, dmgToOpp);
        break;
      }
      default:
        break;
    }
  }

  return {
    player,
    bot,
    totalEvents: events.length,
    droppedCard: droppedCard ?? null,
  };
};

export interface BuildNormalDuelLogMeta {
  userId: string;
  playerDeckName?: string | null;
  gameMode: 'FREE_DUEL' | 'CLASSIC_BOT';
  botId: string;
  botName: string;
  surrendered?: boolean;
  rank?: FMRankResult | null;
}

/**
 * Builds a complete, structured BattleLogPayload from a finished DuelMatchSession.
 */
export const buildNormalDuelBattleLogPayload = (
  session: DuelMatchSession,
  meta: BuildNormalDuelLogMeta
): BattleLogPayload => {
  const endedAtIso = new Date().toISOString();
  const startedMs = Date.parse(session.matchState.startedAtIso) || Date.now();
  const endedMs = Date.parse(endedAtIso) || startedMs;
  const durationSeconds = Math.max(0, Math.round((endedMs - startedMs) / 1000));

  const playerWon = session.matchState.winnerPlayerId === session.player1.id;
  const outcome: BattleOutcome = meta.surrendered
    ? 'SURRENDER'
    : playerWon
    ? 'WIN'
    : 'LOSS';

  const rank = meta.rank ?? null;
  const rankCode = rank ? `${rank.letter}-${rank.style}` : null;

  const summaryStats = buildBattleSummaryStats(
    session.matchState.events,
    session.player1.nickname,
    meta.botName || session.player2.nickname,
    session.player1.monsterZones,
    session.player2.monsterZones,
    session.player1.graveyard.length,
    session.player2.graveyard.length
  );

  return {
    matchId: session.matchState.matchId,
    userId: meta.userId,
    playerNickname: session.player1.nickname,
    playerDeckName: meta.playerDeckName ?? null,
    gameMode: meta.gameMode,
    botId: meta.botId,
    botName: meta.botName || session.player2.nickname,
    outcome,
    winnerSide: playerWon ? 'PLAYER' : 'BOT',
    winReason: session.matchState.winReason || (meta.surrendered ? 'Rendição' : ''),
    totalTurns: Math.max(1, session.matchState.currentTurn),
    durationSeconds,
    playerFinalLp: Math.max(0, session.player1.lifePoints),
    botFinalLp: Math.max(0, session.player2.lifePoints),
    playerRemainingDeck: Math.max(0, session.player1.deck.length),
    botRemainingDeck: Math.max(0, session.player2.deck.length),
    rankLetter: rank?.letter ?? null,
    rankStyle: rank?.style ?? null,
    rankCode,
    rankPoints: rank ? Math.max(0, Math.min(99, Math.trunc(rank.points))) : null,
    starchipsEarned: playerWon && rank ? Math.max(0, Math.trunc(rank.starchips)) : 0,
    rankBreakdown: rank ? rank.breakdown.map((b) => ({ ...b })) : [],
    summaryStats,
    rawLog: [...session.matchState.log],
    events: [...session.matchState.events],
    startedAtIso: session.matchState.startedAtIso,
    endedAtIso,
  };
};

function classifyDlcLogLine(
  line: string,
  playerName: string,
  botName: string
): { actorSide: BattleActorSide; actorName: string; actionType: BattleActionType } {
  const lower = line.toLowerCase();
  const isPlayer = line.includes(playerName);
  const isBot = !isPlayer && line.includes(botName);
  const actorSide: BattleActorSide = isPlayer ? 'PLAYER' : isBot ? 'BOT' : 'SYSTEM';
  const actorName = isPlayer ? playerName : isBot ? botName : 'SYSTEM';

  if (lower.includes('fusão') || lower.includes('fundiu')) {
    return {
      actorSide,
      actorName,
      actionType: lower.includes('falh') ? 'FUSION_FAIL' : 'FUSION_SUCCESS',
    };
  }
  if (lower.includes('equip')) return { actorSide, actorName, actionType: 'EQUIP_MONSTER' };
  if (lower.includes('armadilha')) return { actorSide, actorName, actionType: 'ACTIVATE_TRAP' };
  if (lower.includes('magia') || lower.includes('campo')) {
    return { actorSide, actorName, actionType: 'ACTIVATE_SPELL' };
  }
  if (lower.includes('atacou diretamente') || lower.includes('ataque direto')) {
    return { actorSide, actorName, actionType: 'ATTACK_DIRECT' };
  }
  if (lower.includes('atacou') || lower.includes('batalha')) {
    return { actorSide, actorName, actionType: 'ATTACK_MONSTER' };
  }
  if (lower.includes('baixou')) return { actorSide, actorName, actionType: 'SET_MONSTER' };
  if (lower.includes('jogou') || lower.includes('invocou')) {
    return { actorSide, actorName, actionType: 'NORMAL_SUMMON' };
  }
  if (lower.includes('venceu') || lower.includes('fim')) {
    return { actorSide, actorName, actionType: 'GAME_OVER' };
  }
  return { actorSide, actorName, actionType: 'PHASE_CHANGE' };
}

export interface BuildFMDlcLogMeta {
  userId: string;
  playerDeckName?: string | null;
  botName: string;
  surrendered?: boolean;
  rank?: FMDlcRankResult | null;
  starchipsEarned?: number;
  droppedCard?: { id: number; name: string } | null;
  startedAtIso?: string;
}

/**
 * Builds a complete BattleLogPayload for the Forbidden Memories DLC mode.
 */
export const buildFMDlcBattleLogPayload = (
  match: FMMatchState,
  meta: BuildFMDlcLogMeta
): BattleLogPayload => {
  const endedAtIso = new Date().toISOString();
  const startedAtIso = meta.startedAtIso ?? endedAtIso;
  const durationSeconds = Math.max(
    0,
    Math.round((Date.parse(endedAtIso) - Date.parse(startedAtIso)) / 1000)
  );

  const playerWon = !meta.surrendered && match.winner === 'PLAYER';
  const outcome: BattleOutcome = meta.surrendered
    ? 'SURRENDER'
    : playerWon
    ? 'WIN'
    : 'LOSS';

  const events: BattleLogEventRecord[] = match.log.map((line, index) => {
    const classified = classifyDlcLogLine(line, match.player.nickname, meta.botName);
    return {
      sequenceNo: index + 1,
      turn: Math.max(1, match.turn),
      phase: match.phase,
      actorSide: classified.actorSide,
      actorName: classified.actorName,
      actionType: classified.actionType,
      details: { mode: 'FM_DLC', rawIndex: index },
      playerLpAfter: Math.max(0, match.player.lifePoints),
      botLpAfter: Math.max(0, match.opponent.lifePoints),
      message: line,
      timestampIso: endedAtIso,
    };
  });

  const summaryStats = buildBattleSummaryStats(
    events,
    match.player.nickname,
    meta.botName,
    match.player.monsterZones,
    match.opponent.monsterZones,
    match.player.graveyard.length,
    match.opponent.graveyard.length,
    meta.droppedCard ?? null
  );
  // Enrich with exact DLC engine counters
  summaryStats.player.fusionsSucceeded = Math.max(
    summaryStats.player.fusionsSucceeded,
    match.stats.fusions
  );
  summaryStats.player.equips = Math.max(summaryStats.player.equips, match.stats.equips);
  summaryStats.player.spellsActivated = Math.max(
    summaryStats.player.spellsActivated,
    match.stats.pureMagics
  );
  summaryStats.player.trapsActivated = Math.max(
    summaryStats.player.trapsActivated,
    match.stats.triggeredTraps
  );

  const rank = meta.rank ?? null;

  return {
    matchId: match.matchId,
    userId: meta.userId,
    playerNickname: match.player.nickname,
    playerDeckName: meta.playerDeckName ?? null,
    gameMode: 'FM_DLC',
    botId: match.opponentId,
    botName: meta.botName,
    outcome,
    winnerSide: playerWon ? 'PLAYER' : 'BOT',
    winReason: meta.surrendered ? 'SURRENDER' : match.winReason || '',
    totalTurns: Math.max(1, match.turn),
    durationSeconds,
    playerFinalLp: Math.max(0, match.player.lifePoints),
    botFinalLp: Math.max(0, match.opponent.lifePoints),
    playerRemainingDeck: Math.max(0, match.player.deck.length),
    botRemainingDeck: Math.max(0, match.opponent.deck.length),
    rankLetter: rank?.letter ?? null,
    rankStyle: rank?.style ?? null,
    rankCode: rank ? `${rank.letter}-${rank.style}` : null,
    rankPoints: rank ? Math.max(0, Math.min(99, Math.trunc(rank.points))) : null,
    starchipsEarned: Math.max(0, Math.trunc(meta.starchipsEarned ?? 0)),
    rankBreakdown: rank ? rank.breakdown.map((b) => ({ ...b })) : [],
    summaryStats,
    rawLog: [...match.log],
    events,
    startedAtIso,
    endedAtIso,
  };
};

/**
 * Persists a completed battle log header (`public.battle_logs`) and its full
 * chronological action timeline (`public.battle_log_events`) to Supabase,
 * strictly scoped to the authenticated user_id under Row Level Security.
 */
export async function persistBattleLogToSupabase(
  payload: BattleLogPayload,
  options?: { isGuest?: boolean }
): Promise<PersistBattleLogResult> {
  const client = activeBattleLogSupabaseClient;
  if (options?.isGuest || !client) {
    return { ok: false, eventsSaved: 0, error: 'Guest mode or Supabase unconfigured' };
  }

  const authUserId = await resolveAuthenticatedUserId(client, payload.userId);
  if (!authUserId) {
    return { ok: false, eventsSaved: 0, error: 'Unauthenticated or mismatched user_id' };
  }

  try {
    const headerRow = {
      match_id: payload.matchId,
      user_id: authUserId,
      player_nickname: payload.playerNickname,
      player_deck_name: payload.playerDeckName,
      game_mode: payload.gameMode,
      bot_id: payload.botId,
      bot_name: payload.botName,
      outcome: payload.outcome,
      winner_side: payload.winnerSide,
      win_reason: payload.winReason,
      total_turns: Math.max(1, Math.trunc(payload.totalTurns)),
      duration_seconds: Math.max(0, Math.trunc(payload.durationSeconds)),
      player_final_lp: Math.max(0, Math.trunc(payload.playerFinalLp)),
      bot_final_lp: Math.max(0, Math.trunc(payload.botFinalLp)),
      player_remaining_deck: Math.max(0, Math.trunc(payload.playerRemainingDeck)),
      bot_remaining_deck: Math.max(0, Math.trunc(payload.botRemainingDeck)),
      rank_letter: payload.rankLetter,
      rank_style: payload.rankStyle,
      rank_code: payload.rankCode,
      rank_points:
        payload.rankPoints !== null
          ? Math.max(0, Math.min(99, Math.trunc(payload.rankPoints)))
          : null,
      starchips_earned: Math.max(0, Math.trunc(payload.starchipsEarned)),
      rank_breakdown: payload.rankBreakdown,
      summary_stats: payload.summaryStats,
      raw_log: payload.rawLog,
      started_at: payload.startedAtIso,
      ended_at: payload.endedAtIso,
    };

    const { data: insertedHeader, error: headerError } = await client
      .from('battle_logs')
      .upsert(headerRow, { onConflict: 'user_id,match_id' })
      .select('id')
      .single();

    if (headerError || !insertedHeader?.id) {
      console.warn('[BattleLog] Failed to save battle_logs header:', headerError?.message);
      return { ok: false, eventsSaved: 0, error: headerError?.message || 'Header upsert failed' };
    }

    const battleLogId = String(insertedHeader.id);
    let eventsSaved = 0;

    if (payload.events.length > 0) {
      const eventRows = payload.events.map((ev, idx) => ({
        battle_log_id: battleLogId,
        user_id: authUserId,
        sequence_no: ev.sequenceNo > 0 ? Math.trunc(ev.sequenceNo) : idx + 1,
        turn_number: Math.max(1, Math.trunc(ev.turn)),
        phase: ev.phase,
        actor_side: ev.actorSide,
        actor_name: ev.actorName,
        action_type: ev.actionType,
        card_id: ev.cardId ?? null,
        card_name: ev.cardName ?? null,
        target_card_id: ev.targetCardId ?? null,
        target_card_name: ev.targetCardName ?? null,
        details: ev.details ?? {},
        player_lp_after: Math.max(0, Math.trunc(ev.playerLpAfter)),
        bot_lp_after: Math.max(0, Math.trunc(ev.botLpAfter)),
        message: ev.message,
        created_at: ev.timestampIso,
      }));

      for (let i = 0; i < eventRows.length; i += EVENTS_BATCH_SIZE) {
        const batch = eventRows.slice(i, i + EVENTS_BATCH_SIZE);
        const { error: eventsError } = await client
          .from('battle_log_events')
          .upsert(batch, { onConflict: 'battle_log_id,sequence_no' });

        if (eventsError) {
          console.warn('[BattleLog] Failed to save battle_log_events batch:', eventsError.message);
          return {
            ok: false,
            battleLogId,
            eventsSaved,
            error: eventsError.message,
          };
        }
        eventsSaved += batch.length;
      }
    }

    return { ok: true, battleLogId, eventsSaved };
  } catch (err) {
    console.warn('[BattleLog] Unexpected persistence error:', err);
    return {
      ok: false,
      eventsSaved: 0,
      error: err instanceof Error ? err.message : 'Unexpected error',
    };
  }
}

/**
 * Fetches recent battle logs for the authenticated user ordered newest first.
 */
export async function fetchUserBattleLogs(userId: string, limit = 20): Promise<unknown[]> {
  const client = activeBattleLogSupabaseClient;
  if (!client) return [];
  const authUserId = await resolveAuthenticatedUserId(client, userId);
  if (!authUserId) return [];

  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
  const { data, error } = await client
    .from('battle_logs')
    .select('*')
    .eq('user_id', authUserId)
    .order('created_at', { ascending: false })
    .limit(safeLimit);

  if (error || !Array.isArray(data)) return [];
  return data;
}

/**
 * Fetches the ordered chronological events for a single battle log owned by the user.
 */
export async function fetchBattleLogEvents(
  userId: string,
  battleLogId: string
): Promise<unknown[]> {
  const client = activeBattleLogSupabaseClient;
  if (!client || !battleLogId) return [];
  const authUserId = await resolveAuthenticatedUserId(client, userId);
  if (!authUserId) return [];

  const { data, error } = await client
    .from('battle_log_events')
    .select('*')
    .eq('battle_log_id', battleLogId)
    .eq('user_id', authUserId)
    .order('sequence_no', { ascending: true });

  if (error || !Array.isArray(data)) return [];
  return data;
}
