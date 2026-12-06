import React from 'react';
import { type DeckModel, DeckService } from '@duel/deck-service';
import {
  ArrowLeftIcon,
  ChevronRightIcon,
  DeckCardsIcon,
  MillenniumEyeIcon,
  PlusIcon,
  StarIcon,
  TrashIcon,
} from '../../../shared/icons';

export interface DeckListSidebarProps {
  isPt: boolean;
  userNickname: string;
  decks: DeckModel[];
  selectedDeckId: string;
  customDecksCount: number;
  onBackToMenu: () => void;
  onCreateNewDeck: (cloneCurrent: boolean) => void;
  onSelectDeck: (deck: DeckModel) => void;
  onDeleteCustomDeck: (deck: DeckModel, e: React.MouseEvent) => void;
  onSetMainDeck: (deckId: string, e?: React.MouseEvent) => void;
}

export const DeckListSidebar: React.FC<DeckListSidebarProps> = ({
  isPt,
  userNickname,
  decks,
  selectedDeckId,
  customDecksCount,
  onBackToMenu,
  onCreateNewDeck,
  onSelectDeck,
  onDeleteCustomDeck,
  onSetMainDeck,
}) => (
  <div className="space-y-[clamp(6px,1.5vh,14px)]">
    <div className="flex items-center justify-between gap-1.5 pb-[clamp(6px,1.4vh,12px)] border-b border-amber-900/50">
      <div className="flex items-center gap-1.5 min-w-0">
        <MillenniumEyeIcon className="w-[clamp(20px,3.6vh,28px)] h-[clamp(16px,2.8vh,22px)] text-amber-400 drop-shadow-[0_2px_10px_rgba(245,158,11,0.5)] shrink-0" />
        <div className="min-w-0">
          <h1 className="text-[clamp(11px,2vh,16px)] font-black font-serif tracking-wider text-amber-300 uppercase truncate">
            {isPt ? 'Construtor' : 'Deck Builder'}
          </h1>
          <p className="text-[clamp(8.5px,1.35vh,10px)] font-mono text-stone-400 truncate">
            {userNickname}
          </p>
        </div>
      </div>

      <button
        onClick={onBackToMenu}
        className="px-2 py-1 rounded-lg bg-[#1c1917] hover:bg-[#292524] text-amber-300 border border-amber-800/70 hover:border-amber-400 text-[clamp(9px,1.45vh,11px)] font-mono font-bold flex items-center gap-1 transition-all cursor-pointer shadow-sm group shrink-0"
        title={isPt ? 'Voltar ao Menu Principal' : 'Back to Main Menu'}
      >
        <ArrowLeftIcon className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
        <span>MENU</span>
      </button>
    </div>

    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-mono text-amber-400/80 px-1">
        <span>{isPt ? '[SEUS DECKS]' : '[YOUR DECKS]'}</span>
        <span className="text-amber-300 font-bold">
          Slots: {customDecksCount}/{DeckService.MAX_USER_DECKS}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => onCreateNewDeck(false)}
          disabled={customDecksCount >= DeckService.MAX_USER_DECKS}
          className={`py-2 px-3 rounded-xl font-mono font-black text-xs uppercase tracking-wider border flex items-center justify-center gap-1.5 transition-all ${
            customDecksCount >= DeckService.MAX_USER_DECKS
              ? 'bg-[#1c1917] border-stone-800 text-stone-600 cursor-not-allowed'
              : 'bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 border-amber-300 shadow-md cursor-pointer'
          }`}
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>{isPt ? 'NOVO' : 'NEW'}</span>
        </button>

        <button
          onClick={() => onCreateNewDeck(true)}
          disabled={customDecksCount >= DeckService.MAX_USER_DECKS}
          className={`py-2 px-3 rounded-xl font-mono font-black text-xs uppercase tracking-wider border flex items-center justify-center gap-1.5 transition-all ${
            customDecksCount >= DeckService.MAX_USER_DECKS
              ? 'bg-[#1c1917] border-stone-800 text-stone-600 cursor-not-allowed'
              : 'bg-[#1c1917] hover:bg-[#292524] text-amber-200 border-amber-800/70 hover:border-amber-500 cursor-pointer'
          }`}
          title={
            isPt
              ? 'Clonar o deck selecionado para um novo slot editável'
              : 'Clone selected deck into a new editable slot'
          }
        >
          <DeckCardsIcon className="w-3.5 h-3.5" />
          <span>{isPt ? 'CLONAR' : 'CLONE'}</span>
        </button>
      </div>
    </div>

    <div className="space-y-2 max-h-[22vh] overflow-y-auto pr-1">
      {decks.map((deck) => {
        const isSelected = deck.id === selectedDeckId;
        const cardCount = deck.cards.reduce((acc, c) => acc + c.quantity, 0);

        return (
          <div
            key={deck.id}
            onClick={() => onSelectDeck(deck)}
            className={`p-2.5 rounded-xl border-2 transition-all cursor-pointer relative ${
              isSelected
                ? 'bg-gradient-to-r from-amber-950/40 via-[#1c1917] to-[#141210] border-amber-500/80 shadow-[0_4px_20px_rgba(0,0,0,0.8)]'
                : 'bg-[#141210]/80 border-stone-800 hover:border-amber-800/70'
            }`}
          >
            <div className="flex items-start justify-between gap-1.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`text-[8.5px] font-mono uppercase px-1.5 py-0.5 rounded font-black ${
                      deck.isPrebuilt
                        ? 'bg-amber-950/90 text-amber-300 border border-amber-700/60'
                        : 'bg-[#292524] text-stone-300 border border-stone-600'
                    }`}
                  >
                    {deck.isPrebuilt
                      ? isPt
                        ? '[CLÁSSICO]'
                        : '[PREBUILT]'
                      : isPt
                      ? '[PERSONALIZADO]'
                      : '[CUSTOM]'}
                  </span>
                  <span className="text-[9.5px] font-mono text-stone-400">
                    {cardCount}/60 {isPt ? 'cartas' : 'cards'}
                  </span>
                </div>

                <h3 className="text-xs font-black font-serif text-amber-200 truncate mt-1">
                  {deck.name}
                </h3>
              </div>

              {!deck.isPrebuilt && (
                <button
                  onClick={(e) => onDeleteCustomDeck(deck, e)}
                  className="p-1 rounded text-stone-400 hover:text-red-400 hover:bg-red-950/60 transition-colors cursor-pointer"
                  title={isPt ? 'Excluir Deck Personalizado' : 'Delete Custom Deck'}
                >
                  <TrashIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="mt-2 pt-1.5 border-t border-stone-800/80 flex items-center justify-between">
              <button
                onClick={(e) => onSetMainDeck(deck.id, e)}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-black flex items-center gap-1 transition-all cursor-pointer ${
                  deck.isActive
                    ? 'bg-amber-400 text-stone-950 shadow font-black'
                    : 'bg-[#1c1917] hover:bg-amber-500/20 text-amber-300 border border-amber-700/60'
                }`}
              >
                <StarIcon
                  className={`w-3 h-3 ${
                    deck.isActive ? 'text-stone-950 fill-stone-950' : 'text-amber-400'
                  }`}
                />
                <span>
                  {deck.isActive
                    ? isPt
                      ? 'PRINCIPAL'
                      : 'MAIN'
                    : isPt
                    ? 'DEFINIR'
                    : 'SET MAIN'}
                </span>
              </button>

              {isSelected && (
                <span className="text-[9px] font-mono text-amber-300 font-bold inline-flex items-center gap-0.5">
                  <span>{isPt ? 'EDITANDO' : 'EDITING'}</span>
                  <ChevronRightIcon className="w-3 h-3" />
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  </div>
);
