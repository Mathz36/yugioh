import React from 'react';
import type { CardData } from '@duel/duel-types';
import { DeckService } from '@duel/deck-service';
import {
  CloseIcon,
  MillenniumEyeIcon,
  MinusIcon,
  PlusIcon,
  SearchIcon,
} from '../../../shared/icons';
import {
  type CardFilterType,
  type CardLevelFilter,
  type CardSortOption,
  isFusionCard,
  isMonsterType,
  isRitualCard,
  isSpellType,
  localizeCardRace,
} from '../catalog.utils';
import { getCardBackDataUrl } from '../../../shared/card-3d';

export interface CatalogStatsSummary {
  total: number;
  monsters: number;
  fusions: number;
  rituals: number;
  spells: number;
  equips: number;
  traps: number;
}

export interface CatalogBrowserPanelProps {
  isPt: boolean;
  totalCatalogCount: number;
  filteredCatalog: CardData[];
  catalogStats: CatalogStatsSummary;
  searchQuery: string;
  filterType: CardFilterType;
  levelFilter: CardLevelFilter;
  raceFilter: string;
  availableRaces: string[];
  sortBy: CardSortOption;
  inspectedCardId?: string;
  isPrebuiltDeck: boolean;
  getCardQuantityInDeck: (cardId: string) => number;
  onSearchChange: (q: string) => void;
  onFilterChange: (filter: CardFilterType) => void;
  onLevelFilterChange: (level: CardLevelFilter) => void;
  onRaceFilterChange: (race: string) => void;
  onSortChange: (sort: CardSortOption) => void;
  onResetFilters: () => void;
  onOpenShop?: () => void;
  onInspectCard: (card: CardData) => void;
  onAddCard: (card: CardData) => void;
  onRemoveCard: (card: CardData, e?: React.MouseEvent) => void;
}

const LEVEL_OPTIONS: CardLevelFilter[] = ['ALL', '1', '2', '3', '4', '5', '6', '7', '8', '9+'];

export const CatalogBrowserPanel: React.FC<CatalogBrowserPanelProps> = ({
  isPt,
  totalCatalogCount,
  filteredCatalog,
  catalogStats,
  searchQuery,
  filterType,
  levelFilter,
  raceFilter,
  availableRaces,
  sortBy,
  inspectedCardId,
  isPrebuiltDeck,
  getCardQuantityInDeck,
  onSearchChange,
  onFilterChange,
  onLevelFilterChange,
  onRaceFilterChange,
  onSortChange,
  onResetFilters,
  onOpenShop,
  onInspectCard,
  onAddCard,
  onRemoveCard,
}) => (
  <div className="flex-1 bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(8px,1.6vh,14px)] shadow-xl flex flex-col gap-2 overflow-hidden backdrop-blur-md">
    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-900/50">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <MillenniumEyeIcon className="w-5 h-4 text-amber-400 shrink-0" />
          <h2 className="text-[clamp(11px,2vh,16px)] font-black font-serif text-amber-300 uppercase tracking-wider">
            {isPt ? 'Baú / Inventário' : 'Chest / Inventory'}
          </h2>
        </div>

        <div className="px-2 py-0.5 rounded-full bg-[#1c1917] border border-amber-800/60 shadow flex items-center gap-1.5">
          <span className="text-[clamp(8.5px,1.35vh,10px)] font-mono font-black text-amber-200">
            {isPt
              ? `${totalCatalogCount} cartas • ${filteredCatalog.length} exibidas`
              : `${totalCatalogCount} cards • ${filteredCatalog.length} shown`}
          </span>
        </div>

        {onOpenShop && (
          <button
            type="button"
            onClick={onOpenShop}
            className="px-2.5 py-0.5 rounded-full bg-amber-950/80 hover:bg-amber-900/80 border border-amber-600/70 text-[10px] font-mono font-black text-amber-300 transition-colors cursor-pointer"
          >
            {isPt ? '★ Abrir Loja' : '★ Open Shop'}
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 flex-1 max-w-sm min-w-[160px]">
        <div className="relative w-full">
          <SearchIcon className="w-3.5 h-3.5 text-amber-500/70 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              isPt
                ? 'Buscar por nome, tipo ou efeito...'
                : 'Search by name, type or effect...'
            }
            className="w-full pl-8 pr-7 py-1 rounded-xl bg-[#1c1917] border border-amber-900/60 focus:border-amber-400 text-[clamp(10px,1.55vh,12px)] text-stone-100 placeholder-stone-600 focus:outline-none font-mono shadow-inner"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-white cursor-pointer p-0.5"
              title={isPt ? 'Limpar busca' : 'Clear search'}
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'ALL', labelPt: 'Todas', labelEn: 'All', count: catalogStats.total },
              { id: 'MONSTER', labelPt: 'Monstros', labelEn: 'Monsters', count: catalogStats.monsters },
              { id: 'FUSION', labelPt: 'Fusão', labelEn: 'Fusion', count: catalogStats.fusions },
              { id: 'RITUAL', labelPt: 'Ritual', labelEn: 'Ritual', count: catalogStats.rituals },
              { id: 'SPELL', labelPt: 'Magias', labelEn: 'Spells', count: catalogStats.spells },
              { id: 'EQUIP', labelPt: 'Equipamentos', labelEn: 'Equips', count: catalogStats.equips },
              { id: 'TRAP', labelPt: 'Armadilhas', labelEn: 'Traps', count: catalogStats.traps },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => onFilterChange(tab.id)}
              className={`px-2 py-1 rounded-xl text-[11px] font-mono font-bold flex items-center gap-1 transition-all cursor-pointer border ${
                filterType === tab.id
                  ? 'bg-amber-400 text-stone-950 border-amber-300 shadow font-black scale-[1.02]'
                  : 'bg-[#1c1917] hover:bg-[#292524] text-stone-300 border border-amber-900/60'
              }`}
            >
              <span>{isPt ? tab.labelPt : tab.labelEn}</span>
              <span
                className={`text-[9.5px] font-mono px-1 rounded ${
                  filterType === tab.id
                    ? 'bg-black/30 text-stone-950 font-bold'
                    : 'bg-[#292524] text-amber-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
          <select
            aria-label={isPt ? 'Filtrar por estrelas' : 'Filter by stars'}
            value={levelFilter}
            onChange={(e) => onLevelFilterChange(e.target.value as CardLevelFilter)}
            className="px-2 py-1 rounded-lg bg-[#1c1917] border border-amber-900/60 text-amber-200 focus:border-amber-400 outline-none"
          >
            {LEVEL_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'ALL' ? (isPt ? 'Estrelas: Todas' : 'Stars: All') : `${opt} ★`}
              </option>
            ))}
          </select>

          <select
            aria-label={isPt ? 'Filtrar por raça' : 'Filter by race'}
            value={raceFilter}
            onChange={(e) => onRaceFilterChange(e.target.value)}
            className="px-2 py-1 rounded-lg bg-[#1c1917] border border-amber-900/60 text-stone-200 focus:border-amber-400 outline-none"
          >
            <option value="ALL">{isPt ? 'Raça: Todas' : 'Race: All'}</option>
            {availableRaces.map((race) => (
              <option key={race} value={race}>
                {localizeCardRace(race, isPt)}
              </option>
            ))}
          </select>

          <select
            aria-label={isPt ? 'Ordenar cartas' : 'Sort cards'}
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as CardSortOption)}
            className="px-2 py-1 rounded-lg bg-[#1c1917] border border-amber-900/60 text-stone-200 focus:border-amber-400 outline-none"
          >
            <option value="NAME_ASC">{isPt ? 'Nome (A-Z)' : 'Name (A-Z)'}</option>
            <option value="ATK_DESC">{isPt ? 'Maior ATK' : 'Highest ATK'}</option>
            <option value="DEF_DESC">{isPt ? 'Maior DEF' : 'Highest DEF'}</option>
            <option value="LEVEL_DESC">{isPt ? 'Mais Estrelas ★' : 'Highest Stars'}</option>
          </select>
        </div>
      </div>
    </div>

    <div className="flex-1 overflow-y-auto pr-1 scroll-smooth">
      {filteredCatalog.length === 0 ? (
        <div className="h-44 flex flex-col items-center justify-center text-stone-400 border border-dashed border-amber-900/50 rounded-xl bg-[#1c1917]/50 gap-2 font-mono text-xs">
          <p>
            {isPt
              ? '[Nenhuma carta encontrada com o filtro e busca atuais.]'
              : '[No cards found matching your search and filter criteria.]'}
          </p>
          <button
            onClick={onResetFilters}
            className="px-3 py-1 bg-[#1c1917] hover:bg-[#292524] text-amber-300 rounded-lg text-xs font-mono font-bold border border-amber-800/60 cursor-pointer"
          >
            {isPt ? '[Limpar Filtros]' : '[Clear Filters]'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
          {filteredCatalog.map((card) => {
            const qtyInDeck = getCardQuantityInDeck(card.id);
            const isMaxed = qtyInDeck >= DeckService.MAX_COPIES_PER_CARD;
            const displayName = isPt ? card.namePt || card.name : card.name;
            const isInspected = inspectedCardId === card.id;

            return (
              <div
                key={card.id}
                style={{ contentVisibility: 'auto', containIntrinsicSize: '140px 220px' }}
                onMouseEnter={() => onInspectCard(card)}
                onClick={() => onAddCard(card)}
                className={`group rounded-xl overflow-hidden bg-[#1c1917] border-2 flex flex-col justify-between transition-all cursor-pointer hover:-translate-y-0.5 shadow-md ${
                  isInspected
                    ? 'border-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.5)] ring-1 ring-amber-300'
                    : qtyInDeck > 0
                    ? 'border-amber-600/70 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
                    : 'border-stone-800 hover:border-amber-700/70'
                }`}
              >
                <div className="relative">
                  <img
                    src={card.imageUrl || getCardBackDataUrl()}
                    alt={displayName}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (target.dataset.fallbackApplied) return;
                      target.dataset.fallbackApplied = '1';
                      target.src = getCardBackDataUrl();
                    }}
                    className="w-full aspect-[2/2.8] object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />

                  {card.level > 0 && (
                    <div className="absolute top-1 left-1 px-1 py-0.5 rounded bg-[#141210]/90 border border-amber-800/70 text-amber-300 font-mono text-[8.5px] font-bold leading-none">
                      {card.level}★
                    </div>
                  )}

                  {isFusionCard(card) && (
                    <div className="absolute top-1 right-1 px-1 py-0.5 rounded bg-purple-950/90 border border-purple-500/80 text-purple-200 font-mono text-[8px] font-bold uppercase leading-none">
                      {isPt ? 'Fusão' : 'Fusion'}
                    </div>
                  )}

                  {!isFusionCard(card) && isRitualCard(card) && (
                    <div className="absolute top-1 right-1 px-1 py-0.5 rounded bg-sky-950/95 border border-sky-400/85 text-sky-200 font-mono text-[8px] font-bold uppercase leading-none">
                      Ritual
                    </div>
                  )}

                  <div
                    className={`absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full font-mono font-black text-[clamp(7.5px,1.25vh,9.5px)] border shadow-md leading-none ${
                      isMaxed
                        ? 'bg-amber-400 text-stone-950 border-amber-300'
                        : qtyInDeck > 0
                        ? 'bg-emerald-950/90 text-emerald-300 border-emerald-400'
                        : 'bg-[#141210]/90 text-stone-300 border-stone-600'
                    }`}
                  >
                    {qtyInDeck}/{DeckService.MAX_COPIES_PER_CARD}
                  </div>

                  {card.attribute && (
                    <div className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-[#141210]/90 border border-amber-800/60 text-amber-300 font-mono text-[clamp(6.5px,1.05vh,8px)] font-bold leading-none">
                      {card.attribute}
                    </div>
                  )}
                </div>

                <div className="p-2 flex flex-col gap-1 bg-[#141210] border-t border-stone-800">
                  <div
                    className="text-[11px] font-serif font-bold text-amber-100 truncate"
                    title={displayName}
                  >
                    {displayName}
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono text-stone-400">
                    <span className="truncate pr-1">
                      {isMonsterType(card.type) && card.attack !== undefined
                        ? `${card.attack}/${card.defense ?? 0}`
                        : isSpellType(card.type)
                        ? isPt
                          ? 'Magia'
                          : 'Spell'
                        : isPt
                        ? 'Armadilha'
                        : 'Trap'}
                    </span>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={(e) => onRemoveCard(card, e)}
                        disabled={qtyInDeck === 0 || isPrebuiltDeck}
                        className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${
                          qtyInDeck === 0 || isPrebuiltDeck
                            ? 'bg-[#1c1917] border-stone-800 text-stone-600 cursor-not-allowed'
                            : 'bg-red-950/80 hover:bg-red-600 text-red-200 hover:text-white border-red-700/60 cursor-pointer'
                        }`}
                        title={isPt ? 'Remover 1 cópia' : 'Remove 1 copy'}
                      >
                        <MinusIcon className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => onAddCard(card)}
                        disabled={isMaxed || isPrebuiltDeck}
                        className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${
                          isMaxed || isPrebuiltDeck
                            ? 'bg-[#1c1917] border-stone-800 text-stone-600 cursor-not-allowed'
                            : 'bg-emerald-950/80 hover:bg-emerald-500 text-emerald-200 hover:text-stone-950 border-emerald-600/60 cursor-pointer'
                        }`}
                        title={isPt ? 'Adicionar 1 cópia' : 'Add 1 copy'}
                      >
                        <PlusIcon className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  </div>
);
