import React from 'react';
import { CLASSIC_CARDS } from '@duel/starter-decks';
import type { CardInstance, PlayerDuelState } from '@duel/duel-types';
import { BOT_ACTION_DELAY_MS } from '@duel/duel-bot';
import { soundFX } from '../../../shared/audio';
import type { DestructionZoneHint } from '../../arena3d/arena3d.types';
import { buildSpellTrapNotification } from '../effectNotifications';
import type { PlaymatControllerContext } from '../playmat.context';
import { promptPlayerAttackReactions } from './bot-attack-reactions';
import type { BotTurnCallbacks } from './bot-turn.handler';

/**
 * Enters the Bot Battle Phase and executes each eligible favorable/direct attack
 * sequentially with 2-second pacing, lunge kinematics, Kuriboh/Flip handling,
 * and player reaction priority chains.
 */
export function runBotBattlePhase(
  ctx: PlaymatControllerContext,
  bot: PlayerDuelState,
  opponent: PlayerDuelState,
  callbacks: BotTurnCallbacks,
  onEndBotTurn: () => void
): void {
  const {
    session,
    p1,
    languagePt,
    setLungingZone,
    setTargetHitZone,
    setFloatingDamage,
    setFlippedZones,
    setPriorityPrompt,
    scheduleTimer,
    triggerCardDestruction,
    triggerCameraShake,
    triggerActionBanner,
    triggerFlipEffectBanner,
    emitSpellTrapNotification,
    calculateLungeDelta,
    showNotification,
    forceUpdate,
  } = ctx;

  const attemptedAttackerUids = new Set<string>();

      const findNextBotAttack = () => {
        const eligibleAttackers = bot.monsterZones
          .map((m, idx) => ({ card: m, index: idx }))
          .filter(
            (item): item is { card: CardInstance; index: number } =>
              item.card !== null &&
              item.card.position === 'ATTACK' &&
              !item.card.hasAttacked &&
              !attemptedAttackerUids.has(item.card.uid) &&
              item.card.turnSummoned !== session.matchState.currentTurn
          )
          .sort(
            (a, b) =>
              session.getEffectiveAttack(b.card, bot, opponent) -
              session.getEffectiveAttack(a.card, bot, opponent)
          );

        const opponentMonsters = opponent.monsterZones
          .map((m, idx) => ({ card: m, index: idx }))
          .filter((item): item is { card: CardInstance; index: number } => item.card !== null);

        for (const attacker of eligibleAttackers) {
          if (opponentMonsters.length === 0) {
            return { attacker, selectedTarget: null, opponentMonsters };
          }
          const atkEff = session.getEffectiveAttack(attacker.card, bot, opponent);
          const favorableTarget = opponentMonsters.find((t) => {
            if (t.card.isFaceDown) {
              return atkEff >= 1000;
            }
            if (t.card.position === 'ATTACK') {
              return atkEff > session.getEffectiveAttack(t.card, opponent, bot);
            }
            return atkEff > session.getEffectiveDefense(t.card);
          });
          if (favorableTarget) {
            return { attacker, selectedTarget: favorableTarget, opponentMonsters };
          }
        }
        return null;
      };

      const runNextBotAttack = () => {
        if (session.matchState.isGameOver) return;
        const plan = findNextBotAttack();
        if (!plan) {
          onEndBotTurn();
          return;
        }

        const { attacker, selectedTarget, opponentMonsters } = plan;
        attemptedAttackerUids.add(attacker.card.uid);

        const targetZoneIdx = selectedTarget ? selectedTarget.index : null;
        const { deltaX, deltaY } = calculateLungeDelta(false, attacker.index, targetZoneIdx);

        const afterSingleAttack = () => {
          scheduleTimer(() => {
            setLungingZone(null);
            forceUpdate();
          }, 540);

          if (session.matchState.isGameOver) return;
          scheduleTimer(() => {
            runNextBotAttack();
          }, BOT_ACTION_DELAY_MS);
        };

        const proceedWithBotAttack = () => {
          soundFX.playAttackStrike();
          setLungingZone({
            isPlayer: false,
            zoneIndex: attacker.index,
            targetIndex: targetZoneIdx,
            deltaX,
            deltaY,
          });

          scheduleTimer(() => {
            soundFX.playCollisionImpact(opponentMonsters.length === 0);
            triggerCameraShake(320);

            const executePlayerDamageOrKuriboh = (
              dmgAmount: number,
              onDamageConfirmed: () => void,
              onShieldedAttack: () => void
            ) => {
              if (session.isWabokuActiveForPlayerId === p1.id) {
                showNotification(
                  languagePt
                    ? '[WABOKU] O poder sagrado de Waboku protegeu seus monstros e anulou todo dano de batalha!'
                    : '[WABOKU] Waboku sacred power protected your monsters and prevented all battle damage!'
                );
                onShieldedAttack();
                afterSingleAttack();
                return;
              }

              if (dmgAmount > 0 && session.canActivateKuriboh(p1.id)) {
                const kuribohCard = p1.hand.find(
                  (c) =>
                    c.data.id === '40640057' ||
                    c.data.name.toLowerCase() === 'kuriboh' ||
                    c.data.effectDefinition?.action === 'PREVENT_BATTLE_DAMAGE' ||
                    c.data.effectDefinition?.action === 'KURIBOH_DISCARD'
                );
                const kuribohName =
                  languagePt && kuribohCard?.data.namePt ? kuribohCard.data.namePt : 'Kuriboh';

                setPriorityPrompt({
                  type: 'KURIBOH',
                  badge: languagePt ? 'EFEITO RÁPIDO' : 'QUICK EFFECT',
                  badgeIcon: '[EFEITO]',
                  title: languagePt ? 'JANELA DE PRIORIDADE' : 'PRIORITY WINDOW',
                  cardName: kuribohName,
                  cardImage: kuribohCard?.data.imageUrl,
                  cardType: 'MONSTER',
                  accentColor: 'amber',
                  message: languagePt ? (
                    <>
                      Você está prestes a receber{' '}
                      <strong className="text-red-400 font-mono font-black text-sm">
                        {dmgAmount}
                      </strong>{' '}
                      de dano de batalha! Deseja descartar{' '}
                      <strong className="text-amber-300">{kuribohName}</strong> da sua mão para
                      absorver todo o dano?
                    </>
                  ) : (
                    <>
                      You are about to take{' '}
                      <strong className="text-red-400 font-mono font-black text-sm">
                        {dmgAmount}
                      </strong>{' '}
                      battle damage! Discard{' '}
                      <strong className="text-amber-300">{kuribohName}</strong> from your hand to
                      prevent all damage?
                    </>
                  ),
                  confirmText: languagePt ? 'Ativar Kuriboh' : 'Activate Kuriboh',
                  declineText: languagePt ? 'Receber Dano' : 'Take Damage',
                  onConfirm: () => {
                    setPriorityPrompt(null);
                    session.activateKuriboh(p1.id);
                    soundFX.playMagicShield();
                    if (kuribohCard) {
                      emitSpellTrapNotification(
                        buildSpellTrapNotification({
                          actor: 'PLAYER',
                          actorName: p1.nickname,
                          card: kuribohCard.data,
                          kind: 'HAND_TRIGGER',
                          action: 'PREVENT_BATTLE_DAMAGE',
                          languagePt,
                        })
                      );
                    } else {
                      triggerActionBanner(
                        kuribohName,
                        languagePt
                          ? 'Kuriboh foi descartado da mão e absorveu todo o dano de batalha!'
                          : 'Kuriboh was discarded and absorbed all battle damage!',
                        undefined,
                        languagePt ? 'EFEITO' : 'EFFECT',
                        2800,
                        { ownerLabel: languagePt ? 'VOCÊ' : 'YOU', isOpponent: false }
                      );
                      showNotification(
                        languagePt
                          ? 'Kuriboh absorveu todo o dano do ataque!'
                          : 'Kuriboh absorbed all battle damage!'
                      );
                    }
                    onShieldedAttack();
                    forceUpdate();
                    afterSingleAttack();
                  },
                  onDecline: () => {
                    setPriorityPrompt(null);
                    onDamageConfirmed();
                    forceUpdate();
                    afterSingleAttack();
                  },
                });
              } else {
                onDamageConfirmed();
                afterSingleAttack();
              }
            };

            if (opponentMonsters.length === 0) {
              // Ataque Direto nos LPs do Jogador
              setTargetHitZone({ isPlayer: true, zoneIndex: null });
              scheduleTimer(() => setTargetHitZone(null), 500);
              const dmg = session.getEffectiveAttack(attacker.card, bot, opponent);

              executePlayerDamageOrKuriboh(
                dmg,
                () => {
                  setFloatingDamage({ amount: dmg, isPlayer: true, zoneIndex: null });
                  scheduleTimer(() => setFloatingDamage(null), 1200);
                  session.declareAttack(attacker.index, null);
                },
                () => {
                  session.declareAttack(attacker.index, null);
                }
              );
            } else {
              const target = selectedTarget || opponentMonsters[0];

              setTargetHitZone({ isPlayer: true, zoneIndex: target.index });
              scheduleTimer(() => setTargetHitZone(null), 500);

              const attackerEffAtk = session.getEffectiveAttack(attacker.card, bot, opponent);
              const defenderEffAtk = session.getEffectiveAttack(target.card, opponent, bot);

              const wasFaceDown = Boolean(target.card.isFaceDown);
              const isTargetFlipDefense =
                wasFaceDown &&
                target.card.position === 'DEFENSE' &&
                target.card.data.effectType === 'FLIP';
              if (wasFaceDown) {
                soundFX.playFlipCard(isTargetFlipDefense);
                setFlippedZones((prev) => [
                  ...prev,
                  { isPlayer: true, zoneIndex: target.index, wasFaceDown: true },
                ]);
                scheduleTimer(() => {
                  setFlippedZones((prev) =>
                    prev.filter((z) => !(z.isPlayer && z.zoneIndex === target.index))
                  );
                }, 520);
              }

              if (isTargetFlipDefense) {
                const flipName =
                  languagePt && target.card.data.namePt
                    ? target.card.data.namePt
                    : target.card.data.name;
                const attackerName =
                  languagePt && attacker.card.data.namePt
                    ? attacker.card.data.namePt
                    : attacker.card.data.name;
                const action = target.card.data.effectDefinition?.action;
                triggerFlipEffectBanner({ cardName: flipName, action: action || 'FLIP' }, 2500);

                if (action === 'DESTROY_MONSTER') {
                  showNotification(
                    languagePt
                      ? `[EFEITO FLIP] ${flipName} destruiu ${attackerName}!`
                      : `[FLIP EFFECT] ${flipName} destroyed ${attackerName}!`
                  );
                  soundFX.playDestruction();
                  triggerCameraShake(400);
                  triggerCardDestruction(attacker.card.uid, [
                    {
                      uid: attacker.card.uid,
                      isPlayer: false,
                      zoneType: 'MONSTER',
                      zoneIndex: attacker.index,
                    },
                  ]);

                  scheduleTimer(() => {
                    session.declareAttack(attacker.index, target.index);
                    forceUpdate();
                    afterSingleAttack();
                  }, 650);
                  return;
                } else if (action === 'RETURN_TO_HAND') {
                  showNotification(
                    languagePt
                      ? `[EFEITO FLIP] ${flipName} devolveu ${attackerName} para a mão!`
                      : `[FLIP EFFECT] ${flipName} returned ${attackerName} to hand!`
                  );
                  soundFX.playReturnToHand();
                  scheduleTimer(() => {
                    session.declareAttack(attacker.index, target.index);
                    forceUpdate();
                    afterSingleAttack();
                  }, 650);
                  return;
                }

                session.declareAttack(attacker.index, target.index);
                forceUpdate();
                afterSingleAttack();
                return;
              }

              const isPlayerWaboku = session.isWabokuActiveForPlayerId === p1.id;

              if (target.card.position === 'ATTACK') {
                if (attackerEffAtk > defenderEffAtk) {
                  const dmg = isPlayerWaboku ? 0 : attackerEffAtk - defenderEffAtk;
                  if (!isPlayerWaboku) {
                    triggerCardDestruction(target.card.uid, [
                      {
                        uid: target.card.uid,
                        isPlayer: true,
                        zoneType: 'MONSTER',
                        zoneIndex: target.index,
                      },
                    ]);
                    soundFX.playDestruction();
                  } else {
                    soundFX.playMagicShield();
                  }

                  executePlayerDamageOrKuriboh(
                    dmg,
                    () => {
                      if (dmg > 0) {
                        setFloatingDamage({ amount: dmg, isPlayer: true, zoneIndex: target.index });
                        scheduleTimer(() => setFloatingDamage(null), 1200);
                      }
                      session.declareAttack(attacker.index, target.index);
                    },
                    () => {
                      session.declareAttack(attacker.index, target.index);
                    }
                  );
                } else if (attackerEffAtk < defenderEffAtk) {
                  const dmg = defenderEffAtk - attackerEffAtk;
                  triggerCardDestruction(attacker.card.uid, [
                    {
                      uid: attacker.card.uid,
                      isPlayer: false,
                      zoneType: 'MONSTER',
                      zoneIndex: attacker.index,
                    },
                  ]);
                  soundFX.playDestruction();
                  setFloatingDamage({ amount: dmg, isPlayer: false, zoneIndex: attacker.index });
                  scheduleTimer(() => setFloatingDamage(null), 1200);
                  session.declareAttack(attacker.index, target.index);
                  afterSingleAttack();
                } else {
                  if (!isPlayerWaboku) {
                    triggerCardDestruction([attacker.card.uid, target.card.uid], [
                      {
                        uid: attacker.card.uid,
                        isPlayer: false,
                        zoneType: 'MONSTER',
                        zoneIndex: attacker.index,
                      },
                      {
                        uid: target.card.uid,
                        isPlayer: true,
                        zoneType: 'MONSTER',
                        zoneIndex: target.index,
                      },
                    ]);
                  } else {
                    triggerCardDestruction(attacker.card.uid, [
                      {
                        uid: attacker.card.uid,
                        isPlayer: false,
                        zoneType: 'MONSTER',
                        zoneIndex: attacker.index,
                      },
                    ]);
                  }
                  soundFX.playDestruction();
                  session.declareAttack(attacker.index, target.index);
                  afterSingleAttack();
                }
              } else if (target.card.position === 'DEFENSE') {
                const defenderEffDef = session.getEffectiveDefense(target.card);
                if (attackerEffAtk > defenderEffDef) {
                  if (!isPlayerWaboku) {
                    triggerCardDestruction(target.card.uid, [
                      {
                        uid: target.card.uid,
                        isPlayer: true,
                        zoneType: 'MONSTER',
                        zoneIndex: target.index,
                      },
                    ]);
                    soundFX.playDestruction();
                  } else {
                    soundFX.playMagicShield();
                    showNotification(
                      languagePt
                        ? '[WABOKU] O monstro em defesa foi protegido pela aura sagrada de Waboku!'
                        : '[WABOKU] Defense monster was protected by Waboku sacred aura!'
                    );
                  }
                } else if (attackerEffAtk < defenderEffDef) {
                  const dmg = defenderEffDef - attackerEffAtk;
                  setFloatingDamage({ amount: dmg, isPlayer: false, zoneIndex: attacker.index });
                  scheduleTimer(() => setFloatingDamage(null), 1200);
                }
                session.declareAttack(attacker.index, target.index);
                afterSingleAttack();
              }
            }

            forceUpdate();
          }, 280);
        };


        promptPlayerAttackReactions({
          ctx,
          bot,
          opponent,
          attacker,
          selectedTarget,
          callbacks,
          onProceedAttack: proceedWithBotAttack,
          onEndBotTurn,
        });
      };

      const startBattlePhase = () => {
        if (session.matchState.isGameOver) return;

        const hasPlannedAttack = findNextBotAttack() !== null;
        if (!hasPlannedAttack) {
          onEndBotTurn();
          return;
        }

        const enteredPhase = session.nextPhase();
        if (enteredPhase !== 'BATTLE') {
          onEndBotTurn();
          return;
        }

        showNotification(
          languagePt
            ? `[BATALHA] ${bot.nickname} entrou na Fase de Batalha!`
            : `[BATTLE] ${bot.nickname} entered the Battle Phase!`
        );
        forceUpdate();

        scheduleTimer(() => {
          runNextBotAttack();
        }, BOT_ACTION_DELAY_MS);
      };

  startBattlePhase();
}
