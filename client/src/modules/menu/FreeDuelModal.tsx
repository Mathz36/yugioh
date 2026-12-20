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
import { StarIcon } from '../../shared/icons';
import {
  FMDuelistPortrait,
  FM_SIGNATURE_CARDS,
  preloadFreeDuelPortraits,
} from './FMDuelistPortrait';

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

const DIFFICULTY_COLOR: Readonly<Record<FMDuelistDefinition['difficulty'], string>> = {
  EASY: 'text-teal-300',
  NORMAL: 'text-amber-300',
  HARD: 'text-rose-300',
  EXPERT: 'text-fuchsia-300',
};

const PICKER_COLUMNS = 4;

const actionButton =
  'rounded-lg border border-amber-700/70 bg-[#2b2115] px-2.5 py-1.5 text-[10px] lg:px-3 lg:py-2 lg:text-[11px] font-black uppercase tracking-wider text-amber-100 transition hover:border-amber-400 hover:bg-[#48331a] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer whitespace-nowrap';

export interface FreeDuelModalProps {
  isOpen: boolean;
  userId?: string;
  userNickname: string;
  isGuest?: boolean;
  isPt: boolean;
  onClose: () => void;
  onStartFreeDuel: (duelist: FMDuelistDefinition) => void;
  onOpenShop?: () => void;
  onOpenDecks?: () => void;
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
  onOpenDecks,
}) => {
  const progressScope = !isGuest ? userId || userNickname : undefined;
  const [progress, setProgress] = useState<FMProgressData>(() =>
    loadFMProgress(progressScope, isGuest)
  );
  const [focused, setFocused] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    preloadFreeDuelPortraits(FM_DUELISTS.map((d) => d.id));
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

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      const total = FM_DUELISTS.length;
      if (event.key === 'ArrowRight') setFocused((value) => (value + 1) % total);
      else if (event.key === 'ArrowLeft') setFocused((value) => (value - 1 + total) % total);
      else if (event.key === 'ArrowDown')
        setFocused((value) => Math.min(total - 1, value + PICKER_COLUMNS));
      else if (event.key === 'ArrowUp') setFocused((value) => Math.max(0, value - PICKER_COLUMNS));
      else if (event.key === 'Enter') onStartFreeDuel(FM_DUELISTS[focused]);
      else if (event.key === 'Escape') onClose();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, focused, onStartFreeDuel, onClose]);

  if (!isOpen) return null;

  const duelist = FM_DUELISTS[focused];
  const record = progress.duelists[duelist.id] ?? { wins: 0, losses: 0, bestRank: null };
  const diffLabels = isPt ? DIFFICULTY_PT : DIFFICULTY_EN;

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] w-full overflow-hidden bg-[#07060a] text-stone-100 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Free Duel"
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 30% 20%, #3b2a10 0%, transparent 55%), radial-gradient(circle at 80% 90%, #1d1440 0%, transparent 50%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 4px)',
        }}
      />

      <div className="relative z-10 flex h-full w-full flex-col overflow-hidden px-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] py-2 sm:py-2.5 lg:px-5 lg:py-4">
        <header className="mx-auto mb-2 lg:mb-3 flex w-full max-w-6xl shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-amber-800/50 pb-1.5 lg:pb-2.5">
          <div className="min-w-0">
            <p className="hidden lg:block text-[10px] font-bold uppercase tracking-[0.4em] text-amber-500">
              {isPt ? 'Reino dos Duelistas' : 'Duelist Kingdom'}
            </p>
            <div className="flex items-baseline gap-2">
              <h1 className="font-serif text-lg sm:text-xl lg:text-4xl font-black uppercase tracking-[0.1em] text-amber-100 leading-none truncate">
                Free Duel
              </h1>
              <span className="lg:hidden text-[9px] font-bold uppercase tracking-[0.22em] text-amber-500/90 hidden sm:inline truncate">
                {isPt ? 'Reino dos Duelistas' : 'Duelist Kingdom'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-3 shrink-0">
            <div className="text-right pr-1">
              <p className="hidden lg:block text-[9px] font-bold uppercase tracking-widest text-stone-500">
                {userNickname}
              </p>
              <p className="flex items-center justify-end gap-1 font-mono text-xs sm:text-sm lg:text-lg font-black text-amber-200 leading-none">
                <StarIcon className="h-3.5 w-3.5 lg:h-5 lg:w-5 text-amber-400 shrink-0" />
                <span>{progress.starChips}</span>
                <span className="hidden sm:inline text-[9px] lg:text-[10px] font-bold uppercase tracking-widest text-amber-500/80">
                  Star Chips
                </span>
              </p>
            </div>
            {onOpenDecks && (
              <button
                type="button"
                className={`${actionButton} border-amber-400 text-amber-200`}
                onClick={onOpenDecks}
              >
                Decks
              </button>
            )}
            {onOpenShop && (
              <button
                type="button"
                className={`${actionButton} border-amber-400 text-amber-200`}
                onClick={onOpenShop}
              >
                {isPt ? 'Loja' : 'Shop'}
              </button>
            )}
            <button type="button" className={actionButton} onClick={onClose}>
              {isPt ? 'Voltar' : 'Back'}
            </button>
          </div>
        </header>

        {isGuest && (
          <div className="mx-auto mb-1.5 lg:mb-3 w-full max-w-6xl shrink-0 rounded-lg lg:rounded-xl border border-amber-700/60 bg-amber-950/60 px-2.5 py-1 lg:px-4 lg:py-2 text-[10px] lg:text-xs font-mono text-amber-200 truncate">
            {isPt
              ? 'Modo Convidado: Star Chips e vitórias/derrotas só são salvos em contas registradas.'
              : 'Guest Mode: Star Chips and win/loss stats are only saved on registered accounts.'}
          </div>
        )}

        <div className="mx-auto grid w-full max-w-6xl flex-1 min-h-0 gap-2 sm:gap-3 lg:gap-5 grid-cols-1 sm:grid-cols-[minmax(195px,235px)_1fr] md:grid-cols-[minmax(225px,265px)_1fr] lg:grid-cols-[minmax(280px,340px)_1fr]">
          {/* Highlighted Opponent: compact horizontal bar in portrait (<640px), full-height side panel in landscape/desktop */}
          <section className="flex flex-row sm:flex-col min-h-0 h-auto sm:h-full lg:h-auto lg:self-start overflow-hidden rounded-xl lg:rounded-2xl border-2 border-amber-600/70 bg-[#120e09] shadow-[0_0_40px_rgba(180,120,30,0.18)]">
            <div className="relative w-28 sm:w-full shrink-0 sm:shrink sm:flex-1 sm:min-h-[96px] lg:flex-none lg:aspect-[6/7] overflow-hidden border-r sm:border-r-0 sm:border-b-2 border-amber-700/60">
              <FMDuelistPortrait
                duelistId={duelist.id}
                title={duelist.name}
                priority
                className="h-full w-full"
              />
              <div className="hidden sm:block absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-2.5 pb-2 pt-7 lg:px-4 lg:pb-3 lg:pt-10">
                <h2 className="font-serif text-lg md:text-xl lg:text-3xl font-black leading-none text-amber-100 truncate">
                  {duelist.name}
                </h2>
                <p className="mt-0.5 lg:mt-1 text-[10px] lg:text-xs text-stone-300 truncate">
                  {duelist.title || duelist.deck.slice(0, 3).map((d) => d.name).join(' • ')}
                </p>
                {FM_SIGNATURE_CARDS[duelist.id] && (
                  <p className="hidden lg:block mt-1 text-[10px] uppercase tracking-widest text-amber-500/80 truncate">
                    {isPt ? 'Carta-assinatura' : 'Signature card'}: {FM_SIGNATURE_CARDS[duelist.id]}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-1 sm:flex-none flex-col justify-between min-w-0">
              <div className="sm:hidden px-2.5 pt-2">
                <h2 className="font-serif text-base font-black leading-tight text-amber-100 truncate">
                  {duelist.name}
                </h2>
                <p className="text-[10px] text-stone-400 truncate">
                  {duelist.title || duelist.deck.slice(0, 2).map((d) => d.name).join(' • ')}
                </p>
              </div>

              <dl className="grid grid-cols-3 gap-px bg-amber-900/30 text-center shrink-0">
                <div className="bg-[#120e09] px-1.5 py-1 sm:py-1.5 lg:px-2 lg:py-2.5">
                  <dt className="text-[8px] lg:text-[9px] font-bold uppercase tracking-wider text-stone-500">
                    {isPt ? 'Nível' : 'Level'}
                  </dt>
                  <dd
                    className={`truncate text-[9px] lg:text-[10px] font-black uppercase ${DIFFICULTY_COLOR[duelist.difficulty]}`}
                  >
                    {diffLabels[duelist.difficulty]}
                  </dd>
                </div>
                <div className="bg-[#120e09] px-1.5 py-1 sm:py-1.5 lg:px-2 lg:py-2.5">
                  <dt className="text-[8px] lg:text-[9px] font-bold uppercase tracking-wider text-stone-500">
                    {isPt ? 'V / D' : 'W / L'}
                  </dt>
                  <dd className="font-mono text-xs lg:text-sm font-black text-stone-100">
                    {record.wins} / {record.losses}
                  </dd>
                </div>
                <div className="bg-[#120e09] px-1.5 py-1 sm:py-1.5 lg:px-2 lg:py-2.5">
                  <dt className="text-[8px] lg:text-[9px] font-bold uppercase tracking-wider text-stone-500">
                    {isPt ? 'Rank' : 'Best'}
                  </dt>
                  <dd className="font-mono text-xs lg:text-sm font-black text-amber-200">
                    {record.bestRank ?? '—'}
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                className="m-2 lg:m-3 rounded-lg lg:rounded-xl border-2 border-amber-400 bg-gradient-to-b from-[#7a5216] to-[#4a3010] py-1.5 sm:py-2 lg:py-3 font-serif text-sm lg:text-lg font-black uppercase tracking-[0.22em] text-amber-50 shadow-lg transition hover:brightness-125 cursor-pointer shrink-0"
                onClick={() => onStartFreeDuel(duelist)}
              >
                {isPt ? 'Duelar' : 'Duel'}
              </button>
            </div>
          </section>

          {/* 8 Duelists Portrait Grid: fits 4x2 cleanly inside viewport on mobile landscape with zero scroll */}
          <section className="flex flex-col min-h-0 overflow-y-auto pr-0.5">
            <div className="grid flex-1 sm:grid-rows-2 lg:flex-none lg:grid-rows-none grid-cols-2 sm:grid-cols-4 gap-2 lg:gap-3 content-stretch lg:content-start p-0.5">
              {FM_DUELISTS.map((item, index) => {
                const active = index === focused;
                const itemRecord = progress.duelists[item.id] ?? {
                  wins: 0,
                  losses: 0,
                  bestRank: null,
                };
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setFocused(index)}
                    onFocus={() => setFocused(index)}
                    onClick={() => setFocused(index)}
                    onDoubleClick={() => onStartFreeDuel(item)}
                    className={`group relative flex flex-col overflow-hidden rounded-lg lg:rounded-xl border-2 bg-black text-left transition cursor-pointer min-h-[104px] sm:min-h-0 ${
                      active
                        ? 'z-10 border-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.45)]'
                        : 'border-stone-700/80 opacity-85 hover:opacity-100'
                    }`}
                    aria-label={`${item.name}, ${diffLabels[item.difficulty]}`}
                  >
                    <FMDuelistPortrait
                      duelistId={item.id}
                      title={item.name}
                      priority={index < 4}
                      className="block flex-1 w-full min-h-[68px] sm:min-h-0 lg:flex-none lg:aspect-[6/7]"
                    />
                    <div className="absolute left-1 top-1 lg:left-1.5 lg:top-1.5 rounded bg-black/75 px-1 py-0.5 lg:px-1.5 font-mono text-[8px] lg:text-[9px] font-black text-amber-300 leading-none">
                      {String(index + 1).padStart(2, '0')}
                    </div>
                    {itemRecord.bestRank && (
                      <div className="absolute right-1 top-1 lg:right-1.5 lg:top-1.5 rounded bg-black/75 px-1 py-0.5 lg:px-1.5 font-mono text-[8px] lg:text-[9px] font-black text-emerald-300 leading-none">
                        {itemRecord.bestRank}
                      </div>
                    )}
                    <div
                      className={`shrink-0 border-t px-1.5 py-1 lg:border-t-2 lg:px-2 lg:py-1.5 ${
                        active
                          ? 'border-amber-300 bg-[#3a2810]'
                          : 'border-stone-800 bg-[#14100b]'
                      }`}
                    >
                      <p className="truncate font-serif text-[11px] lg:text-[13px] font-black leading-tight text-amber-100">
                        {item.name}
                      </p>
                      <p
                        className={`truncate text-[8px] lg:text-[9px] font-bold uppercase tracking-wider leading-tight ${DIFFICULTY_COLOR[item.difficulty]}`}
                      >
                        {diffLabels[item.difficulty]}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="hidden lg:block mt-2 shrink-0 text-[11px] leading-relaxed text-stone-400">
              {isPt
                ? 'Setas para escolher, Enter para duelar. Cada vitória rende Star Chips conforme o rank (S, A, B, C, D em POW ou TEC) para comprar novas cartas na Loja.'
                : 'Use arrow keys to choose and Enter to duel. Victories earn Star Chips based on your rank to buy new cards in the Shop.'}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
