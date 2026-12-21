import React from 'react';
import { BoltIcon, ChevronRightIcon, SwordsIcon } from '../../../shared/icons';
import { formatPhaseName } from '../playmat.helpers';

export interface TacticalPhasePanelProps {
  currentTurn: number;
  phase: string;
  isGameOver: boolean;
  isPlayerTurn: boolean;
  isBotReacting: boolean;
  languagePt: boolean;
  canFuse?: boolean;
  isFusionMode?: boolean;
  fusionSelectedCount?: number;
  onToggleFusionMode?: () => void;
  onConfirmFusion?: () => void;
  onCancelFusion?: () => void;
  onNextPhase: () => void;
  onEndTurn: () => void;
}

export const TacticalPhasePanel: React.FC<TacticalPhasePanelProps> = ({
  currentTurn,
  phase,
  isGameOver,
  isPlayerTurn,
  isBotReacting,
  languagePt,
  canFuse = false,
  isFusionMode = false,
  fusionSelectedCount = 0,
  onToggleFusionMode,
  onConfirmFusion,
  onCancelFusion,
  onNextPhase,
  onEndTurn,
}) => (
  <div className="fixed right-[1.2%] top-[40%] -translate-y-1/2 z-30 w-[14.5%] min-w-[112px] max-w-[192px] bg-[#141210]/95 border-2 border-amber-800/80 rounded-xl p-[clamp(5px,1.2vh,12px)] shadow-[0_8px_30px_rgba(0,0,0,0.92)] flex flex-col gap-[clamp(4px,1vh,10px)] backdrop-blur-md">
    <div className="flex items-center justify-between gap-1 border-b border-stone-800 pb-1">
      <span className="text-[clamp(8.5px,1.45vh,11px)] font-mono font-bold text-amber-400 tracking-wider whitespace-nowrap">
        T. {currentTurn}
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
          : 'BOT...'}
      </span>
    </div>

    <div className="py-[clamp(4px,1vh,8px)] px-1.5 rounded-lg bg-[#1c1917] border border-amber-900/50 text-center">
      <span className="text-[clamp(7px,1.15vh,9px)] font-mono uppercase tracking-widest text-stone-400 block leading-tight">
        {languagePt ? 'FASE ATUAL' : 'PHASE'}
      </span>
      <span className="text-[clamp(9.5px,1.8vh,14px)] font-serif font-black uppercase tracking-wider text-amber-200 whitespace-nowrap block leading-tight mt-0.5 truncate">
        {formatPhaseName(phase, languagePt)}
      </span>
    </div>

    <div className="flex flex-col gap-[clamp(4px,0.9vh,8px)]">
      {isFusionMode ? (
        <>
          <button
            onClick={onConfirmFusion}
            disabled={fusionSelectedCount < 2}
            className="w-full py-[clamp(5px,1.1vh,8px)] px-2 rounded-lg bg-purple-700 hover:bg-purple-600 disabled:opacity-40 text-white font-serif font-bold text-[clamp(9px,1.5vh,12px)] uppercase tracking-wider border border-purple-400/80 transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1"
          >
            <BoltIcon className="w-[clamp(11px,1.7vh,14px)] h-[clamp(11px,1.7vh,14px)] shrink-0" />
            <span className="truncate">
              {languagePt ? `Fundir (${fusionSelectedCount})` : `Fuse (${fusionSelectedCount})`}
            </span>
          </button>
          <button
            onClick={onCancelFusion}
            className="w-full py-[clamp(4px,0.9vh,6px)] px-2 rounded-lg bg-[#292524] hover:bg-[#38322e] text-stone-300 font-mono font-bold text-[clamp(8px,1.3vh,10.5px)] uppercase border border-stone-700 transition-colors cursor-pointer"
          >
            {languagePt ? 'Cancelar' : 'Cancel'}
          </button>
        </>
      ) : (
        onToggleFusionMode && (
          <button
            onClick={onToggleFusionMode}
            disabled={!isPlayerTurn || isGameOver || !canFuse}
            className="w-full py-[clamp(5px,1.1vh,8px)] px-2 rounded-lg bg-[#292524] hover:bg-purple-950/80 disabled:opacity-35 text-purple-200 font-serif font-bold text-[clamp(9px,1.5vh,12px)] uppercase tracking-wider border border-purple-700/70 transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1"
          >
            <BoltIcon className="w-[clamp(11px,1.7vh,14px)] h-[clamp(11px,1.7vh,14px)] text-purple-400 shrink-0" />
            <span className="truncate">{languagePt ? 'Fundir' : 'Fuse'}</span>
          </button>
        )
      )}

      <button
        onClick={onNextPhase}
        disabled={!isPlayerTurn || isGameOver || phase === 'BATTLE' || currentTurn === 1}
        title={
          currentTurn === 1
            ? languagePt
              ? 'Sem Fase de Batalha no 1º turno'
              : 'No Battle Phase on Turn 1'
            : undefined
        }
        className="w-full py-[clamp(5px,1.1vh,8px)] px-2 rounded-lg bg-[#292524] hover:bg-[#38322e] disabled:opacity-35 text-stone-100 font-serif font-bold text-[clamp(9px,1.5vh,12px)] uppercase tracking-wider border border-amber-800/70 transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1"
      >
        <SwordsIcon className="w-[clamp(11px,1.7vh,14px)] h-[clamp(11px,1.7vh,14px)] text-amber-400 shrink-0" />
        <span className="truncate">{languagePt ? 'Batalha' : 'Battle'}</span>
      </button>

      <button
        onClick={onEndTurn}
        disabled={!isPlayerTurn || isGameOver}
        className="w-full py-[clamp(5px,1.1vh,8px)] px-1.5 rounded-lg bg-gradient-to-b from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 disabled:opacity-35 text-stone-950 font-serif font-black text-[clamp(8px,1.35vh,11.5px)] uppercase tracking-tight sm:tracking-wide border border-amber-400/80 transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-0.5 whitespace-nowrap"
      >
        <span>{languagePt ? 'Passar Turno' : 'End Turn'}</span>
        <ChevronRightIcon className="w-[clamp(10px,1.6vh,14px)] h-[clamp(10px,1.6vh,14px)] shrink-0" />
      </button>
    </div>
  </div>
);
