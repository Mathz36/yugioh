import type React from 'react';
import type { DuelMatchSession } from '@duel/duel-match-session';
import type { BotSpellTrapActionResult } from '@duel/duel-bot';
import type { CardInstance, PlayerDuelState } from '@duel/duel-types';
import type { DestructionZoneHint } from '../arena3d/arena3d.types';
import type { SpellTrapNotificationPayload } from './effectNotifications';
import type {
  CelebratoryBannerState,
  FlipEffectBannerState,
  FloatingDamageState,
  FloatingHealState,
  FlippedZoneState,
  LungingZoneState,
  PriorityPrompt,
  SlamZoneState,
  SpellChoiceModalState,
  SummonChoiceModalState,
  TacticalTargetSelectionState,
  TargetHitZoneState,
  TimeWizardRouletteState,
  TransientFieldVfxKind,
} from './playmat.types';

export type SetState<T> = React.Dispatch<React.SetStateAction<T>>;

/**
 * Shared render-scoped controller context injected into modular Playmat action handlers.
 * Keeps React state ownership strictly inside `Playmat` while decoupling duel orchestration slices.
 */
export interface PlaymatControllerContext {
  session: DuelMatchSession;
  p1: PlayerDuelState;
  p2: PlayerDuelState;
  match: DuelMatchSession['matchState'];
  languagePt: boolean;
  isPlayerTurn: boolean;
  botActionDelayMs: number;
  evaluateNextBotSpellTrap: (session: DuelMatchSession) => BotSpellTrapActionResult | null;

  // Current render state snapshots
  isBotReacting: boolean;
  selectedHandCardUid: string | null;
  selectedTributeZones: number[];
  selectedAttackerZone: number | null;
  summonChoiceModal: SummonChoiceModalState | null;
  spellChoiceModal: SpellChoiceModalState | null;
  tacticalTargetSelection: TacticalTargetSelectionState | null;

  // State setters
  setSelectedHandCardUid: SetState<string | null>;
  setPendingSummonZone: SetState<number | null>;
  setSelectedTributeZones: SetState<number[]>;
  setSummonChoiceModal: SetState<SummonChoiceModalState | null>;
  setSpellChoiceModal: SetState<SpellChoiceModalState | null>;
  setSelectedAttackerZone: SetState<number | null>;
  setInspectedCard: SetState<CardInstance | null>;
  setSlamZone: SetState<SlamZoneState | null>;
  setLungingZone: SetState<LungingZoneState | null>;
  setTargetHitZone: SetState<TargetHitZoneState | null>;
  setFloatingDamage: SetState<FloatingDamageState | null>;
  setFloatingHeal: SetState<FloatingHealState | null>;
  setIsBotReacting: SetState<boolean>;
  setRecentDrawnUids: SetState<string[]>;
  setFlippedZones: SetState<FlippedZoneState[]>;
  setTacticalTargetSelection: SetState<TacticalTargetSelectionState | null>;
  setPriorityPrompt: SetState<PriorityPrompt | null>;
  setTimeWizardRoulette: SetState<TimeWizardRouletteState | null>;
  setRaigekiActive: SetState<boolean>;
  setCelebratoryBanner: SetState<CelebratoryBannerState | null>;

  // Effect & scheduling callbacks
  scheduleTimer: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  triggerCardDestruction: (uids: string | string[], hints?: DestructionZoneHint[]) => void;
  triggerFieldVfx: (kind: TransientFieldVfxKind, durationMs?: number) => void;
  triggerCameraShake: (durationMs?: number) => void;
  triggerActionBanner: (
    cardName: string,
    description: string,
    cardImage?: string,
    badge?: string,
    durationMs?: number,
    options?: { ownerLabel?: string; isOpponent?: boolean; showCardBack?: boolean }
  ) => void;
  triggerFlipEffectBanner: (banner: FlipEffectBannerState, durationMs?: number) => void;
  emitSpellTrapNotification: (
    payload: SpellTrapNotificationPayload,
    durationMs?: number,
    showCardBack?: boolean
  ) => void;
  calculateLungeDelta: (
    isPlayerAttacker: boolean,
    attackerIndex: number,
    targetIndex: number | null
  ) => { deltaX: number; deltaY: number };
  showNotification: (msg: string) => void;
  forceUpdate: () => void;
}
