import React from 'react';
import { CLASSIC_CARDS } from '@duel/starter-decks';
import type { CardInstance } from '@duel/duel-types';
import { DuelBot, BOT_ACTION_DELAY_MS } from '@duel/duel-bot';
import { soundFX } from '../../../shared/audio';
import type { DestructionZoneHint } from '../../arena3d/arena3d.types';
import { buildSpellTrapNotification } from '../effectNotifications';
import type { PlaymatControllerContext } from '../playmat.context';
import { applyBotSpellTrapActionFeedback } from './bot-feedback';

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
 * 2-second paced turn (pre-summon Spell/Trap queue, summon + Trap Hole prompt,
 * post-summon Spell/Trap queue, Battle Phase attacks with player reaction chain, and pass back).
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
    setSummonChoiceModal,
    setSpellChoiceModal,
    setTacticalTargetSelection,
    setSlamZone,
    setLungingZone,
    setTargetHitZone,
    setFloatingDamage,
    setFloatingHeal,
    setRecentDrawnUids,
    setFlippedZones,
    setPriorityPrompt,
    setCelebratoryBanner,
    setRaigekiActive,
    setIsBotReacting,
    scheduleTimer,
    triggerCardDestruction,
    triggerFieldVfx,
    triggerCameraShake,
    triggerActionBanner,
    triggerFlipEffectBanner,
    emitSpellTrapNotification,
    calculateLungeDelta,
    showNotification,
    forceUpdate,
  } = ctx;
  const { handleActivateBoostTrap, handleActivateWaboku } = callbacks;
  void setIsBotReacting;
  void setRaigekiActive;
  void setCelebratoryBanner;
  void setFloatingHeal;
  void triggerFieldVfx;
    if (!isPlayerTurn || match.isGameOver) return;

    // Anuncia a passagem do turno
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

    // Helper para encerrar o turno do Bot e devolver o controle ao jogador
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

    // Executa Magias e Armadilhas do Bot UMA POR VEZ com intervalo de 2s (BOT_ACTION_DELAY_MS)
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

    // Executa a IA do Bot aguardando 2s antes da primeira ação para leitura confortável
    scheduleTimer(() => {
      const bot = session.getActivePlayer();
      const opponent = session.getOpponentPlayer();
      if (session.matchState.isGameOver) return;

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
          endBotTurnToPlayer();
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

        // Cadeia de reações de ataque do Jogador: Mirror Force -> Waboku -> Reinforcements -> Castle Walls
        const attackerNameForPrompt =
          languagePt && attacker.card.data.namePt
            ? attacker.card.data.namePt
            : attacker.card.data.name;
        const attackerAtkForPrompt = session.getEffectiveAttack(attacker.card, bot, opponent);
        const attackedFaceUpMonster =
          selectedTarget && !selectedTarget.card.isFaceDown ? selectedTarget.card : null;
        const attackedMonsterName = attackedFaceUpMonster
          ? languagePt && attackedFaceUpMonster.data.namePt
            ? attackedFaceUpMonster.data.namePt
            : attackedFaceUpMonster.data.name
          : '';

        const promptCastleWalls = () => {
          if (attackedFaceUpMonster) {
            const cwCheck = session.canActivateBoostTrap(p1.id, 'BOOST_DEF_TRAP');
            if (cwCheck.canActivate && cwCheck.card) {
              const trapCard = cwCheck.card;
              const trapName =
                languagePt && trapCard.data.namePt ? trapCard.data.namePt : trapCard.data.name;
              const boost = Number(trapCard.data.effectDefinition?.value ?? 500);
              const currentDef = session.getEffectiveDefense(attackedFaceUpMonster);

              setPriorityPrompt({
                type: 'BOOST_DEF_TRAP',
                badge: languagePt ? 'RESPOSTA DE ATAQUE' : 'ATTACK REACTION',
                badgeIcon: '[ARMADILHA]',
                title: languagePt ? 'JANELA DE PRIORIDADE' : 'PRIORITY WINDOW',
                cardName: trapName,
                cardImage: trapCard.data.imageUrl,
                cardType: 'TRAP',
                accentColor: 'sky',
                message: languagePt
                  ? `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) está atacando ${attackedMonsterName} (DEF ${currentDef}). Deseja ativar ${trapName} (+${boost} DEF até o fim do turno)?`
                  : `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) is attacking ${attackedMonsterName} (DEF ${currentDef}). Activate ${trapName} (+${boost} DEF until end of turn)?`,
                confirmText: languagePt ? `Ativar ${trapName}` : `Activate ${trapName}`,
                declineText: languagePt ? 'Guardar / Passar' : 'Keep / Pass',
                onConfirm: () => {
                  setPriorityPrompt(null);
                  handleActivateBoostTrap(
                    cwCheck.trapZoneIndex,
                    'BOOST_DEF_TRAP',
                    attackedFaceUpMonster.uid
                  );
                  proceedWithBotAttack();
                },
                onDecline: () => {
                  setPriorityPrompt(null);
                  proceedWithBotAttack();
                },
              });
              return;
            }
          }
          proceedWithBotAttack();
        };

        const promptReinforcements = () => {
          if (attackedFaceUpMonster) {
            const reinfCheck = session.canActivateBoostTrap(p1.id, 'BOOST_ATK_TRAP');
            if (reinfCheck.canActivate && reinfCheck.card) {
              const trapCard = reinfCheck.card;
              const trapName =
                languagePt && trapCard.data.namePt ? trapCard.data.namePt : trapCard.data.name;
              const boost = Number(trapCard.data.effectDefinition?.value ?? 500);
              const currentAtk = session.getEffectiveAttack(attackedFaceUpMonster, p1, p2);

              setPriorityPrompt({
                type: 'BOOST_ATK_TRAP',
                badge: languagePt ? 'RESPOSTA DE ATAQUE' : 'ATTACK REACTION',
                badgeIcon: '[ARMADILHA]',
                title: languagePt ? 'JANELA DE PRIORIDADE' : 'PRIORITY WINDOW',
                cardName: trapName,
                cardImage: trapCard.data.imageUrl,
                cardType: 'TRAP',
                accentColor: 'amber',
                message: languagePt
                  ? `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) está atacando ${attackedMonsterName} (ATK ${currentAtk}). Deseja ativar ${trapName} (+${boost} ATK até o fim do turno)?`
                  : `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) is attacking ${attackedMonsterName} (ATK ${currentAtk}). Activate ${trapName} (+${boost} ATK until end of turn)?`,
                confirmText: languagePt ? `Ativar ${trapName}` : `Activate ${trapName}`,
                declineText: languagePt ? 'Guardar / Passar' : 'Keep / Pass',
                onConfirm: () => {
                  setPriorityPrompt(null);
                  handleActivateBoostTrap(
                    reinfCheck.trapZoneIndex,
                    'BOOST_ATK_TRAP',
                    attackedFaceUpMonster.uid
                  );
                  promptCastleWalls();
                },
                onDecline: () => {
                  setPriorityPrompt(null);
                  promptCastleWalls();
                },
              });
              return;
            }
          }
          promptCastleWalls();
        };

        const promptWaboku = () => {
          if (session.isWabokuActiveForPlayerId !== p1.id) {
            const wabokuCheck = session.canActivateWaboku(p1.id);
            if (wabokuCheck.canActivate) {
              const trapCard = p1.spellTrapZones[wabokuCheck.trapZoneIndex];
              const trapName =
                languagePt && trapCard?.data.namePt
                  ? trapCard.data.namePt
                  : trapCard?.data.name || 'Waboku';

              setPriorityPrompt({
                type: 'WABOKU',
                badge: languagePt ? 'RESPOSTA DE ATAQUE' : 'ATTACK REACTION',
                badgeIcon: '[ARMADILHA]',
                title: languagePt ? 'JANELA DE PRIORIDADE' : 'PRIORITY WINDOW',
                cardName: trapName,
                cardImage: trapCard?.data.imageUrl,
                cardType: 'TRAP',
                accentColor: 'sky',
                message: languagePt
                  ? `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) declarou um ataque! Deseja ativar ${trapName} para proteger seus monstros e zerar o dano de batalha neste turno?`
                  : `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) declared an attack! Activate ${trapName} to protect your monsters and reduce battle damage to 0 this turn?`,
                confirmText: languagePt ? `Ativar ${trapName}` : `Activate ${trapName}`,
                declineText: languagePt ? 'Guardar / Passar' : 'Keep / Pass',
                onConfirm: () => {
                  setPriorityPrompt(null);
                  handleActivateWaboku(wabokuCheck.trapZoneIndex);
                  proceedWithBotAttack();
                },
                onDecline: () => {
                  setPriorityPrompt(null);
                  promptReinforcements();
                },
              });
              return;
            }
          }
          promptReinforcements();
        };

        const playerMirrorCheck = session.canActivateMirrorForce(p1.id);
        if (playerMirrorCheck.canActivate) {
          const trapCard = p1.spellTrapZones[playerMirrorCheck.trapZoneIndex];
          const trapName =
            languagePt && trapCard?.data.namePt
              ? trapCard.data.namePt
              : trapCard?.data.name || 'Força do Espelho';

          setPriorityPrompt({
            type: 'MIRROR_FORCE',
            badge: languagePt ? 'RESPOSTA DE ATAQUE' : 'ATTACK REACTION',
            badgeIcon: '[ARMADILHA]',
            title: languagePt ? 'JANELA DE PRIORIDADE' : 'PRIORITY WINDOW',
            cardName: trapName,
            cardImage: trapCard?.data.imageUrl,
            cardType: 'TRAP',
            accentColor: 'cyan',
            message: languagePt
              ? `Deseja ativar ${trapName} (Mirror Force) em resposta ao ataque de ${attackerNameForPrompt}?`
              : `Do you wish to activate Mirror Force in response to ${attackerNameForPrompt}'s attack?`,
            confirmText: languagePt ? `Ativar ${trapName}` : 'Activate Mirror Force',
            declineText: languagePt ? 'Guardar / Passar' : 'Keep / Pass',
            onConfirm: () => {
              setPriorityPrompt(null);
              const botAttackHints: DestructionZoneHint[] = [];
              const destroyedNames: string[] = [];
              bot.monsterZones.forEach((m, idx) => {
                if (m && m.position === 'ATTACK') {
                  botAttackHints.push({
                    uid: m.uid,
                    isPlayer: false,
                    zoneType: 'MONSTER',
                    zoneIndex: idx,
                  });
                  destroyedNames.push(languagePt && m.data.namePt ? m.data.namePt : m.data.name);
                }
              });

              session.activateMirrorForce(p1.id, playerMirrorCheck.trapZoneIndex);
              triggerFieldVfx('MIRROR_FORCE', 900);
              soundFX.playDestruction();
              triggerCameraShake(500);

              if (botAttackHints.length > 0) {
                triggerCardDestruction(
                  botAttackHints.map((h) => h.uid),
                  botAttackHints
                );
              }

              emitSpellTrapNotification(
                buildSpellTrapNotification({
                  actor: 'PLAYER',
                  actorName: p1.nickname,
                  card: trapCard?.data ?? CLASSIC_CARDS.MIRROR_FORCE,
                  kind: 'ACTIVATE_TRAP',
                  action: 'TRIGGER_ON_ATTACK_MIRROR_FORCE',
                  languagePt,
                  destroyedNames,
                })
              );

              setLungingZone(null);
              forceUpdate();

              scheduleTimer(() => {
                endBotTurnToPlayer();
              }, BOT_ACTION_DELAY_MS);
            },
            onDecline: () => {
              setPriorityPrompt(null);
              promptWaboku();
            },
          });
        } else {
          promptWaboku();
        }
      };

      const runBotBattlePhase = () => {
        if (session.matchState.isGameOver) return;

        const hasPlannedAttack = findNextBotAttack() !== null;
        if (!hasPlannedAttack) {
          endBotTurnToPlayer();
          return;
        }

        const enteredPhase = session.nextPhase();
        if (enteredPhase !== 'BATTLE') {
          endBotTurnToPlayer();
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

      const proceedWithBotTurnAfterSummon = () => {
        if (session.matchState.isGameOver) return;
        // 1c. Reavalia Magias/Armadilhas pós-invocação uma por uma (2s cada)
        runBotSpellTrapQueue(runBotBattlePhase);
      };

      const runBotSummonStep = () => {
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
                      proceedWithBotTurnAfterSummon();
                    }, BOT_ACTION_DELAY_MS);
                  },
                  onDecline: () => {
                    setPriorityPrompt(null);
                    scheduleTimer(() => {
                      proceedWithBotTurnAfterSummon();
                    }, BOT_ACTION_DELAY_MS);
                  },
                });
                forceUpdate();
                return;
              }
            }

            forceUpdate();
            scheduleTimer(() => {
              proceedWithBotTurnAfterSummon();
            }, BOT_ACTION_DELAY_MS);
            return;
          }
        }

        proceedWithBotTurnAfterSummon();
      };

      // 1a. Bot ativa Magias / baixa Armadilhas antes de invocar, uma por uma (2s cada)
      runBotSpellTrapQueue(runBotSummonStep);
    }, BOT_ACTION_DELAY_MS);
}
