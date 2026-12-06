import { CLASSIC_CARDS } from '@duel/starter-decks';
import type { BattlePosition, CardInstance } from '@duel/duel-types';
import { BOT_ACTION_DELAY_MS, DuelBot } from '@duel/duel-bot';
import { soundFX } from '../../../shared/audio';
import type { DestructionZoneHint } from '../../arena3d/arena3d.types';
import { buildSpellTrapNotification } from '../effectNotifications';
import type { PlaymatControllerContext } from '../playmat.context';
import { isSpellOrTrapCard } from '../playmat.helpers';
import { checkCardRequiresTargeting as evaluateCardTargeting } from '../playmat.targeting';

/**
 * Factory producing hand selection, monster summon/tribute, flip position reveal,
 * and opponent Spell/Trap targeting click handlers bound to the current render context.
 */
export function createSummonAndFieldHandlers(ctx: PlaymatControllerContext) {
  const {
    session,
    p1,
    p2,
    match,
    languagePt,
    isPlayerTurn,
    isBotReacting,
    selectedHandCardUid,
    selectedTributeZones,
    selectedAttackerZone,
    summonChoiceModal,
    tacticalTargetSelection,
    setSelectedHandCardUid,
    setPendingSummonZone,
    setSelectedTributeZones,
    setSummonChoiceModal,
    setSelectedAttackerZone,
    setInspectedCard,
    setSlamZone,
    setFlippedZones,
    setTacticalTargetSelection,
    setIsBotReacting,
    scheduleTimer,
    triggerCardDestruction,
    triggerCameraShake,
    triggerActionBanner,
    triggerFlipEffectBanner,
    emitSpellTrapNotification,
    showNotification,
    forceUpdate,
  } = ctx;

  const checkCardRequiresTargeting = (
    card: CardInstance,
    zoneIndex: number = 0,
    options?: { isSpell?: boolean; cardUid?: string }
  ): boolean => evaluateCardTargeting(ctx, card, zoneIndex, options);

  const handleSelectHandCard = (card: CardInstance) => {
    setInspectedCard(card);
    if (!isPlayerTurn || (match.phase !== 'MAIN1' && match.phase !== 'MAIN2')) return;
    const isMonster = !card.data.type.toLowerCase().includes('spell') &&
                      !card.data.type.toLowerCase().includes('mágica') &&
                      !card.data.type.toLowerCase().includes('trap') &&
                      !card.data.type.toLowerCase().includes('armadilha');
    if (isMonster && p1.hasNormalSummonedThisTurn) {
      showNotification(
        languagePt
          ? '[AVISO] Você já realizou sua Invocação Normal neste turno!'
          : '[WARNING] You already performed your Normal Summon this turn!'
      );
      return;
    }
    setSelectedHandCardUid(selectedHandCardUid === card.uid ? null : card.uid);
    setPendingSummonZone(null);
    setSelectedTributeZones([]);
  };

  // Clique na Zona de Magia/Armadilha do Oponente (Seleção Tática de Alvo com Mira)
  const handleOpponentSpellTrapZoneClick = (zoneIndex: number) => {
    const card = p2.spellTrapZones[zoneIndex];
    if (card) setInspectedCard(card);

    if (tacticalTargetSelection && tacticalTargetSelection.action === 'DESTROY_SPELL_TRAP' && card) {
      const isAlreadySelected = tacticalTargetSelection.selectedUids.includes(card.uid);
      let nextSelectedUids: string[];

      if (isAlreadySelected) {
        nextSelectedUids = tacticalTargetSelection.selectedUids.filter((uid) => uid !== card.uid);
      } else {
        if (tacticalTargetSelection.selectedUids.length >= tacticalTargetSelection.maxTargets) {
          if (tacticalTargetSelection.maxTargets === 1) {
            nextSelectedUids = [card.uid];
          } else {
            nextSelectedUids = [
              ...tacticalTargetSelection.selectedUids.slice(0, tacticalTargetSelection.maxTargets - 1),
              card.uid,
            ];
          }
        } else {
          nextSelectedUids = [...tacticalTargetSelection.selectedUids, card.uid];
        }
      }

      setTacticalTargetSelection({
        ...tacticalTargetSelection,
        selectedUids: nextSelectedUids,
      });
    }
  };

  // Clique na Zona de Monstro do Jogador
  const handlePlayerMonsterZoneClick = (zoneIndex: number) => {
    if (match.isGameOver || isBotReacting) return;

    // Mira tática de Armadilhas de Bônus (Reinforcements / Castle Walls): permite escolher qual monstro face-up recebe +500
    if (
      tacticalTargetSelection?.isTrap &&
      (tacticalTargetSelection.action === 'BOOST_ATK_TRAP' ||
        tacticalTargetSelection.action === 'BOOST_DEF_TRAP')
    ) {
      const candidate = p1.monsterZones[zoneIndex];
      if (!candidate || candidate.isFaceDown) {
        showNotification(
          languagePt
            ? '[AVISO] Selecione um monstro seu com a face para cima!'
            : '[WARNING] Select one of your face-up monsters!'
        );
        return;
      }
      setInspectedCard(candidate);
      const isAlreadySelected = tacticalTargetSelection.selectedUids.includes(candidate.uid);
      setTacticalTargetSelection({
        ...tacticalTargetSelection,
        selectedUids: isAlreadySelected ? [] : [candidate.uid],
      });
      return;
    }

    if (!isPlayerTurn) return;

    // Se há carta da mão selecionada
    if (selectedHandCardUid) {
      const card = p1.hand.find((c) => c.uid === selectedHandCardUid);
      if (!card) return;

      // Blindagem: Cartas Mágicas e Armadilhas NÃO podem ser colocadas nas Zonas de Monstro
      if (isSpellOrTrapCard(card)) {
        showNotification(
          languagePt
            ? '[AVISO] Cartas Mágicas e Armadilhas só podem ser colocadas nas Zonas de Magia e Armadilha (M/A) abaixo!'
            : '[WARNING] Spell and Trap cards can only be placed in the Spell & Trap Zones (M/A) below!'
        );
        return;
      }

      // Invocação de Monstro permitida na Fase Principal 1 ou 2
      if (match.phase === 'MAIN1' || match.phase === 'MAIN2') {
        const requiredTributes = card.data.level <= 4 ? 0 : card.data.level <= 6 ? 1 : 2;
        const targetMonster = p1.monsterZones[zoneIndex];

        // Caso com Sacrifício (Nível 5+)
      if (requiredTributes > 0) {
        // Se já selecionou os sacrifícios necessários:
        // Clicar em qualquer uma das zonas sacrificadas OU em uma zona vazia dispara a invocação imediata!
        if (selectedTributeZones.length === requiredTributes) {
          if (selectedTributeZones.includes(zoneIndex) || targetMonster === null) {
            setSummonChoiceModal({
              zoneIndex,
              tributeIndices: selectedTributeZones,
              card,
            });
            return;
          }
          showNotification(
            languagePt
              ? `[AVISO] Você já selecionou os ${requiredTributes} sacrifício(s). Clique em uma das zonas liberadas ou vazias para invocar!`
              : `[WARNING] You already selected ${requiredTributes} tribute(s). Click on one of the vacated or empty zones to summon!`
          );
          return;
        }

        // Se ainda não completou a seleção de sacrifícios:
        if (targetMonster !== null) {
          if (selectedTributeZones.includes(zoneIndex)) {
            // Desmarca o tributo
            setSelectedTributeZones(selectedTributeZones.filter((z) => z !== zoneIndex));
          } else {
            // Adiciona como tributo
            const nextTributes = [...selectedTributeZones, zoneIndex];
            setSelectedTributeZones(nextTributes);

            if (nextTributes.length === requiredTributes) {
              const cardName = (languagePt && card.data.namePt) ? card.data.namePt : card.data.name;
              showNotification(
                languagePt
                  ? `[PRONTO] ${requiredTributes} sacrifício(s) pronto(s)! Agora clique na zona onde deseja baixar ${cardName}!`
                  : `[READY] ${requiredTributes} tribute(s) ready! Now click on the zone to summon ${cardName}!`
              );
            }
          }
          return;
        }

        // Clicou numa zona vazia antes de selecionar os sacrifícios
        showNotification(
          languagePt
            ? `[TRIBUTO] Monstro Nível ${card.data.level} exige selecionar ${requiredTributes} monstro(s) no seu campo como sacrifício primeiro!`
            : `[TRIBUTE] Level ${card.data.level} monster requires selecting ${requiredTributes} monster(s) on your field as tribute first!`
        );
        return;
      }

      // Caso sem Sacrifício (Nível 1 a 4) -> Pergunta ao jogador se deseja invocar em Ataque ou Baixar virado para baixo
        if (targetMonster === null) {
          setSummonChoiceModal({
            zoneIndex,
            tributeIndices: [],
            card,
          });
          return;
        } else {
          showNotification(
            languagePt
              ? '[AVISO] Esta zona já está ocupada por outro monstro!'
              : '[WARNING] This zone is already occupied by another monster!'
          );
          return;
        }
      }
      return;
    }

    const currentMonster = p1.monsterZones[zoneIndex];
    if (!currentMonster) return;

    setInspectedCard(currentMonster);

    // 2. Mudança de Posição Ilimitada ao Clicar na Carta (Apenas na Fase Principal)
    if (match.phase === 'MAIN1' || match.phase === 'MAIN2') {
      if (selectedHandCardUid === null && selectedAttackerZone === null) {
        // Trava de Flip: Um monstro baixado virado para baixo não pode ser virado no mesmo turno
        if (
          currentMonster.isFaceDown &&
          currentMonster.turnSet !== undefined &&
          currentMonster.turnSet === match.currentTurn
        ) {
          showNotification(
            languagePt
              ? '[AVISO] Esta carta foi baixada neste turno e só poderá ser revelada no próximo turno!'
              : '[WARNING] This card was set this turn and can only be flipped next turn!'
          );
          return;
        }

        // Verifica de forma 100% genérica se a carta virada para baixo requer mira tática via metadados
        if (currentMonster.isFaceDown && checkCardRequiresTargeting(currentMonster, zoneIndex)) {
          return;
        }

        executeFlipPositionChange(zoneIndex);
        return;
      }
    }

    // 3. Seleção de Ataque (BATTLE PHASE)
    if (match.phase === 'BATTLE') {
      if (currentMonster.position === 'ATTACK' && !currentMonster.hasAttacked) {
        if (currentMonster.turnSummoned === match.currentTurn) {
          showNotification(
            languagePt
              ? '[AVISO] Este monstro foi invocado neste turno e só poderá atacar no próximo turno!'
              : '[WARNING] This monster was summoned this turn and cannot attack until next turn!'
          );
          return;
        }
        setSelectedAttackerZone(selectedAttackerZone === zoneIndex ? null : zoneIndex);
      } else if (currentMonster.position === 'DEFENSE') {
        showNotification(
          languagePt
            ? '[AVISO] Monstros em Posição de Defesa não podem atacar!'
            : '[WARNING] Monsters in Defense Position cannot attack!'
        );
      }
    }
  };

  // Executa a mudança de posição e resolução de efeito FLIP com ou sem alvos selecionados
  const executeFlipPositionChange = (zoneIndex: number, selectedTargetUids?: string[]) => {
    const monsterBeforeFlip = p1.monsterZones[zoneIndex];
    const wasFaceDown = Boolean(monsterBeforeFlip?.isFaceDown);
    const oppHintsBefore: DestructionZoneHint[] = [];
    p2.monsterZones.forEach((m, idx) => {
      if (m) oppHintsBefore.push({ uid: m.uid, isPlayer: false, zoneType: 'MONSTER', zoneIndex: idx });
    });

    const posResult = session.changeMonsterPosition(zoneIndex, selectedTargetUids);
    if (posResult.success) {
      if (wasFaceDown) {
        soundFX.playFlipCard(Boolean(posResult.flipped && posResult.flipEffect));
      } else {
        soundFX.playPlaceCard();
      }
      setFlippedZones((prev) => [...prev, { isPlayer: true, zoneIndex, wasFaceDown }]);
      scheduleTimer(() => {
        setFlippedZones((prev) => prev.filter((z) => !(z.isPlayer && z.zoneIndex === zoneIndex)));
      }, 520);

      if (posResult.flipped && posResult.flipEffect) {
        triggerFlipEffectBanner(posResult.flipEffect, 3000);

        if (posResult.flipEffect.action === 'DESTROY_MONSTER') {
          soundFX.playDestruction();
          triggerCameraShake(380);
          const targetUids =
            posResult.flipEffect.targetCardUids ||
            (posResult.flipEffect.targetCardUid ? [posResult.flipEffect.targetCardUid] : []);
          if (targetUids.length > 0) {
            const matchedHints = oppHintsBefore.filter((h) => targetUids.includes(h.uid));
            triggerCardDestruction(targetUids, matchedHints);
          }
          if (posResult.flipEffect.targetName) {
            showNotification(
              languagePt
                ? `[EFEITO FLIP] ${posResult.flipEffect.targetName} do oponente foi destruído!`
                : `[FLIP EFFECT] Opponent's ${posResult.flipEffect.targetName} was destroyed!`
            );
          }
        } else if (posResult.flipEffect.action === 'RETURN_TO_HAND') {
          soundFX.playReturnToHand();
          if (posResult.flipEffect.targetNames && posResult.flipEffect.targetNames.length > 0) {
            showNotification(
              languagePt
                ? `[EFEITO FLIP] ${posResult.flipEffect.targetNames.join(', ')} retornou para a mão do oponente!`
                : `[FLIP EFFECT] ${posResult.flipEffect.targetNames.join(', ')} returned to opponent's hand!`
            );
          } else if (posResult.flipEffect.targetName) {
            showNotification(
              languagePt
                ? `[EFEITO FLIP] ${posResult.flipEffect.targetName} retornou para a mão do oponente!`
                : `[FLIP EFFECT] ${posResult.flipEffect.targetName} returned to opponent's hand!`
            );
          }
        }
      }

      // Trap Hole também responde à Invocação por Virar (Flip Summon) com ATK >= 1000 (delay de 2s)
      if (wasFaceDown && posResult.flipped) {
        const flippedMonster = p1.monsterZones[zoneIndex];
        if (flippedMonster && !flippedMonster.isFaceDown) {
          const botTrapCheck = session.canActivateTrapHole(flippedMonster, p2.id);
          if (botTrapCheck.canActivate && botTrapCheck.trapZoneIndex !== -1) {
            const botTrapCard = p2.spellTrapZones[botTrapCheck.trapZoneIndex];
            const flippedUid = flippedMonster.uid;
            const flippedName =
              languagePt && flippedMonster.data.namePt
                ? flippedMonster.data.namePt
                : flippedMonster.data.name;
            setIsBotReacting(true);
            showNotification(
              languagePt
                ? `${p2.nickname} está reagindo à sua Invocação por Virar...`
                : `${p2.nickname} is reacting to your Flip Summon...`
            );
            scheduleTimer(() => {
              setIsBotReacting(false);
              if (session.matchState.isGameOver) return;
              const trapTriggered = DuelBot.tryActivateTrapHoleOnSummon(session, p2.id, zoneIndex);
              if (trapTriggered) {
                soundFX.playDestruction();
                triggerCameraShake(420);
                triggerCardDestruction(flippedUid, [
                  { uid: flippedUid, isPlayer: true, zoneType: 'MONSTER', zoneIndex },
                ]);
                emitSpellTrapNotification(
                  buildSpellTrapNotification({
                    actor: 'BOT',
                    actorName: p2.nickname,
                    card: botTrapCard?.data ?? CLASSIC_CARDS.TRAP_HOLE,
                    kind: 'ACTIVATE_TRAP',
                    action: 'TRAP_TRIGGER_ON_SUMMON',
                    languagePt,
                    targetMonsterName: flippedName,
                    destroyedNames: [flippedName],
                  })
                );
                forceUpdate();
              }
            }, BOT_ACTION_DELAY_MS);
          }
        }
      }

      setTacticalTargetSelection(null);
      forceUpdate();
    }
  };

  // Executa Invocação Direta ou Baixar virado para baixo
  const executeSummon = (
    zoneIndex: number,
    tributeIndices: number[],
    position: BattlePosition = 'ATTACK',
    isFaceDown: boolean = false
  ) => {
    const cardUidToSummon = selectedHandCardUid || summonChoiceModal?.card.uid;
    if (!cardUidToSummon) return;
    const success = session.normalSummon(cardUidToSummon, zoneIndex, position, tributeIndices, isFaceDown);
    if (success) {
      setSelectedHandCardUid(null);
      setPendingSummonZone(null);
      setSelectedTributeZones([]);
      setSummonChoiceModal(null);

      // 1. VFX de Posicionamento: Card Slam e Som de Impacto
      soundFX.playPlaceCard();
      setSlamZone({ isPlayer: true, zoneIndex });
      scheduleTimer(() => setSlamZone(null), 500);

      // 2. Verifica se o Bot possui Trap Hole armada contra a Invocação Normal aberta do Jogador (delay de 2s)
      if (!isFaceDown) {
        const summonedCard = p1.monsterZones[zoneIndex];
        if (summonedCard) {
          const summonedUid = summonedCard.uid;
          const summonedName =
            languagePt && summonedCard.data.namePt
              ? summonedCard.data.namePt
              : summonedCard.data.name;
          const botTrapCheck = session.canActivateTrapHole(summonedCard, p2.id);
          if (botTrapCheck.canActivate && botTrapCheck.trapZoneIndex !== -1) {
            const botTrapCard = p2.spellTrapZones[botTrapCheck.trapZoneIndex];
            setIsBotReacting(true);
            showNotification(
              languagePt
                ? `${p2.nickname} está reagindo à sua invocação...`
                : `${p2.nickname} is reacting to your summon...`
            );
            scheduleTimer(() => {
              setIsBotReacting(false);
              if (session.matchState.isGameOver) return;
              const trapTriggered = DuelBot.tryActivateTrapHoleOnSummon(session, p2.id, zoneIndex);
              if (trapTriggered) {
                soundFX.playDestruction();
                triggerCameraShake(420);
                triggerCardDestruction(summonedUid, [
                  { uid: summonedUid, isPlayer: true, zoneType: 'MONSTER', zoneIndex },
                ]);
                emitSpellTrapNotification(
                  buildSpellTrapNotification({
                    actor: 'BOT',
                    actorName: p2.nickname,
                    card: botTrapCard?.data ?? CLASSIC_CARDS.TRAP_HOLE,
                    kind: 'ACTIVATE_TRAP',
                    action: 'TRAP_TRIGGER_ON_SUMMON',
                    languagePt,
                    targetMonsterName: summonedName,
                    destroyedNames: [summonedName],
                  })
                );
                forceUpdate();
              }
            }, BOT_ACTION_DELAY_MS);
          }
        }
      }

      forceUpdate();
    } else {
      showNotification(languagePt ? '[FALHA] Falha ao invocar monstro. Verifique as regras.' : '[FAILED] Failed to summon monster. Check the rules.');
    }
  };

  return {
    handleSelectHandCard,
    handleOpponentSpellTrapZoneClick,
    handlePlayerMonsterZoneClick,
    executeFlipPositionChange,
    executeSummon,
  };
}
