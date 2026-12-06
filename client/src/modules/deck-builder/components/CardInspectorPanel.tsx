import React from 'react';
import type { CardData } from '@duel/duel-types';
import { DeckService } from '@duel/deck-service';
import { Card3DShowcase } from '../../../components/duel3d/Card3DShowcase';
import { PlusIcon, ShieldIcon, StarIcon, SwordsIcon } from '../../../shared/icons';
import { isMonsterType, isSpellType, isTrapType } from '../catalog.utils';

export interface CardInspectorPanelProps {
  card: CardData;
  isPt: boolean;
  isPrebuiltDeck: boolean;
  quantityInDeck: number;
  totalDeckCards: number;
  onAddCard: (card: CardData) => void;
}

export const CardInspectorPanel: React.FC<CardInspectorPanelProps> = ({
  card,
  isPt,
  isPrebuiltDeck,
  quantityInDeck,
  totalDeckCards,
  onAddCard,
}) => (
  <div className="mt-3 pt-3 border-t border-amber-900/50 bg-[#141210]/95 rounded-2xl p-3.5 border border-amber-900/60 shadow-2xl flex flex-col gap-2.5">
    <div className="flex items-center justify-between pb-1 border-b border-amber-900/40">
      <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 font-black flex items-center gap-1">
        [INSPETOR DE CARTAS]
      </span>
      {card.attribute && (
        <span className="px-1.5 py-0.5 rounded bg-[#1c1917] border border-amber-800/60 text-amber-300 font-mono font-black text-[9px]">
          [{card.attribute}]
        </span>
      )}
    </div>

    <div className="relative group mx-auto w-[62%] max-w-[176px] aspect-[2/2.8] rounded-xl border-2 border-amber-600/80 shadow-[0_4px_25px_rgba(0,0,0,0.9)] overflow-hidden bg-[#1c1917]">
      <Card3DShowcase card={card} languagePt={isPt} className="w-full h-full" />
      <div className="pointer-events-none absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-full bg-[#141210]/95 border border-amber-500 text-amber-300 font-mono font-black text-[9px] shadow">
        {quantityInDeck}/3
      </div>
    </div>

    <div className="text-center">
      <h4 className="text-[clamp(11px,1.9vh,14px)] font-black font-serif text-amber-200 leading-snug">
        {isPt ? card.namePt || card.name : card.name}
      </h4>
      {card.namePt && card.namePt !== card.name && (
        <p className="text-[10px] text-stone-400 font-serif italic">{card.name}</p>
      )}
      <div className="flex items-center justify-center gap-1.5 mt-1 text-[9.5px] font-mono text-amber-400/80 flex-wrap">
        <span>{card.type}</span>
        {card.race && <span>• {card.race}</span>}
      </div>
      {card.level !== undefined && card.level > 0 && (
        <div
          className="inline-flex items-center justify-center gap-1.5 mt-1 bg-[#1c1917] border border-amber-900/60 py-0.5 px-2.5 rounded-lg text-amber-400 text-[11px] font-mono font-black"
          title={`Nível ${card.level}`}
        >
          <span>{isPt ? 'NÍVEL' : 'LEVEL'}</span>
          <StarIcon className="w-3 h-3 text-amber-400" />
          <span className="text-amber-300">{card.level}</span>
        </div>
      )}
    </div>

    {isMonsterType(card.type) && card.attack !== undefined && (
      <div className="grid grid-cols-2 gap-1.5 text-center mt-0.5">
        <div className="bg-[#1c1917] border border-emerald-900/60 rounded-lg p-1.5 flex items-center justify-between px-2">
          <span className="inline-flex items-center gap-1 text-[9px] font-mono text-emerald-400/90 uppercase font-black">
            <SwordsIcon className="w-3 h-3" />
            <span>ATK</span>
          </span>
          <span className="text-xs font-black font-mono text-emerald-300 tabular-nums">
            {card.attack}
          </span>
        </div>
        <div className="bg-[#1c1917] border border-stone-800 rounded-lg p-1.5 flex items-center justify-between px-2">
          <span className="inline-flex items-center gap-1 text-[9px] font-mono text-stone-400 uppercase font-black">
            <ShieldIcon className="w-3 h-3" />
            <span>DEF</span>
          </span>
          <span className="text-xs font-black font-mono text-stone-200 tabular-nums">
            {card.defense ?? 0}
          </span>
        </div>
      </div>
    )}

    {isSpellType(card.type) && (
      <div className="bg-emerald-950/80 rounded-lg p-1.5 border border-emerald-700/60 text-center">
        <span className="text-xs font-mono font-black text-emerald-300 uppercase tracking-wider">
          [{isPt ? 'CARTA MÁGICA' : 'SPELL CARD'}
          {card.race ? ` • ${card.race}` : ''}]
        </span>
      </div>
    )}

    {isTrapType(card.type) && (
      <div className="bg-red-950/80 rounded-lg p-1.5 border border-red-700/60 text-center">
        <span className="text-xs font-mono font-black text-red-300 uppercase tracking-wider">
          [{isPt ? 'CARTA ARMADILHA' : 'TRAP CARD'}
          {card.race ? ` • ${card.race}` : ''}]
        </span>
      </div>
    )}

    <div className="bg-[#1c1917] rounded-xl p-2.5 border border-amber-950/60 max-h-24 overflow-y-auto">
      <p className="text-[10px] sm:text-[11px] text-stone-300 leading-relaxed font-sans">
        {isPt ? card.descriptionPt || card.description : card.description}
      </p>
    </div>

    {!isPrebuiltDeck && (
      <button
        onClick={() => onAddCard(card)}
        disabled={quantityInDeck >= DeckService.MAX_COPIES_PER_CARD || totalDeckCards >= 60}
        className={`py-1.5 rounded-xl font-mono font-black text-xs uppercase tracking-wider border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
          quantityInDeck >= DeckService.MAX_COPIES_PER_CARD || totalDeckCards >= 60
            ? 'bg-[#1c1917] border-stone-800 text-stone-600 cursor-not-allowed'
            : 'bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 border-amber-300 shadow-md'
        }`}
      >
        <PlusIcon className="w-3.5 h-3.5" />
        <span>
          {quantityInDeck >= DeckService.MAX_COPIES_PER_CARD
            ? isPt
              ? 'LIMITE 3/3 ATINGIDO'
              : 'MAX 3/3 REACHED'
            : isPt
            ? 'ADICIONAR AO DECK (+1)'
            : 'ADD TO DECK (+1)'}
        </span>
      </button>
    )}
  </div>
);
