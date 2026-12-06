import React from 'react';
import type { CardData } from '@duel/duel-types';
import type { DeckCardEntry, DeckModel } from '@duel/deck-service';
import { SaveIcon, StarIcon } from '../../../shared/icons';

export interface DeckStatsSummary {
  total: number;
  monsters: number;
  spells: number;
  traps: number;
}

export interface DeckEditorPanelProps {
  isPt: boolean;
  selectedDeck: DeckModel;
  editingName: string;
  editingCards: DeckCardEntry[];
  deckStats: DeckStatsSummary;
  hasUnsavedChanges: boolean;
  onNameChange: (nextName: string) => void;
  onSetMainDeck: (deckId: string) => void;
  onSaveDeck: () => void;
  onRemoveCard: (card: CardData) => void;
  onInspectCard: (card: CardData) => void;
}

export const DeckEditorPanel: React.FC<DeckEditorPanelProps> = ({
  isPt,
  selectedDeck,
  editingName,
  editingCards,
  deckStats,
  hasUnsavedChanges,
  onNameChange,
  onSetMainDeck,
  onSaveDeck,
  onRemoveCard,
  onInspectCard,
}) => (
  <div className="bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(8px,1.6vh,14px)] shadow-xl flex flex-col gap-2 shrink-0 max-h-[38%] backdrop-blur-md">
    <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-amber-900/50">
      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
        <div className="flex flex-col flex-1 min-w-[135px] max-w-sm">
          <label className="text-[clamp(7.5px,1.25vh,9.5px)] font-mono uppercase tracking-wider text-amber-400/80 mb-0.5 truncate">
            {selectedDeck.isPrebuilt
              ? isPt
                ? 'DECK CLÁSSICO (SOMENTE LEITURA)'
                : 'CLASSIC DECK (READ-ONLY)'
              : isPt
              ? 'NOME DO DECK EM EDIÇÃO'
              : 'EDITING DECK NAME'}
          </label>
          <input
            type="text"
            value={editingName}
            disabled={selectedDeck.isPrebuilt}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder={isPt ? 'Digite o apelido do seu deck...' : 'Enter deck name...'}
            className={`w-full px-2.5 py-1 rounded-lg font-serif font-bold text-[clamp(10px,1.7vh,13px)] border focus:outline-none transition-all ${
              selectedDeck.isPrebuilt
                ? 'bg-[#1c1917] border-stone-800 text-stone-500 cursor-not-allowed'
                : 'bg-[#1c1917] border-amber-800/70 focus:border-amber-400 text-amber-200 shadow-inner'
            }`}
          />
        </div>

        <div className="flex items-center gap-1.5 bg-[#1c1917] px-2 py-1 rounded-xl border border-amber-900/60 shadow-inner shrink-0">
          <div className="text-center pr-1.5 border-r border-amber-900/50 leading-tight">
            <div className="text-[7.5px] font-mono uppercase text-stone-400 font-bold">
              {isPt ? 'CARTAS' : 'CARDS'}
            </div>
            <div
              className={`text-[clamp(11px,1.9vh,15px)] font-black font-mono tabular-nums ${
                deckStats.total >= 40 && deckStats.total <= 60
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            >
              {deckStats.total}/60
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-[clamp(8.5px,1.4vh,11px)] font-mono font-bold whitespace-nowrap">
            <span className="text-amber-300" title="Monstros">
              M:{deckStats.monsters}
            </span>
            <span className="text-emerald-400" title="Mágicas">
              MG:{deckStats.spells}
            </span>
            <span className="text-red-400" title="Armadilhas">
              AR:{deckStats.traps}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {!selectedDeck.isActive && (
          <button
            onClick={() => onSetMainDeck(selectedDeck.id)}
            className="px-2.5 py-1 rounded-xl bg-[#1c1917] hover:bg-amber-500/20 text-amber-300 border border-amber-700/60 text-[clamp(9px,1.45vh,11px)] font-mono font-black flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
          >
            <StarIcon className="w-3 h-3 text-amber-400" />
            <span>{isPt ? 'PRINCIPAL' : 'SET MAIN'}</span>
          </button>
        )}

        <button
          onClick={onSaveDeck}
          className={`px-2.5 py-1.5 rounded-xl font-mono font-black text-[clamp(9px,1.45vh,11px)] uppercase tracking-wider border flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
            selectedDeck.isPrebuilt
              ? 'bg-[#1c1917] hover:bg-[#292524] text-amber-300 border-amber-700/70'
              : hasUnsavedChanges
              ? 'bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 border-amber-300 shadow-lg animate-pulse'
              : 'bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 border-amber-300 shadow-md'
          }`}
        >
          <SaveIcon className="w-3 h-3 shrink-0" />
          <span>
            {selectedDeck.isPrebuilt
              ? isPt
                ? 'CLONAR DECK'
                : 'CLONE DECK'
              : isPt
              ? 'SALVAR'
              : 'SAVE'}
          </span>
        </button>
      </div>
    </div>

    <div className="flex-1 overflow-y-auto pr-1 scroll-smooth">
      {editingCards.length === 0 ? (
        <div className="h-24 flex flex-col items-center justify-center text-stone-400 border border-dashed border-amber-900/50 rounded-xl bg-[#1c1917]/50 font-mono text-xs">
          <p>
            {isPt
              ? '[Este deck está vazio. Clique nas cartas do Catálogo abaixo para adicioná-las!]'
              : '[This deck is empty. Click cards in the Catalog below to add them!]'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-2">
          {editingCards.map(({ card, quantity }) => (
            <div
              key={card.id}
              onClick={() => onRemoveCard(card)}
              onMouseEnter={() => onInspectCard(card)}
              className="group relative rounded-lg overflow-hidden border border-amber-700/50 hover:border-red-400 bg-[#1c1917] transition-all cursor-pointer shadow hover:scale-105"
              title={
                isPt
                  ? `${card.namePt || card.name} (Clique para remover 1 cópia)`
                  : `${card.name} (Click to remove 1 copy)`
              }
            >
              <img
                src={card.imageUrl}
                alt={card.name}
                loading="lazy"
                decoding="async"
                className="w-full aspect-[2/2.8] object-cover"
              />
              <div className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#141210]/95 border border-amber-500 text-amber-300 font-mono font-black text-[9px] shadow">
                x{quantity}
              </div>
              {!selectedDeck.isPrebuilt && (
                <div className="absolute inset-0 bg-red-950/80 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <span className="text-xs font-mono font-black text-white bg-red-600 px-2 py-0.5 rounded">
                    -1
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  </div>
);
