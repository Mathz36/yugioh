import { CLASSIC_CARDS } from '@duel/starter-decks';
import type { PlayerDuelState } from '@duel/duel-types';
import { BOT_ACTION_DELAY_MS, DuelBot } from '@duel/duel-bot';
import { soundFX } from '../../../shared/audio';
import { buildSpellTrapNotification } from '../effectNotifications';
import type { PlaymatControllerContext } from '../playmat.context';

/**
 * Runs the Bot's Normal/Tribute Summon (or face-down Set) step and opens
 * the player's Trap Hole priority reaction window when eligible.
 */
export function runBotSummonStep(
  ctx: PlaymatControllerContext,
  bot: PlayerDuelState,
  onAfterSummon: () => void
): void {
  const {
    session,
    p1,
    languagePt,
    setSlamZone,
    setPriorityPrompt,
    scheduleTimer,
    triggerCardDestruction,
    triggerCameraShake,
    triggerActionBanner,
    emitSpellTrapNotification,
    showNotification,
    forceUpdate,
  } = ctx;
        if (session.matchState.isGameOver) return;

        if (!bot.hasNormalSummonedThisTurn) {
          const summonResult = DuelBot.evaluateAndSummon(session);
          if (summonResult) {
            const summonedMonster = summonResult.summonedCard;
            const summonedUid = summonedMonster.uid;
            soundFX.playPlaceCard();
            setSlamZone({ isPlayer: false, zoneIndex: summonResult.zoneIndex });
            scheduleTimer(() => setSlamZone(null), 500);

            if (summonedMonster.isFaceDown) {
              const hiddenTitle = languagePt ? 'Monstro Oculto' : 'Face-Down Monster';
              const hiddenDesc = languagePt
                ? `${bot.nickname} baixou um monstro em Posição de Defesa.`
                : `${bot.nickname} set a monster in Defense Position.`;
              triggerActionBanner(
                hiddenTitle,
                hiddenDesc,
                undefined,
                languagePt ? 'OCULTA' : 'SET',
                2800,
                { ownerLabel: 'BOT', isOpponent: true, showCardBack: true }
              );
              showNotification(hiddenDesc);
            } else {
              const summonedName =
                languagePt && summonedMonster.data.namePt
                  ? summonedMonster.data.namePt
                  : summonedMonster.data.name;
              const summonedAtk = summonedMonster.data.attack;
              const summonDesc = languagePt
                ? `${bot.nickname} invocou ${summonedName} (ATK ${summonedAtk})!`
                : `${bot.nickname} summoned ${summonedName} (ATK ${summonedAtk})!`;
              triggerActionBanner(
                summonedName,
                summonDesc,
                summonedMonster.data.imageUrl,
                languagePt ? 'INVOCAÇÃO' : 'SUMMON',
                2800,
                { ownerLabel: 'BOT', isOpponent: true }
              );
              showNotification(summonDesc);

              const reaction = DuelBot.checkPlayerReactionOnSummon(
                session,
                p1.id,
                summonResult.zoneIndex
              );

              if (reaction.canActivate && reaction.trapZoneIndex !== -1) {
                const trapCard = reaction.card || p1.spellTrapZones[reaction.trapZoneIndex];
                const trapName =
                  languagePt && trapCard?.data.namePt
                    ? trapCard.data.namePt
                    : trapCard?.data.name || 'Buraco Armadilha';

                setPriorityPrompt({
                  type: 'TRAP_HOLE',
                  badge: languagePt ? 'RESPOSTA DE INVOCAÇÃO' : 'SUMMON REACTION',
                  badgeIcon: '[ARMADILHA]',
                  title: languagePt ? 'JANELA DE PRIORIDADE' : 'PRIORITY WINDOW',
                  cardName: trapName,
                  cardImage: trapCard?.data.imageUrl,
                  cardType: 'TRAP',
                  accentColor: 'purple',
                  message: languagePt
                    ? `O oponente invocou ${summonedName} (ATK ${summonedAtk}). Deseja ativar sua carta armadilha ${trapName}?`
                    : `Opponent summoned ${summonedName} (ATK ${summonedAtk}). Do you wish to activate your trap card ${trapName}?`,
                  confirmText: languagePt ? 'Ativar Buraco Armadilha' : 'Activate Trap Hole',
                  declineText: languagePt ? 'Guardar / Passar' : 'Keep / Pass',
                  onConfirm: () => {
                    setPriorityPrompt(null);
                    const success = session.activateTrapHole(
                      p1.id,
                      reaction.trapZoneIndex,
                      summonResult.zoneIndex
                    );
                    if (success) {
                      soundFX.playDestruction();
                      triggerCameraShake(420);
                      triggerCardDestruction(summonedUid, [
                        {
                          uid: summonedUid,
                          isPlayer: false,
                          zoneType: 'MONSTER',
                          zoneIndex: summonResult.zoneIndex,
                        },
                      ]);
                      emitSpellTrapNotification(
                        buildSpellTrapNotification({
                          actor: 'PLAYER',
                          actorName: p1.nickname,
                          card: trapCard?.data ?? CLASSIC_CARDS.TRAP_HOLE,
                          kind: 'ACTIVATE_TRAP',
                          action: 'TRAP_TRIGGER_ON_SUMMON',
                          languagePt,
                          targetMonsterName: summonedName,
                          destroyedNames: [summonedName],
                        })
                      );
                      forceUpdate();
                    }
                    scheduleTimer(() => {
                      onAfterSummon();
                    }, BOT_ACTION_DELAY_MS);
                  },
                  onDecline: () => {
                    setPriorityPrompt(null);
                    scheduleTimer(() => {
                      onAfterSummon();
                    }, BOT_ACTION_DELAY_MS);
                  },
                });
                forceUpdate();
                return;
              }
            }

            forceUpdate();
            scheduleTimer(() => {
              onAfterSummon();
            }, BOT_ACTION_DELAY_MS);
            return;
          }
        }

        onAfterSummon();
}
