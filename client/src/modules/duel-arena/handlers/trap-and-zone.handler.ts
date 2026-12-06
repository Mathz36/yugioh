import { CLASSIC_CARDS } from '@duel/starter-decks';
import type { CardInstance } from '@duel/duel-types';
import { soundFX } from '../../../shared/audio';
import { buildSpellTrapNotification } from '../effectNotifications';
import type { PlaymatControllerContext } from '../playmat.context';
import {
  getTacticalActionMeta,
  isMonsterCard,
  isSpellCard,
  isSpellOrTrapCard,
  isTrapCard,
} from '../playmat.helpers';

export interface TrapAndZoneCallbacks {
  handleActivateSpell: (card: CardInstance, zoneIndex?: number) => void;
}

/**
 * Factory producing player Spell/Trap zone click, set face-down, manual trap prompt,
 * Waboku, and stat-boost trap (Reinforcements / Castle Walls) handlers.
 */
export function createTrapAndZoneHandlers(
  ctx: PlaymatControllerContext,
  callbacks: TrapAndZoneCallbacks
) {
  const {
    session,
    p1,
    p2,
    match,
    languagePt,
    isPlayerTurn,
    isBotReacting,
    selectedHandCardUid,
    setSelectedHandCardUid,
    setPendingSummonZone,
    setSelectedTributeZones,
    setSpellChoiceModal,
    setInspectedCard,
    setTacticalTargetSelection,
    setPriorityPrompt,
    emitSpellTrapNotification,
    showNotification,
    forceUpdate,
  } = ctx;
  const { handleActivateSpell } = callbacks;

  // Helper para abrir confirmação de armadilhas manuais baixadas (Waboku, Reinforcements, Castle Walls)
  const tryPromptManualTrapActivation = (zoneIndex: number, currentSlot: CardInstance): boolean => {
    if (typeof currentSlot.turnSet !== 'number' || currentSlot.turnSet >= match.currentTurn) {
      showNotification(
        languagePt
          ? '[AVISO] Armadilhas baixadas não podem ser ativadas no mesmo turno em que foram colocadas no campo.'
          : '[WARNING] Set traps cannot be activated during the same turn they were placed.'
      );
      return true;
    }

    const action = currentSlot.data.effectDefinition?.action;
    const cardName =
      languagePt && currentSlot.data.namePt ? currentSlot.data.namePt : currentSlot.data.name;

    const isWaboku =
      action === 'WABOKU_SHIELD' ||
      action === 'PREVENT_BATTLE_DAMAGE_TURN' ||
      action === 'PREVENT_BATTLE_DAMAGE_AND_DESTRUCTION' ||
      action === 'PREVENT_BATTLE_DAMAGE' ||
      action === 'WABOKU' ||
      currentSlot.data.id === '12607053' ||
      currentSlot.data.name.toLowerCase() === 'waboku';

    if (isWaboku) {
      setPriorityPrompt({
        type: 'WABOKU',
        badge: languagePt ? 'ARMADILHA NORMAL' : 'NORMAL TRAP',
        badgeIcon: '[ARMADILHA]',
        title: languagePt ? 'ATIVAÇÃO DE ARMADILHA' : 'TRAP ACTIVATION',
        cardName,
        cardImage: currentSlot.data.imageUrl,
        cardType: 'TRAP',
        accentColor: 'sky',
        message: languagePt
          ? `Deseja ativar ${cardName} agora? Uma aura sagrada envolverá seus monstros, impedindo sua destruição em batalha e reduzindo todo dano de batalha a 0 neste turno.`
          : `Activate ${cardName} now? A sacred aura will protect your monsters from battle destruction and reduce battle damage to 0 this turn.`,
        confirmText: languagePt ? 'Ativar Waboku' : 'Activate Waboku',
        declineText: languagePt ? 'Guardar / Passar' : 'Keep / Cancel',
        onConfirm: () => {
          setPriorityPrompt(null);
          handleActivateWaboku(zoneIndex);
        },
        onDecline: () => {
          setPriorityPrompt(null);
        },
      });
      return true;
    }

    if (action === 'BOOST_ATK_TRAP' || action === 'BOOST_DEF_TRAP') {
      const faceUpMonsters = p1.monsterZones.filter(
        (m): m is CardInstance => m !== null && !m.isFaceDown
      );
      if (faceUpMonsters.length === 0) {
        showNotification(
          languagePt
            ? `[AVISO] Você precisa de pelo menos 1 monstro com a face para cima para ativar ${cardName}.`
            : `[WARNING] You need at least 1 face-up monster to activate ${cardName}.`
        );
        return true;
      }

      const boost = Number(currentSlot.data.effectDefinition?.value ?? 500);
      const statLabel = action === 'BOOST_ATK_TRAP' ? 'ATK' : 'DEF';

      // Quando há 2+ monstros com a face para cima, abre mira tática para o jogador escolher o alvo
      if (faceUpMonsters.length >= 2) {
        const actionMeta = getTacticalActionMeta(action, languagePt);
        setTacticalTargetSelection({
          zoneIndex,
          cardName,
          action,
          maxTargets: 1,
          selectedUids: [],
          allowedTargetUids: faceUpMonsters.map((m) => m.uid),
          cardUid: currentSlot.uid,
          isTrap: true,
        });
        showNotification(actionMeta.promptMessage(1));
        return true;
      }

      const singleTarget = faceUpMonsters[0];
      const targetName =
        languagePt && singleTarget.data.namePt ? singleTarget.data.namePt : singleTarget.data.name;

      setPriorityPrompt({
        type: action,
        badge: languagePt ? 'ARMADILHA NORMAL' : 'NORMAL TRAP',
        badgeIcon: '[ARMADILHA]',
        title: languagePt ? 'ATIVAÇÃO DE ARMADILHA' : 'TRAP ACTIVATION',
        cardName,
        cardImage: currentSlot.data.imageUrl,
        cardType: 'TRAP',
        accentColor: action === 'BOOST_ATK_TRAP' ? 'amber' : 'sky',
        message: languagePt
          ? `Deseja ativar ${cardName} para conceder +${boost} de ${statLabel} a ${targetName} até o fim deste turno?`
          : `Activate ${cardName} to grant +${boost} ${statLabel} to ${targetName} until the end of this turn?`,
        confirmText: languagePt ? `Ativar (+${boost} ${statLabel})` : `Activate (+${boost} ${statLabel})`,
        declineText: languagePt ? 'Guardar / Passar' : 'Keep / Cancel',
        onConfirm: () => {
          setPriorityPrompt(null);
          handleActivateBoostTrap(zoneIndex, action, singleTarget.uid);
        },
        onDecline: () => {
          setPriorityPrompt(null);
        },
      });
      return true;
    }

    showNotification(
      languagePt
        ? '[ARMADILHA] Esta armadilha é de ativação reativa (ex: Força do Espelho, Buraco Armadilha) e responderá automaticamente às ações do oponente!'
        : '[TRAP] This trap is reactive (e.g., Mirror Force, Trap Hole) and triggers in response to opponent actions!'
    );
    return true;
  };

  // Clique na Zona de Magias e Armadilhas do Jogador
  const handlePlayerSpellTrapZoneClick = (zoneIndex: number) => {
    if (match.isGameOver || isBotReacting) return;

    const currentSlot = p1.spellTrapZones[zoneIndex];

    // Se estiver no turno do oponente: permite inspecionar e ativar armadilhas manuais (Waboku, Reinforcements, Castle Walls)
    if (!isPlayerTurn) {
      if (currentSlot) {
        setInspectedCard(currentSlot);

        if (isTrapCard(currentSlot) && currentSlot.isFaceDown) {
          tryPromptManualTrapActivation(zoneIndex, currentSlot);
          return;
        }
        showNotification(
          languagePt
            ? '[AVISO] Você não pode ativar cartas mágicas normais durante o turno do oponente!'
            : '[WARNING] You cannot activate normal spells during opponent turn!'
        );
      }
      return;
    }

    // Permite ativar armadilhas manuais baixadas também durante a Fase de Batalha do próprio jogador
    if (
      match.phase === 'BATTLE' &&
      !selectedHandCardUid &&
      currentSlot &&
      isTrapCard(currentSlot) &&
      currentSlot.isFaceDown
    ) {
      setInspectedCard(currentSlot);
      tryPromptManualTrapActivation(zoneIndex, currentSlot);
      return;
    }

    if (match.phase !== 'MAIN1' && match.phase !== 'MAIN2') {
      showNotification(
        languagePt
          ? '[AVISO] Cartas Mágicas e Armadilhas só podem ser baixadas ou ativadas nas Fases Principais!'
          : '[WARNING] Spell and Trap cards can only be set or activated during Main Phases!'
      );
      return;
    }

    // Se nenhuma carta da mão estiver selecionada e a zona tiver carta
    if (!selectedHandCardUid) {
      if (currentSlot) {
        setInspectedCard(currentSlot);

        // Regra oficial: Magias Normais baixadas podem ser ativadas inclusive no mesmo turno
        if (isSpellCard(currentSlot) && currentSlot.isFaceDown) {
          setSpellChoiceModal({
            zoneIndex,
            card: currentSlot,
            isFromField: true,
          });
        }

        // Se for Carta Armadilha virada para baixo:
        if (isTrapCard(currentSlot) && currentSlot.isFaceDown) {
          tryPromptManualTrapActivation(zoneIndex, currentSlot);
        }
      }
      return;
    }

    const selectedCard = p1.hand.find((c) => c.uid === selectedHandCardUid);
    if (!selectedCard) return;

    // Blindagem: Monstros NÃO podem ser colocados nas Zonas de Magia e Armadilha
    if (isMonsterCard(selectedCard)) {
      showNotification(
        languagePt
          ? '[AVISO] Monstros só podem ser invocados nas Zonas de Monstros!'
          : '[WARNING] Monsters can only be summoned in Monster Zones!'
      );
      return;
    }

    if (!isSpellOrTrapCard(selectedCard)) {
      showNotification(
        languagePt
          ? '[AVISO] Apenas Cartas Mágicas ou Armadilhas podem ser colocadas nestas zonas!'
          : '[WARNING] Only Spell or Trap cards can be placed in these zones!'
      );
      return;
    }

    if (currentSlot !== null) {
      showNotification(
        languagePt
          ? '[AVISO] Esta zona já está ocupada por outra carta!'
          : '[WARNING] This zone is already occupied by another card!'
      );
      return;
    }

    const isSpell = isSpellCard(selectedCard);
    const isTrap = isTrapCard(selectedCard);

    // Se for Carta Mágica: exibe modal de escolha (Ativar Imediatamente ou Baixar Virada para Baixo)
    if (isSpell) {
      setSpellChoiceModal({
        zoneIndex,
        card: selectedCard,
      });
      return;
    }

    // Se for Carta Armadilha: baixa virada para baixo diretamente
    if (isTrap) {
      handleSetSpellTrap(selectedCard, zoneIndex);
      return;
    }
  };

  // Executa o Baixar de Magia ou Armadilha virada para baixo
  const handleSetSpellTrap = (card: CardInstance, zoneIndex: number) => {
    const success = session.setSpellTrap(card.uid, zoneIndex);
    if (success) {
      setSelectedHandCardUid(null);
      setSpellChoiceModal(null);
      soundFX.playPlaceCard();

      const typeLower = card.data.type.toLowerCase();
      const isTrap = typeLower.includes('trap') || typeLower.includes('armadilha');

      emitSpellTrapNotification(
        buildSpellTrapNotification({
          actor: 'PLAYER',
          actorName: p1.nickname,
          card: card.data,
          kind: isTrap ? 'SET_TRAP' : 'SET_SPELL',
          languagePt,
        }),
        2400
      );
      forceUpdate();
    } else {
      showNotification(languagePt ? '[FALHA] Não foi possível baixar a carta.' : '[FAILED] Failed to set card.');
    }
  };

  // Executa a Ativação de Waboku pelo Jogador
  const handleActivateWaboku = (zoneIndex: number) => {
    const trapCard = p1.spellTrapZones[zoneIndex];
    const success = session.activateWaboku(p1.id, zoneIndex);
    if (success) {
      soundFX.playMagicShield();
      emitSpellTrapNotification(
        buildSpellTrapNotification({
          actor: 'PLAYER',
          actorName: p1.nickname,
          card: trapCard?.data ?? CLASSIC_CARDS.WABOKU,
          kind: 'ACTIVATE_TRAP',
          action: 'WABOKU_SHIELD',
          languagePt,
        })
      );
      setPriorityPrompt(null);
      forceUpdate();
    }
  };

  // Executa a Ativação de Armadilhas de Bônus (Reinforcements / Castle Walls) pelo Jogador
  const handleActivateBoostTrap = (
    zoneIndex: number,
    action: 'BOOST_ATK_TRAP' | 'BOOST_DEF_TRAP',
    targetMonsterUid?: string
  ) => {
    const trapCard = p1.spellTrapZones[zoneIndex];
    if (!trapCard) return;

    const targetMonster =
      (targetMonsterUid
        ? p1.monsterZones.find((m) => m?.uid === targetMonsterUid && !m.isFaceDown)
        : undefined) ?? p1.monsterZones.find((m) => m !== null && !m.isFaceDown);

    if (!targetMonster) {
      showNotification(
        languagePt
          ? '[AVISO] Nenhum monstro com a face para cima disponível para receber o bônus.'
          : '[WARNING] No face-up monster available to receive the boost.'
      );
      return;
    }

    const targetName =
      languagePt && targetMonster.data.namePt ? targetMonster.data.namePt : targetMonster.data.name;
    const boost = Number(trapCard.data.effectDefinition?.value ?? 500);

    const success = session.activateTrap(trapCard.uid, targetMonster.uid);
    if (success) {
      soundFX.playMagicShield();
      emitSpellTrapNotification(
        buildSpellTrapNotification({
          actor: 'PLAYER',
          actorName: p1.nickname,
          card: trapCard.data,
          kind: 'ACTIVATE_TRAP',
          action,
          languagePt,
          targetMonsterName: targetName,
          value: boost,
        })
      );
      setPriorityPrompt(null);
      forceUpdate();
    } else {
      showNotification(
        languagePt
          ? '[FALHA] Não foi possível ativar a Carta Armadilha.'
          : '[FAILED] Failed to activate Trap card.'
      );
    }
  };

  return {
    tryPromptManualTrapActivation,
    handlePlayerSpellTrapZoneClick,
    handleSetSpellTrap,
    handleActivateWaboku,
    handleActivateBoostTrap,
  };
}
