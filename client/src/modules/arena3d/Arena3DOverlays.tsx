import React from 'react';
import type { CardInstance } from '@duel/duel-types';
import {
  CrosshairIcon,
  DeckCardsIcon,
  EyeOffIcon,
  ShieldIcon,
  SkullIcon,
  SwordsIcon,
} from '../../shared/icons';
import { isTacticalPillVisible } from './arena3d.kinematics';
import type {
  FlankBadgeItem,
  ProjectedZoneDamageItem,
  TacticalPillItem,
} from './arena3d.types';

export interface Arena3DOverlaysProps {
  flankBadges: FlankBadgeItem[];
  tacticalPills: TacticalPillItem[];
  hoveredCardUid: string | null;
  tacticalTargetUids: string[];
  projectedZoneDamage: ProjectedZoneDamageItem | null;
  selectedHandCard: CardInstance | null;
  languagePt: boolean;
}

export const Arena3DOverlays: React.FC<Arena3DOverlaysProps> = ({
  flankBadges,
  tacticalPills,
  hoveredCardUid,
  tacticalTargetUids,
  projectedZoneDamage,
  selectedHandCard,
  languagePt,
}) => (
  <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
    {flankBadges.map((b) => (
      <div
        key={b.key}
        style={{ left: b.left, top: b.top }}
        title={b.title}
        className={`-translate-x-1/2 -translate-y-1/2 absolute rounded border px-[clamp(4px,0.6vw,7px)] py-[clamp(1px,0.25vh,2px)] text-[clamp(7px,1.25vh,9.5px)] font-mono font-bold tracking-wider backdrop-blur-md shadow inline-flex items-center gap-1 whitespace-nowrap ${b.tone}`}
      >
        {b.kind === 'deck' ? (
          <DeckCardsIcon className="w-[clamp(9px,1.4vh,12px)] h-[clamp(9px,1.4vh,12px)] text-amber-400 shrink-0" />
        ) : (
          <SkullIcon className="w-[clamp(9px,1.4vh,12px)] h-[clamp(9px,1.4vh,12px)] text-stone-400 shrink-0" />
        )}
        <span>{b.label}</span>
      </div>
    ))}

    {tacticalPills.map((pill) => {
      const isVisible =
        isTacticalPillVisible(pill.key, hoveredCardUid, pill.isAttacker, tacticalTargetUids) ||
        Boolean(pill.isSelectable);

      return (
        <div
          key={pill.key}
          style={{ left: pill.left, top: pill.top }}
          className={`-translate-x-1/2 -translate-y-1/2 absolute flex flex-col items-center rounded border px-1.5 py-0.5 text-[clamp(7.5px,1.35vh,10px)] font-mono backdrop-blur-md shadow-lg transition-all duration-200 pointer-events-none select-none whitespace-nowrap ${
            isVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-90'
          } ${
            pill.isSelectedTarget
              ? 'bg-emerald-950/95 border-emerald-400 text-emerald-200 ring-1 ring-emerald-400/70'
              : pill.isSelectable
              ? 'bg-amber-950/95 border-amber-400 text-amber-200 animate-pulse'
              : pill.isAttacker
              ? 'bg-red-950/90 border-red-700/80 text-red-200'
              : pill.isBuffed
              ? 'bg-emerald-950/90 border-emerald-600/80 text-emerald-300'
              : pill.isDefense
              ? 'bg-[#141210]/90 border-stone-600/80 text-stone-200'
              : 'bg-[#141210]/90 border-amber-800/70 text-amber-200'
          }`}
        >
          {pill.subLabel && (
            <span className="text-[clamp(7px,1.15vh,8.5px)] font-sans font-bold text-stone-300 leading-tight">
              {pill.subLabel}
            </span>
          )}
          <span className="font-extrabold tracking-tight leading-tight inline-flex items-center gap-1">
            {pill.isFaceDown && !pill.isPlayer ? (
              <EyeOffIcon className="w-2.5 h-2.5 text-stone-400 shrink-0" />
            ) : pill.isDefense ? (
              <ShieldIcon className="w-2.5 h-2.5 text-stone-300 shrink-0" />
            ) : (
              <SwordsIcon className="w-2.5 h-2.5 text-amber-400 shrink-0" />
            )}
            <span>{pill.label}</span>
          </span>
        </div>
      );
    })}

    {projectedZoneDamage && (
      <div
        style={{ left: projectedZoneDamage.left, top: projectedZoneDamage.top }}
        className="absolute z-30 pointer-events-none anim-damage-float whitespace-nowrap"
      >
        <span className="text-[clamp(1.15rem,4vh,2.2rem)] font-mono font-black text-red-500 drop-shadow-[0_3px_12px_rgba(0,0,0,1)]">
          -{projectedZoneDamage.amount}
        </span>
      </div>
    )}

    {selectedHandCard && (
      <div className="absolute bottom-[1.2%] left-1/2 -translate-x-1/2 max-w-[60%] truncate rounded-full border border-amber-700/70 bg-[#141210]/95 px-[clamp(10px,1.6vw,16px)] py-[clamp(2px,0.5vh,4px)] text-[clamp(8px,1.35vh,10.5px)] font-mono font-bold tracking-wider text-amber-200 shadow-lg backdrop-blur-md inline-flex items-center gap-1.5">
        <CrosshairIcon className="w-3 h-3 text-amber-400 shrink-0" />
        <span className="truncate">
          {(languagePt && selectedHandCard.data.namePt) || selectedHandCard.data.name} —{' '}
          {languagePt ? 'SELECIONE UMA ZONA' : 'SELECT A ZONE'}
        </span>
      </div>
    )}
  </div>
);
