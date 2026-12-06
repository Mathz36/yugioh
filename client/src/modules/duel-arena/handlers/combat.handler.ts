import { CLASSIC_CARDS } from '@duel/starter-decks';
import { BOT_ACTION_DELAY_MS, DuelBot } from '@duel/duel-bot';
import { soundFX } from '../../../shared/audio';
import type { DestructionZoneHint } from '../../arena3d/arena3d.types';
import { buildSpellTrapNotification } from '../effectNotifications';
import type { PlaymatControllerContext } from '../playmat.context';

/**
 * Factory producing opponent monster zone click & combat resolution handler
 * (including tactical target selection, Bot Mirror Force / Waboku / boost trap
 * reactive chain with 2-second pacing, lunge animations, and FLIP monster triggers).
 */
export function createCombatHandlers(ctx: PlaymatControllerContext) {
  const {
    session,
    p1,
    p2,
    match,
    languagePt,
    isPlayerTurn,
    selectedAttackerZone,
    tacticalTargetSelection,
    setSelectedAttackerZone,
    setInspectedCard,
    setLungingZone,
    setTargetHitZone,
    setFloatingDamage,
    setFlippedZones,
    setTacticalTargetSelection,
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

  // Clique no Monstro do Oponente (Declaração de Ataque ou Seleção Tática de Alvo)
  const handleOpponentZoneClick = (targetZoneIndex: number | null) => {
    if (targetZoneIndex !== null) {
      const monster = p2.monsterZones[targetZoneIndex];
      if (monster) setInspectedCard(monster);

      // Se a seleção tática genérica de alvos estiver ativa, valida estritamente o tipo de alvo permitido
      if (tacticalTargetSelection) {
        if (tacticalTargetSelection.action === 'DESTROY_SPELL_TRAP') {
          showNotification(
            languagePt
              ? '[AVISO] Clique em uma carta na Zona de Magia/Armadilha do adversário!'
              : '[WARNING] Click a card in the opponent Spell/Trap Zone!'
          );
          return;
        }

        if (
          tacticalTargetSelection.isTrap &&
          (tacticalTargetSelection.action === 'BOOST_ATK_TRAP' ||
            tacticalTargetSelection.action === 'BOOST_DEF_TRAP')
        ) {
          showNotification(
            languagePt
              ? '[AVISO] Clique em um dos SEUS monstros com a face para cima!'
              : '[WARNING] Click one of YOUR face-up monsters!'
          );
          return;
        }

        if (monster) {
          if (
            tacticalTargetSelection.allowedTargetUids &&
            tacticalTargetSelection.allowedTargetUids.length > 0 &&
            !tacticalTargetSelection.allowedTargetUids.includes(monster.uid)
          ) {
            showNotification(
              languagePt
                ? '[AVISO] Este monstro não é um alvo válido para este efeito!'
                : '[WARNING] This monster is not a valid target for this effect!'
            );
            return;
          }

          const isAlreadySelected = tacticalTargetSelection.selectedUids.includes(monster.uid);
          let nextSelectedUids: string[];

          if (isAlreadySelected) {
            nextSelectedUids = tacticalTargetSelection.selectedUids.filter((uid) => uid !== monster.uid);
          } else {
            if (tacticalTargetSelection.selectedUids.length >= tacticalTargetSelection.maxTargets) {
              if (tacticalTargetSelection.maxTargets === 1) {
                nextSelectedUids = [monster.uid];
              } else {
                nextSelectedUids = [
                  ...tacticalTargetSelection.selectedUids.slice(0, tacticalTargetSelection.maxTargets - 1),
                  monster.uid,
                ];
              }
            } else {
              nextSelectedUids = [...tacticalTargetSelection.selectedUids, monster.uid];
            }
          }

          setTacticalTargetSelection({
            ...tacticalTargetSelection,
            selectedUids: nextSelectedUids,
          });
          return;
        }
      }
    }

    if (!isPlayerTurn || match.phase !== 'BATTLE' || selectedAttackerZone === null) return;

    const attackerZone = selectedAttackerZone;
    const attackingCard = p1.monsterZones[attackerZone];
    const defendingCard = targetZoneIndex !== null ? p2.monsterZones[targetZoneIndex] : null;

    if (!attackingCard) return;

    // Checa se o Bot possui Mirror Force baixada com turnSet < currentTurn (com delay de 2s para leitura)
    const botMirrorCheck = session.canActivateMirrorForce(p2.id);
    if (botMirrorCheck.canActivate && botMirrorCheck.trapZoneIndex !== -1) {
      const botTrapCard = p2.spellTrapZones[botMirrorCheck.trapZoneIndex];
      const p1AttackHintsBefore: (DestructionZoneHint & { name: string })[] = [];
      p1.monsterZones.forEach((m, idx) => {
        if (m && m.position === 'ATTACK') {
          p1AttackHintsBefore.push({
            uid: m.uid,
            isPlayer: true,
            zoneType: 'MONSTER',
            zoneIndex: idx,
            name: languagePt && m.data.namePt ? m.data.namePt : m.data.name,
          });
        }
      });

      setIsBotReacting(true);
      setSelectedAttackerZone(null);
      showNotification(
        languagePt
          ? `${p2.nickname} está reagindo ao seu ataque...`
          : `${p2.nickname} is reacting to your attack...`
      );
      forceUpdate();

      scheduleTimer(() => {
        setIsBotReacting(false);
        if (session.matchState.isGameOver) return;
        const botMirrorResult = DuelBot.tryActivateMirrorForceOnAttack(session, p2.id);
        if (botMirrorResult.activated) {
          triggerFieldVfx('MIRROR_FORCE', 900);
          soundFX.playDestruction();
          triggerCameraShake(500);

          const matched = p1AttackHintsBefore.filter((h) =>
            botMirrorResult.destroyedUids.includes(h.uid)
          );
          if (botMirrorResult.destroyedUids.length > 0) {
            triggerCardDestruction(
              botMirrorResult.destroyedUids,
              matched.map(({ uid, isPlayer, zoneType, zoneIndex }) => ({
                uid,
                isPlayer,
                zoneType,
                zoneIndex,
              }))
            );
          }

          emitSpellTrapNotification(
            buildSpellTrapNotification({
              actor: 'BOT',
              actorName: p2.nickname,
              card: botTrapCard?.data ?? CLASSIC_CARDS.MIRROR_FORCE,
              kind: 'ACTIVATE_TRAP',
              action: 'TRIGGER_ON_ATTACK_MIRROR_FORCE',
              languagePt,
              destroyedNames: matched.map((h) => h.name),
            })
          );
          forceUpdate();
        }
      }, BOT_ACTION_DELAY_MS);
      return;
    }

    // Executa a investida 3D e resolução de combate do Jogador (após eventual reação de armadilha do Bot)
    const executePlayerAttackLunge = () => {
      if (session.matchState.isGameOver) return;
      const { deltaX, deltaY } = calculateLungeDelta(true, attackerZone, targetZoneIndex);
      soundFX.playAttackStrike();
      setLungingZone({ isPlayer: true, zoneIndex: attackerZone, targetIndex: targetZoneIndex, deltaX, deltaY });
      setSelectedAttackerZone(null);

      // Timing do Impacto: Dispara exatamente na janela de colisão hit-stop do Lunge (265ms)
      scheduleTimer(() => {
        soundFX.playCollisionImpact(targetZoneIndex === null);
        triggerCameraShake(320);

        // VFX no Destino (Onda de choque + Recoil shake)
        setTargetHitZone({ isPlayer: false, zoneIndex: targetZoneIndex });
        scheduleTimer(() => setTargetHitZone(null), 480);

        const attackerEffAtk = session.getEffectiveAttack(attackingCard, p1, p2);
        const isBotWaboku = session.isWabokuActiveForPlayerId === p2.id;
        const isPlayerWaboku = session.isWabokuActiveForPlayerId === p1.id;

        if (targetZoneIndex === null) {
          // Ataque Direto
          const dmg = isBotWaboku ? 0 : attackerEffAtk;
          if (isBotWaboku) {
            soundFX.playMagicShield();
            showNotification(
              languagePt
                ? 'O oponente está protegido pela aura sagrada de Waboku! O dano direto foi anulado!'
                : 'Opponent is protected by Waboku! Direct damage was negated!'
            );
          } else {
            setFloatingDamage({ amount: dmg, isPlayer: false, zoneIndex: null });
            scheduleTimer(() => setFloatingDamage(null), 1200);
          }
        } else if (defendingCard) {
          // Monstro vs Monstro
          const defenderEffAtk = session.getEffectiveAttack(defendingCard, p2, p1);
          const defenderEffDef = session.getEffectiveDefense(defendingCard);

          // IMPORTANT: Do NOT mutate defendingCard.isFaceDown before session.declareAttack()
          // because declareAttack checks wasFaceDown internally to trigger FLIP effects!
          const wasFaceDown = Boolean(defendingCard.isFaceDown);
          const isDefendingFlipDefense =
            wasFaceDown && defendingCard.position === 'DEFENSE' && defendingCard.data.effectType === 'FLIP';

          if (wasFaceDown) {
            soundFX.playFlipCard(isDefendingFlipDefense);
            setFlippedZones((prev) => [
              ...prev,
              { isPlayer: false, zoneIndex: targetZoneIndex, wasFaceDown: true },
            ]);
            scheduleTimer(() => {
              setFlippedZones((prev) => prev.filter((z) => !(!z.isPlayer && z.zoneIndex === targetZoneIndex)));
            }, 520);
          }

          // Checa se o alvo em DEFENSE possui Efeito FLIP (apenas se estava virado para baixo)
          if (isDefendingFlipDefense) {
            const flipName = languagePt && defendingCard.data.namePt ? defendingCard.data.namePt : defendingCard.data.name;
            const action = defendingCard.data.effectDefinition?.action;
            triggerFlipEffectBanner({ cardName: flipName, action: action || 'FLIP' }, 2600);

            if (action === 'DESTROY_MONSTER') {
              triggerCardDestruction(attackingCard.uid, [
                { uid: attackingCard.uid, isPlayer: true, zoneType: 'MONSTER', zoneIndex: attackerZone },
              ]);
              soundFX.playDestruction();
              triggerCameraShake(420);
            } else if (action === 'RETURN_TO_HAND') {
              soundFX.playReturnToHand();
            }

            // Executa no motor de regras preservando isFaceDown === true para ativar o efeito FLIP
            session.declareAttack(attackerZone, targetZoneIndex);
            forceUpdate();
            return;
          }

          let dmg = 0;
          let isPlayerDamaged = false;
          let damageZoneIndex: number | null = targetZoneIndex;

          if (defendingCard.position === 'ATTACK') {
            if (attackerEffAtk > defenderEffAtk) {
              dmg = isBotWaboku ? 0 : attackerEffAtk - defenderEffAtk;
              isPlayerDamaged = false;
              damageZoneIndex = targetZoneIndex;
              if (!isBotWaboku) {
                triggerCardDestruction(defendingCard.uid, [
                  { uid: defendingCard.uid, isPlayer: false, zoneType: 'MONSTER', zoneIndex: targetZoneIndex },
                ]);
                soundFX.playDestruction();
              } else {
                soundFX.playMagicShield();
                showNotification(
                  languagePt
                    ? 'O monstro do oponente foi protegido pela aura sagrada de Waboku!'
                    : 'Opponent monster was protected by Waboku!'
                );
              }
            } else if (attackerEffAtk < defenderEffAtk) {
              dmg = isPlayerWaboku ? 0 : defenderEffAtk - attackerEffAtk;
              isPlayerDamaged = true;
              damageZoneIndex = attackerZone;
              if (!isPlayerWaboku) {
                triggerCardDestruction(attackingCard.uid, [
                  { uid: attackingCard.uid, isPlayer: true, zoneType: 'MONSTER', zoneIndex: attackerZone },
                ]);
                soundFX.playDestruction();
              } else {
                soundFX.playMagicShield();
              }
            } else {
              // Empate (double KO)
              const tieHints: DestructionZoneHint[] = [];
              if (!isPlayerWaboku) {
                tieHints.push({ uid: attackingCard.uid, isPlayer: true, zoneType: 'MONSTER', zoneIndex: attackerZone });
              }
              if (!isBotWaboku) {
                tieHints.push({ uid: defendingCard.uid, isPlayer: false, zoneType: 'MONSTER', zoneIndex: targetZoneIndex });
              }
              if (tieHints.length > 0) {
                triggerCardDestruction(tieHints.map((h) => h.uid), tieHints);
                soundFX.playDestruction();
              } else {
                soundFX.playMagicShield();
              }
            }
          } else {
            // DEFENSE (using effective DEF including Castle Walls temporary boost)
            if (attackerEffAtk > defenderEffDef) {
              if (!isBotWaboku) {
                triggerCardDestruction(defendingCard.uid, [
                  { uid: defendingCard.uid, isPlayer: false, zoneType: 'MONSTER', zoneIndex: targetZoneIndex },
                ]);
                soundFX.playDestruction();
              } else {
                soundFX.playMagicShield();
                showNotification(
                  languagePt
                    ? 'O monstro em defesa foi protegido pela aura sagrada de Waboku!'
                    : 'Opponent defense monster was protected by Waboku!'
                );
              }
            } else if (attackerEffAtk < defenderEffDef) {
              dmg = isPlayerWaboku ? 0 : defenderEffDef - attackerEffAtk;
              isPlayerDamaged = true;
              damageZoneIndex = attackerZone;
            }
          }

          if (dmg > 0) {
            setFloatingDamage({ amount: dmg, isPlayer: isPlayerDamaged, zoneIndex: damageZoneIndex });
            scheduleTimer(() => setFloatingDamage(null), 1200);
          }
        }

        // Executa no motor de regras após impacto
        session.declareAttack(attackerZone, targetZoneIndex);
        forceUpdate();
      }, 265);

      // Finaliza o Lunge após o ciclo completo da animação 3D (560ms)
      scheduleTimer(() => {
        setLungingZone(null);
        forceUpdate();
      }, 560);
    };

    // Checa se o Bot ativa Reinforcements / Castle Walls em resposta ao ataque (delay de 2s)
    const botBoostReaction = DuelBot.findBotBoostTrapReaction(session, attackerZone, targetZoneIndex);
    if (
      botBoostReaction.shouldActivate &&
      botBoostReaction.action &&
      botBoostReaction.trapCard &&
      botBoostReaction.targetMonster
    ) {
      const { action: boostAction, trapCard: botBoostCard, targetMonster: botTarget, boost } =
        botBoostReaction;
      const targetName =
        languagePt && botTarget.data.namePt ? botTarget.data.namePt : botTarget.data.name;
      setIsBotReacting(true);
      setSelectedAttackerZone(null);
      showNotification(
        languagePt
          ? `${p2.nickname} está reagindo ao seu ataque...`
          : `${p2.nickname} is reacting to your attack...`
      );
      forceUpdate();

      scheduleTimer(() => {
        setIsBotReacting(false);
        if (session.matchState.isGameOver) return;
        const activated = session.activateTrap(botBoostCard.uid, botTarget.uid);
        if (activated) {
          soundFX.playMagicShield();
          emitSpellTrapNotification(
            buildSpellTrapNotification({
              actor: 'BOT',
              actorName: p2.nickname,
              card: botBoostCard.data,
              kind: 'ACTIVATE_TRAP',
              action: boostAction,
              languagePt,
              targetMonsterName: targetName,
              value: boost,
            })
          );
          forceUpdate();
        }
        scheduleTimer(() => executePlayerAttackLunge(), BOT_ACTION_DELAY_MS);
      }, BOT_ACTION_DELAY_MS);
      return;
    }

    // Checa se o Bot ativa Waboku em resposta ao ataque (delay de 2s)
    const botWabokuCheck = DuelBot.shouldBotActivateWaboku(session, attackerZone, targetZoneIndex);
    if (botWabokuCheck.shouldActivate && botWabokuCheck.trapZoneIndex !== -1) {
      const botWabokuCard = botWabokuCheck.trapCard;
      setIsBotReacting(true);
      setSelectedAttackerZone(null);
      showNotification(
        languagePt
          ? `${p2.nickname} está reagindo ao seu ataque...`
          : `${p2.nickname} is reacting to your attack...`
      );
      forceUpdate();

      scheduleTimer(() => {
        setIsBotReacting(false);
        if (session.matchState.isGameOver) return;
        const activated = session.activateWaboku(p2.id, botWabokuCheck.trapZoneIndex);
        if (activated) {
          soundFX.playMagicShield();
          emitSpellTrapNotification(
            buildSpellTrapNotification({
              actor: 'BOT',
              actorName: p2.nickname,
              card: botWabokuCard?.data ?? CLASSIC_CARDS.WABOKU,
              kind: 'ACTIVATE_TRAP',
              action: 'WABOKU_SHIELD',
              languagePt,
            })
          );
          forceUpdate();
        }
        scheduleTimer(() => executePlayerAttackLunge(), BOT_ACTION_DELAY_MS);
      }, BOT_ACTION_DELAY_MS);
      return;
    }

    executePlayerAttackLunge();
  };

  return {
    handleOpponentZoneClick,
  };
}
