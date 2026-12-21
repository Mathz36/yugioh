import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DuelMatchSession } from '../../../src/modules/duel/duel-match.session.js';
import { DuelBot } from '../../../src/modules/bot/duel-bot.service.js';
import {
  computeDuelRank,
  getFMCardByName,
  toCardDataFromFM,
} from '../../../src/modules/free-duel/index.js';
import { createKaibaDeck, createYugiDeck, CLASSIC_CARDS } from '../../../src/duel/starter-decks.js';
import {
  buildNormalDuelBattleLogPayload,
  computeDuelStatsFromEvents,
  fetchBattleLogEvents,
  fetchUserBattleLogs,
  persistBattleLogToSupabase,
  setBattleLogSupabaseClient,
} from './battleLogService';

interface StoredHeaderRow {
  id: string;
  user_id: string;
  match_id: string;
  [key: string]: unknown;
}

interface StoredEventRow {
  battle_log_id: string;
  user_id: string;
  sequence_no: number;
  [key: string]: unknown;
}

function createInMemoryBattleLogSupabaseMock(authUserId: string | null) {
  const headers = new Map<string, StoredHeaderRow>();
  const events = new Map<string, StoredEventRow>();
  let headerSeq = 0;

  const client = {
    auth: {
      getSession: async () => ({
        data: { session: authUserId ? { user: { id: authUserId } } : null },
        error: null,
      }),
      getUser: async () => ({
        data: { user: authUserId ? { id: authUserId } : null },
        error: null,
      }),
    },
    from: (table: string) => {
      if (table === 'battle_logs') {
        return {
          upsert: (row: Record<string, unknown>) => ({
            select: () => ({
              single: async () => {
                const key = `${row.user_id}::${row.match_id}`;
                const existing = headers.get(key);
                const id = existing?.id ?? `log-uuid-${++headerSeq}`;
                const stored: StoredHeaderRow = { ...row, id } as StoredHeaderRow;
                headers.set(key, stored);
                return { data: { id }, error: null };
              },
            }),
          }),
          select: () => ({
            eq: (_col: string, userId: string) => ({
              order: () => ({
                limit: async (lim: number) => ({
                  data: Array.from(headers.values())
                    .filter((h) => h.user_id === userId)
                    .slice(0, lim),
                  error: null,
                }),
              }),
            }),
          }),
        };
      }

      if (table === 'battle_log_events') {
        return {
          upsert: async (rows: StoredEventRow[]) => {
            for (const row of rows) {
              events.set(`${row.battle_log_id}::${row.sequence_no}`, { ...row });
            }
            return { data: null, error: null };
          },
          select: () => ({
            eq: (_col1: string, battleLogId: string) => ({
              eq: (_col2: string, userId: string) => ({
                order: async () => ({
                  data: Array.from(events.values())
                    .filter((e) => e.battle_log_id === battleLogId && e.user_id === userId)
                    .sort((a, b) => a.sequence_no - b.sequence_no),
                  error: null,
                }),
              }),
            }),
          }),
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    },
  } as unknown as SupabaseClient;

  return { client, headers, events };
}

describe('BattleLogService & Detailed Duel Event Recording', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    setBattleLogSupabaseClient(null);
  });

  afterEach(() => {
    setBattleLogSupabaseClient(null);
  });

  it('records full player & bot actions including fusion materials, tribute sacrifices, combat, rank and score in Supabase', async () => {
    // Arrange
    const mock = createInMemoryBattleLogSupabaseMock(USER_A);
    setBattleLogSupabaseClient(mock.client);

    const babyDragon = toCardDataFromFM(getFMCardByName('Baby Dragon')!);
    const timeWizard = toCardDataFromFM(getFMCardByName('Time Wizard')!);
    const summonedSkull = CLASSIC_CARDS.SUMMONED_SKULL;
    const celticGuardian = CLASSIC_CARDS.CELTIC_GUARDIAN;

    const session = new DuelMatchSession(
      'Matheus',
      createYugiDeck(),
      'Seto',
      createKaibaDeck()
    );

    // Deterministic hand for player: fusion pair + level 4 + level 6 tribute monster
    session.player1.hand = [
      { ...session.player1.hand[0], uid: 'p1_baby', data: babyDragon },
      { ...session.player1.hand[1], uid: 'p1_wizard', data: timeWizard },
      { ...session.player1.hand[2], uid: 'p1_celtic', data: celticGuardian },
      { ...session.player1.hand[3], uid: 'p1_skull', data: summonedSkull },
    ];

    // Act 1: Player performs FM Fusion (Baby Dragon + Time Wizard -> Thousand Dragon)
    const fusionRes = session.fuseCards([0, 1], 0);
    expect(fusionRes.success).toBe(true);

    // Act 2: Player normal summons Celtic Guardian on zone 1, attacks directly, then passes
    expect(session.normalSummon('p1_celtic', 1, 'ATTACK', [])).toBe(true);
    session.nextPhase(); // BATTLE
    expect(session.declareAttack(0, null)).toBe(true); // Thousand Dragon 2400 direct
    expect(session.declareAttack(1, null)).toBe(true); // Celtic Guardian 1400 direct
    session.endTurn(); // Bot Turn 2

    // Act 3: Bot plays a deterministic monster on its turn
    session.player2.hand = [
      { ...session.player2.hand[0], uid: 'bot_feral_imp', data: CLASSIC_CARDS.FERAL_IMP },
    ];
    DuelBot.executeTurn(session);

    // Act 4: Player Turn 3 — Tribute Summon Summoned Skull sacrificing Celtic Guardian (zone 1)
    expect(session.normalSummon('p1_skull', 1, 'ATTACK', [1])).toBe(true);
    session.nextPhase(); // BATTLE
    session.player2.monsterZones = [null, null, null, null, null];
    session.player2.lifePoints = 2000;
    expect(session.declareAttack(1, null)).toBe(true); // Lethal direct attack -> Game Over

    const realStats = computeDuelStatsFromEvents(session.matchState.events);
    const rank = computeDuelRank({
      ...realStats,
      turns: session.matchState.currentTurn,
      remainingCards: session.player1.deck.length,
      remainingLifePoints: session.player1.lifePoints,
      victory: 'LIFE_POINTS',
    });

    const payload = buildNormalDuelBattleLogPayload(session, {
      userId: USER_A,
      playerDeckName: 'Meu Deck Dragão',
      gameMode: 'FREE_DUEL',
      botId: 'seto',
      botName: 'Seto',
      surrendered: false,
      rank,
    });

    const persistRes = await persistBattleLogToSupabase(payload, { isGuest: false });
    const fetchedLogs = await fetchUserBattleLogs(USER_A, 10);
    const fetchedEvents = await fetchBattleLogEvents(USER_A, persistRes.battleLogId!);

    // Assert
    expect(persistRes.ok).toBe(true);
    expect(persistRes.battleLogId).toBeDefined();
    expect(persistRes.eventsSaved).toBe(payload.events.length);
    expect(fetchedLogs).toHaveLength(1);
    expect(fetchedEvents.length).toBe(payload.events.length);

    const header = mock.headers.get(`${USER_A}::${session.matchState.matchId}`)!;
    expect(header.player_nickname).toBe('Matheus');
    expect(header.bot_id).toBe('seto');
    expect(header.bot_name).toBe('Seto');
    expect(header.outcome).toBe('WIN');
    expect(header.rank_letter).toBe(rank.letter);
    expect(header.rank_style).toBe(rank.style);
    expect(header.rank_code).toBe(`${rank.letter}-${rank.style}`);
    expect(header.rank_points).toBe(rank.points);
    expect(header.starchips_earned).toBe(rank.starchips);

    // Verify fusion event captures exact materials and result
    const fusionEvent = payload.events.find((e) => e.actionType === 'FUSION_SUCCESS');
    expect(fusionEvent).toBeDefined();
    expect(fusionEvent?.actorSide).toBe('PLAYER');
    expect(fusionEvent?.cardName).toBe(
      fusionRes.resultCard?.data.namePt || fusionRes.resultCard?.data.name
    );
    const materials = fusionEvent?.details.fusionMaterials as Array<{ name: string }>;
    expect(materials.map((m) => m.name)).toEqual([
      babyDragon.namePt || babyDragon.name,
      timeWizard.namePt || timeWizard.name,
    ]);

    // Verify tribute summon event captures exact sacrificed card details
    const tributeEvent = payload.events.find((e) => e.actionType === 'TRIBUTE_SUMMON');
    expect(tributeEvent).toBeDefined();
    expect(tributeEvent?.cardName).toBe(summonedSkull.namePt || summonedSkull.name);
    const sacrificed = tributeEvent?.details.sacrificedCards as Array<{
      id: string;
      name: string;
      attack: number;
    }>;
    expect(sacrificed).toHaveLength(1);
    expect(sacrificed[0].id).toBe(celticGuardian.id);
    expect(sacrificed[0].attack).toBe(celticGuardian.attack);

    // Verify both PLAYER and BOT actions are present in the timeline
    expect(payload.events.some((e) => e.actorSide === 'PLAYER')).toBe(true);
    expect(payload.events.some((e) => e.actorSide === 'BOT')).toBe(true);
    expect(payload.summaryStats.player.fusionsSucceeded).toBe(1);
    expect(payload.summaryStats.player.tributeSummons).toBe(1);
    expect(payload.summaryStats.player.sacrificedCardsCount).toBe(1);
    expect(payload.summaryStats.player.sacrificedCards[0].id).toBe(celticGuardian.id);
  });

  it('records failed fusion attempts with discarded materials and kept card', () => {
    // Arrange
    const kuriboh = toCardDataFromFM(getFMCardByName('Kuriboh')!);
    const sparks = toCardDataFromFM(getFMCardByName('Sparks')!);
    const session = new DuelMatchSession('Matheus', createYugiDeck(), 'Jono', createKaibaDeck());
    session.player1.hand = [
      { ...session.player1.hand[0], uid: 'f1', data: kuriboh },
      { ...session.player1.hand[1], uid: 'f2', data: sparks },
    ];

    // Act
    const failRes = session.fuseCards([0, 1]);
    const failEvent = session.matchState.events.find((e) => e.actionType === 'FUSION_FAIL');

    // Assert
    expect(failRes.success).toBe(false);
    expect(failEvent).toBeDefined();
    expect((failEvent?.details.discardedMaterials as Array<{ name: string }>)[0].name).toBe(
      kuriboh.namePt || kuriboh.name
    );
    expect((failEvent?.details.keptCard as { name: string }).name).toBe(
      sparks.namePt || sparks.name
    );
  });

  it('records surrender logs cleanly and blocks guest and cross-user writes', async () => {
    // Arrange
    const mock = createInMemoryBattleLogSupabaseMock(USER_A);
    setBattleLogSupabaseClient(mock.client);
    const session = new DuelMatchSession('Matheus', createYugiDeck(), 'Pegasus', createKaibaDeck());
    session.surrender(session.player1.id);

    const ownPayload = buildNormalDuelBattleLogPayload(session, {
      userId: USER_A,
      gameMode: 'FREE_DUEL',
      botId: 'pegasus',
      botName: 'Pegasus',
      surrendered: true,
      rank: null,
    });
    const crossUserPayload = { ...ownPayload, userId: USER_B };

    // Act
    const guestResult = await persistBattleLogToSupabase(ownPayload, { isGuest: true });
    const crossUserResult = await persistBattleLogToSupabase(crossUserPayload, { isGuest: false });
    const validResult = await persistBattleLogToSupabase(ownPayload, { isGuest: false });

    // Assert
    expect(guestResult.ok).toBe(false);
    expect(crossUserResult.ok).toBe(false);
    expect(validResult.ok).toBe(true);
    expect(mock.headers.size).toBe(1);
    const saved = mock.headers.get(`${USER_A}::${session.matchState.matchId}`)!;
    expect(saved.outcome).toBe('SURRENDER');
    expect(saved.winner_side).toBe('BOT');
    expect(saved.starchips_earned).toBe(0);
    expect(ownPayload.events.some((e) => e.actionType === 'SURRENDER')).toBe(true);
  });
});
