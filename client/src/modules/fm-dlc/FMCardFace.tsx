import React from 'react';
import type { CardInstance } from '@duel/duel-types';
import { getCardKind } from '../../../../src/modules/fm-dlc/deck-generator';
import type { GuardianStar } from '../../../../src/modules/fm-dlc/guardian-stars';

/** Project palette for the ten Guardian Stars (display only). */
export const STAR_COLORS: Record<GuardianStar, string> = {
  Sun: '#f59e0b',
  Moon: '#a5b4fc',
  Venus: '#f472b6',
  Mercury: '#94a3b8',
  Mars: '#ef4444',
  Jupiter: '#22c55e',
  Saturn: '#a78bfa',
  Uranus: '#a16207',
  Pluto: '#38bdf8',
  Neptune: '#2563eb',
};

export const STAR_LABELS_PT: Record<GuardianStar, string> = {
  Sun: 'Sol',
  Moon: 'Lua',
  Venus: 'Vênus',
  Mercury: 'Mercúrio',
  Mars: 'Marte',
  Jupiter: 'Júpiter',
  Saturn: 'Saturno',
  Uranus: 'Urano',
  Pluto: 'Plutão',
  Neptune: 'Netuno',
};

export const StarChip: React.FC<{ star: GuardianStar; active?: boolean; size?: 'sm' | 'md' }> = ({ star, active = false, size = 'sm' }) => (
  <span
    className={`ygo-star-chip inline-flex min-w-0 shrink items-center gap-1 whitespace-nowrap rounded-full border font-bold ${active ? 'ygo-star-chip--active' : ''} ${size === 'md' ? 'px-1.5 py-0.5 text-[11px]' : 'px-1 py-px text-[8px]'} ${active ? 'border-amber-300 bg-amber-950/80 text-amber-100' : 'border-white/10 bg-black/50 text-stone-300'}`}
    title={star}
  >
    <span className="inline-block h-2 w-2 rounded-full" style={{ background: STAR_COLORS[star], boxShadow: active ? `0 0 6px ${STAR_COLORS[star]}` : 'none' }} />
    {STAR_LABELS_PT[star]}
  </span>
);

const KIND_LABEL: Record<string, string> = {
  MONSTER: 'Monstro',
  MAGIC: 'Magia',
  FIELD: 'Terreno',
  EQUIP: 'Equipamento',
  TRAP: 'Armadilha',
  RITUAL: 'Ritual',
};

export const cardKindLabelPt = (card: CardInstance): string => KIND_LABEL[getCardKind(card)] ?? 'Magia';

interface FMCardFaceProps {
  card: CardInstance;
  stars?: GuardianStar[];
  activeStar?: GuardianStar;
  /** Shown instead of the printed values when given (terrain, battle bonus). */
  attack?: number;
  defense?: number;
  width: number;
  faceDown?: boolean;
  badge?: React.ReactNode;
  selected?: boolean;
  dimmed?: boolean;
  className?: string;
  onClick?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

/** Large, readable card: art on top and a stat plate with name, ATK/DEF and Guardian Stars. */
export const FMCardFace: React.FC<FMCardFaceProps> = ({
  card, stars = [], activeStar, attack, defense, width, faceDown = false, badge, selected = false, dimmed = false,
  className = '', onClick, onMouseEnter, onMouseLeave,
}) => {
  const isMonster = getCardKind(card) === 'MONSTER';
  const artHeight = Math.round(width * 1.02);
  const shownAttack = attack ?? card.data.attack;
  const shownDefense = defense ?? card.data.defense;
  const attackChanged = attack !== undefined && attack !== card.data.attack;
  const defenseChanged = defense !== undefined && defense !== card.data.defense;

  return (
    <div
      role={onClick ? 'button' : undefined}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`ygo-fm-card fm-card relative select-none overflow-hidden rounded-lg border-2 bg-[#15100b] shadow-[0_8px_22px_rgba(0,0,0,0.6)] transition-all duration-200 ${selected ? 'border-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.55)]' : 'border-amber-900/80'} ${dimmed ? 'opacity-45' : ''} ${onClick ? 'cursor-pointer hover:border-amber-500' : ''} ${className}`}
      style={{ width }}
    >
      {faceDown ? (
        <div className="fm-card-back flex h-full items-center justify-center" style={{ minHeight: artHeight + 52 }}>
          <span className="font-serif text-[11px] font-black uppercase tracking-[0.3em] text-amber-700/80">Oculta</span>
        </div>
      ) : (
        <>
          <div className="ygo-card-art relative overflow-hidden bg-[#0b0806]" style={{ height: artHeight }}>
            {card.data.imageUrl ? (
              <img
                src={card.data.imageUrl}
                alt={card.data.name}
                draggable={false}
                className="absolute left-1/2 w-[132%] max-w-none -translate-x-1/2"
                style={{ top: `-${Math.round(width * 0.35)}px` }}
              />
            ) : (
              <div className="flex h-full items-center justify-center p-2 text-center font-serif text-xs font-black text-amber-200/80">{card.data.name}</div>
            )}
            <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#15100b] to-transparent" />
          </div>
          <div className="px-1.5 pb-1.5 pt-0.5">
            <p className="truncate font-serif text-[11px] font-black leading-tight text-amber-100" title={card.data.name}>{card.data.name}</p>
            {isMonster ? (
              <div className="mt-0.5 flex items-baseline justify-between font-mono font-black leading-none">
                <span className={`text-[15px] ${attackChanged ? (shownAttack > card.data.attack ? 'text-emerald-300' : 'text-rose-300') : 'text-amber-50'}`}>{shownAttack}</span>
                <span className="text-[9px] text-stone-500">/</span>
                <span className={`text-[15px] ${defenseChanged ? (shownDefense > card.data.defense ? 'text-emerald-300' : 'text-rose-300') : 'text-sky-100'}`}>{shownDefense}</span>
              </div>
            ) : (
              <p className="mt-0.5 h-[15px] text-[10px] font-bold uppercase leading-[15px] tracking-wider text-sky-300">{cardKindLabelPt(card)}</p>
            )}
            <div className="mt-1 flex h-4 flex-nowrap gap-0.5 overflow-hidden">
              {stars.map((star) => <StarChip key={star} star={star} active={star === activeStar} />)}
            </div>
          </div>
        </>
      )}
      {badge}
    </div>
  );
};

/** Keyframes and textures used by the Forbidden Memories HUD (scoped by the fm- prefix). */
export const FMHudStyles: React.FC = () => (
  <style>{`
    .fm-card-back { background: repeating-linear-gradient(45deg, #2a1a0c 0 8px, #1d1209 8px 16px); }
    @keyframes fmRise { from { transform: translateY(24px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
    @keyframes fmPop { 0% { transform: scale(0.4); opacity: 0; } 60% { transform: scale(1.12); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
    @keyframes fmMergeLeft { from { transform: translateX(0) rotate(0); } to { transform: translateX(70%) rotate(8deg); opacity: 0.2; } }
    @keyframes fmMergeRight { from { transform: translateX(0) rotate(0); } to { transform: translateX(-70%) rotate(-8deg); opacity: 0.2; } }
    @keyframes fmFlash { 0% { opacity: 0; transform: scale(0.3); } 40% { opacity: 1; transform: scale(1.4); } 100% { opacity: 0; transform: scale(2.2); } }
    @keyframes fmSink { from { transform: translateY(0) scale(1); opacity: 1; filter: none; } to { transform: translateY(60px) scale(0.7); opacity: 0; filter: grayscale(1); } }
    @keyframes fmBonus { 0% { transform: translateY(8px) scale(0.6); opacity: 0; } 25% { transform: translateY(0) scale(1.2); opacity: 1; } 80% { opacity: 1; } 100% { transform: translateY(-26px) scale(1); opacity: 0; } }
    @keyframes fmShakeX { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-6px); } 75% { transform: translateX(6px); } }
    @keyframes fmLpDelta { 0% { transform: translateY(0); opacity: 0; } 15% { opacity: 1; } 100% { transform: translateY(-22px); opacity: 0; } }
    @keyframes fmFade { from { opacity: 0; } to { opacity: 1; } }
    .fm-rise { animation: fmRise 260ms ease-out both; }
    .fm-pop { animation: fmPop 420ms cubic-bezier(.2,.9,.3,1.3) both; }
    .fm-merge-left { animation: fmMergeLeft 520ms ease-in both; }
    .fm-merge-right { animation: fmMergeRight 520ms ease-in both; }
    .fm-flash { animation: fmFlash 600ms ease-out both; }
    .fm-sink { animation: fmSink 560ms ease-in both; }
    .fm-bonus { animation: fmBonus 1100ms ease-out both; }
    .fm-shake { animation: fmShakeX 220ms ease-in-out 2; }
    .fm-lp-delta { animation: fmLpDelta 1300ms ease-out both; }
    .fm-fade { animation: fmFade 200ms ease-out both; }
  `}</style>
);
