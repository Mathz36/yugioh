import React, { useState, useEffect, useRef } from 'react';
import { DuelMatchSession } from '@duel/duel-match-session';
import { createKaibaDeck } from '@duel/starter-decks';
import { CardData, CardInstance } from '@duel/duel-types';
import { DuelBot, BOT_ACTION_DELAY_MS } from '@duel/duel-bot';
import type { SpellTrapNotificationPayload } from '../utils/effectNotifications';
import { soundFX } from '../utils/soundFX';
import { soundtrackManager } from '../utils/SoundtrackManager';
import { getUserSettings, UserSettings } from '../utils/settings';
import { getActiveDeckForDuel } from '../utils/deckStorage';
import { isCompactLandscapeViewport } from '../utils/responsiveLayout';
import {
  KAIBA_BOT_ICON_ID,
  loadSummonerIcons,
  resolveSummonerIconImageUrl,
} from '../utils/profileService';
import { supabase, isSupabaseConfigured } from '../supabase';
import { SettingsModal } from './SettingsModal';
import { DuelArena3D, DestructionZoneHint } from './duel3d/DuelArena3D';
import type {
  ActionBanner,
  FormattedLogEntry,
  PlaymatProps,
  PriorityPrompt,
} from '../modules/duel-arena/playmat.types';
import type { PlaymatControllerContext } from '../modules/duel-arena/playmat.context';
import {
  classifyLogEntry,
  isMonsterCard,
  isSpellOrTrapCard,
} from '../modules/duel-arena/playmat.helpers';
import { confirmTacticalTargetSelection } from '../modules/duel-arena/playmat.targeting';
import { PlaymatBannersOverlay } from '../modules/duel-arena/components/PlaymatBannersOverlay';
import { PlayerLpPlates } from '../modules/duel-arena/components/PlayerLpPlates';
import { PlaymatCardInspector } from '../modules/duel-arena/components/PlaymatCardInspector';
import { TacticalPhasePanel } from '../modules/duel-arena/components/TacticalPhasePanel';
import { TacticalTargetPill } from '../modules/duel-arena/components/TacticalTargetPill';
import { PlaymatFooterAndDrawers } from '../modules/duel-arena/components/PlaymatFooterAndDrawers';
import { PlaymatModals } from '../modules/duel-arena/components/PlaymatModals';
import { executeEndTurnAndBotSequence } from '../modules/duel-arena/handlers/bot-turn.handler';
import { createSummonAndFieldHandlers } from '../modules/duel-arena/handlers/summon-and-field.handler';
import { createSpellAndEffectHandlers } from '../modules/duel-arena/handlers/spell-and-effect.handler';
import { createTrapAndZoneHandlers } from '../modules/duel-arena/handlers/trap-and-zone.handler';
import { createCombatHandlers } from '../modules/duel-arena/handlers/combat.handler';

export type { PlaymatProps, ActionBanner, PriorityPrompt };

export const Playmat: React.FC<PlaymatProps> = ({
  playerNickname = 'Yugi Muto',
  playerSummonerIconId = null,
  playerAvatarUrl = null,
  playerDeck,
  onExitToMenu,
  onHardwareError,
}) => {
  const resolvePlayerDeck = (): CardData[] => {
    if (playerDeck && playerDeck.length >= 5) {
      return playerDeck;
    }
    return getActiveDeckForDuel(playerNickname).cards;
  };

  const [session, setSession] = useState<DuelMatchSession>(() => {
    return new DuelMatchSession(
      playerNickname,
      resolvePlayerDeck(),
      'Seto Kaiba (Bot)',
      createKaibaDeck()
    );
  });

  // Referências DOM para cálculo do vetor direcional de ataque (Lunge)
  const playerZoneRefs = useRef<(HTMLDivElement | null)[]>([]);
  const opponentZoneRefs = useRef<(HTMLDivElement | null)[]>([]);
  const playerLpRef = useRef<HTMLDivElement | null>(null);
  const opponentLpRef = useRef<HTMLDivElement | null>(null);
  const activeTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const actionBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flipEffectBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleTimer = (callback: () => void, delayMs: number) => {
    const id = setTimeout(() => {
      activeTimersRef.current = activeTimersRef.current.filter((t) => t !== id);
      callback();
    }, delayMs);
    activeTimersRef.current.push(id);
    return id;
  };

  const clearAllTimers = () => {
    activeTimersRef.current.forEach((id) => clearTimeout(id));
    activeTimersRef.current = [];
    if (actionBannerTimerRef.current) {
      clearTimeout(actionBannerTimerRef.current);
      actionBannerTimerRef.current = null;
    }
    if (flipEffectBannerTimerRef.current) {
      clearTimeout(flipEffectBannerTimerRef.current);
      flipEffectBannerTimerRef.current = null;
    }
  };

  // Modais e Estados Visuais
  const [countdown, setCountdown] = useState<number | null>(5); // Contagem regressiva inicial de 5s
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<ActionBanner | null>(null);
  const [selectedHandCardUid, setSelectedHandCardUid] = useState<string | null>(null);
  const [pendingSummonZone, setPendingSummonZone] = useState<number | null>(null); // Quando clica na zona para escolher ATK/DEF
  const [selectedTributeZones, setSelectedTributeZones] = useState<number[]>([]); // Zonas selecionadas para sacrifício
  const [summonChoiceModal, setSummonChoiceModal] = useState<{
    zoneIndex: number;
    tributeIndices: number[];
    card: CardInstance;
  } | null>(null);
  const [spellChoiceModal, setSpellChoiceModal] = useState<{
    zoneIndex: number;
    card: CardInstance;
    isFromField?: boolean;
  } | null>(null);
  const [selectedAttackerZone, setSelectedAttackerZone] = useState<number | null>(null);
  const [inspectedCard, setInspectedCard] = useState<CardInstance | null>(null);
  const [languagePt, setLanguagePt] = useState<boolean>(() => getUserSettings(playerNickname).language === 'pt');
  const [opponentAvatarUrl, setOpponentAvatarUrl] = useState<string | null>(() =>
    resolveSummonerIconImageUrl(KAIBA_BOT_ICON_ID)
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;
    loadSummonerIcons(supabase).then(({ icons }) => {
      if (!active) return;
      const kaibaUrl = resolveSummonerIconImageUrl(KAIBA_BOT_ICON_ID, null, icons);
      if (kaibaUrl) setOpponentAvatarUrl(kaibaUrl);
    });
    return () => {
      active = false;
    };
  }, []);
  const [showSurrenderModal, setShowSurrenderModal] = useState<boolean>(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const [isInspectorCollapsed, setIsInspectorCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isCompactLandscapeViewport(window.innerWidth, window.innerHeight);
  });
  const [isLogOpen, setIsLogOpen] = useState<boolean>(false);
  const [isFieldInfoOpen, setIsFieldInfoOpen] = useState<boolean>(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => getUserSettings(playerNickname).soundMuted);
  const [, setRefreshKey] = useState(0);

  // Estados de Animação e VFX Dinâmicos
  const [slamZone, setSlamZone] = useState<{ isPlayer: boolean; zoneIndex: number } | null>(null);
  const [lungingZone, setLungingZone] = useState<{
    isPlayer: boolean;
    zoneIndex: number;
    targetIndex?: number | null;
    deltaX: number;
    deltaY: number;
  } | null>(null);
  const [targetHitZone, setTargetHitZone] = useState<{ isPlayer: boolean; zoneIndex: number | null } | null>(null);
  const [destroyedCardUids, setDestroyedCardUids] = useState<string[]>([]);
  const [destructionHints, setDestructionHints] = useState<DestructionZoneHint[]>([]);
  const [floatingDamage, setFloatingDamage] = useState<{ amount: number; isPlayer: boolean; zoneIndex: number | null } | null>(null);
  const [floatingHeal, setFloatingHeal] = useState<{ amount: number; isPlayer?: boolean } | null>(null);
  const [isBotReacting, setIsBotReacting] = useState<boolean>(false);

  // Dispara a animação visual de destruição/explosão 3D com hints de coordenada e limpa após 650ms
  const triggerCardDestruction = (
    uids: string | string[],
    hints: DestructionZoneHint[] = []
  ) => {
    const list = Array.isArray(uids) ? uids : [uids];
    if (list.length === 0) return;

    // Auto-collect zone hints from current session state if caller did not provide them
    const resolvedHints: DestructionZoneHint[] = [...hints];
    const hintedUids = new Set(resolvedHints.map((h) => h.uid));
    for (const uid of list) {
      if (hintedUids.has(uid)) continue;
      const p1m = session.player1.monsterZones.findIndex((c) => c?.uid === uid);
      if (p1m !== -1) {
        resolvedHints.push({ uid, isPlayer: true, zoneType: 'MONSTER', zoneIndex: p1m });
        continue;
      }
      const p2m = session.player2.monsterZones.findIndex((c) => c?.uid === uid);
      if (p2m !== -1) {
        resolvedHints.push({ uid, isPlayer: false, zoneType: 'MONSTER', zoneIndex: p2m });
        continue;
      }
      const p1s = session.player1.spellTrapZones.findIndex((c) => c?.uid === uid);
      if (p1s !== -1) {
        resolvedHints.push({ uid, isPlayer: true, zoneType: 'SPELL_TRAP', zoneIndex: p1s });
        continue;
      }
      const p2s = session.player2.spellTrapZones.findIndex((c) => c?.uid === uid);
      if (p2s !== -1) {
        resolvedHints.push({ uid, isPlayer: false, zoneType: 'SPELL_TRAP', zoneIndex: p2s });
      }
    }

    if (resolvedHints.length > 0) {
      setDestructionHints((prev) => [...prev, ...resolvedHints]);
    }
    setDestroyedCardUids((prev) => [...prev, ...list]);
    scheduleTimer(() => {
      setDestroyedCardUids((prev) => prev.filter((id) => !list.includes(id)));
      setDestructionHints((prev) => prev.filter((h) => !list.includes(h.uid)));
    }, 650);
  };
  const [isCameraShaking, setIsCameraShaking] = useState<boolean>(false);
  const [recentDrawnUids, setRecentDrawnUids] = useState<string[]>([]);
  const [flippedZones, setFlippedZones] = useState<
    { isPlayer: boolean; zoneIndex: number; wasFaceDown?: boolean }[]
  >([]);
  const [flipEffectBanner, setFlipEffectBanner] = useState<{ cardName: string; action: string } | null>(null);
  const [tacticalTargetSelection, setTacticalTargetSelection] = useState<{
    zoneIndex: number;
    cardName: string;
    action: string;
    maxTargets: number;
    selectedUids: string[];
    allowedTargetUids?: string[];
    cardUid?: string;
    isSpell?: boolean;
    isTrap?: boolean;
  } | null>(null);
  const [priorityPrompt, setPriorityPrompt] = useState<PriorityPrompt | null>(null);
  const [timeWizardRoulette, setTimeWizardRoulette] = useState<{
    isSpinning: boolean;
    outcome?: 'HEADS' | 'TAILS';
  } | null>(null);
  const [raigekiActive, setRaigekiActive] = useState<boolean>(false);
  const [transientFieldVfx, setTransientFieldVfx] = useState<
    'RAIGEKI' | 'DARK_HOLE' | 'MIRROR_FORCE' | null
  >(null);
  const [celebratoryBanner, setCelebratoryBanner] = useState<{
    title: string;
    icon?: string;
  } | null>(null);

  const triggerFieldVfx = (
    kind: 'RAIGEKI' | 'DARK_HOLE' | 'MIRROR_FORCE',
    durationMs: number = 900
  ) => {
    setTransientFieldVfx(kind);
    scheduleTimer(() => {
      setTransientFieldVfx((prev) => (prev === kind ? null : prev));
    }, durationMs);
  };

  const triggerCameraShake = (durationMs: number = 320) => {
    setIsCameraShaking(true);
    scheduleTimer(() => setIsCameraShaking(false), durationMs);
  };

  // Strip raw emoji/symbol prefixes from backend match log entries and map to SVG tone
  const formatLogEntry = (rawLine: string): FormattedLogEntry => {
    const cleaned = rawLine
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\uFE0F]/gu, '')
      .replace(/^\s+/, '');
    return classifyLogEntry(cleaned);
  };

  // Dispara o Action Banner cancelando qualquer timer anterior para evitar limpeza prematura entre ações de 2s
  const triggerActionBanner = (
    cardName: string,
    description: string,
    cardImage?: string,
    badge = '[ATIVAÇÃO]',
    durationMs = 3200,
    options?: { ownerLabel?: string; isOpponent?: boolean; showCardBack?: boolean }
  ) => {
    if (actionBannerTimerRef.current) {
      clearTimeout(actionBannerTimerRef.current);
      actionBannerTimerRef.current = null;
    }
    setActionBanner({
      cardName,
      description,
      cardImage,
      badge,
      ownerLabel: options?.ownerLabel,
      isOpponent: options?.isOpponent,
      showCardBack: options?.showCardBack,
    });
    actionBannerTimerRef.current = setTimeout(() => {
      actionBannerTimerRef.current = null;
      setActionBanner(null);
    }, durationMs);
  };

  const triggerFlipEffectBanner = (
    banner: { cardName: string; action: string },
    durationMs = 2600
  ) => {
    if (flipEffectBannerTimerRef.current) {
      clearTimeout(flipEffectBannerTimerRef.current);
      flipEffectBannerTimerRef.current = null;
    }
    setFlipEffectBanner(banner);
    flipEffectBannerTimerRef.current = setTimeout(() => {
      flipEffectBannerTimerRef.current = null;
      setFlipEffectBanner(null);
    }, durationMs);
  };

  const emitSpellTrapNotification = (
    payload: SpellTrapNotificationPayload,
    durationMs = 2800,
    showCardBack = false
  ) => {
    triggerActionBanner(
      payload.cardName,
      payload.description,
      payload.cardImage,
      payload.badge,
      durationMs,
      {
        ownerLabel: payload.ownerLabel,
        isOpponent: payload.isOpponent,
        showCardBack,
      }
    );
    showNotification(payload.toastText);
  };

  // Calcula com precisão o deslocamento (deltaX, deltaY) entre a carta atacante e a carta alvo (ou barra de LP)
  const calculateLungeDelta = (isPlayerAttacker: boolean, attackerIndex: number, targetIndex: number | null) => {
    try {
      const fromEl = isPlayerAttacker ? playerZoneRefs.current[attackerIndex] : opponentZoneRefs.current[attackerIndex];
      let toEl: HTMLElement | null = null;

      if (targetIndex !== null) {
        toEl = isPlayerAttacker ? opponentZoneRefs.current[targetIndex] : playerZoneRefs.current[targetIndex];
      } else {
        // Ataque direto aos LPs
        toEl = isPlayerAttacker ? opponentLpRef.current : playerLpRef.current;
      }

      if (fromEl && toEl) {
        const fromRect = fromEl.getBoundingClientRect();
        const toRect = toEl.getBoundingClientRect();
        const deltaX = (toRect.left + toRect.width / 2) - (fromRect.left + fromRect.width / 2);
        const deltaY = (toRect.top + toRect.height / 2) - (fromRect.top + fromRect.height / 2);
        return { deltaX, deltaY };
      }
    } catch {
      // Fallback para aproximação de grid
    }

    // Fallback matemático caso o rect do elemento ainda não esteja disponível
    const fallbackY = isPlayerAttacker ? -240 : 240;
    const fallbackX = targetIndex !== null ? (targetIndex - attackerIndex) * 110 : 0;
    return { deltaX: fallbackX, deltaY: fallbackY };
  };

  const showNotification = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => {
      setToastMessage(null);
    }, 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const forceUpdate = () => setRefreshKey((k) => k + 1);

  const p1 = session.player1;
  const p2 = session.player2; // Bot
  const match = session.matchState;
  const isPlayerTurn = match.activePlayerId === p1.id && countdown === null && !isBotReacting;

  // Inicialização e Ciclo de Vida da Trilha Sonora da Partida
  useEffect(() => {
    soundtrackManager.playMatchMusic();

    return () => {
      clearAllTimers();
      soundtrackManager.stopCurrentMusic();
    };
  }, []);

  // Disparo de Vitória / Derrota quando o duelo finaliza (exibição do modal)
  useEffect(() => {
    if (match.isGameOver) {
      if (match.winnerPlayerId === p1.id) {
        soundtrackManager.playVictory();
      } else {
        soundtrackManager.playDefeat();
      }
    }
  }, [match.isGameOver, match.winnerPlayerId, p1.id]);

  // Carrega e sincroniza preferências persistentes do usuário
  useEffect(() => {
    const persisted = getUserSettings(playerNickname);
    setSoundMuted(persisted.soundMuted);
    setLanguagePt(persisted.language === 'pt');
    soundtrackManager.setMuted(persisted.soundMuted);
    soundFX.setMuted(persisted.soundMuted);
  }, [playerNickname]);

  // Controle de Mute (trilha sonora + efeitos sonoros SFX)
  useEffect(() => {
    soundtrackManager.setMuted(soundMuted);
    soundFX.setMuted(soundMuted);
  }, [soundMuted]);

  const handleSettingsChangedInPlaymat = (newSettings: UserSettings) => {
    setSoundMuted(newSettings.soundMuted);
    setLanguagePt(newSettings.language === 'pt');
    soundtrackManager.setMuted(newSettings.soundMuted);
    soundFX.setMuted(newSettings.soundMuted);
  };

  // Efeito da Contagem Regressiva de 5 segundos
  useEffect(() => {
    if (countdown === null) return;
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    } else {
      const timer = setTimeout(() => setCountdown(null), 800); // Exibe "É HORA DO DUELO!" por 800ms
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  // Auxiliares de seleção
  const selectedAttackingMonster = selectedAttackerZone !== null ? p1.monsterZones[selectedAttackerZone] : null;

  const controllerCtx: PlaymatControllerContext = {
    session,
    p1,
    p2,
    match,
    languagePt,
    isPlayerTurn,
    botActionDelayMs: BOT_ACTION_DELAY_MS,
    evaluateNextBotSpellTrap: (activeSession) =>
      DuelBot.evaluateNextSpellOrTrapAction(activeSession),
    isBotReacting,
    selectedHandCardUid,
    selectedTributeZones,
    selectedAttackerZone,
    summonChoiceModal,
    spellChoiceModal,
    tacticalTargetSelection,
    setSelectedHandCardUid,
    setPendingSummonZone,
    setSelectedTributeZones,
    setSummonChoiceModal,
    setSpellChoiceModal,
    setSelectedAttackerZone,
    setInspectedCard,
    setSlamZone,
    setLungingZone,
    setTargetHitZone,
    setFloatingDamage,
    setFloatingHeal,
    setIsBotReacting,
    setRecentDrawnUids,
    setFlippedZones,
    setTacticalTargetSelection,
    setPriorityPrompt,
    setTimeWizardRoulette,
    setRaigekiActive,
    setCelebratoryBanner,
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
  };

  // --- Handlers de Ações ---
  const handleNextPhase = () => {
    if (!isPlayerTurn || match.isGameOver) return;
    session.nextPhase();
    setSelectedHandCardUid(null);
    setSelectedAttackerZone(null);
    setPendingSummonZone(null);
    setSelectedTributeZones([]);
    forceUpdate();
  };

  const handleEndTurn = () =>
    executeEndTurnAndBotSequence(controllerCtx, {
      handleActivateBoostTrap,
      handleActivateWaboku,
    });

  const {
    handleSelectHandCard,
    handleOpponentSpellTrapZoneClick,
    handlePlayerMonsterZoneClick,
    executeFlipPositionChange,
    executeSummon,
  } = createSummonAndFieldHandlers(controllerCtx);

  const { handleActivateSpell, handleActivateTimeWizard } =
    createSpellAndEffectHandlers(controllerCtx);

  const {
    handlePlayerSpellTrapZoneClick,
    handleSetSpellTrap,
    handleActivateWaboku,
    handleActivateBoostTrap: activateBoostTrap,
  } = createTrapAndZoneHandlers(controllerCtx, { handleActivateSpell });

  const handleActivateBoostTrap = (
    zoneIndex: number,
    action: 'BOOST_ATK_TRAP' | 'BOOST_DEF_TRAP',
    targetUid?: string
  ) => activateBoostTrap(zoneIndex, action, targetUid);

  const { handleOpponentZoneClick } = createCombatHandlers(controllerCtx);


  // Desistir / Sair da Partida
  const handleConfirmSurrender = () => {
    clearAllTimers();
    setIsBotReacting(false);
    setActionBanner(null);
    session.surrender(p1.id);
    setShowSurrenderModal(false);
    forceUpdate();
    if (onExitToMenu) {
      onExitToMenu();
    }
  };

  const handleResetMatch = () => {
    clearAllTimers();
    setIsBotReacting(false);
    setActionBanner(null);
    soundtrackManager.playMatchMusic();
    setSession(
      new DuelMatchSession(
        playerNickname,
        resolvePlayerDeck(),
        'Seto Kaiba (Bot)',
        createKaibaDeck()
      )
    );
    setSelectedHandCardUid(null);
    setSelectedAttackerZone(null);
    setPendingSummonZone(null);
    setSelectedTributeZones([]);
    setSummonChoiceModal(null);
    setSpellChoiceModal(null);
    setPriorityPrompt(null);
    setLungingZone(null);
    setSlamZone(null);
    setTargetHitZone(null);
    setFloatingDamage(null);
    setFloatingHeal(null);
    setDestroyedCardUids([]);
    setDestructionHints([]);
    setFlippedZones([]);
    setFlipEffectBanner(null);
    setRaigekiActive(false);
    setTransientFieldVfx(null);
    setCelebratoryBanner(null);
    setCountdown(5);
    forceUpdate();
  };

  const currentSelectedHandCard = selectedHandCardUid ? p1.hand.find((c) => c.uid === selectedHandCardUid) : null;
  const isCurrentCardMonster = isMonsterCard(currentSelectedHandCard);
  const tributeCountNeeded = isCurrentCardMonster
    ? (currentSelectedHandCard!.data.level <= 4 ? 0 : currentSelectedHandCard!.data.level <= 6 ? 1 : 2)
    : 0;

  const validSummonZoneIndices: number[] = [];
  if (isCurrentCardMonster) {
    p1.monsterZones.forEach((slot, idx) => {
      const isSelectedTribute = selectedTributeZones.includes(idx);
      const isTributeTargetZone = tributeCountNeeded > 0 && selectedTributeZones.length === tributeCountNeeded && (slot === null || isSelectedTribute);
      const isValidSummonZone = tributeCountNeeded === 0 && slot === null;
      if (isValidSummonZone || isTributeTargetZone) {
        validSummonZoneIndices.push(idx);
      }
    });
  }

  const isCurrentCardSpellOrTrap = isSpellOrTrapCard(currentSelectedHandCard);
  const validSpellTrapZoneIndices: number[] = [];
  if (isCurrentCardSpellOrTrap) {
    p1.spellTrapZones.forEach((slot, idx) => {
      if (slot === null) {
        validSpellTrapZoneIndices.push(idx);
      }
    });
  }

  const handleArena3DZoneClick = (isPlayer: boolean, zoneType: 'MONSTER' | 'SPELL_TRAP', index: number) => {
    if (isPlayer) {
      if (zoneType === 'MONSTER') {
        handlePlayerMonsterZoneClick(index);
      } else {
        handlePlayerSpellTrapZoneClick(index);
      }
    } else {
      if (zoneType === 'MONSTER') {
        if (selectedAttackerZone !== null && p2.monsterZones.every((m) => m === null)) {
          handleOpponentZoneClick(null);
        } else {
          handleOpponentZoneClick(index);
        }
      } else {
        handleOpponentSpellTrapZoneClick(index);
      }
    }
  };

  const handleArena3DCardHover = (card: CardInstance | null) => {
    if (card) {
      setInspectedCard(card);
    }
  };

  const resolvedFieldVfx =
    transientFieldVfx ||
    (raigekiActive ? 'RAIGEKI' : session.isWabokuActiveForPlayerId ? 'WABOKU' : null);

  return (
    <div className="flex h-[100dvh] w-full max-h-[100dvh] bg-[#0c0a09] select-none text-stone-100 overflow-hidden font-sans relative">
      
      {/* ACTION BANNERS, FLASHES, PRIORITY PROMPT & COUNTDOWN */}
      <PlaymatBannersOverlay
        actionBanner={actionBanner}
        flipEffectBanner={flipEffectBanner}
        toastMessage={toastMessage}
        timeWizardRoulette={timeWizardRoulette}
        raigekiActive={raigekiActive}
        transientFieldVfx={transientFieldVfx}
        celebratoryBanner={celebratoryBanner}
        priorityPrompt={priorityPrompt}
        countdown={countdown}
        languagePt={languagePt}
      />

      {/* 1. ARENA DE DUELO 3D EM TELA CHEIA (100% x 100DVH — CAMERA SHAKE NATIVO EM 3D) */}
      <div className="absolute inset-0 w-full h-full z-0 overflow-hidden">
        <DuelArena3D
          playerMonsters={[...p1.monsterZones]}
          playerSpellTraps={[...p1.spellTrapZones]}
          opponentMonsters={[...p2.monsterZones]}
          opponentSpellTraps={[...p2.spellTrapZones]}
          playerHand={[...p1.hand]}
          opponentHandCount={p2.hand.length}
          selectedHandCardUid={selectedHandCardUid}
          onHandCardClick={handleSelectHandCard}
          playerDeckCount={p1.deck.length}
          playerGraveyardCount={p1.graveyard.length}
          opponentDeckCount={p2.deck.length}
          opponentGraveyardCount={p2.graveyard.length}
          languagePt={languagePt}
          activeFieldVfx={resolvedFieldVfx}
          inspectedCardUid={inspectedCard?.uid}
          selectedAttackerZone={selectedAttackerZone}
          validSummonZones={validSummonZoneIndices}
          validSpellTrapZones={validSpellTrapZoneIndices}
          tacticalTargetUids={tacticalTargetSelection?.selectedUids || []}
          selectableTargetUids={tacticalTargetSelection?.allowedTargetUids || []}
          lungingZone={lungingZone}
          slamZone={slamZone}
          targetHitZone={targetHitZone}
          destroyedCardUids={destroyedCardUids}
          destructionHints={destructionHints}
          flippedZones={flippedZones}
          floatingDamage={floatingDamage}
          onZoneClick={handleArena3DZoneClick}
          onCardHover={handleArena3DCardHover}
          onError={(err) => {
            onHardwareError?.(
              err.message || 'Falha ao inicializar o acelerador gráfico 3D.'
            );
          }}
          isCameraShaking={isCameraShaking}
        />
      </div>

      {/* 2 & 3. PLACAS DE LP (OPONENTE E JOGADOR) */}
      <PlayerLpPlates
        playerId={p1.id}
        playerNickname={p1.nickname}
        playerLifePoints={p1.lifePoints}
        playerSummonerIconId={playerSummonerIconId}
        playerAvatarUrl={playerAvatarUrl}
        opponentNickname={p2.nickname}
        opponentLifePoints={p2.lifePoints}
        opponentAvatarUrl={opponentAvatarUrl}
        wabokuActiveForPlayerId={session.isWabokuActiveForPlayerId ?? null}
        targetHitZone={targetHitZone}
        floatingHeal={floatingHeal}
        floatingDamage={floatingDamage}
        playerLpRef={playerLpRef}
        opponentLpRef={opponentLpRef}
        languagePt={languagePt}
      />

      {/* 4. PAINEL FLUTUANTE ESQUERDO: INSPETOR DE CARTAS */}
      <PlaymatCardInspector
        isCollapsed={isInspectorCollapsed}
        inspectedCard={inspectedCard}
        player1={p1}
        player2={p2}
        session={session}
        phase={match.phase}
        isPlayerTurn={isPlayerTurn}
        languagePt={languagePt}
        onSetCollapsed={setIsInspectorCollapsed}
        onActivateTimeWizard={handleActivateTimeWizard}
      />

      {/* 5. DIREITA-CENTRO: PAINEL DE CONTROLE DE TURNO E FASE */}
      <TacticalPhasePanel
        currentTurn={match.currentTurn}
        phase={match.phase}
        isGameOver={match.isGameOver}
        isPlayerTurn={isPlayerTurn}
        isBotReacting={isBotReacting}
        languagePt={languagePt}
        onNextPhase={handleNextPhase}
        onEndTurn={handleEndTurn}
      />

      {/* PÍLULA TÁTICA FLUTUANTE CENTRAL (CONFIRMAÇÃO DE MIRA OU ATAQUE DIRETO — 100% SVG) */}
      <TacticalTargetPill
        tacticalTargetSelection={tacticalTargetSelection}
        canDirectAttack={
          match.phase === 'BATTLE' &&
          selectedAttackingMonster !== null &&
          p2.monsterZones.every((m) => m === null)
        }
        languagePt={languagePt}
        onConfirmTarget={() =>
          confirmTacticalTargetSelection(
            controllerCtx,
            handleActivateBoostTrap,
            executeFlipPositionChange,
            ['DESTROY_MONSTER', 'DESTROY_LOWEST_ATK_MONSTER', 'DESTROY_SPELL_TRAP']
          )
        }
        onCancelTarget={() => setTacticalTargetSelection(null)}
        onDirectAttack={() => handleOpponentZoneClick(null)}
      />


      {/* 6. RODAPÉ DIREITO: CONTROLES TÁTICOS E GAVETAS */}
      <PlaymatFooterAndDrawers
        player1={p1}
        player2={p2}
        matchLog={match.log}
        isFieldInfoOpen={isFieldInfoOpen}
        isLogOpen={isLogOpen}
        languagePt={languagePt}
        formatLogEntry={formatLogEntry}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        onOpenSurrender={() => setShowSurrenderModal(true)}
        onToggleFieldInfo={() => setIsFieldInfoOpen((prev) => !prev)}
        onCloseFieldInfo={() => setIsFieldInfoOpen(false)}
        onToggleLog={() => setIsLogOpen((prev) => !prev)}
        onCloseLog={() => setIsLogOpen(false)}
      />

      {/* MODAIS DE INVOCAÇÃO, MAGIA, RENDIÇÃO E FIM DE PARTIDA */}
      <PlaymatModals
        summonChoiceModal={summonChoiceModal}
        spellChoiceModal={spellChoiceModal}
        showSurrenderModal={showSurrenderModal}
        isGameOver={match.isGameOver}
        winnerPlayerId={match.winnerPlayerId ?? null}
        player1Id={p1.id}
        winReason={match.winReason ?? null}
        languagePt={languagePt}
        onCloseSummonModal={() => setSummonChoiceModal(null)}
        onExecuteSummon={executeSummon}
        onCloseSpellModal={() => setSpellChoiceModal(null)}
        onActivateSpell={handleActivateSpell}
        onSetSpellTrap={handleSetSpellTrap}
        onConfirmSurrender={handleConfirmSurrender}
        onCloseSurrenderModal={() => setShowSurrenderModal(false)}
        onResetMatch={handleResetMatch}
        onExitToMenu={onExitToMenu}
      />

      {/* Modal de Configurações Persistentes da Mesa de Duelo */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        userNickname={playerNickname}
        onSettingsChanged={handleSettingsChangedInPlaymat}
      />
    </div>
  );
};
