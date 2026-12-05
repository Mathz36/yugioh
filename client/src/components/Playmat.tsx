import React, { useState, useEffect, useRef } from 'react';
import { DuelMatchSession } from '@duel/duel-match-session';
import { CLASSIC_CARDS, createKaibaDeck } from '@duel/starter-decks';
import { CardData, CardInstance, BattlePosition } from '@duel/duel-types';
import { DuelBot, BOT_ACTION_DELAY_MS, BotSpellTrapActionResult } from '@duel/duel-bot';
import {
  buildSpellTrapNotification,
  SpellTrapNotificationPayload,
} from '../utils/effectNotifications';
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
import { SummonerAvatar } from './SummonerAvatar';
import { DuelArena3D, DestructionZoneHint } from './duel3d/DuelArena3D';
import { Card3DShowcase } from './duel3d/Card3DShowcase';
import { getCardBackDataUrl, resolveCardImageUrl } from './duel3d/cardTextureGenerator';
import {
  SettingsIcon,
  SurrenderIcon,
  InfoIcon,
  LogIcon,
  CloseIcon,
  PlusIcon,
  MinusIcon,
  SwordsIcon,
  ShieldIcon,
  StarIcon,
  BoltIcon,
  FlameIcon,
  SparklesIcon,
  CrosshairIcon,
  RotateCwIcon,
  RotateCcwIcon,
  ClockIcon,
  TrophyIcon,
  SkullIcon,
  EyeOffIcon,
  ArrowUpIcon,
  BotIcon,
  MillenniumEyeIcon,
  ChevronRightIcon,
  LayersIcon,
} from './icons/HudIcons';

export interface PlaymatProps {
  playerNickname?: string;
  playerSummonerIconId?: string | null;
  playerAvatarUrl?: string | null;
  playerDeck?: CardData[];
  playerDeckName?: string;
  onExitToMenu?: () => void;
  onHardwareError?: (reason: string) => void;
}

export interface ActionBanner {
  cardName: string;
  cardImage?: string;
  description: string;
  badge?: string;
  ownerLabel?: string;
  isOpponent?: boolean;
  showCardBack?: boolean;
}

export interface PriorityPrompt {
  type:
    | 'TRAP_HOLE'
    | 'MIRROR_FORCE'
    | 'KURIBOH'
    | 'WABOKU'
    | 'BOOST_ATK_TRAP'
    | 'BOOST_DEF_TRAP';
  badge: string;
  badgeIcon?: string;
  title: string;
  cardName: string;
  cardImage?: string;
  cardType?: string;
  message: React.ReactNode;
  confirmText: string;
  declineText: string;
  accentColor?: 'amber' | 'cyan' | 'purple' | 'sky';
  onConfirm: () => void;
  onDecline: () => void;
}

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

  // Safe image helper preventing broken 404/CORS thumbnails in banners and modals
  const safeCardThumb = (rawUrl?: string): string => {
    return rawUrl ? resolveCardImageUrl(rawUrl) : getCardBackDataUrl();
  };

  // Strip raw emoji/symbol prefixes from backend match log entries and map to SVG tone
  const formatLogEntry = (rawLine: string): { kind: 'battle' | 'spell' | 'trap' | 'flip' | 'destroy' | 'info'; text: string } => {
    const cleaned = rawLine
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\uFE0F]/gu, '')
      .replace(/^\s+/, '');
    const lower = cleaned.toLowerCase();
    if (lower.includes('batalha') || lower.includes('ataque')) return { kind: 'battle', text: cleaned };
    if (lower.includes('destru') || lower.includes('sacrif')) return { kind: 'destroy', text: cleaned };
    if (lower.includes('armadilha') || lower.includes('trap') || lower.includes('mirror') || lower.includes('waboku')) {
      return { kind: 'trap', text: cleaned };
    }
    if (lower.includes('revelado') || lower.includes('flip') || lower.includes('virou')) {
      return { kind: 'flip', text: cleaned };
    }
    if (lower.includes('mágic') || lower.includes('spell') || lower.includes('raigeki')) {
      return { kind: 'spell', text: cleaned };
    }
    return { kind: 'info', text: cleaned };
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

  // Metadados visuais e mensagens dinâmicas para ações táticas genéricas com alvo (estilo técnico sem emojis)
  const getTacticalActionMeta = (action: string, isPt: boolean) => {
    switch (action) {
      case 'DESTROY_MONSTER':
        return {
          icon: '[DESTRUIR]',
          badgeSelected: isPt ? 'DESTRUIR' : 'DESTROY',
          confirmVerb: isPt ? 'Destruição' : 'Destruction',
          promptMessage: (maxTargets: number) =>
            isPt
              ? maxTargets > 1
                ? `Escolha até ${maxTargets} monstros do adversário para destruir!`
                : 'Escolha 1 monstro do adversário para destruir!'
              : maxTargets > 1
              ? `Choose up to ${maxTargets} opponent monsters to destroy!`
              : 'Choose 1 opponent monster to destroy!',
        };
      case 'RETURN_TO_HAND':
        return {
          icon: '[RETORNAR]',
          badgeSelected: isPt ? 'RETORNAR' : 'RETURN',
          confirmVerb: isPt ? 'Retorno' : 'Return',
          promptMessage: (maxTargets: number) =>
            isPt
              ? maxTargets > 1
                ? `Escolha até ${maxTargets} monstros do adversário para retornar à mão!`
                : 'Escolha 1 monstro do adversário para retornar à mão!'
              : maxTargets > 1
              ? `Choose up to ${maxTargets} opponent monsters to return to hand!`
              : 'Choose 1 opponent monster to return to hand!',
        };
      case 'DESTROY_LOWEST_ATK_MONSTER':
        return {
          icon: '[FISSURA]',
          badgeSelected: isPt ? 'DESTRUIR' : 'DESTROY',
          confirmVerb: isPt ? 'Destruição (Fissura)' : 'Destruction (Fissure)',
          promptMessage: () =>
            isPt
              ? 'Empate de menor ATK! Escolha qual monstro com a face para cima do adversário destruir.'
              : 'Lowest ATK tie! Choose which face-up opponent monster to destroy.',
        };
      case 'BOOST_ATK_TRAP':
        return {
          icon: '[+ATK]',
          badgeSelected: '+ATK',
          confirmVerb: isPt ? 'Bônus de ATK' : 'ATK Boost',
          promptMessage: () =>
            isPt
              ? 'Escolha 1 monstro seu com a face para cima para receber +500 de ATK até o fim do turno!'
              : 'Choose 1 face-up monster you control to gain +500 ATK until the end of this turn!',
        };
      case 'BOOST_DEF_TRAP':
        return {
          icon: '[+DEF]',
          badgeSelected: '+DEF',
          confirmVerb: isPt ? 'Bônus de DEF' : 'DEF Boost',
          promptMessage: () =>
            isPt
              ? 'Escolha 1 monstro seu com a face para cima para receber +500 de DEF até o fim do turno!'
              : 'Choose 1 face-up monster you control to gain +500 DEF until the end of this turn!',
        };
      case 'DESTROY_SPELL_TRAP':
        return {
          icon: '[DESTRUIR M/A]',
          badgeSelected: isPt ? 'DESTRUIR M/A' : 'DESTROY S/T',
          confirmVerb: isPt ? 'Destruição de Magia/Armadilha' : 'Spell/Trap Destruction',
          promptMessage: (maxTargets: number) =>
            isPt
              ? maxTargets > 1
                ? `Escolha até ${maxTargets} cartas de Magia/Armadilha do adversário para destruir!`
                : 'Escolha 1 carta de Magia/Armadilha do adversário para destruir!'
              : maxTargets > 1
              ? `Choose up to ${maxTargets} opponent Spell/Trap cards to destroy!`
              : 'Choose 1 opponent Spell/Trap card to destroy!',
        };
      default:
        return {
          icon: '[ALVO]',
          badgeSelected: isPt ? 'SELECIONADO' : 'SELECTED',
          confirmVerb: isPt ? 'Alvo' : 'Target',
          promptMessage: (maxTargets: number) =>
            isPt
              ? maxTargets > 1
                ? `Escolha até ${maxTargets} alvos do adversário!`
                : 'Escolha 1 alvo do adversário!'
              : maxTargets > 1
              ? `Choose up to ${maxTargets} opponent targets!`
              : 'Choose 1 opponent target!',
        };
    }
  };

  // Auxiliares de Tradução Dinâmica PT-BR / EN
  const formatPhaseName = (phase: string): string => {
    if (!languagePt) return phase;
    switch (phase) {
      case 'DRAW':
        return 'COMPRA';
      case 'STANDBY':
        return 'ESPERA';
      case 'MAIN1':
        return 'PRINCIPAL 1';
      case 'BATTLE':
        return 'BATALHA';
      case 'MAIN2':
        return 'PRINCIPAL 2';
      case 'END':
        return 'FIM DE TURNO';
      default:
        return phase;
    }
  };

  const formatCardType = (type: string): string => {
    if (!languagePt) return type;
    const lower = type.toLowerCase();
    if (lower.includes('flip')) {
      return 'Monstro de Efeito de Virar';
    }
    if (lower.includes('effect')) {
      return 'Monstro de Efeito';
    }
    if (lower.includes('normal')) {
      return 'Monstro Normal';
    }
    if (lower.includes('spell')) {
      return 'Carta Mágica';
    }
    if (lower.includes('trap')) {
      return 'Carta Armadilha';
    }
    if (lower.includes('fusion')) {
      return 'Monstro de Fusão';
    }
    if (lower.includes('ritual')) {
      return 'Monstro de Ritual';
    }
    return type;
  };

  // Funções Auxiliares de Tipagem Estrita de Cartas
  const isSpellCard = (card: CardInstance | null | undefined): boolean => {
    if (!card) return false;
    const typeLower = (card.data.type || '').toLowerCase();
    return (
      typeLower.includes('spell') ||
      typeLower.includes('mágica') ||
      typeLower.includes('magic')
    );
  };

  const isTrapCard = (card: CardInstance | null | undefined): boolean => {
    if (!card) return false;
    const typeLower = (card.data.type || '').toLowerCase();
    return (
      typeLower.includes('trap') ||
      typeLower.includes('armadilha')
    );
  };

  const isSpellOrTrapCard = (card: CardInstance | null | undefined): boolean => {
    return isSpellCard(card) || isTrapCard(card);
  };

  const isMonsterCard = (card: CardInstance | null | undefined): boolean => {
    if (!card) return false;
    if (isSpellOrTrapCard(card)) return false;
    const typeLower = (card.data.type || '').toLowerCase();
    return (
      typeLower.includes('monster') ||
      typeLower.includes('monstro') ||
      card.data.level >= 1
    );
  };

  // Retorna a classe de chama da carta baseado em destruições e ataque direto
  const getCardFlameClass = (card: CardInstance | null): string => {
    if (!card) return '';
    if (card.hasAttackedDirectly) {
      return 'flame-blue'; // Fogo azul ao atacar a vida diretamente
    }
    const kills = card.monstersDestroyedCount || 0;
    if (kills >= 5) {
      return 'flame-heavy'; // 5+ monstros: fogo intenso
    }
    if (kills >= 3) {
      return 'flame-light'; // 3 a 4 monstros: fogo leve
    }
    return '';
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

  // Emite VFX, SFX e notificações (ActionBanner + toast) para cada ação individual de Magia/Armadilha do Bot
  const applyBotSpellTrapActionFeedback = (result: BotSpellTrapActionResult) => {
    const botName = session.player2.nickname;

    if (result.kind === 'SET_TRAP') {
      soundFX.playPlaceCard();
      const payload = buildSpellTrapNotification({
        actor: 'BOT',
        actorName: botName,
        card: result.card.data,
        kind: 'SET_TRAP',
        action: result.action,
        languagePt,
      });
      emitSpellTrapNotification(payload, 2800, true);
      return;
    }

    const formatHintName = (h: { name: string; namePt?: string }) =>
      languagePt && h.namePt ? h.namePt : h.name;

    const removedHints: DestructionZoneHint[] = [
      ...result.destroyedOpponentMonsters.map((h) => ({
        uid: h.uid,
        isPlayer: true,
        zoneType: 'MONSTER' as const,
        zoneIndex: h.zoneIndex,
      })),
      ...result.destroyedBotMonsters.map((h) => ({
        uid: h.uid,
        isPlayer: false,
        zoneType: 'MONSTER' as const,
        zoneIndex: h.zoneIndex,
      })),
      ...result.destroyedOpponentSpellTraps.map((h) => ({
        uid: h.uid,
        isPlayer: true,
        zoneType: 'SPELL_TRAP' as const,
        zoneIndex: h.zoneIndex,
      })),
    ];

    const destroyedNames = [
      ...result.destroyedOpponentMonsters.map(formatHintName),
      ...result.destroyedBotMonsters.map(formatHintName),
      ...result.destroyedOpponentSpellTraps.map(formatHintName),
    ];

    const action = result.action;
    if (action === 'DRAW_CARDS') {
      soundFX.playDrawCard();
    } else if (action === 'DESTROY_ALL_MONSTERS' || result.card.data.id === '53129443') {
      triggerFieldVfx('DARK_HOLE', 950);
      soundFX.playDestruction();
      triggerCameraShake(580);
    } else if (
      action === 'DESTROY_OPPONENT_MONSTERS' ||
      action === 'DESTROY_ALL_OPPONENT_MONSTERS' ||
      action === 'RAIGEKI' ||
      result.card.data.id === '12580477'
    ) {
      soundFX.playAttackStrike();
      triggerFieldVfx('RAIGEKI', 920);
      setRaigekiActive(true);
      scheduleTimer(() => setRaigekiActive(false), 920);
      triggerCameraShake(580);
      if (removedHints.length > 0) {
        soundFX.playDestruction();
      }
    } else if (action === 'DESTROY_LOWEST_ATK_MONSTER' || action === 'DESTROY_SPELL_TRAP') {
      if (removedHints.length > 0) {
        soundFX.playDestruction();
        triggerCameraShake(380);
      } else {
        soundFX.playPlaceCard();
      }
    } else if (action === 'GAIN_LP') {
      const gained = result.lpGained ?? Number(result.card.data.effectDefinition?.value ?? 1000);
      soundFX.playHeal();
      setFloatingHeal({ amount: gained, isPlayer: false });
      scheduleTimer(() => setFloatingHeal(null), 1400);
    } else if (action === 'INFLICT_DAMAGE') {
      const dmg = result.damageDealt ?? Number(result.card.data.effectDefinition?.value ?? 500);
      soundFX.playCollisionImpact(true);
      triggerCameraShake(360);
      setTargetHitZone({ isPlayer: true, zoneIndex: null });
      scheduleTimer(() => setTargetHitZone(null), 460);
      setFloatingDamage({ amount: dmg, isPlayer: true, zoneIndex: null });
      scheduleTimer(() => setFloatingDamage(null), 1400);
    } else {
      soundFX.playPlaceCard();
    }

    if (removedHints.length > 0) {
      triggerCardDestruction(
        removedHints.map((h) => h.uid),
        removedHints
      );
    }

    const payload = buildSpellTrapNotification({
      actor: 'BOT',
      actorName: botName,
      card: result.card.data,
      kind: 'ACTIVATE_SPELL',
      action,
      languagePt,
      destroyedNames,
      cardsDrawn: result.cardsDrawn,
      value: action === 'GAIN_LP' ? result.lpGained : result.damageDealt,
    });
    emitSpellTrapNotification(payload, 2800);
  };

  const handleEndTurn = () => {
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
      const actionResult = DuelBot.evaluateNextSpellOrTrapAction(session);
      if (!actionResult) {
        onDone();
        return;
      }

      applyBotSpellTrapActionFeedback(actionResult);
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
  };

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

  /**
   * Verifica de forma 100% genérica e orientada a metadados se a carta exige seleção tática de alvos.
   * Qualquer monstro de virar (FLIP) ou magia com `effectDefinition.target` utiliza a mesma interface de mira.
   */
  const checkCardRequiresTargeting = (
    card: CardInstance,
    zoneIndex: number = 0,
    options?: { isSpell?: boolean; cardUid?: string }
  ): boolean => {
    const effectDef = card.data.effectDefinition;
    const target = effectDef?.target;
    if (!effectDef || !target || typeof target !== 'object') {
      return false;
    }

    if (target.scope === 'OPPONENT_MONSTERS') {
      const oppMonsters = p2.monsterZones.filter((m): m is CardInstance => m !== null);
      if (oppMonsters.length < 1) {
        return false;
      }

      const maxTargets = target.maxTargets || 1;
      const actionMeta = getTacticalActionMeta(effectDef.action, languagePt);

      setTacticalTargetSelection({
        zoneIndex,
        cardName: card.data.namePt || card.data.name,
        action: effectDef.action,
        maxTargets,
        selectedUids: [],
        allowedTargetUids: oppMonsters.map((m) => m.uid),
        cardUid: options?.cardUid ?? card.uid,
        isSpell: options?.isSpell ?? false,
      });

      showNotification(actionMeta.promptMessage(Math.min(maxTargets, oppMonsters.length)));
      return true;
    }

    if (
      effectDef.action === 'DESTROY_SPELL_TRAP' ||
      target?.scope === 'OPPONENT_SPELL_TRAP' ||
      target?.scope === 'OPPONENT_SPELL_TRAPS'
    ) {
      const oppSpellTraps = p2.spellTrapZones.filter((st): st is CardInstance => st !== null);
      if (oppSpellTraps.length < 1) {
        showNotification(
          languagePt
            ? '[AVISO] O adversário não possui Cartas Mágicas ou Armadilhas no campo!'
            : '[WARNING] Opponent has no Spell or Trap cards on the field!'
        );
        return false;
      }

      const maxTargets = target?.maxTargets || 1;
      const actionMeta = getTacticalActionMeta('DESTROY_SPELL_TRAP', languagePt);

      setTacticalTargetSelection({
        zoneIndex,
        cardName: card.data.namePt || card.data.name,
        action: 'DESTROY_SPELL_TRAP',
        maxTargets,
        selectedUids: [],
        allowedTargetUids: oppSpellTraps.map((st) => st.uid),
        cardUid: options?.cardUid ?? card.uid,
        isSpell: options?.isSpell ?? false,
      });

      showNotification(actionMeta.promptMessage(Math.min(maxTargets, oppSpellTraps.length)));
      return true;
    }

    return false;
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

  const renderTacticalActionIcon = (action: string, className = 'w-3.5 h-3.5 shrink-0') => {
    switch (action) {
      case 'DESTROY_MONSTER':
      case 'DESTROY_LOWEST_ATK_MONSTER':
      case 'DESTROY_SPELL_TRAP':
        return <FlameIcon className={className} />;
      case 'BOOST_ATK_TRAP':
        return <SwordsIcon className={className} />;
      case 'BOOST_DEF_TRAP':
        return <ShieldIcon className={className} />;
      case 'RETURN_TO_HAND':
        return <RotateCcwIcon className={className} />;
      default:
        return <CrosshairIcon className={className} />;
    }
  };

  const renderBadgeIcon = (badge?: string) => {
    const upper = (badge || '').toUpperCase();
    if (upper.includes('OCULTA') || upper === 'SET') {
      return <EyeOffIcon className="w-3 h-3 text-stone-300 shrink-0" />;
    }
    if (upper.includes('INVOCAÇÃO') || upper.includes('SUMMON')) {
      return <SwordsIcon className="w-3 h-3 text-amber-300 shrink-0" />;
    }
    if (upper.includes('ARMADILHA') || upper.includes('TRAP')) {
      return <BoltIcon className="w-3 h-3 text-amber-400 shrink-0" />;
    }
    if (upper.includes('MAGIA') || upper.includes('SPELL')) {
      return <SparklesIcon className="w-3 h-3 text-emerald-400 shrink-0" />;
    }
    if (upper.includes('FLIP')) {
      return <RotateCwIcon className="w-3 h-3 text-amber-300 shrink-0" />;
    }
    return <BoltIcon className="w-3 h-3 text-amber-300 shrink-0" />;
  };

  const resolvedFieldVfx =
    transientFieldVfx ||
    (raigekiActive ? 'RAIGEKI' : session.isWabokuActiveForPlayerId ? 'WABOKU' : null);

  return (
    <div className="flex h-[100dvh] w-full max-h-[100dvh] bg-[#0c0a09] select-none text-stone-100 overflow-hidden font-sans relative">
      
      {/* ACTION BANNER DE ATIVAÇÃO DE CARTAS (PROPORCIONAL POR %, 100% SVG) */}
      {actionBanner && (
        <div className="fixed top-[2%] left-1/2 z-50 pointer-events-none animate-slideInTop max-w-[54%] min-w-[210px]">
          <div
            className={`bg-[#141210]/95 border-2 rounded-2xl px-[clamp(10px,1.6vw,20px)] py-[clamp(6px,1.2vh,12px)] shadow-[0_8px_30px_rgba(0,0,0,0.92)] backdrop-blur-md flex items-center gap-[clamp(8px,1.2vw,14px)] ${
              actionBanner.isOpponent ? 'border-red-700/85' : 'border-amber-700/80'
            }`}
          >
            {(actionBanner.cardImage || actionBanner.showCardBack) && (
              <div
                className={`w-[clamp(28px,5.2vh,42px)] aspect-[40/56] shrink-0 rounded border overflow-hidden shadow-md bg-black ${
                  actionBanner.isOpponent ? 'border-red-500/80' : 'border-amber-500/80'
                }`}
              >
                <img
                  src={
                    actionBanner.showCardBack
                      ? getCardBackDataUrl()
                      : safeCardThumb(actionBanner.cardImage)
                  }
                  alt={actionBanner.cardName}
                  onError={(e) => {
                    e.currentTarget.src = getCardBackDataUrl();
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="flex flex-col text-left min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                {actionBanner.ownerLabel && (
                  <span
                    className={`inline-flex items-center text-[clamp(7.5px,1.2vh,9.5px)] font-mono font-black px-1.5 py-0.5 rounded border uppercase tracking-wider shrink-0 ${
                      actionBanner.isOpponent
                        ? 'text-red-200 bg-red-950/90 border-red-700/70'
                        : 'text-amber-200 bg-amber-900/70 border-amber-500/70'
                    }`}
                  >
                    {actionBanner.ownerLabel}
                  </span>
                )}
                {actionBanner.badge && (
                  <span className="inline-flex items-center gap-1 text-[clamp(8px,1.3vh,10px)] font-mono font-black text-amber-300 bg-amber-950/90 px-1.5 py-0.5 rounded border border-amber-700/60 uppercase tracking-wider shrink-0">
                    {renderBadgeIcon(actionBanner.badge)}
                    <span>{actionBanner.badge.replace(/^\[|\]$/g, '')}</span>
                  </span>
                )}
                <span className="font-serif font-black text-amber-200 text-[clamp(11px,1.9vh,14px)] tracking-wide drop-shadow truncate">
                  {actionBanner.cardName}
                </span>
              </div>
              <p className="text-[clamp(9.5px,1.55vh,12px)] text-stone-200 font-sans mt-0.5 leading-snug line-clamp-2">
                {actionBanner.description}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* BANNER CINEMATOGRÁFICO DE EFEITO FLIP (AGORA RENDERIZADO COM SVG) */}
      {flipEffectBanner && !actionBanner && (
        <div className="fixed top-[2%] left-1/2 z-50 pointer-events-none anim-flip-banner max-w-[54%]">
          <div className="bg-[#141210]/95 border-2 border-amber-500/90 rounded-2xl px-[clamp(12px,1.8vw,22px)] py-[clamp(6px,1.2vh,11px)] shadow-[0_0_28px_rgba(245,158,11,0.35),0_8px_30px_rgba(0,0,0,0.92)] backdrop-blur-md flex items-center gap-2.5">
            <div className="w-[clamp(26px,4.5vh,36px)] h-[clamp(26px,4.5vh,36px)] rounded-xl bg-amber-950/90 border border-amber-500/80 flex items-center justify-center text-amber-300 shrink-0">
              <RotateCwIcon className="w-[clamp(14px,2.4vh,18px)] h-[clamp(14px,2.4vh,18px)]" />
            </div>
            <div className="flex flex-col text-left min-w-0">
              <span className="text-[clamp(8px,1.25vh,10px)] font-mono font-black text-amber-400 uppercase tracking-widest">
                {languagePt ? 'EFEITO DE VIRAR (FLIP)' : 'FLIP EFFECT TRIGGERED'}
              </span>
              <span className="text-[clamp(11px,2vh,15px)] font-serif font-black text-amber-100 truncate">
                {flipEffectBanner.cardName}
              </span>
            </div>
            <span className="text-amber-300 shrink-0">
              {renderTacticalActionIcon(flipEffectBanner.action, 'w-4 h-4')}
            </span>
          </div>
        </div>
      )}

      {/* ALERTA VISUAL DO SISTEMA (QUANDO NÃO HOUVER ACTION BANNER NEM FLIP BANNER) */}
      {toastMessage && !actionBanner && !flipEffectBanner && (
        <div className="fixed top-[2%] left-1/2 -translate-x-1/2 z-50 pointer-events-none max-w-[56%] animate-fadeIn">
          <div className="bg-[#141210]/95 border-2 border-amber-600/80 text-amber-200 px-[clamp(10px,1.6vw,20px)] py-[clamp(5px,1vh,9px)] rounded-full shadow-[0_8px_30px_rgba(0,0,0,0.92)] backdrop-blur-md font-serif font-black text-[clamp(10px,1.65vh,13px)] tracking-wide flex items-center gap-2">
            <MillenniumEyeIcon className="w-4 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{toastMessage.replace(/^\[[^\]]+\]\s*/, '')}</span>
          </div>
        </div>
      )}

      {/* MODAL / ROLETA DO TEMPO DE TIME WIZARD */}
      {timeWizardRoulette && (
        <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-[3%] animate-fadeIn">
          <div className="bg-[#141210] border-2 border-amber-600 p-[clamp(14px,3.2vh,32px)] rounded-3xl w-[min(86%,360px)] max-h-[90dvh] overflow-y-auto text-center shadow-[0_10px_40px_rgba(0,0,0,0.95)] flex flex-col items-center">
            <h3 className="font-serif font-black text-amber-300 text-[clamp(1rem,2.8vh,1.25rem)] tracking-widest uppercase mb-2 drop-shadow flex items-center gap-2">
              <ClockIcon className="w-5 h-5 text-amber-400" />
              <span>{languagePt ? 'Roleta do Tempo' : 'Time Roulette'}</span>
            </h3>

            {/* Moeda 3D Girando */}
            <div className="w-[clamp(72px,18vh,112px)] h-[clamp(72px,18vh,112px)] my-3 rounded-full border-4 border-amber-400 bg-gradient-to-tr from-amber-700 via-amber-400 to-amber-600 flex items-center justify-center shadow-lg relative overflow-hidden">
              <div className={`flex flex-col items-center justify-center text-stone-950 ${timeWizardRoulette.isSpinning ? 'anim-coin-spin' : ''}`}>
                {timeWizardRoulette.isSpinning ? (
                  <ClockIcon className="w-10 h-10" />
                ) : timeWizardRoulette.outcome === 'HEADS' ? (
                  <SparklesIcon className="w-10 h-10" />
                ) : (
                  <SkullIcon className="w-10 h-10" />
                )}
                <span className="text-[10px] font-mono font-black uppercase tracking-wider mt-0.5">
                  {timeWizardRoulette.isSpinning
                    ? languagePt ? 'GIRANDO' : 'SPIN'
                    : timeWizardRoulette.outcome === 'HEADS'
                    ? languagePt ? 'CARA' : 'HEADS'
                    : languagePt ? 'COROA' : 'TAILS'}
                </span>
              </div>
            </div>

            <div className="mt-2">
              {timeWizardRoulette.isSpinning ? (
                <p className="text-xs sm:text-sm font-mono text-amber-200 tracking-wider animate-pulse">
                  {languagePt ? 'GIRANDO O FLUXO TEMPORAL...' : 'SPINNING TIME FLOW...'}
                </p>
              ) : timeWizardRoulette.outcome === 'HEADS' ? (
                <div className="animate-bounce">
                  <span className="text-base sm:text-lg font-black text-emerald-400 font-serif tracking-wide inline-flex items-center gap-1.5">
                    <SparklesIcon className="w-4 h-4" />
                    <span>{languagePt ? 'SUCESSO • CARA!' : 'SUCCESS • HEADS!'}</span>
                  </span>
                  <span className="text-xs text-emerald-200/90 font-sans mt-1 block">
                    {languagePt ? 'O campo do adversário desintegrou-se!' : 'Opponent field disintegrated!'}
                  </span>
                </div>
              ) : (
                <div className="animate-bounce">
                  <span className="text-base sm:text-lg font-black text-red-500 font-serif tracking-wide inline-flex items-center gap-1.5">
                    <SkullIcon className="w-4 h-4" />
                    <span>{languagePt ? 'FALHA • COROA!' : 'BACKFIRE • TAILS!'}</span>
                  </span>
                  <span className="text-xs text-red-300/90 font-sans mt-1 block">
                    {languagePt ? 'A magia temporal explodiu contra você!' : 'Time magic backfired against you!'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ANIMAÇÃO LENDÁRIA DE RAIGEKI: RELÂMPAGOS E DESTRUIÇÃO TOTAL */}
      {raigekiActive && (
        <div className="fixed inset-0 z-50 pointer-events-none flex flex-col items-center justify-center bg-gradient-to-b from-amber-500/25 via-yellow-200/35 to-amber-800/25">
          <div className="absolute inset-0 bg-amber-100/45 anim-lightning-flash" />
          <div className="relative text-center p-[clamp(14px,3vh,26px)] rounded-3xl bg-[#141210]/95 border-2 sm:border-4 border-amber-400 shadow-2xl max-w-[75%] animate-fadeIn">
            <div className="flex justify-center text-amber-300 mb-1.5 animate-bounce">
              <BoltIcon className="w-[clamp(30px,7vh,52px)] h-[clamp(30px,7vh,52px)]" />
            </div>
            <h2 className="text-[clamp(1.25rem,4.8vh,2.4rem)] font-serif font-black tracking-widest text-amber-200 uppercase">
              RAIGEKI
            </h2>
            <p className="text-[clamp(10px,1.8vh,14px)] font-sans font-bold text-amber-100 tracking-wider mt-1">
              {languagePt
                ? 'Relâmpagos celestiais aniquilam todas as forças do adversário!'
                : 'Heavenly lightning annihilates all opponent monsters!'}
            </p>
          </div>
        </div>
      )}

      {/* FLASH ATMOSFÉRICO DE BURACO NEGRO / FORÇA ESPELHO */}
      {transientFieldVfx === 'DARK_HOLE' && (
        <div className="fixed inset-0 z-40 pointer-events-none bg-[radial-gradient(circle_at_center,rgba(12,10,9,0.88)_0%,rgba(217,119,6,0.22)_45%,transparent_80%)] anim-lightning-flash" />
      )}
      {transientFieldVfx === 'MIRROR_FORCE' && (
        <div className="fixed inset-0 z-40 pointer-events-none bg-[radial-gradient(circle_at_center,rgba(254,249,195,0.55)_0%,rgba(245,158,11,0.2)_50%,transparent_80%)] anim-lightning-flash" />
      )}

      {/* BANNER COMEMORATIVO DE FORÇA ESPELHO / CARTAS LENDÁRIAS */}
      {celebratoryBanner && (
        <div className="fixed top-[10%] left-1/2 -translate-x-1/2 z-50 max-w-[68%] pointer-events-none animate-fadeIn">
          <div className="bg-[#141210]/95 border-2 border-amber-600 rounded-2xl px-4 py-2.5 text-center shadow-[0_8px_30px_rgba(0,0,0,0.92)] flex items-center justify-center gap-2.5">
            <BoltIcon className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="text-[clamp(11px,2vh,16px)] font-serif font-black text-amber-200 tracking-wide leading-snug">
              {celebratoryBanner.title}
            </div>
            <BoltIcon className="w-4 h-4 text-amber-400 shrink-0" />
          </div>
        </div>
      )}

      {/* JANELA DE PRIORIDADE E RESPOSTA TÁTICA (RIGHT-DOCKED PROPORCIONAL POR %) */}
      {priorityPrompt && (
        <div className="fixed right-[1.2%] top-[15%] z-50 w-[27%] min-w-[205px] max-w-[336px] max-h-[70dvh] flex flex-col animate-slideInRight bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(10px,2vh,16px)] shadow-[0_8px_35px_rgba(0,0,0,0.92)] backdrop-blur-md overflow-y-auto text-center">
          {/* Header Badge */}
          <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-stone-800">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[clamp(8px,1.3vh,10px)] font-mono font-black tracking-widest uppercase border bg-[#1c1917] shadow-inner text-amber-300 border-amber-700/60 truncate">
              {renderBadgeIcon(priorityPrompt.badgeIcon || priorityPrompt.type)}
              <span className="truncate">{priorityPrompt.badge}</span>
            </span>
            <button
              onClick={priorityPrompt.onDecline}
              className="text-stone-400 hover:text-stone-100 p-1 rounded hover:bg-white/10 cursor-pointer transition-colors shrink-0"
              title={languagePt ? 'Fechar / Passar' : 'Close / Pass'}
              aria-label={languagePt ? 'Fechar' : 'Close'}
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <h3 className="text-[clamp(11px,1.8vh,14px)] font-serif font-black tracking-wider mb-1.5 uppercase drop-shadow text-amber-300">
            {priorityPrompt.title}
          </h3>

          {priorityPrompt.cardImage && (
            <div className="relative w-[30%] max-w-[80px] aspect-[2/2.8] mx-auto mb-1.5 rounded-lg overflow-hidden border border-amber-700/70 shadow-lg shrink-0">
              <img
                src={safeCardThumb(priorityPrompt.cardImage)}
                alt={priorityPrompt.cardName}
                onError={(e) => {
                  e.currentTarget.src = getCardBackDataUrl();
                }}
                className="w-full h-full object-contain"
              />
            </div>
          )}

          <div className="text-[clamp(10px,1.7vh,12px)] font-serif font-black text-amber-200 mb-1 drop-shadow-sm">
            {priorityPrompt.cardName}
          </div>

          <div className="text-[clamp(9.5px,1.5vh,11px)] text-stone-200 mb-3 leading-relaxed font-sans px-0.5">
            {priorityPrompt.message}
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              onClick={priorityPrompt.onConfirm}
              className="w-full py-[clamp(6px,1.3vh,10px)] px-3 rounded-xl font-serif font-black text-[clamp(10px,1.6vh,12px)] uppercase tracking-wider text-stone-950 bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 shadow-lg border border-amber-300 transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BoltIcon className="w-3.5 h-3.5 text-stone-950 shrink-0" />
              <span className="truncate">{priorityPrompt.confirmText}</span>
            </button>

            <button
              onClick={priorityPrompt.onDecline}
              className="w-full py-[clamp(5px,1vh,8px)] px-3 rounded-xl font-serif font-bold text-[clamp(10px,1.5vh,12px)] uppercase tracking-wider bg-[#292524] hover:bg-[#38322e] text-stone-200 hover:text-white border border-stone-700 transition-all shadow-md active:scale-95 cursor-pointer"
            >
              {priorityPrompt.declineText}
            </button>
          </div>
        </div>
      )}

      {/* OVERLAY DE CONTAGEM REGRESSIVA INICIAL (5 SEGUNDOS — RESPONSIVO MOBILE HORIZONTAL) */}
      {countdown !== null && (
        <div
          onClick={() => {
            soundtrackManager.unlockAudioContext();
            if (soundtrackManager.getCurrentTrack() === 'NONE') {
              soundtrackManager.playMatchMusic();
            }
          }}
          className="absolute inset-0 bg-black/95 z-50 flex flex-col items-center justify-center p-[4%] text-center animate-fadeIn cursor-pointer"
        >
          <div className="flex items-center gap-3 text-amber-400 mb-[clamp(8px,2vh,16px)] animate-pulse">
            <SwordsIcon className="w-[clamp(22px,4.5vh,36px)] h-[clamp(22px,4.5vh,36px)]" />
            <MillenniumEyeIcon className="w-[clamp(34px,6.5vh,52px)] h-[clamp(26px,5vh,40px)]" />
            <SwordsIcon className="w-[clamp(22px,4.5vh,36px)] h-[clamp(22px,4.5vh,36px)]" />
          </div>
          <h2 className="text-[clamp(0.95rem,3.2vh,1.5rem)] font-serif tracking-widest text-amber-300 font-black mb-[clamp(8px,2.5vh,24px)] uppercase">
            A PARTIDA VAI INICIAR EM
          </h2>
          <div className="text-[clamp(2.2rem,11vh,6rem)] leading-none font-black font-mono text-amber-400 drop-shadow-[0_4px_24px_rgba(245,158,11,0.45)] transition-transform duration-300 max-w-[92%]">
            {countdown > 0 ? countdown : 'É HORA DO DUELO!'}
          </div>
          <p className="text-[clamp(9px,1.6vh,12px)] text-amber-300/80 mt-[clamp(10px,3vh,32px)] uppercase tracking-widest font-mono">
            {countdown > 0
              ? 'Toque na tela para ativar o som • Embaralhando decks clássicos...'
              : 'Que os Jogos das Sombras comecem!'}
          </p>
        </div>
      )}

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

      {/* 2. TOPO DIREITO: PLACA DE LP DO OPONENTE (PROPORCIONAL POR %) */}
      <div
        ref={opponentLpRef}
        className={`fixed top-[2%] right-[1.2%] z-30 bg-[#161212]/95 border-2 border-red-900/75 rounded-bl-2xl rounded-tr-lg px-[clamp(8px,1.2vw,16px)] py-[clamp(3px,0.75vh,7px)] shadow-[0_4px_25px_rgba(0,0,0,0.9)] flex items-center gap-[clamp(6px,0.9vw,12px)] backdrop-blur-md max-w-[34%] ${
          targetHitZone && !targetHitZone.isPlayer && targetHitZone.zoneIndex === null
            ? 'anim-camera-shake border-red-500'
            : ''
        }`}
      >
        {targetHitZone && !targetHitZone.isPlayer && targetHitZone.zoneIndex === null && (
          <div className="pointer-events-none absolute inset-0 rounded-bl-2xl rounded-tr-lg border-2 border-red-400 anim-impact-ring" />
        )}

        {/* Floating Heal no Oponente (ex: Bot ativa Dian Keto) */}
        {floatingHeal && floatingHeal.isPlayer === false && (
          <div className="absolute -bottom-[clamp(24px,5vh,36px)] left-1/2 z-50 pointer-events-none anim-damage-float whitespace-nowrap">
            <span className="text-[clamp(1rem,3.4vh,1.9rem)] font-mono font-black text-emerald-400 drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
              +{floatingHeal.amount} LP
            </span>
          </div>
        )}

        {/* Floating Damage contra o Oponente (ataque direto ou batalha) */}
        {floatingDamage && !floatingDamage.isPlayer && (
          <div className="absolute -bottom-[clamp(24px,5vh,36px)] left-1/2 z-50 pointer-events-none anim-damage-float whitespace-nowrap">
            <span className="text-[clamp(1.1rem,3.8vh,2.25rem)] font-mono font-black text-red-500 drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
              -{floatingDamage.amount}
            </span>
          </div>
        )}

        <div className="flex flex-col items-end text-right min-w-0">
          <div className="flex items-center gap-1 max-w-full">
            <span className="inline-flex items-center gap-0.5 text-[clamp(7px,1.2vh,9px)] font-mono font-black px-1 py-0.2 bg-[#291d1d] border border-red-800/80 text-red-200 rounded uppercase shrink-0">
              <BotIcon className="w-2.5 h-2.5" />
              <span>BOT</span>
            </span>
            <span className="text-[clamp(9px,1.55vh,12px)] font-bold text-stone-200 tracking-wide truncate max-w-[clamp(75px,12vw,145px)]">
              {p2.nickname}
            </span>
          </div>
          <div className="flex items-baseline mt-0.5 leading-none">
            <span className="text-[clamp(8.5px,1.45vh,12px)] font-black text-red-400/90 mr-1 font-mono">LP</span>
            <span className="text-[clamp(1.05rem,3.4vh,1.9rem)] font-black font-mono text-stone-100 tracking-tight tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,1)]">
              {p2.lifePoints}
            </span>
          </div>
        </div>

        <SummonerAvatar
          iconId={KAIBA_BOT_ICON_ID}
          imageUrl={opponentAvatarUrl}
          nickname={p2.nickname}
          sizeClassName="w-[clamp(28px,5.4vh,46px)] h-[clamp(28px,5.4vh,46px)]"
          borderClassName="border-red-800/85"
        />
      </div>

      {/* 3. RODAPÉ ESQUERDO: PLACA DE LP DO JOGADOR (PROPORCIONAL POR %) */}
      <div
        ref={playerLpRef}
        className={`fixed bottom-[2%] left-[1.2%] z-30 bg-[#141210]/95 border-2 rounded-tr-2xl rounded-bl-lg px-[clamp(8px,1.2vw,16px)] py-[clamp(3px,0.75vh,7px)] shadow-[0_4px_25px_rgba(0,0,0,0.9)] flex items-center gap-[clamp(6px,0.9vw,12px)] backdrop-blur-md max-w-[34%] ${
          session.isWabokuActiveForPlayerId === p1.id
            ? 'border-amber-300 anim-sacred-pulse'
            : 'border-amber-800/80'
        } ${
          targetHitZone && targetHitZone.isPlayer && targetHitZone.zoneIndex === null
            ? 'anim-camera-shake border-red-500'
            : ''
        }`}
      >
        {targetHitZone && targetHitZone.isPlayer && targetHitZone.zoneIndex === null && (
          <div className="pointer-events-none absolute inset-0 rounded-tr-2xl rounded-bl-lg border-2 border-red-400 anim-impact-ring" />
        )}

        {/* Floating Heal no Jogador */}
        {floatingHeal && floatingHeal.isPlayer !== false && (
          <div className="absolute -top-[clamp(24px,5vh,36px)] left-1/2 z-50 pointer-events-none anim-damage-float whitespace-nowrap">
            <span className="text-[clamp(1rem,3.4vh,1.9rem)] font-mono font-black text-emerald-400 drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
              +{floatingHeal.amount} LP
            </span>
          </div>
        )}

        {/* Floating Damage contra o Jogador (ataque direto ou batalha) */}
        {floatingDamage && floatingDamage.isPlayer && (
          <div className="absolute -top-[clamp(24px,5vh,36px)] left-1/2 z-50 pointer-events-none anim-damage-float whitespace-nowrap">
            <span className="text-[clamp(1.1rem,3.8vh,2.25rem)] font-mono font-black text-red-500 drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
              -{floatingDamage.amount}
            </span>
          </div>
        )}

        <SummonerAvatar
          iconId={playerSummonerIconId}
          imageUrl={playerAvatarUrl}
          nickname={p1.nickname}
          sizeClassName="w-[clamp(28px,5.4vh,46px)] h-[clamp(28px,5.4vh,46px)]"
        />

        <div className="flex flex-col items-start text-left min-w-0">
          <div className="flex items-center gap-1 max-w-full">
            <span className="text-[clamp(9px,1.55vh,12px)] font-bold text-stone-200 tracking-wide truncate max-w-[clamp(75px,12vw,145px)]">
              {p1.nickname}
            </span>
            {session.isWabokuActiveForPlayerId === p1.id && (
              <span
                className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-amber-950/90 border border-amber-400/80 text-amber-200 text-[clamp(7px,1.15vh,8.5px)] font-mono font-black uppercase shrink-0"
                title={languagePt ? 'Waboku: Proteção Sagrada Ativa' : 'Waboku: Sacred Shield Active'}
              >
                <ShieldIcon className="w-2.5 h-2.5 text-amber-300" />
                <span>WABOKU</span>
              </span>
            )}
          </div>
          <div className="flex items-baseline mt-0.5 leading-none">
            <span className="text-[clamp(8.5px,1.45vh,12px)] font-black text-amber-400 mr-1 font-mono">LP</span>
            <span className="text-[clamp(1.05rem,3.4vh,1.9rem)] font-black font-mono text-stone-100 tracking-tight tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,1)]">
              {p1.lifePoints}
            </span>
          </div>
        </div>
      </div>

      {/* 4. PAINEL FLUTUANTE ESQUERDO: INSPETOR DE CARTAS (PROPORCIONAL POR % PARA MOBILE HORIZONTAL) */}
      {isInspectorCollapsed ? (
        <div className="fixed left-[1.2%] top-[2%] z-30">
          <button
            onClick={() => setIsInspectorCollapsed(false)}
            className="bg-[#141210]/95 border border-amber-800/75 hover:border-amber-500 text-amber-200/90 hover:text-amber-100 px-[clamp(8px,1.2vw,12px)] py-[clamp(5px,1vh,8px)] rounded-xl shadow-lg font-mono text-[clamp(8.5px,1.45vh,10.5px)] font-black tracking-wider cursor-pointer transition-all hover:scale-105 active:scale-95 backdrop-blur-md flex items-center gap-1.5"
            title={languagePt ? 'Expandir Inspetor de Cartas' : 'Expand Card Inspector'}
          >
            <PlusIcon className="w-3.5 h-3.5 text-amber-400" />
            <span>{languagePt ? 'INSPETOR' : 'INSPECTOR'}</span>
          </button>
        </div>
      ) : (
        <aside className="fixed left-[1.2%] top-[2%] bottom-[17%] w-[25%] min-w-[190px] max-w-[356px] z-30 flex flex-col bg-[#141210]/95 border border-amber-900/75 text-stone-200 rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.92)] backdrop-blur-md overflow-hidden">
          {inspectedCard ? (
            (() => {
              const isPlayerOwned =
                p1.monsterZones.some((m) => m?.uid === inspectedCard.uid) ||
                p1.spellTrapZones.some((st) => st?.uid === inspectedCard.uid) ||
                p1.hand.some((c) => c.uid === inspectedCard.uid);
              const isOpponentOwned =
                p2.monsterZones.some((m) => m?.uid === inspectedCard.uid) ||
                p2.spellTrapZones.some((st) => st?.uid === inspectedCard.uid);
              const isFaceDown = inspectedCard.isFaceDown;
              const cardTypeLower = inspectedCard.data.type.toLowerCase();
              const isSpell =
                cardTypeLower.includes('spell') || cardTypeLower.includes('mágic');
              const isTrap =
                cardTypeLower.includes('trap') || cardTypeLower.includes('armadilha');
              const isSpellOrTrap = isSpell || isTrap;

              // Caso 1: Carta virada para baixo do oponente (segredo preservado)
              if (isOpponentOwned && isFaceDown) {
                const titleText = isSpellOrTrap
                  ? languagePt
                    ? 'Magia/Armadilha Oculta'
                    : 'Hidden Spell/Trap'
                  : languagePt
                  ? 'Carta Oculta do Oponente'
                  : 'Opponent Hidden Card';
                const descText = isSpellOrTrap
                  ? languagePt
                    ? 'Esta carta mágica ou armadilha está virada para baixo no campo do oponente. Seu efeito será ativado no momento oportuno!'
                    : 'This spell or trap card is set face-down on the opponent field. Its effect will activate at the right moment!'
                  : languagePt
                  ? 'Esta carta está virada para baixo no campo do oponente. Seus segredos só serão revelados quando for atacada ou virada!'
                  : 'This card is set face-down on the opponent field. Its secrets will remain hidden until attacked or flipped!';

                return (
                  <>
                    {/* Top Header Bar */}
                    <div className="bg-[#1c1917] border-b border-amber-900/50 px-3 py-1.5 flex items-center justify-between gap-2 shrink-0">
                      <span className="text-xs font-black text-amber-300 truncate">
                        {titleText}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="inline-flex items-center gap-1 text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-[#292524] border border-amber-800/60 text-amber-200">
                          <EyeOffIcon className="w-2.5 h-2.5" />
                          <span>{languagePt ? 'OCULTA' : 'SET'}</span>
                        </span>
                        <button
                          onClick={() => setIsInspectorCollapsed(true)}
                          className="text-stone-400 hover:text-stone-100 p-0.5 rounded hover:bg-stone-800/50 cursor-pointer transition-colors"
                          title={languagePt ? 'Recolher Painel' : 'Collapse Panel'}
                          aria-label="Recolher"
                        >
                          <MinusIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Conteúdo Vertical Unificado (Proporcional por %) */}
                    <div className="flex-1 overflow-y-auto p-[clamp(6px,1.2vh,10px)] flex flex-col gap-[clamp(6px,1.2vh,10px)]">
                      {/* 1. Foto da Carta Oculta Ampliada (Showcase 3D em %) */}
                      <div className="w-[74%] max-w-[260px] aspect-[2/2.88] mx-auto shrink-0 rounded-lg overflow-hidden border border-amber-800/60 bg-black/70 shadow-2xl relative">
                        <Card3DShowcase
                          isBack={true}
                          languagePt={languagePt}
                          className="w-full h-full"
                        />
                      </div>

                      {/* 2. Status Oculto */}
                      <div className="py-1 px-2.5 rounded-lg bg-[#292524] border border-amber-800/50 text-amber-200 font-mono text-[clamp(9px,1.45vh,11px)] font-black text-center shrink-0 inline-flex items-center justify-center gap-1.5">
                        <EyeOffIcon className="w-3 h-3 text-amber-400" />
                        <span>{languagePt ? 'STATUS: SECRETO' : 'STATUS: HIDDEN'}</span>
                      </div>

                      {/* 3. Informações de ATK e Defesa */}
                      {!isSpellOrTrap && (
                        <div className="grid grid-cols-2 gap-1.5 shrink-0">
                          <div className="px-2 py-1 rounded-lg bg-[#1c1917] border border-stone-700 text-stone-400 font-mono text-[clamp(10px,1.6vh,12px)] font-black flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 text-[9px]">
                              <SwordsIcon className="w-3 h-3" />
                              <span>ATK</span>
                            </span>
                            <span>???</span>
                          </div>
                          <div className="px-2 py-1 rounded-lg bg-[#1c1917] border border-stone-700 text-stone-400 font-mono text-[clamp(10px,1.6vh,12px)] font-black flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 text-[9px]">
                              <ShieldIcon className="w-3 h-3" />
                              <span>DEF</span>
                            </span>
                            <span>???</span>
                          </div>
                        </div>
                      )}

                      {/* 4. Descrição */}
                      <div className="bg-[#0f0d0b]/95 p-[clamp(8px,1.4vh,12px)] rounded-lg border border-amber-950/80 text-left shadow-inner">
                        <div className="text-[clamp(10px,1.55vh,12px)] font-bold text-amber-300 mb-1 font-mono">
                          {languagePt ? 'Carta Oculta' : 'Face-Down Card'}
                        </div>
                        <p className="text-[clamp(10px,1.55vh,12px)] text-stone-200 leading-relaxed font-sans">{descText}</p>
                      </div>
                    </div>
                  </>
                );
              }

              // Caso 2: Carta do jogador ou carta revelada do oponente
              const displayCardName =
                languagePt && inspectedCard.data.namePt
                  ? inspectedCard.data.namePt
                  : inspectedCard.data.name;
              const displayCardDesc =
                languagePt && inspectedCard.data.descriptionPt
                  ? inspectedCard.data.descriptionPt
                  : inspectedCard.data.description;
              const attributeLabel = isSpell
                ? languagePt
                  ? 'MAGIA'
                  : 'SPELL'
                : isTrap
                ? languagePt
                  ? 'ARMADILHA'
                  : 'TRAP'
                : inspectedCard.data.attribute || 'MONSTER';

              const effectiveAtk = !isSpellOrTrap
                ? isPlayerOwned
                  ? session.getEffectiveAttack(inspectedCard, p1, p2)
                  : session.getEffectiveAttack(inspectedCard, p2, p1)
                : 0;
              const isBuffed = !isSpellOrTrap && effectiveAtk > inspectedCard.data.attack;
              const effectiveDef = !isSpellOrTrap
                ? session.getEffectiveDefense(inspectedCard)
                : 0;
              const isDefBuffed = !isSpellOrTrap && effectiveDef > inspectedCard.data.defense;

              const playerZoneIdx = p1.monsterZones.findIndex(
                (m) => m?.uid === inspectedCard.uid
              );
              const isPlayerTimeWizardOnField =
                playerZoneIdx !== -1 &&
                (inspectedCard.data.id === '71625222' ||
                  inspectedCard.data.name.toLowerCase().includes('time wizard'));
              const canUseTimeWizard =
                isPlayerTimeWizardOnField &&
                isPlayerTurn &&
                (match.phase === 'MAIN1' || match.phase === 'MAIN2') &&
                !inspectedCard.hasUsedEffectThisTurn;

              return (
                <>
                  {/* Top Header Bar */}
                  <div className="bg-[#1c1917] border-b border-amber-900/50 px-3 py-1.5 flex items-center justify-between gap-2 shrink-0">
                    <span
                      className="text-xs font-black text-amber-300 truncate"
                      title={displayCardName}
                    >
                      {displayCardName}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-[#292524] border border-amber-700/60 text-amber-200 uppercase">
                        [{attributeLabel}]
                      </span>
                      <button
                        onClick={() => setIsInspectorCollapsed(true)}
                        className="text-stone-400 hover:text-stone-100 p-0.5 rounded hover:bg-stone-800/50 cursor-pointer transition-colors"
                        title={languagePt ? 'Recolher Painel' : 'Collapse Panel'}
                        aria-label="Recolher"
                      >
                        <MinusIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Conteúdo Vertical Unificado (Proporcional por %, 100% SVG) */}
                  <div className="flex-1 overflow-y-auto p-[clamp(6px,1.2vh,10px)] flex flex-col gap-[clamp(6px,1.2vh,10px)]">
                    {/* 1. Foto da Carta Ampliada (Card3DShowcase em %) */}
                    <div className="w-[74%] max-w-[260px] aspect-[2/2.88] mx-auto shrink-0 rounded-lg overflow-hidden border border-amber-700/70 bg-black/70 shadow-2xl relative">
                      <Card3DShowcase
                        card={inspectedCard.data}
                        languagePt={languagePt}
                        className="w-full h-full"
                      />
                      {isPlayerOwned && isFaceDown && (
                        <div className="pointer-events-none absolute bottom-1.5 left-2 right-2 bg-[#292524]/95 border border-amber-600/80 text-amber-200 text-[9px] font-mono font-black py-0.5 px-1 rounded inline-flex items-center justify-center gap-1">
                          <EyeOffIcon className="w-2.5 h-2.5" />
                          <span>{languagePt ? 'OCULTA' : 'SET'}</span>
                        </div>
                      )}
                    </div>

                    {/* 2. Estrelas SVG de Nível do Monstro */}
                    {!isSpellOrTrap ? (
                      <div className="flex items-center justify-center flex-wrap gap-1 py-1 px-2 rounded-lg bg-[#1c1917] border border-amber-900/60 shadow-inner shrink-0">
                        <span className="text-[clamp(9px,1.45vh,11px)] font-mono font-black text-amber-300 uppercase tracking-wider mr-0.5">
                          {languagePt ? 'NÍVEL' : 'LVL'} {inspectedCard.data.level}
                        </span>
                        <div className="flex items-center gap-0.5 text-amber-400 drop-shadow-[0_1px_3px_rgba(245,158,11,0.6)]">
                          {Array.from({ length: Math.min(12, inspectedCard.data.level || 0) }).map((_, i) => (
                            <StarIcon key={i} className="w-[clamp(9px,1.5vh,13px)] h-[clamp(9px,1.5vh,13px)]" />
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`py-1 px-2.5 rounded-lg border font-mono text-[clamp(9.5px,1.5vh,12px)] font-black text-center shrink-0 inline-flex items-center justify-center gap-1.5 ${
                          isSpell
                            ? 'bg-emerald-950/85 border-emerald-700/60 text-emerald-300'
                            : 'bg-red-950/85 border-red-800/60 text-red-200'
                        }`}
                      >
                        {isSpell ? (
                          <SparklesIcon className="w-3.5 h-3.5" />
                        ) : (
                          <BoltIcon className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isSpell
                            ? languagePt
                              ? 'CARTA MÁGICA'
                              : 'SPELL CARD'
                            : languagePt
                            ? 'CARTA ARMADILHA'
                            : 'TRAP CARD'}
                        </span>
                      </div>
                    )}

                    {/* 3. Informações de ATK e Defesa com ícones SVG */}
                    {!isSpellOrTrap && (
                      <div className="grid grid-cols-2 gap-1.5 shrink-0">
                        <div
                          className={`px-2 py-1 rounded-lg border font-mono text-xs font-black flex items-center justify-between transition-all ${
                            isBuffed
                              ? 'bg-emerald-950/90 border-emerald-600 text-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                              : 'bg-[#1c1917] border-amber-800/60 text-amber-200'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1 text-amber-400 font-bold text-[9px]">
                            <SwordsIcon className="w-3 h-3" />
                            <span>ATK</span>
                          </span>
                          <span className="text-[clamp(11px,1.8vh,14px)] font-black tracking-wide inline-flex items-center gap-0.5 tabular-nums">
                            <span>{effectiveAtk}</span>
                            {isBuffed && <ArrowUpIcon className="w-3 h-3 text-emerald-400" />}
                          </span>
                        </div>
                        <div
                          className={`px-2 py-1 rounded-lg border font-mono text-xs font-black flex items-center justify-between transition-all ${
                            isDefBuffed
                              ? 'bg-emerald-950/90 border-emerald-600 text-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                              : 'bg-[#1c1917] border-stone-700 text-stone-200'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1 text-stone-400 font-bold text-[9px]">
                            <ShieldIcon className="w-3 h-3" />
                            <span>DEF</span>
                          </span>
                          <span className="text-[clamp(11px,1.8vh,14px)] font-black tracking-wide inline-flex items-center gap-0.5 tabular-nums">
                            <span>{effectiveDef}</span>
                            {isDefBuffed && <ArrowUpIcon className="w-3 h-3 text-emerald-400" />}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* 4. Efeito ou Descrição */}
                    <div className="bg-[#0f0d0b]/95 p-[clamp(8px,1.4vh,12px)] rounded-lg border border-amber-950/80 text-left flex flex-col justify-between gap-2 shadow-inner">
                      <div>
                        <div className="text-[clamp(9.5px,1.5vh,12px)] font-bold text-amber-300 mb-1 font-mono">
                          {inspectedCard.data.race || formatCardType(inspectedCard.data.type)}
                        </div>
                        <p className="text-[clamp(9.5px,1.5vh,12px)] text-stone-200 leading-relaxed font-sans">
                          {displayCardDesc}
                        </p>
                      </div>

                      {/* Botão de Ativação do Efeito de Time Wizard no Campo */}
                      {isPlayerTimeWizardOnField && (
                        <div className="pt-1.5 border-t border-stone-800 shrink-0">
                          <button
                            onClick={() => handleActivateTimeWizard(playerZoneIdx)}
                            disabled={!canUseTimeWizard}
                            className={`w-full py-1.5 px-2.5 rounded-lg font-serif font-black text-[clamp(9.5px,1.5vh,12px)] tracking-wider uppercase transition-all shadow-lg flex items-center justify-center gap-1.5 ${
                              canUseTimeWizard
                                ? 'bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 border border-amber-300 cursor-pointer'
                                : 'bg-[#292524] text-stone-500 border border-stone-700 cursor-not-allowed opacity-60'
                            }`}
                          >
                            <ClockIcon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {inspectedCard.hasUsedEffectThisTurn
                                ? 'Roleta Já Utilizada'
                                : 'Girar Roleta do Tempo'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              );
            })()
          ) : (
            <>
              {/* Estado Inicial Sem Carta Selecionada */}
              <div className="bg-[#1c1917] border-b border-amber-900/50 px-3 py-1.5 flex items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-black text-amber-300 truncate">
                  {languagePt ? 'Inspetor de Cartas' : 'Card Inspector'}
                </span>
                <button
                  onClick={() => setIsInspectorCollapsed(true)}
                  className="text-stone-400 hover:text-stone-100 p-0.5 rounded hover:bg-stone-800/50 cursor-pointer transition-colors"
                  title={languagePt ? 'Recolher Painel' : 'Collapse Panel'}
                  aria-label="Recolher"
                >
                  <MinusIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-[clamp(6px,1.2vh,10px)] flex flex-col gap-[clamp(6px,1.2vh,10px)]">
                {/* 1. Verso Oficial da Carta Yu-Gi-Oh! em 3D (Proporcional por %) */}
                <div className="w-[74%] max-w-[260px] aspect-[2/2.88] mx-auto shrink-0 rounded-lg overflow-hidden border border-amber-800/50 bg-black/60 shadow-2xl relative">
                  <Card3DShowcase
                    isBack={true}
                    languagePt={languagePt}
                    className="w-full h-full"
                  />
                </div>
                <div className="py-1 px-2.5 rounded-lg bg-[#292524] border border-amber-800/50 text-amber-300 font-mono text-[clamp(9.5px,1.5vh,11.5px)] font-black text-center shrink-0 inline-flex items-center justify-center gap-1.5">
                  <MillenniumEyeIcon className="w-4 h-3 text-amber-400" />
                  <span>GRIMOIRE TÁTICO</span>
                </div>
                <div className="bg-[#0f0d0b]/95 p-[clamp(8px,1.4vh,12px)] rounded-lg border border-amber-950/80 text-left space-y-2 shadow-inner">
                  <p className="text-[clamp(9.5px,1.5vh,12px)] text-stone-300 leading-relaxed font-sans">
                    {languagePt
                      ? 'Toque ou passe o cursor em qualquer carta 3D na mão ou no campo para inspecionar seus atributos e efeitos.'
                      : 'Tap or hover any 3D card in your hand or on the field to inspect its stats and effects.'}
                  </p>
                  <div className="pt-1.5 border-t border-stone-800/80 text-[clamp(9px,1.4vh,11px)] text-stone-300 space-y-1 font-mono">
                    <div className="font-bold text-amber-400/90 mb-0.5 inline-flex items-center gap-1">
                      <LayersIcon className="w-3 h-3" />
                      <span>{languagePt ? 'Resumo do Campo' : 'Field Summary'}</span>
                    </div>
                    <div className="truncate">
                      {p1.nickname}: {languagePt ? 'Mão' : 'Hand'} {p1.hand.length} • Deck{' '}
                      {p1.deck.length} • {languagePt ? 'Cem.' : 'GY'} {p1.graveyard.length}
                    </div>
                    <div className="truncate">
                      {p2.nickname}: {languagePt ? 'Mão' : 'Hand'} {p2.hand.length} • Deck{' '}
                      {p2.deck.length} • {languagePt ? 'Cem.' : 'GY'} {p2.graveyard.length}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </aside>
      )}

      {/* 5. DIREITA-CENTRO: PAINEL DE CONTROLE DE TURNO E FASE (PROPORCIONAL POR % PARA MOBILE HORIZONTAL) */}
      <div className="fixed right-[1.2%] top-[40%] -translate-y-1/2 z-30 w-[14.5%] min-w-[112px] max-w-[192px] bg-[#141210]/95 border-2 border-amber-800/80 rounded-xl p-[clamp(5px,1.2vh,12px)] shadow-[0_8px_30px_rgba(0,0,0,0.92)] flex flex-col gap-[clamp(4px,1vh,10px)] backdrop-blur-md">
        {/* Top Row: Turn & Active Player Badge */}
        <div className="flex items-center justify-between gap-1 border-b border-stone-800 pb-1">
          <span className="text-[clamp(8.5px,1.45vh,11px)] font-mono font-bold text-amber-400 tracking-wider whitespace-nowrap">
            {languagePt ? 'T.' : 'T.'} {match.currentTurn}
          </span>
          <span
            className={`px-1 py-0.5 rounded text-[clamp(7px,1.15vh,9px)] font-mono font-bold uppercase truncate ${
              isBotReacting
                ? 'bg-red-900/95 text-amber-200 border border-red-500/80 animate-pulse'
                : isPlayerTurn
                ? 'bg-amber-950/90 text-amber-200 border border-amber-700/60'
                : 'bg-red-950/90 text-red-200 border border-red-800/60'
            }`}
          >
            {isBotReacting
              ? languagePt
                ? 'REAGINDO'
                : 'REACTING'
              : isPlayerTurn
              ? languagePt
                ? 'SEU TURNO'
                : 'YOUR TURN'
              : languagePt
              ? 'BOT...'
              : 'BOT...'}
          </span>
        </div>

        {/* Middle Box: Current Phase Display */}
        <div className="py-[clamp(4px,1vh,8px)] px-1.5 rounded-lg bg-[#1c1917] border border-amber-900/50 text-center">
          <span className="text-[clamp(7px,1.15vh,9px)] font-mono uppercase tracking-widest text-stone-400 block leading-tight">
            {languagePt ? 'FASE ATUAL' : 'PHASE'}
          </span>
          <span className="text-[clamp(9.5px,1.8vh,14px)] font-serif font-black uppercase tracking-wider text-amber-200 whitespace-nowrap block leading-tight mt-0.5 truncate">
            {formatPhaseName(match.phase)}
          </span>
        </div>

        {/* Bottom Stack: Action Buttons with SVG icons */}
        <div className="flex flex-col gap-[clamp(4px,0.9vh,8px)]">
          <button
            onClick={handleNextPhase}
            disabled={!isPlayerTurn || match.isGameOver || match.phase === 'BATTLE'}
            className="w-full py-[clamp(5px,1.1vh,8px)] px-2 rounded-lg bg-[#292524] hover:bg-[#38322e] disabled:opacity-35 text-stone-100 font-serif font-bold text-[clamp(9px,1.5vh,12px)] uppercase tracking-wider border border-amber-800/70 transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1"
          >
            <SwordsIcon className="w-[clamp(11px,1.7vh,14px)] h-[clamp(11px,1.7vh,14px)] text-amber-400 shrink-0" />
            <span className="truncate">{languagePt ? 'Batalha' : 'Battle'}</span>
          </button>

          <button
            onClick={handleEndTurn}
            disabled={!isPlayerTurn || match.isGameOver}
            className="w-full py-[clamp(5px,1.1vh,8px)] px-1.5 rounded-lg bg-gradient-to-b from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 disabled:opacity-35 text-stone-950 font-serif font-black text-[clamp(8px,1.35vh,11.5px)] uppercase tracking-tight sm:tracking-wide border border-amber-400/80 transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-0.5 whitespace-nowrap"
          >
            <span>{languagePt ? 'Passar Turno' : 'End Turn'}</span>
            <ChevronRightIcon className="w-[clamp(10px,1.6vh,14px)] h-[clamp(10px,1.6vh,14px)] shrink-0" />
          </button>
        </div>
      </div>

      {/* PÍLULA TÁTICA FLUTUANTE CENTRAL (CONFIRMAÇÃO DE MIRA OU ATAQUE DIRETO — 100% SVG) */}
      {(tacticalTargetSelection ||
        (match.phase === 'BATTLE' &&
          selectedAttackingMonster !== null &&
          p2.monsterZones.every((m) => m === null))) && (
        <div className="fixed bottom-[15%] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 max-w-[68%] animate-fadeIn">
          {tacticalTargetSelection &&
            (() => {
              const actionMeta = getTacticalActionMeta(
                tacticalTargetSelection.action,
                languagePt
              );
              return (
                <div className="flex items-center gap-1.5 bg-[#141210]/95 border border-amber-800/80 rounded-full px-2.5 py-1 shadow-[0_8px_30px_rgba(0,0,0,0.92)] backdrop-blur-md">
                  <button
                    disabled={tacticalTargetSelection.selectedUids.length === 0}
                    onClick={() => {
                      if (tacticalTargetSelection.selectedUids.length === 0) {
                        showNotification(
                          languagePt
                            ? 'Clique em um alvo no campo 3D para selecionar!'
                            : 'Click a target on the 3D field to select!'
                        );
                        return;
                      }

                      if (
                        tacticalTargetSelection.isTrap &&
                        (tacticalTargetSelection.action === 'BOOST_ATK_TRAP' ||
                          tacticalTargetSelection.action === 'BOOST_DEF_TRAP')
                      ) {
                        const targetUid = tacticalTargetSelection.selectedUids[0];
                        const trapZone = tacticalTargetSelection.zoneIndex;
                        const trapAction = tacticalTargetSelection.action;
                        setTacticalTargetSelection(null);
                        handleActivateBoostTrap(trapZone, trapAction, targetUid);
                        return;
                      }

                      if (
                        tacticalTargetSelection.isSpell &&
                        tacticalTargetSelection.cardUid
                      ) {
                        const spellCard =
                          p1.hand.find((c) => c.uid === tacticalTargetSelection.cardUid) ||
                          p1.spellTrapZones.find((c) => c?.uid === tacticalTargetSelection.cardUid) ||
                          null;
                        const selectedTargetNames: string[] = [];
                        p2.monsterZones.forEach((m) => {
                          if (m && tacticalTargetSelection.selectedUids.includes(m.uid)) {
                            selectedTargetNames.push(
                              languagePt && m.data.namePt ? m.data.namePt : m.data.name
                            );
                          }
                        });
                        p2.spellTrapZones.forEach((st) => {
                          if (st && tacticalTargetSelection.selectedUids.includes(st.uid)) {
                            selectedTargetNames.push(
                              languagePt && st.data.namePt ? st.data.namePt : st.data.name
                            );
                          }
                        });

                        const targetHints: DestructionZoneHint[] = [];
                        if (
                          tacticalTargetSelection.action === 'DESTROY_MONSTER' ||
                          tacticalTargetSelection.action === 'DESTROY_LOWEST_ATK_MONSTER' ||
                          tacticalTargetSelection.action === 'DESTROY_SPELL_TRAP'
                        ) {
                          p2.monsterZones.forEach((m, idx) => {
                            if (m && tacticalTargetSelection.selectedUids.includes(m.uid)) {
                              targetHints.push({ uid: m.uid, isPlayer: false, zoneType: 'MONSTER', zoneIndex: idx });
                            }
                          });
                          p2.spellTrapZones.forEach((st, idx) => {
                            if (st && tacticalTargetSelection.selectedUids.includes(st.uid)) {
                              targetHints.push({ uid: st.uid, isPlayer: false, zoneType: 'SPELL_TRAP', zoneIndex: idx });
                            }
                          });
                        }

                        const targetAction = tacticalTargetSelection.action;
                        const targetUids = [...tacticalTargetSelection.selectedUids];
                        const success = session.activateSpell(
                          tacticalTargetSelection.cardUid,
                          tacticalTargetSelection.zoneIndex,
                          targetUids
                        );
                        setTacticalTargetSelection(null);

                        if (success) {
                          if (
                            targetAction === 'DESTROY_MONSTER' ||
                            targetAction === 'DESTROY_LOWEST_ATK_MONSTER' ||
                            targetAction === 'DESTROY_SPELL_TRAP'
                          ) {
                            triggerCardDestruction(targetUids, targetHints);
                            soundFX.playDestruction();
                            triggerCameraShake(340);
                          } else if (targetAction === 'RETURN_TO_HAND') {
                            soundFX.playReturnToHand();
                          } else {
                            soundFX.playPlaceCard();
                          }

                          if (spellCard) {
                            emitSpellTrapNotification(
                              buildSpellTrapNotification({
                                actor: 'PLAYER',
                                actorName: p1.nickname,
                                card: spellCard.data,
                                kind: 'ACTIVATE_SPELL',
                                action: targetAction,
                                languagePt,
                                destroyedNames:
                                  targetAction === 'RETURN_TO_HAND' ? [] : selectedTargetNames,
                                returnedNames:
                                  targetAction === 'RETURN_TO_HAND' ? selectedTargetNames : [],
                              })
                            );
                          }
                          forceUpdate();
                        } else {
                          showNotification(
                            languagePt
                              ? '[FALHA] Não foi possível ativar a Carta Mágica.'
                              : '[FAILED] Failed to activate Spell card.'
                          );
                        }
                        return;
                      }

                      executeFlipPositionChange(
                        tacticalTargetSelection.zoneIndex,
                        tacticalTargetSelection.selectedUids
                      );
                    }}
                    className={`px-3 py-1 text-[clamp(9.5px,1.6vh,12px)] font-black uppercase tracking-wider rounded-full shadow-lg transition-all flex items-center gap-1.5 border ${
                      tacticalTargetSelection.selectedUids.length > 0
                        ? 'bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 border-amber-300 cursor-pointer'
                        : 'bg-[#1c1917] text-amber-200/60 border-amber-900/40 cursor-not-allowed opacity-75'
                    }`}
                  >
                    {renderTacticalActionIcon(tacticalTargetSelection.action, 'w-3.5 h-3.5 shrink-0')}
                    <span className="truncate">
                      {tacticalTargetSelection.selectedUids.length > 0
                        ? languagePt
                          ? `Confirmar ${actionMeta.confirmVerb} (${tacticalTargetSelection.selectedUids.length})`
                          : `Confirm ${actionMeta.confirmVerb} (${tacticalTargetSelection.selectedUids.length})`
                        : languagePt
                        ? 'Escolha o Alvo no Campo'
                        : 'Select Target on Field'}
                    </span>
                  </button>

                  <button
                    onClick={() => setTacticalTargetSelection(null)}
                    className="px-2 py-1 text-[clamp(9px,1.4vh,11px)] font-bold text-stone-300 hover:text-white bg-[#292524] rounded-full border border-stone-700 uppercase transition-colors cursor-pointer inline-flex items-center gap-1"
                  >
                    <CloseIcon className="w-3 h-3" />
                    <span>{languagePt ? 'Cancelar' : 'Cancel'}</span>
                  </button>
                </div>
              );
            })()}

          {match.phase === 'BATTLE' &&
            selectedAttackingMonster !== null &&
            p2.monsterZones.every((m) => m === null) && (
              <button
                onClick={() => handleOpponentZoneClick(null)}
                className="px-[clamp(12px,2vw,20px)] py-[clamp(4px,0.9vh,7px)] bg-gradient-to-b from-red-700 to-red-800 hover:from-red-600 hover:to-red-700 text-stone-100 font-black text-[clamp(9.5px,1.6vh,12px)] uppercase tracking-widest rounded-full shadow-2xl border-2 border-amber-400 animate-bounce flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <SwordsIcon className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>
                  {languagePt
                    ? 'ATACAR DIRETAMENTE OS LPs!'
                    : 'DIRECT ATTACK LIFE POINTS!'}
                </span>
              </button>
            )}
        </div>
      )}

      {/* 6. RODAPÉ DIREITO: CONTROLES TÁTICOS (PROPORCIONAL POR %, 100% ÍCONES SVG) */}
      <div className="fixed bottom-[2%] right-[1.2%] z-30 flex items-center gap-[clamp(4px,0.7vw,8px)]">
        <button
          onClick={() => setIsSettingsModalOpen(true)}
          className="w-[clamp(30px,6vh,40px)] h-[clamp(30px,6vh,40px)] rounded-full bg-[#141210]/95 border border-amber-800/75 hover:border-amber-500 text-amber-300 hover:text-amber-200 shadow-lg flex items-center justify-center cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95 backdrop-blur-md group"
          title={languagePt ? 'Configurações de Áudio e Idioma' : 'Audio and Language Settings'}
          aria-label={languagePt ? 'Abrir Configurações' : 'Open Settings'}
        >
          <SettingsIcon className="w-[clamp(13px,2.2vh,16px)] h-[clamp(13px,2.2vh,16px)] transition-transform group-hover:rotate-45" />
        </button>

        <button
          onClick={() => setShowSurrenderModal(true)}
          className="h-[clamp(30px,6vh,40px)] px-[clamp(8px,1.1vw,14px)] rounded-full bg-[#141210]/95 border border-amber-800/75 hover:border-red-600/80 text-amber-200/90 hover:text-red-300 font-mono text-[clamp(8px,1.35vh,10px)] font-black tracking-wider shadow-lg flex items-center gap-1 cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95 backdrop-blur-md group"
          title={languagePt ? 'Sair ou Render-se do Duelo' : 'Surrender or Exit Duel'}
        >
          <SurrenderIcon className="w-[clamp(12px,2vh,14px)] h-[clamp(12px,2vh,14px)] text-amber-400 group-hover:text-red-400 transition-colors shrink-0" />
          <span className="hidden sm:inline">{languagePt ? 'RENDER-SE' : 'SURRENDER'}</span>
        </button>

        <button
          onClick={() => setIsFieldInfoOpen((prev) => !prev)}
          className={`w-[clamp(30px,6vh,40px)] h-[clamp(30px,6vh,40px)] rounded-full bg-[#141210]/95 border font-mono text-[10px] font-black shadow-lg flex items-center justify-center cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95 backdrop-blur-md ${
            isFieldInfoOpen
              ? 'border-amber-400 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.4)]'
              : 'border-amber-800/75 hover:border-amber-500 text-amber-300/80 hover:text-amber-200'
          }`}
          title={languagePt ? 'Resumo de Cartas no Campo' : 'Field Cards Summary'}
          aria-label={languagePt ? 'Informações do Campo' : 'Field Info'}
        >
          <InfoIcon className="w-[clamp(13px,2.2vh,16px)] h-[clamp(13px,2.2vh,16px)]" />
        </button>

        <button
          onClick={() => setIsLogOpen((prev) => !prev)}
          className={`w-[clamp(30px,6vh,40px)] h-[clamp(30px,6vh,40px)] rounded-full bg-[#141210]/95 border font-mono text-[10px] font-black shadow-lg flex items-center justify-center cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95 backdrop-blur-md ${
            isLogOpen
              ? 'border-amber-400 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.4)]'
              : 'border-amber-800/75 hover:border-amber-500 text-amber-300/80 hover:text-amber-200'
          }`}
          title={languagePt ? 'Histórico de Ações do Duelo' : 'Duel Action Log'}
          aria-label={languagePt ? 'Histórico de Duelo' : 'Duel Log'}
        >
          <LogIcon className="w-[clamp(13px,2.2vh,16px)] h-[clamp(13px,2.2vh,16px)]" />
        </button>
      </div>

      {/* DRAWER FLUTUANTE DE RESUMO DO CAMPO (PROPORCIONAL POR %) */}
      {isFieldInfoOpen && (
        <div className="fixed bottom-[13%] right-[1.2%] z-40 w-[min(36%,290px)] min-w-[215px] bg-[#141210]/95 border border-amber-800/75 rounded-xl p-2.5 shadow-2xl backdrop-blur-md text-[clamp(9.5px,1.5vh,12px)] font-mono text-stone-200 animate-fadeIn">
          <div className="flex items-center justify-between border-b border-stone-800 pb-1.5 mb-2">
            <span className="font-black text-amber-400 inline-flex items-center gap-1.5">
              <LayersIcon className="w-3.5 h-3.5" />
              <span>{languagePt ? 'STATUS DO CAMPO' : 'FIELD STATUS'}</span>
            </span>
            <button
              onClick={() => setIsFieldInfoOpen(false)}
              className="text-stone-400 hover:text-stone-100 p-0.5 rounded hover:bg-stone-800/50 cursor-pointer transition-colors"
              aria-label="Fechar"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-1.5 text-[clamp(9px,1.4vh,11px)]">
            <div className="flex justify-between gap-2">
              <span className="text-amber-300 font-bold truncate">{p1.nickname}:</span>
              <span className="shrink-0">
                {languagePt ? 'Mão' : 'Hand'} {p1.hand.length} | Deck {p1.deck.length} |{' '}
                {languagePt ? 'Cem.' : 'GY'} {p1.graveyard.length}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-red-300 font-bold truncate">{p2.nickname}:</span>
              <span className="shrink-0">
                {languagePt ? 'Mão' : 'Hand'} {p2.hand.length} | Deck {p2.deck.length} |{' '}
                {languagePt ? 'Cem.' : 'GY'} {p2.graveyard.length}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* DRAWER FLUTUANTE DO HISTÓRICO DO DUELO (100% ÍCONES SVG, SEM EMOJIS) */}
      {isLogOpen && (
        <div className="fixed bottom-[13%] right-[1.2%] z-40 w-[min(40%,330px)] min-w-[225px] max-h-[46dvh] bg-[#141210]/95 border border-amber-800/75 rounded-xl p-2.5 overflow-y-auto shadow-2xl backdrop-blur-md text-[clamp(8.5px,1.4vh,10.5px)] font-mono text-stone-300 animate-fadeIn">
          <div className="flex items-center justify-between border-b border-stone-800 pb-1.5 mb-2 sticky top-0 bg-[#141210]/95">
            <span className="font-black text-amber-400 inline-flex items-center gap-1.5">
              <LogIcon className="w-3.5 h-3.5" />
              <span>{languagePt ? 'HISTÓRICO DO DUELO' : 'DUEL LOG'}</span>
            </span>
            <button
              onClick={() => setIsLogOpen(false)}
              className="text-stone-400 hover:text-stone-100 p-0.5 rounded hover:bg-stone-800/50 cursor-pointer transition-colors"
              aria-label="Fechar"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-1">
            {match.log.slice(-12).map((line, idx) => {
              const parsed = formatLogEntry(line);
              return (
                <div key={idx} className="leading-snug border-b border-stone-800/70 py-1 flex items-start gap-1.5">
                  <span className="mt-0.5 shrink-0">
                    {parsed.kind === 'battle' ? (
                      <SwordsIcon className="w-3 h-3 text-red-400" />
                    ) : parsed.kind === 'destroy' ? (
                      <FlameIcon className="w-3 h-3 text-amber-500" />
                    ) : parsed.kind === 'trap' ? (
                      <BoltIcon className="w-3 h-3 text-amber-300" />
                    ) : parsed.kind === 'flip' ? (
                      <RotateCwIcon className="w-3 h-3 text-amber-400" />
                    ) : parsed.kind === 'spell' ? (
                      <SparklesIcon className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <InfoIcon className="w-3 h-3 text-stone-500" />
                    )}
                  </span>
                  <span className="break-words">{parsed.text}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL DE ESCOLHA DE POSIÇÃO DE INVOCAÇÃO (RIGHT-DOCKED PROPORCIONAL POR %, 100% SVG) */}
      {summonChoiceModal && (
        <div className="fixed right-[1.2%] top-[15%] z-50 w-[27%] min-w-[205px] max-w-[336px] max-h-[70dvh] flex flex-col animate-slideInRight bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(10px,2vh,16px)] shadow-[0_8px_35px_rgba(0,0,0,0.92)] backdrop-blur-md overflow-y-auto text-center">
          <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-stone-800">
            <span className="inline-flex items-center gap-1 text-[clamp(8px,1.3vh,10px)] font-mono font-black text-amber-300 bg-amber-950/90 px-2 py-0.5 rounded border border-amber-700/60 uppercase tracking-wider">
              <SwordsIcon className="w-3 h-3" />
              <span>{languagePt ? 'INVOCAÇÃO' : 'SUMMON'}</span>
            </span>
            <button
              onClick={() => setSummonChoiceModal(null)}
              className="text-stone-400 hover:text-stone-100 p-1 rounded hover:bg-white/10 cursor-pointer transition-colors"
              aria-label={languagePt ? 'Fechar' : 'Close'}
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <h3 className="text-[clamp(11px,1.9vh,15px)] font-serif font-black text-amber-300 mb-0.5">
            {languagePt ? 'POSIÇÃO DE BATALHA' : 'BATTLE POSITION'}
          </h3>
          <p className="text-[clamp(9px,1.45vh,11px)] text-stone-300 mb-2">
            {languagePt ? 'Escolha a postura do monstro no campo:' : 'Choose how to place this monster:'}
          </p>

          <div className="flex justify-center mb-2 shrink-0">
            <div className="w-[30%] max-w-[80px] aspect-[2/2.8] rounded-lg p-0.5 bg-gradient-to-br from-[#7a4e23] to-[#1a0f05] border border-amber-600/80 shadow-md overflow-hidden">
              <img
                src={safeCardThumb(summonChoiceModal.card.data.imageUrl)}
                alt={summonChoiceModal.card.data.name}
                onError={(e) => {
                  e.currentTarget.src = getCardBackDataUrl();
                }}
                className="w-full h-full object-contain rounded"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              onClick={() =>
                executeSummon(
                  summonChoiceModal.zoneIndex,
                  summonChoiceModal.tributeIndices,
                  'ATTACK',
                  false
                )
              }
              className="w-full py-[clamp(6px,1.2vh,9px)] px-2.5 bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-[clamp(9.5px,1.55vh,12px)] uppercase tracking-wider rounded-xl shadow-lg transition-transform hover:scale-[1.02] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <SwordsIcon className="w-3.5 h-3.5 text-stone-950 shrink-0" />
              <span className="truncate">{languagePt ? 'Invocar em Ataque' : 'Summon in Attack'}</span>
            </button>

            <button
              onClick={() =>
                executeSummon(
                  summonChoiceModal.zoneIndex,
                  summonChoiceModal.tributeIndices,
                  'DEFENSE',
                  true
                )
              }
              className="w-full py-[clamp(6px,1.2vh,9px)] px-2.5 bg-[#292524] hover:bg-[#38322e] text-stone-100 border border-amber-800/70 font-black text-[clamp(9.5px,1.55vh,12px)] uppercase tracking-wider rounded-xl shadow-lg transition-transform hover:scale-[1.02] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShieldIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{languagePt ? 'Baixar em Defesa' : 'Set Face-Down'}</span>
            </button>

            <button
              onClick={() => setSummonChoiceModal(null)}
              className="w-full py-1 text-stone-400 hover:text-stone-200 text-[clamp(9px,1.4vh,11px)] font-bold uppercase transition-colors cursor-pointer"
            >
              {languagePt ? 'Cancelar' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {/* MODAL DE ESCOLHA DE CARTA MÁGICA (RIGHT-DOCKED PROPORCIONAL POR %, 100% SVG) */}
      {spellChoiceModal && (
        <div className="fixed right-[1.2%] top-[15%] z-50 w-[27%] min-w-[205px] max-w-[336px] max-h-[70dvh] flex flex-col animate-slideInRight bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(10px,2vh,16px)] shadow-[0_8px_35px_rgba(0,0,0,0.92)] backdrop-blur-md overflow-y-auto text-center">
          <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-stone-800">
            <span className="inline-flex items-center gap-1 text-[clamp(8px,1.3vh,10px)] font-mono font-black text-emerald-300 bg-emerald-950/90 px-2 py-0.5 rounded border border-emerald-700/60 uppercase tracking-wider">
              <SparklesIcon className="w-3 h-3" />
              <span>{languagePt ? 'MAGIA' : 'SPELL'}</span>
            </span>
            <button
              onClick={() => setSpellChoiceModal(null)}
              className="text-stone-400 hover:text-stone-100 p-1 rounded hover:bg-white/10 cursor-pointer transition-colors"
              aria-label={languagePt ? 'Fechar' : 'Close'}
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="w-[30%] max-w-[80px] aspect-[2/2.8] mx-auto mb-1.5 rounded-lg overflow-hidden border border-emerald-700/80 shadow-lg shrink-0">
            <img
              src={safeCardThumb(spellChoiceModal.card.data.imageUrl)}
              alt={spellChoiceModal.card.data.name}
              onError={(e) => {
                e.currentTarget.src = getCardBackDataUrl();
              }}
              className="w-full h-full object-contain"
            />
          </div>

          <h3 className="text-[clamp(11px,1.8vh,14px)] font-serif font-black text-amber-300 mb-0.5 truncate">
            {languagePt && spellChoiceModal.card.data.namePt
              ? spellChoiceModal.card.data.namePt
              : spellChoiceModal.card.data.name}
          </h3>
          <p className="text-[clamp(9px,1.45vh,11px)] text-stone-300 mb-2.5">
            {spellChoiceModal.isFromField
              ? languagePt
                ? 'Deseja ativar esta Carta Mágica virada para baixo?'
                : 'Do you want to activate this face-down Spell card?'
              : languagePt
              ? 'Como deseja utilizar esta Carta Mágica?'
              : 'How would you like to play this Spell card?'}
          </p>

          <div className="flex flex-col gap-1.5">
            <button
              onClick={() =>
                handleActivateSpell(
                  spellChoiceModal.card,
                  spellChoiceModal.zoneIndex
                )
              }
              className="w-full py-[clamp(6px,1.2vh,9px)] px-2.5 bg-gradient-to-b from-emerald-700 to-emerald-800 hover:from-emerald-600 hover:to-emerald-700 text-stone-100 font-black text-[clamp(9.5px,1.55vh,12px)] uppercase tracking-wider rounded-xl shadow-lg transition-transform hover:scale-[1.02] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BoltIcon className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span className="truncate">
                {spellChoiceModal.isFromField
                  ? languagePt
                    ? 'Ativar Magia'
                    : 'Activate Spell'
                  : languagePt
                  ? 'Ativar Agora'
                  : 'Activate Now'}
              </span>
            </button>

            {!spellChoiceModal.isFromField && (
              <button
                onClick={() =>
                  handleSetSpellTrap(
                    spellChoiceModal.card,
                    spellChoiceModal.zoneIndex
                  )
                }
                className="w-full py-[clamp(6px,1.2vh,9px)] px-2.5 bg-[#292524] hover:bg-[#38322e] text-stone-200 border border-amber-800/70 font-black text-[clamp(9.5px,1.55vh,12px)] uppercase tracking-wider rounded-xl shadow-lg transition-transform hover:scale-[1.02] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <EyeOffIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">{languagePt ? 'Baixar Oculta' : 'Set Face-Down'}</span>
              </button>
            )}

            <button
              onClick={() => setSpellChoiceModal(null)}
              className="w-full py-1 text-stone-400 hover:text-stone-200 text-[clamp(9px,1.4vh,11px)] font-bold uppercase transition-colors cursor-pointer"
            >
              {languagePt ? 'Cancelar' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE SAIR / RENDER-SE */}
      {showSurrenderModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-[3%] z-50 animate-fadeIn">
          <div className="bg-[#141210] border-2 border-red-800 rounded-2xl p-[clamp(16px,3vh,24px)] text-center w-[min(86%,380px)] shadow-2xl">
            <div className="w-11 h-11 mx-auto mb-2 rounded-xl bg-red-950/80 border border-red-700/70 flex items-center justify-center text-red-400">
              <SurrenderIcon className="w-6 h-6" />
            </div>
            <h3 className="text-[clamp(1rem,2.6vh,1.25rem)] font-serif font-black text-red-400 mb-1.5">
              {languagePt ? 'DESEJA SAIR DO DUELO?' : 'SURRENDER DUEL?'}
            </h3>
            <p className="text-xs text-stone-300 mb-4">
              {languagePt
                ? 'Ao sair agora, você concederá a vitória a Seto Kaiba por rendição.'
                : 'Leaving now will concede victory to Seto Kaiba by surrender.'}
            </p>

            <div className="flex gap-2.5 justify-center">
              <button
                onClick={handleConfirmSurrender}
                className="flex-1 py-2 bg-red-800 hover:bg-red-700 text-stone-100 font-bold rounded-lg text-xs uppercase shadow cursor-pointer"
              >
                {languagePt ? 'Sim, Desistir' : 'Yes, Surrender'}
              </button>
              <button
                onClick={() => setShowSurrenderModal(false)}
                className="flex-1 py-2 bg-[#292524] hover:bg-[#38322e] text-stone-200 border border-stone-700 font-bold rounded-lg text-xs uppercase shadow cursor-pointer"
              >
                {languagePt ? 'Continuar' : 'Continue'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE FIM DE PARTIDA (100% SVG, RESPONSIVO MOBILE HORIZONTAL) */}
      {match.isGameOver && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center p-[3%] z-50 animate-fadeIn">
          <div
            className={`border-2 rounded-2xl p-[clamp(16px,3.6vh,32px)] text-center w-[min(88%,440px)] max-h-[92dvh] overflow-y-auto shadow-2xl ${
              match.winnerPlayerId === p1.id
                ? 'bg-[#141210] border-amber-500'
                : 'bg-[#161212] border-red-800'
            }`}
          >
            <div
              className={`w-[clamp(52px,11vh,76px)] h-[clamp(52px,11vh,76px)] mx-auto mb-3 rounded-2xl border-2 flex items-center justify-center ${
                match.winnerPlayerId === p1.id
                  ? 'bg-amber-950/70 border-amber-400 text-amber-300 animate-bounce'
                  : 'bg-red-950/70 border-red-700 text-red-400 animate-pulse'
              }`}
            >
              {match.winnerPlayerId === p1.id ? (
                <TrophyIcon className="w-[clamp(28px,6vh,42px)] h-[clamp(28px,6vh,42px)]" />
              ) : (
                <SkullIcon className="w-[clamp(28px,6vh,42px)] h-[clamp(28px,6vh,42px)]" />
              )}
            </div>
            <h1
              className={`text-[clamp(1.35rem,4.5vh,2rem)] font-black mb-1.5 font-serif tracking-widest ${
                match.winnerPlayerId === p1.id
                  ? 'text-amber-300'
                  : 'text-red-500'
              }`}
            >
              {match.winnerPlayerId === p1.id
                ? languagePt ? 'VITÓRIA!' : 'VICTORY!'
                : languagePt ? 'DERROTA!' : 'DEFEAT!'}
            </h1>
            <p className="text-stone-200 font-semibold mb-5 text-[clamp(11px,1.9vh,14px)]">{match.winReason}</p>
            <div className="flex flex-row gap-2.5 justify-center items-center">
              <button
                onClick={handleResetMatch}
                className={`flex-1 px-4 py-2.5 font-black uppercase tracking-wider rounded-xl shadow-lg transition-transform hover:scale-105 text-xs cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  match.winnerPlayerId === p1.id
                    ? 'bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950'
                    : 'bg-gradient-to-b from-red-700 to-red-800 hover:from-red-600 hover:to-red-700 text-white'
                }`}
              >
                <RotateCwIcon className="w-3.5 h-3.5" />
                <span>{languagePt ? 'Novo Duelo' : 'New Duel'}</span>
              </button>
              {onExitToMenu && (
                <button
                  onClick={onExitToMenu}
                  className="flex-1 px-4 py-2.5 bg-[#292524] hover:bg-[#38322e] text-stone-200 border border-amber-800/60 font-bold uppercase tracking-wider rounded-xl shadow transition-transform hover:scale-105 text-xs cursor-pointer"
                >
                  {languagePt ? 'Menu Principal' : 'Main Menu'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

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
