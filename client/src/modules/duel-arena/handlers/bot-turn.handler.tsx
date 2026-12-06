import { BOT_ACTION_DELAY_MS, DuelBot } from '@duel/duel-bot';
import { soundFX } from '../../../shared/audio';
import type { PlaymatControllerContext } from '../playmat.context';
import { runBotBattlePhase } from './bot-battle.handler';
import { applyBotSpellTrapActionFeedback } from './bot-feedback';
import { runBotSummonStep } from './bot-summon.handler';

export interface BotTurnCallbacks {
  handleActivateBoostTrap: (
    zoneIndex: number,
    action: 'BOOST_ATK_TRAP' | 'BOOST_DEF_TRAP',
    targetUid?: string
  ) => void;
  handleActivateWaboku: (zoneIndex: number) => void;
}

/**
 * Executes the end-of-player-turn transition and runs Seto Kaiba Bot's full sequential
 * 2-second paced turn:
 * 1a) Pre-summon Spell/Trap queue -> 1b) Normal/Tribute Summon (+ Trap Hole prompt) ->
 * 1c) Post-summon Spell/Trap queue -> 2) Battle Phase -> 3) Pass turn back to player.
 */
export function executeEndTurnAndBotSequence(
  ctx: PlaymatControllerContext,
  callbacks: BotTurnCallbacks
): void {
  const {
    session,
    p1,
    p2,
    match,
    languagePt,
    isPlayerTurn,
    setSelectedHandCardUid,
    setSelectedAttackerZone,
    setPendingSummonZone,
    setSelectedTributeZones,
    setRecentDrawnUids,
    scheduleTimer,
    showNotification,
    forceUpdate,
  } = ctx;

  if (!isPlayerTurn || match.isGameOver) return;

  showNotification(
    languagePt
      ? `[TURNO] ${p1.nickname} passou o turno para ${p2.nickname}`
      : `[TURN] ${p1.nickname} passed the turn to ${p2.nickname}`
  );
  session.endTurn();
  setSelectedHandCardUid(null);
  setSelectedAttackerZone(null);
  setPendingSummonZone(null);
  setSelectedTributeZones([]);
  forceUpdate();

  const endBotTurnToPlayer = () => {
    if (session.matchState.isGameOver) return;
    let safety = 0;
    while (
      session.matchState.activePlayerId !== p1.id &&
      !session.matchState.isGameOver &&
      safety < 5
    ) {
      session.nextPhase();
      safety++;
    }
    if (session.matchState.isGameOver) {
      forceUpdate();
      return;
    }
    showNotification(
      languagePt
        ? `[TURNO] É a vez de ${p1.nickname} duelar!`
        : `[TURN] It is ${p1.nickname}'s turn to duel!`
    );
    forceUpdate();

    const lastCard = session.player1.hand[session.player1.hand.length - 1];
    if (lastCard) {
      soundFX.playDrawCard();
      setRecentDrawnUids([lastCard.uid]);
      scheduleTimer(() => setRecentDrawnUids([]), 900);
    }
  };

  const runBotSpellTrapQueue = (onDone: () => void) => {
    if (session.matchState.isGameOver) return;
    const actionResult = ctx.evaluateNextBotSpellTrap(session);
    if (!actionResult) {
      onDone();
      return;
    }

    applyBotSpellTrapActionFeedback(ctx, actionResult);
    forceUpdate();

    if (session.matchState.isGameOver) return;
    scheduleTimer(() => {
      runBotSpellTrapQueue(onDone);
    }, BOT_ACTION_DELAY_MS);
  };

  scheduleTimer(() => {
    const bot = session.getActivePlayer();
    const opponent = session.getOpponentPlayer();
    if (session.matchState.isGameOver) return;

    const proceedAfterSummon = () => {
      if (session.matchState.isGameOver) return;
      if (DuelBot.evaluateAndEquip(session)) {
        soundFX.playPlaceCard();
        forceUpdate();
      }
      runBotSpellTrapQueue(() =>
        runBotBattlePhase(ctx, bot, opponent, callbacks, endBotTurnToPlayer)
      );
    };

    const runBotFusionThenSummon = () => {
      if (session.matchState.isGameOver) return;
      if (DuelBot.evaluateAndFuse(session)) {
        soundFX.playPlaceCard();
        forceUpdate();
        scheduleTimer(() => runBotSummonStep(ctx, bot, proceedAfterSummon), BOT_ACTION_DELAY_MS);
        return;
      }
      runBotSummonStep(ctx, bot, proceedAfterSummon);
    };

    runBotSpellTrapQueue(runBotFusionThenSummon);
  }, BOT_ACTION_DELAY_MS);
}
