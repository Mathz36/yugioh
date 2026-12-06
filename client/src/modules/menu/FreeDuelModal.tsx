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
import { FMDuelistPortrait, FM_SIGNATURE_CARDS } from './FMDuelistPortrait';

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
  'rounded-lg border border-amber-700/70 bg-[#2b2115] px-3 py-2 text-[11px] font-black uppercase tracking-wider text-amber-100 transition hover:border-amber-400 hover:bg-[#48331a] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';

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

      <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto p-5">
        <header className="mx-auto mb-5 flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 border-b border-amber-800/50 pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.4em] text-amber-500">
              {isPt ? 'Reino dos Duelistas' : 'Duelist Kingdom'}
            </p>
            <h1 className="font-serif text-3xl font-black uppercase tracking-[0.12em] text-amber-100 sm:text-4xl">
              Free Duel
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right">
              <p className="text-[9px] font-bold uppercase tracking-widest text-stone-500">
                {userNickname}
              </p>
              <p className="flex items-center justify-end gap-1.5 font-mono text-lg font-black text-amber-200">
                <StarIcon className="h-5 w-5 text-amber-400" />
                {progress.starChips}
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-500/80">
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
          <div className="mx-auto mb-4 w-full max-w-6xl rounded-xl border border-amber-700/60 bg-amber-950/60 px-4 py-2 text-xs font-mono text-amber-200">
            {isPt
              ? 'Modo Convidado: você pode duelar livremente, mas Star Chips e vitórias/derrotas só são salvos em contas registradas.'
              : 'Guest Mode: you can duel freely, but Star Chips and win/loss stats are only saved on registered accounts.'}
          </div>
        )}

        <div className="mx-auto grid w-full max-w-6xl flex-1 gap-5 lg:grid-cols-[minmax(260px,340px)_1fr]">
          {/* Highlighted Opponent */}
          <section
            key={duelist.id}
            className="self-start flex flex-col overflow-hidden rounded-2xl border-2 border-amber-600/70 bg-[#120e09] shadow-[0_0_40px_rgba(180,120,30,0.18)]"
          >
            <div className="relative aspect-[6/7] w-full overflow-hidden border-b-2 border-amber-700/60">
              <FMDuelistPortrait
                duelistId={duelist.id}
                title={duelist.name}
                className="h-full w-full"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-4 pb-3 pt-10">
                <h2 className="font-serif text-3xl font-black leading-none text-amber-100">
                  {duelist.name}
                </h2>
                <p className="mt-1 text-xs text-stone-300">
                  {duelist.title || duelist.deck.slice(0, 3).map((d) => d.name).join(' • ')}
                </p>
                {FM_SIGNATURE_CARDS[duelist.id] && (
                  <p className="mt-1 text-[10px] uppercase tracking-widest text-amber-500/80">
                    {isPt ? 'Carta-assinatura' : 'Signature card'}: {FM_SIGNATURE_CARDS[duelist.id]}
                  </p>
                )}
              </div>
            </div>

            <dl className="grid grid-cols-3 gap-px bg-amber-900/30 text-center">
              <div className="bg-[#120e09] px-2 py-2.5">
                <dt className="text-[9px] font-bold uppercase tracking-widest text-stone-500">
                  {isPt ? 'Nível' : 'Level'}
                </dt>
                <dd
                  className={`truncate text-[10px] font-black uppercase ${DIFFICULTY_COLOR[duelist.difficulty]}`}
                >
                  {diffLabels[duelist.difficulty]}
                </dd>
              </div>
              <div className="bg-[#120e09] px-2 py-2.5">
                <dt className="text-[9px] font-bold uppercase tracking-widest text-stone-500">
                  {isPt ? 'V / D' : 'W / L'}
                </dt>
                <dd className="font-mono text-sm font-black text-stone-100">
                  {record.wins} / {record.losses}
                </dd>
              </div>
              <div className="bg-[#120e09] px-2 py-2.5">
                <dt className="text-[9px] font-bold uppercase tracking-widest text-stone-500">
                  {isPt ? 'Melhor rank' : 'Best rank'}
                </dt>
                <dd className="font-mono text-sm font-black text-amber-200">
                  {record.bestRank ?? '—'}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              className="m-3 rounded-xl border-2 border-amber-400 bg-gradient-to-b from-[#7a5216] to-[#4a3010] py-3 font-serif text-lg font-black uppercase tracking-[0.25em] text-amber-50 shadow-lg transition hover:brightness-125 cursor-pointer"
              onClick={() => onStartFreeDuel(duelist)}
            >
              {isPt ? 'Duelar' : 'Duel'}
            </button>
          </section>

          {/* 8 Duelists Portrait Grid */}
          <section className="grid content-start grid-cols-2 sm:grid-cols-4 gap-3">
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
                  onClick={() => (active ? onStartFreeDuel(item) : setFocused(index))}
                  onDoubleClick={() => onStartFreeDuel(item)}
                  className={`group relative overflow-hidden rounded-xl border-2 bg-black text-left transition cursor-pointer ${
                    active
                      ? 'z-10 scale-[1.04] border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.45)]'
                      : 'border-stone-700/80 opacity-80 hover:opacity-100'
                  }`}
                  aria-label={`${item.name}, ${diffLabels[item.difficulty]}`}
                >
                  <FMDuelistPortrait
                    duelistId={item.id}
                    title={item.name}
                    className="block aspect-[6/7] w-full"
                  />
                  <div className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[9px] font-black text-amber-300">
                    {String(index + 1).padStart(2, '0')}
                  </div>
                  {itemRecord.bestRank && (
                    <div className="absolute right-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[9px] font-black text-emerald-300">
                      {itemRecord.bestRank}
                    </div>
                  )}
                  <div
                    className={`border-t-2 px-2 py-1.5 ${
                      active
                        ? 'border-amber-300 bg-[#3a2810]'
                        : 'border-stone-800 bg-[#14100b]'
                    }`}
                  >
                    <p className="truncate font-serif text-[13px] font-black text-amber-100">
                      {item.name}
                    </p>
                    <p
                      className={`text-[9px] font-bold uppercase tracking-widest ${DIFFICULTY_COLOR[item.difficulty]}`}
                    >
                      {diffLabels[item.difficulty]}
                    </p>
                  </div>
                </button>
              );
            })}

            <p className="col-span-full mt-2 text-[11px] leading-relaxed text-stone-400">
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
