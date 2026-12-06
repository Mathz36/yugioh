import type React from 'react';
import type { CardData, CardInstance } from '@duel/duel-types';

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
