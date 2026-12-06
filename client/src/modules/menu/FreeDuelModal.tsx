import React, { useEffect, useState } from 'react';
import {
  FM_DUELISTS,
  type FMDuelistDefinition,
} from '../../../../src/modules/free-duel/index.js';
import {
  loadFMProgress,
  syncFMProgressFromSupabase,
  type FMProgressData,
} from '../../utils/fmProgress';
import { CloseIcon, StarIcon } from '../../shared/icons';
import { FMDuelistPortrait } from './FMDuelistPortrait';

const DIFFICULTY_PT: Readonly<Record<FMDuelistDefinition['difficulty'], string>> = {
  EASY: 'Iniciante',
  NORMAL: 'Intermediário',
  HARD: 'Avançado',
  EXPERT: 'Mestre',
};

const DIFFICULTY_EN: Readonly<Record<FMDuelistDefinition['difficulty'], string>> = {
  EASY: 'Beginner',
  NORMAL: 'Intermediate',
  HARD: 'Advanced',
  EXPERT: 'Master',
};

const DIFFICULTY_BADGE_CLASS: Readonly<Record<FMDuelistDefinition['difficulty'], string>> = {
  EASY: 'bg-teal-950/90 text-teal-300 border-teal-600/70',
  NORMAL: 'bg-amber-950/90 text-amber-300 border-amber-600/70',
  HARD: 'bg-rose-950/90 text-rose-300 border-rose-600/70',
  EXPERT: 'bg-fuchsia-950/90 text-fuchsia-300 border-fuchsia-600/70',
};

export interface FreeDuelModalProps {
  isOpen: boolean;
  userId?: string;
  userNickname: string;
  isGuest?: boolean;
  isPt: boolean;
  onClose: () => void;
  onStartFreeDuel: (duelist: FMDuelistDefinition) => void;
  onOpenShop?: () => void;
}

export const FreeDuelModal: React.FC<FreeDuelModalProps> = ({
  isOpen,
  userId,
  userNickname,
  isGuest = false,
  isPt,
  onClose,
  onStartFreeDuel,
  onOpenShop,
}) => {
  const progressScope = !isGuest ? userId || userNickname : undefined;
  const [progress, setProgress] = useState<FMProgressData>(() =>
    loadFMProgress(progressScope, isGuest)
  );

  useEffect(() => {
    if (!isOpen) return;
    setProgress(loadFMProgress(progressScope, isGuest));
    if (!isGuest && progressScope) {
      let active = true;
      syncFMProgressFromSupabase(progressScope, false).then((synced) => {
        if (active) setProgress(synced);
      });
      return () => {
        active = false;
      };
    }
  }, [isOpen, progressScope, isGuest]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Free Duel"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#141210] border-2 border-amber-700/80 shadow-[0_12px_48px_rgba(0,0,0,0.95)] text-stone-100 overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#1c1917] border-b border-amber-800/50">
          <div className="flex items-center gap-3">
            <StarIcon className="w-6 h-6 text-amber-400" />
            <div>
              <h2 className="text-lg font-black font-serif tracking-wide text-amber-300 uppercase">
                Free Duel
              </h2>
              <p className="text-xs text-stone-400">
                {isPt
                  ? 'Escolha seu oponente, ganhe Star Chips por Rank e compre cartas na Loja.'
                  : 'Choose your opponent, earn Star Chips by Rank, and buy cards in the Shop.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-3 py-1.5 rounded-lg bg-amber-950/70 border border-amber-600/60 flex items-center gap-2">
              <StarIcon className="w-4 h-4 text-amber-400" />
              <span className="font-mono font-bold text-amber-300 text-sm">
                {progress.starChips} Star Chips
              </span>
            </div>
            {onOpenShop && (
              <button
                type="button"
                onClick={onOpenShop}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-mono font-black text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                {isPt ? 'Ir à Loja' : 'Open Shop'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-stone-400 hover:text-amber-300 hover:bg-stone-800 transition-colors cursor-pointer"
              aria-label={isPt ? 'Fechar' : 'Close'}
            >
              <CloseIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Guest Notice */}
        {isGuest && (
          <div className="px-6 py-2.5 bg-amber-950/60 border-b border-amber-700/50 text-xs font-mono text-amber-200 flex items-center justify-between gap-2">
            <span>
              {isPt
                ? 'Modo Convidado: você pode duelar livremente, mas Star Chips e vitórias/derrotas só são salvos em contas registradas.'
                : 'Guest Mode: you can duel freely, but Star Chips and win/loss stats are only saved on registered accounts.'}
            </span>
          </div>
        )}

        {/* 8 Duelists Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {FM_DUELISTS.map((duelist, index) => {
              const stats = progress.duelists[duelist.id] ?? {
                wins: 0,
                losses: 0,
                bestRank: null,
              };
              const difficultyLabel = isPt
                ? DIFFICULTY_PT[duelist.difficulty]
                : DIFFICULTY_EN[duelist.difficulty];

              return (
                <div
                  key={duelist.id}
                  className="group flex flex-col justify-between rounded-xl bg-[#1c1917] border border-amber-800/60 hover:border-amber-500 overflow-hidden transition-all shadow-lg"
                >
                  <div>
                    <div className="relative h-28 w-full border-b border-amber-900/50">
                      <FMDuelistPortrait
                        duelistId={duelist.id}
                        title={duelist.name}
                        className="w-full h-full"
                      />
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 text-[9px] font-mono font-black rounded bg-black/75 text-amber-300 border border-amber-800/60">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {stats.bestRank && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 text-[10px] font-mono font-black rounded bg-amber-500 text-stone-950 shadow">
                          {stats.bestRank}
                        </span>
                      )}
                      <span
                        className={`absolute bottom-1.5 left-2 px-1.5 py-0.5 text-[9px] font-mono font-black uppercase tracking-wider rounded border ${DIFFICULTY_BADGE_CLASS[duelist.difficulty]}`}
                      >
                        {difficultyLabel}
                      </span>
                    </div>
                    <div className="p-3 pb-2">
                      <h3 className="font-serif font-bold text-amber-300 text-base truncate">
                        {duelist.name}
                      </h3>
                      <p className="text-[11px] text-stone-400 mt-0.5 line-clamp-2">
                        {duelist.title || duelist.deck.slice(0, 3).map((d) => d.name).join(' • ')}
                      </p>
                    </div>
                  </div>

                  <div className="px-3 pb-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono text-stone-400 border-t border-stone-800 pt-2">
                      <span>V: {stats.wins}</span>
                      <span>D: {stats.losses}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartFreeDuel(duelist)}
                      className="w-full py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-black text-xs uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      {isPt ? 'Duelar' : 'Duel'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
