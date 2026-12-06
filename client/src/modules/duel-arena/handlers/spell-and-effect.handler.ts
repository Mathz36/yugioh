import { CLASSIC_CARDS } from '@duel/starter-decks';
import type { CardInstance } from '@duel/duel-types';
import { soundFX } from '../../../shared/audio';
import type { DestructionZoneHint } from '../../arena3d/arena3d.types';
import { buildSpellTrapNotification } from '../effectNotifications';
import type { PlaymatControllerContext } from '../playmat.context';
import { getTacticalActionMeta } from '../playmat.helpers';
import { checkCardRequiresTargeting as evaluateCardTargeting } from '../playmat.targeting';

/**
 * Factory producing Spell card activation (including Fissure tie-breaking, Raigeki,
 * Dark Hole, De-Spell, burn/heal/draw spells) and Time Wizard roulette handlers.
 */
export function createSpellAndEffectHandlers(ctx: PlaymatControllerContext) {
  const {
    session,
    p1,
    p2,
    match,
    languagePt,
    isPlayerTurn,
    setSelectedHandCardUid,
    setSpellChoiceModal,
    setTacticalTargetSelection,
    setTargetHitZone,
    setFloatingDamage,
    setFloatingHeal,
    setRecentDrawnUids,
    setRaigekiActive,
    setCelebratoryBanner,
    setTimeWizardRoulette,
    scheduleTimer,
    triggerCardDestruction,
    triggerFieldVfx,
    triggerCameraShake,
    triggerActionBanner,
    emitSpellTrapNotification,
    showNotification,
    forceUpdate,
  } = ctx;

  const checkCardRequiresTargeting = (
    card: CardInstance,
    zoneIndex: number = 0,
    options?: { isSpell?: boolean; cardUid?: string }
  ): boolean => evaluateCardTargeting(ctx, card, zoneIndex, options);

  // Executa a Ativação de Carta Mágica com VFX cinematográficos e notificação unificada
  const handleActivateSpell = (card: CardInstance, zoneIndex?: number) => {
    const action = card.data.effectDefinition?.action;

    // Efeito Raigeki: Destrói todos os monstros do oponente com relâmpago e explosão
    if (
      action === 'DESTROY_ALL_OPPONENT_MONSTERS' ||
      action === 'DESTROY_OPPONENT_MONSTERS' ||
      action === 'RAIGEKI' ||
      card.data.id === '12580477'
    ) {
      const prevOpp = p2.monsterZones.map((m, idx) =>
        m
          ? {
              uid: m.uid,
              idx,
              name: languagePt && m.data.namePt ? m.data.namePt : m.data.name,
            }
          : null
      );

      const success = session.activateSpell(card.uid, zoneIndex);
      if (success) {
        const oppHints: DestructionZoneHint[] = [];
        const destroyedNames: string[] = [];
        prevOpp.forEach((item) => {
          if (item && !p2.monsterZones.some((m) => m?.uid === item.uid)) {
            oppHints.push({ uid: item.uid, isPlayer: false, zoneType: 'MONSTER', zoneIndex: item.idx });
            destroyedNames.push(item.name);
          }
        });

        soundFX.playAttackStrike();
        triggerCameraShake(650);
        triggerFieldVfx('RAIGEKI', 920);
        setRaigekiActive(true);
        scheduleTimer(() => setRaigekiActive(false), 920);

        if (oppHints.length > 0) {
          triggerCardDestruction(
            oppHints.map((h) => h.uid),
            oppHints
          );
          soundFX.playDestruction();
        }

        setSelectedHandCardUid(null);
        setSpellChoiceModal(null);
        emitSpellTrapNotification(
          buildSpellTrapNotification({
            actor: 'PLAYER',
            actorName: p1.nickname,
            card: card.data,
            kind: 'ACTIVATE_SPELL',
            action: 'DESTROY_OPPONENT_MONSTERS',
            languagePt,
            destroyedNames,
          })
        );
        forceUpdate();
      } else {
        setSpellChoiceModal(null);
        showNotification(
          languagePt
            ? '[AVISO] O adversário não controla monstros para destruir com Raigeki!'
            : '[WARNING] Opponent controls no monsters to destroy with Raigeki!'
        );
      }
      return;
    }

    // Efeito Dark Hole (Buraco Negro): Destrói todos os monstros em ambos os campos
    if (action === 'DESTROY_ALL_MONSTERS') {
      const prevP1 = p1.monsterZones.map((m, idx) =>
        m ? { uid: m.uid, idx, name: languagePt && m.data.namePt ? m.data.namePt : m.data.name } : null
      );
      const prevP2 = p2.monsterZones.map((m, idx) =>
        m ? { uid: m.uid, idx, name: languagePt && m.data.namePt ? m.data.namePt : m.data.name } : null
      );

      const success = session.activateSpell(card.uid, zoneIndex);
      if (success) {
        const allHints: DestructionZoneHint[] = [];
        const destroyedNames: string[] = [];
        prevP1.forEach((item) => {
          if (item && !p1.monsterZones.some((m) => m?.uid === item.uid)) {
            allHints.push({ uid: item.uid, isPlayer: true, zoneType: 'MONSTER', zoneIndex: item.idx });
            destroyedNames.push(item.name);
          }
        });
        prevP2.forEach((item) => {
          if (item && !p2.monsterZones.some((m) => m?.uid === item.uid)) {
            allHints.push({ uid: item.uid, isPlayer: false, zoneType: 'MONSTER', zoneIndex: item.idx });
            destroyedNames.push(item.name);
          }
        });

        triggerFieldVfx('DARK_HOLE', 950);
        if (allHints.length > 0) {
          triggerCardDestruction(
            allHints.map((h) => h.uid),
            allHints
          );
        }
        soundFX.playDestruction();
        triggerCameraShake(650);

        setSelectedHandCardUid(null);
        setSpellChoiceModal(null);
        emitSpellTrapNotification(
          buildSpellTrapNotification({
            actor: 'PLAYER',
            actorName: p1.nickname,
            card: card.data,
            kind: 'ACTIVATE_SPELL',
            action: 'DESTROY_ALL_MONSTERS',
            languagePt,
            destroyedNames,
          })
        );
        forceUpdate();
      } else {
        setSpellChoiceModal(null);
        showNotification(
          languagePt
            ? '[AVISO] Não há monstros no campo para destruir com Buraco Negro!'
            : '[WARNING] There are no monsters on the field to destroy with Dark Hole!'
        );
      }
      return;
    }

    // Efeito Fissure (Fissura): Destrói o monstro face-up de menor ATK do oponente (com escolha tática em empate)
    if (action === 'DESTROY_LOWEST_ATK_MONSTER') {
      const tiedLowest = session.getLowestAtkOpponentMonsters(p1.id);
      if (tiedLowest.length === 0) {
        setSpellChoiceModal(null);
        showNotification(
          languagePt
            ? '[AVISO] O adversário não controla monstros com a face para cima para destruir com Fissura!'
            : '[WARNING] Opponent controls no face-up monsters to destroy with Fissure!'
        );
        return;
      }

      if (tiedLowest.length >= 2) {
        const actionMeta = getTacticalActionMeta('DESTROY_LOWEST_ATK_MONSTER', languagePt);
        setSelectedHandCardUid(null);
        setSpellChoiceModal(null);
        setTacticalTargetSelection({
          zoneIndex: zoneIndex ?? 0,
          cardName: languagePt && card.data.namePt ? card.data.namePt : card.data.name,
          action: 'DESTROY_LOWEST_ATK_MONSTER',
          maxTargets: 1,
          selectedUids: [],
          allowedTargetUids: tiedLowest.map((item) => item.card.uid),
          cardUid: card.uid,
          isSpell: true,
        });
        showNotification(actionMeta.promptMessage(1));
        return;
      }

      const prevOpp = p2.monsterZones.map((m, idx) =>
        m ? { uid: m.uid, idx, name: languagePt && m.data.namePt ? m.data.namePt : m.data.name } : null
      );

      const success = session.activateSpell(card.uid, zoneIndex, [tiedLowest[0].card.uid]);
      if (success) {
        const removedHints: DestructionZoneHint[] = [];
        const destroyedNames: string[] = [];
        prevOpp.forEach((item) => {
          if (item && !p2.monsterZones.some((m) => m?.uid === item.uid)) {
            removedHints.push({ uid: item.uid, isPlayer: false, zoneType: 'MONSTER', zoneIndex: item.idx });
            destroyedNames.push(item.name);
          }
        });

        if (removedHints.length > 0) {
          triggerCardDestruction(
            removedHints.map((h) => h.uid),
            removedHints
          );
          soundFX.playDestruction();
          triggerCameraShake(380);
        } else {
          soundFX.playPlaceCard();
        }

        setSelectedHandCardUid(null);
        setSpellChoiceModal(null);
        emitSpellTrapNotification(
          buildSpellTrapNotification({
            actor: 'PLAYER',
            actorName: p1.nickname,
            card: card.data,
            kind: 'ACTIVATE_SPELL',
            action: 'DESTROY_LOWEST_ATK_MONSTER',
            languagePt,
            destroyedNames,
          })
        );
        forceUpdate();
      } else {
        setSpellChoiceModal(null);
        showNotification(
          languagePt
            ? '[AVISO] O adversário não controla monstros com a face para cima!'
            : '[WARNING] Opponent controls no face-up monsters!'
        );
      }
      return;
    }

    // Efeito Pot of Greed (Pote da Ganância): Compra cartas (exige cartas suficientes no Deck)
    if (action === 'DRAW_CARDS') {
      const requiredDraws = Math.max(1, Number(card.data.effectDefinition?.value ?? 2));
      if (p1.deck.length < requiredDraws) {
        setSpellChoiceModal(null);
        showNotification(
          languagePt
            ? `[AVISO] Você precisa de pelo menos ${requiredDraws} cartas no Deck para ativar esta magia!`
            : `[WARNING] You need at least ${requiredDraws} cards in your Deck to activate this spell!`
        );
        return;
      }
      const currentHandUids = new Set(p1.hand.map((c) => c.uid));
      const success = session.activateSpell(card.uid, zoneIndex);
      if (success) {
        setSelectedHandCardUid(null);
        setSpellChoiceModal(null);
        soundFX.playDrawCard();

        const newlyDrawn = p1.hand.filter((c) => !currentHandUids.has(c.uid)).map((c) => c.uid);
        if (newlyDrawn.length > 0) {
          setRecentDrawnUids(newlyDrawn);
          scheduleTimer(() => setRecentDrawnUids([]), 1200);
        }

        emitSpellTrapNotification(
          buildSpellTrapNotification({
            actor: 'PLAYER',
            actorName: p1.nickname,
            card: card.data,
            kind: 'ACTIVATE_SPELL',
            action: 'DRAW_CARDS',
            languagePt,
            cardsDrawn: newlyDrawn.length || Number(card.data.effectDefinition?.value ?? 2),
          })
        );
        forceUpdate();
      } else {
        showNotification(languagePt ? '[FALHA] Falha ao ativar Carta Mágica.' : '[FAILED] Failed to activate Spell card.');
      }
      return;
    }

    // Efeito de Recuperação de Vida (Cura): GAIN_LP
    if (action === 'GAIN_LP') {
      const value = Number(card.data.effectDefinition?.value || 1000);
      const success = session.activateSpell(card.uid, zoneIndex);
      if (success) {
        soundFX.playHeal();
        setFloatingHeal({ amount: value, isPlayer: true });
        scheduleTimer(() => setFloatingHeal(null), 1400);
        setSelectedHandCardUid(null);
        setSpellChoiceModal(null);
        emitSpellTrapNotification(
          buildSpellTrapNotification({
            actor: 'PLAYER',
            actorName: p1.nickname,
            card: card.data,
            kind: 'ACTIVATE_SPELL',
            action: 'GAIN_LP',
            languagePt,
            value,
          })
        );
        forceUpdate();
      } else {
        showNotification(languagePt ? '[FALHA] Falha ao ativar Carta Mágica.' : '[FAILED] Failed to activate Spell card.');
      }
      return;
    }

    // Efeito de Dano Direto: INFLICT_DAMAGE
    if (action === 'INFLICT_DAMAGE') {
      const value = Number(card.data.effectDefinition?.value || 800);
      const success = session.activateSpell(card.uid, zoneIndex);
      if (success) {
        soundFX.playCollisionImpact(true);
        triggerCameraShake(360);
        setTargetHitZone({ isPlayer: false, zoneIndex: null });
        scheduleTimer(() => setTargetHitZone(null), 460);
        setFloatingDamage({ amount: value, isPlayer: false, zoneIndex: null });
        scheduleTimer(() => setFloatingDamage(null), 1400);
        setSelectedHandCardUid(null);
        setSpellChoiceModal(null);
        emitSpellTrapNotification(
          buildSpellTrapNotification({
            actor: 'PLAYER',
            actorName: p1.nickname,
            card: card.data,
            kind: 'ACTIVATE_SPELL',
            action: 'INFLICT_DAMAGE',
            languagePt,
            value,
          })
        );
        forceUpdate();
      } else {
        showNotification(languagePt ? '[FALHA] Falha ao ativar Carta Mágica.' : '[FAILED] Failed to activate Spell card.');
      }
      return;
    }

    // Efeito de Destruição de Magia/Armadilha: DESTROY_SPELL_TRAP
    if (action === 'DESTROY_SPELL_TRAP') {
      const enteredTargeting = checkCardRequiresTargeting(card, zoneIndex ?? 0, {
        isSpell: true,
        cardUid: card.uid,
      });
      setSpellChoiceModal(null);
      if (enteredTargeting) {
        setSelectedHandCardUid(null);
      }
      return;
    }

    // Outras cartas mágicas (verifica antes se requerem mira tática via metadados)
    if (checkCardRequiresTargeting(card, zoneIndex ?? 0, { isSpell: true, cardUid: card.uid })) {
      setSelectedHandCardUid(null);
      setSpellChoiceModal(null);
      return;
    }

    const success = session.activateSpell(card.uid, zoneIndex);
    if (success) {
      setSelectedHandCardUid(null);
      setSpellChoiceModal(null);
      soundFX.playPlaceCard();
      emitSpellTrapNotification(
        buildSpellTrapNotification({
          actor: 'PLAYER',
          actorName: p1.nickname,
          card: card.data,
          kind: 'ACTIVATE_SPELL',
          action,
          languagePt,
        })
      );
      forceUpdate();
    } else {
      showNotification(languagePt ? '[FALHA] Falha ao ativar Carta Mágica.' : '[FAILED] Failed to activate Spell card.');
    }
  };

  // Ativação da Roleta do Tempo de Time Wizard
  const handleActivateTimeWizard = (zoneIndex: number) => {
    if (!isPlayerTurn || (match.phase !== 'MAIN1' && match.phase !== 'MAIN2')) {
      showNotification(languagePt ? '[AVISO] O efeito só pode ser ativado na Fase Principal!' : '[WARNING] Effect can only be activated during Main Phase!');
      return;
    }

    const card = p1.monsterZones[zoneIndex];
    if (!card || card.hasUsedEffectThisTurn) {
      showNotification(languagePt ? '[AVISO] Time Wizard já usou o efeito neste turno!' : '[WARNING] Time Wizard already used its effect this turn!');
      return;
    }

    // 1. Som de roleta girando e modal animado
    soundFX.playRouletteSpin();
    setTimeWizardRoulette({ isSpinning: true });

    scheduleTimer(() => {
      const preHints: DestructionZoneHint[] = [];
      p1.monsterZones.forEach((m, idx) => {
        if (m) preHints.push({ uid: m.uid, isPlayer: true, zoneType: 'MONSTER', zoneIndex: idx });
      });
      p2.monsterZones.forEach((m, idx) => {
        if (m) preHints.push({ uid: m.uid, isPlayer: false, zoneType: 'MONSTER', zoneIndex: idx });
      });

      // 2. Executa a lógica de 50/50 do Time Wizard
      const result = session.activateTimeWizard(zoneIndex);
      setTimeWizardRoulette({ isSpinning: false, outcome: result.outcome });

      const matchedHints = preHints.filter((h) => result.destroyedUids.includes(h.uid));
      soundFX.playDestruction();
      triggerCameraShake(420);
      triggerCardDestruction(result.destroyedUids, matchedHints);

      if (result.outcome === 'HEADS') {
        showNotification(
          languagePt
            ? 'TEMPO ACELERADO! O oponente teve seu campo destruído!'
            : 'TIME ACCELERATED! Opponent field was destroyed!'
        );
      } else {
        if (result.burnDamage > 0) {
          setFloatingDamage({ amount: result.burnDamage, isPlayer: true, zoneIndex: null });
          scheduleTimer(() => setFloatingDamage(null), 1400);
        }
        showNotification(
          languagePt
            ? 'FALHA TEMPORAL! Seus monstros foram destruídos!'
            : 'TIME BACKFIRE! Your monsters were destroyed!'
        );
      }

      forceUpdate();

      // Fecha o modal da roleta após 1.4s
      scheduleTimer(() => {
        setTimeWizardRoulette(null);
      }, 1400);
    }, 850);
  };

  return {
    handleActivateSpell,
    handleActivateTimeWizard,
  };
}
