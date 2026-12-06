import type React from 'react';
import type { CardData, CardInstance } from '@duel/duel-types';

export interface PlaymatProps {
  playerUserId?: string;
  playerNickname?: string;
  isGuest?: boolean;
  playerSummonerIconId?: string | null;
  playerAvatarUrl?: string | null;
  playerDeck?: CardData[];
  playerDeckName?: string;
  opponentName?: string;
  opponentDeck?: CardData[];
  freeDuelOpponentId?: string;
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

export interface TimeWizardRouletteState {
  isSpinning: boolean;
  outcome?: 'HEADS' | 'TAILS';
}

export interface CelebratoryBannerState {
  title: string;
  icon?: string;
}

export interface FlipEffectBannerState {
  cardName: string;
  action: string;
}

export interface SummonChoiceModalState {
  zoneIndex: number;
  tributeIndices: number[];
  card: CardInstance;
}

export interface SpellChoiceModalState {
  zoneIndex: number;
  card: CardInstance;
  isFromField?: boolean;
}

export interface FloatingDamageState {
  amount: number;
  isPlayer: boolean;
  zoneIndex: number | null;
}

export interface FloatingHealState {
  amount: number;
  isPlayer?: boolean;
}

export interface TargetHitZoneState {
  isPlayer: boolean;
  zoneIndex: number | null;
}

export interface FormattedLogEntry {
  kind: 'battle' | 'spell' | 'trap' | 'flip' | 'destroy' | 'info';
  text: string;
}

export interface TacticalActionMeta {
  icon: string;
  badgeSelected: string;
  confirmVerb: string;
  promptMessage: (maxTargets: number) => string;
}

export interface TacticalTargetSelectionState {
  zoneIndex: number;
  cardName: string;
  action: string;
  maxTargets: number;
  selectedUids: string[];
  allowedTargetUids?: string[];
  cardUid?: string;
  isSpell?: boolean;
  isTrap?: boolean;
}

export interface LungingZoneState {
  isPlayer: boolean;
  zoneIndex: number;
  targetIndex?: number | null;
  deltaX: number;
  deltaY: number;
}

export interface SlamZoneState {
  isPlayer: boolean;
  zoneIndex: number;
}

export interface FlippedZoneState {
  isPlayer: boolean;
  zoneIndex: number;
  wasFaceDown?: boolean;
}

export type TransientFieldVfxKind = 'RAIGEKI' | 'DARK_HOLE' | 'MIRROR_FORCE';
