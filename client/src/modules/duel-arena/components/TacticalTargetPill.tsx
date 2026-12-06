import React from 'react';
import { CloseIcon, SwordsIcon } from '../../../shared/icons';
import { getTacticalActionMeta } from '../playmat.helpers';
import type { TacticalTargetSelectionState } from '../playmat.types';
import { renderTacticalActionIcon } from './PlaymatIcons';

export interface TacticalTargetPillProps {
  tacticalTargetSelection: TacticalTargetSelectionState | null;
  canDirectAttack: boolean;
  languagePt: boolean;
  onConfirmTarget: () => void;
  onCancelTarget: () => void;
  onDirectAttack: () => void;
}

export const TacticalTargetPill: React.FC<TacticalTargetPillProps> = ({
  tacticalTargetSelection,
  canDirectAttack,
  languagePt,
  onConfirmTarget,
  onCancelTarget,
  onDirectAttack,
}) => {
  if (!tacticalTargetSelection && !canDirectAttack) {
    return null;
  }

  return (
    <div className="fixed bottom-[15%] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 max-w-[68%] animate-fadeIn">
      {tacticalTargetSelection &&
        (() => {
          const actionMeta = getTacticalActionMeta(tacticalTargetSelection.action, languagePt);
          const hasSelected = tacticalTargetSelection.selectedUids.length > 0;
          return (
            <div className="flex items-center gap-1.5 bg-[#141210]/95 border border-amber-800/80 rounded-full px-2.5 py-1 shadow-[0_8px_30px_rgba(0,0,0,0.92)] backdrop-blur-md">
              <button
                disabled={!hasSelected}
                onClick={onConfirmTarget}
                className={`px-3 py-1 text-[clamp(9.5px,1.6vh,12px)] font-black uppercase tracking-wider rounded-full shadow-lg transition-all flex items-center gap-1.5 border ${
                  hasSelected
                    ? 'bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 border-amber-300 cursor-pointer'
                    : 'bg-[#1c1917] text-amber-200/60 border-amber-900/40 cursor-not-allowed opacity-75'
                }`}
              >
                {renderTacticalActionIcon(
                  tacticalTargetSelection.action,
                  'w-3.5 h-3.5 shrink-0'
                )}
                <span className="truncate">
                  {hasSelected
                    ? languagePt
                      ? `Confirmar ${actionMeta.confirmVerb} (${tacticalTargetSelection.selectedUids.length})`
                      : `Confirm ${actionMeta.confirmVerb} (${tacticalTargetSelection.selectedUids.length})`
                    : languagePt
                    ? 'Escolha o Alvo no Campo'
                    : 'Select Target on Field'}
                </span>
              </button>

              <button
                onClick={onCancelTarget}
                className="px-2 py-1 text-[clamp(9px,1.4vh,11px)] font-bold text-stone-300 hover:text-white bg-[#292524] rounded-full border border-stone-700 uppercase transition-colors cursor-pointer inline-flex items-center gap-1"
              >
                <CloseIcon className="w-3 h-3" />
                <span>{languagePt ? 'Cancelar' : 'Cancel'}</span>
              </button>
            </div>
          );
        })()}

      {canDirectAttack && (
        <button
          onClick={onDirectAttack}
          className="px-[clamp(12px,2vw,20px)] py-[clamp(4px,0.9vh,7px)] bg-gradient-to-b from-red-700 to-red-800 hover:from-red-600 hover:to-red-700 text-stone-100 font-black text-[clamp(9.5px,1.6vh,12px)] uppercase tracking-widest rounded-full shadow-2xl border-2 border-amber-400 animate-bounce flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <SwordsIcon className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>
            {languagePt ? 'ATACAR DIRETAMENTE OS LPs!' : 'DIRECT ATTACK LIFE POINTS!'}
          </span>
        </button>
      )}
    </div>
  );
};
