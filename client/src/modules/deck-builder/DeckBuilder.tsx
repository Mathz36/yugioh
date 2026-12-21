import React, { useState, useMemo, useCallback, useEffect } from 'react';
import type { CardData } from '@duel/duel-types';
import { type DeckCardEntry, type DeckModel, DeckService } from '@duel/deck-service';
import { getUserSettings } from '../../shared/settings';
import { soundFX } from '../../shared/audio';
import { WebGPUBackdrop } from '../../shared/webgpu';
import {
  AlertTriangleIcon,
  CloseIcon,
  InfoIcon,
  SaveIcon,
  SparklesIcon,
  StarIcon,
  TrashIcon,
} from '../../shared/icons';
import {
  type CardFilterType,
  type CardLevelFilter,
  type CardSortOption,
  getUnlockedDeckBuilderCards,
  isEquipCard,
  isFusionCard,
  isMonsterType,
  isRitualCard,
  isSpellType,
  isTrapType,
  matchesLevelFilter,
  sortCatalogCards,
} from './catalog.utils';
import {
  createNewCustomDeck,
  deleteCustomDeck,
  getAllUserDecks,
  setActiveMainDeck,
  syncUserDecksWithCloud,
  updateCustomDeck,
} from './deck-storage.service';
import { syncFMProgressFromSupabase } from '../../utils/fmProgress';
import { DeckListSidebar } from './components/DeckListSidebar';
import { CardInspectorPanel } from './components/CardInspectorPanel';
import { DeckEditorPanel } from './components/DeckEditorPanel';
import { CatalogBrowserPanel } from './components/CatalogBrowserPanel';

type ToastTone = 'info' | 'star' | 'warning' | 'sparkles' | 'error' | 'trash' | 'save';

interface DeckToast {
  text: string;
  tone: ToastTone;
}

export interface DeckBuilderProps {
  userNickname: string;
  userId?: string;
  isGuest?: boolean;
  onBackToMenu: () => void;
  onOpenShop?: () => void;
}

const renderToastIcon = (tone: ToastTone) => {
  switch (tone) {
    case 'star':
      return <StarIcon className="w-4 h-4 text-amber-400 shrink-0" />;
    case 'warning':
      return <AlertTriangleIcon className="w-4 h-4 text-amber-400 shrink-0" />;
    case 'sparkles':
      return <SparklesIcon className="w-4 h-4 text-emerald-400 shrink-0" />;
    case 'error':
      return <CloseIcon className="w-4 h-4 text-red-400 shrink-0" />;
    case 'trash':
      return <TrashIcon className="w-4 h-4 text-red-400 shrink-0" />;
    case 'save':
      return <SaveIcon className="w-4 h-4 text-emerald-400 shrink-0" />;
    default:
      return <InfoIcon className="w-4 h-4 text-amber-400 shrink-0" />;
  }
};

export const DeckBuilder: React.FC<DeckBuilderProps> = ({
  userNickname,
  userId,
  isGuest = false,
  onBackToMenu,
  onOpenShop,
}) => {
  const settings = getUserSettings(userNickname);
  const isPt = settings.language === 'pt';
  const progressScope = !isGuest ? userId || userNickname : undefined;

  const [progressRevision, setProgressRevision] = useState(0);
  const catalogCards = useMemo(
    () => getUnlockedDeckBuilderCards(progressScope, isGuest),
    [progressScope, isGuest, progressRevision]
  );
  const [decks, setDecks] = useState<DeckModel[]>(() => getAllUserDecks(userNickname));

  useEffect(() => {
    soundFX.setMuted(settings.soundMuted);
  }, [settings.soundMuted]);

  useEffect(() => {
    if (!isGuest && userId && userId !== 'guest') {
      syncUserDecksWithCloud(userId, userNickname).then((synced) => {
        if (Array.isArray(synced) && synced.length > 0) {
          setDecks(synced);
        }
      });
      syncFMProgressFromSupabase(userId, false).then(() => {
        setProgressRevision((r) => r + 1);
      });
    }
  }, [userId, userNickname, isGuest]);

  const initialSelected = useMemo(() => {
    const all = getAllUserDecks(userNickname);
    return all.find((d) => d.isActive) || all[0];
  }, [userNickname]);

  const [selectedDeckId, setSelectedDeckId] = useState<string>(initialSelected.id);
  const [editingName, setEditingName] = useState<string>(initialSelected.name);
  const [editingCards, setEditingCards] = useState<DeckCardEntry[]>(() =>
    initialSelected.cards.map((c) => ({ card: c.card, quantity: c.quantity }))
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterType, setFilterType] = useState<CardFilterType>('ALL');
  const [levelFilter, setLevelFilter] = useState<CardLevelFilter>('ALL');
  const [raceFilter, setRaceFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<CardSortOption>('NAME_ASC');
  const [inspectedCard, setInspectedCard] = useState<CardData | null>(() => catalogCards[0] || null);
  const [toastMessage, setToastMessage] = useState<DeckToast | null>(null);

  const showToast = useCallback((text: string, tone: ToastTone = 'info') => {
    setToastMessage({ text, tone });
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  const selectedDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) || decks[0],
    [decks, selectedDeckId]
  );

  const customDecksCount = useMemo(() => decks.filter((d) => !d.isPrebuilt).length, [decks]);

  const catalogStats = useMemo(() => {
    let monsters = 0;
    let fusions = 0;
    let rituals = 0;
    let spells = 0;
    let equips = 0;
    let traps = 0;
    for (const card of catalogCards) {
      if (isMonsterType(card.type)) monsters += 1;
      if (isFusionCard(card)) fusions += 1;
      if (isRitualCard(card)) rituals += 1;
      if (isSpellType(card.type)) spells += 1;
      if (isEquipCard(card)) equips += 1;
      if (isTrapType(card.type)) traps += 1;
    }
    return { total: catalogCards.length, monsters, fusions, rituals, spells, equips, traps };
  }, [catalogCards]);

  const availableRaces = useMemo(() => {
    const set = new Set<string>();
    for (const card of catalogCards) {
      if (isMonsterType(card.type) && card.race) {
        set.add(card.race);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [catalogCards]);

  const handleSelectDeck = (deck: DeckModel) => {
    setSelectedDeckId(deck.id);
    setEditingName(deck.name);
    setEditingCards(deck.cards.map((c) => ({ card: c.card, quantity: c.quantity })));
    setHasUnsavedChanges(false);
  };

  const handleSetMainDeck = (deckId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const updated = setActiveMainDeck(userNickname, deckId, userId);
    setDecks(updated);
    const target = updated.find((d) => d.id === deckId);
    soundFX.playPlaceCard();
    showToast(
      isPt
        ? `"${target?.name}" definido como seu Deck Principal de Duelo!`
        : `"${target?.name}" set as your Active Main Deck!`,
      'star'
    );
  };

  const handleCreateNewDeck = (cloneCurrent = false) => {
    if (customDecksCount >= DeckService.MAX_USER_DECKS) {
      showToast(
        isPt
          ? `Limite atingido: máximo de ${DeckService.MAX_USER_DECKS} decks personalizados!`
          : `Limit reached: maximum of ${DeckService.MAX_USER_DECKS} custom decks!`,
        'warning'
      );
      return;
    }

    try {
      const baseName = cloneCurrent
        ? `${editingName} (Cópia)`
        : isPt
        ? `Meu Deck #${customDecksCount + 1}`
        : `My Deck #${customDecksCount + 1}`;

      const initialCards = cloneCurrent
        ? editingCards.map((c) => ({ card: c.card, quantity: c.quantity }))
        : [];

      const { decks: updatedDecks, createdDeck } = createNewCustomDeck(
        userNickname,
        baseName,
        initialCards,
        userId
      );

      setDecks(updatedDecks);
      setSelectedDeckId(createdDeck.id);
      setEditingName(createdDeck.name);
      setEditingCards(createdDeck.cards.map((c) => ({ card: c.card, quantity: c.quantity })));
      setHasUnsavedChanges(false);
      soundFX.playPlaceCard();
      showToast(
        isPt
          ? `Novo deck "${createdDeck.name}" criado e definido como Principal!`
          : `New deck "${createdDeck.name}" created and set as Main!`,
        'sparkles'
      );
    } catch (err: any) {
      showToast(err.message || 'Erro ao criar deck', 'error');
    }
  };

  const handleDeleteCustomDeck = (deck: DeckModel, e: React.MouseEvent) => {
    e.stopPropagation();
    if (deck.isPrebuilt) return;
    const updated = deleteCustomDeck(userNickname, deck.id, userId);
    setDecks(updated);
    if (selectedDeckId === deck.id) {
      const fallback = updated.find((d) => d.isActive) || updated[0];
      handleSelectDeck(fallback);
    }
    showToast(isPt ? `Deck "${deck.name}" removido.` : `Deck "${deck.name}" deleted.`, 'trash');
  };

  const deckStats = useMemo(() => {
    let total = 0;
    let monsters = 0;
    let spells = 0;
    let traps = 0;
    for (const entry of editingCards) {
      total += entry.quantity;
      if (isMonsterType(entry.card.type)) monsters += entry.quantity;
      else if (isSpellType(entry.card.type)) spells += entry.quantity;
      else if (isTrapType(entry.card.type)) traps += entry.quantity;
    }
    return { total, monsters, spells, traps };
  }, [editingCards]);

  const cardQuantityMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of editingCards) {
      map.set(entry.card.id, entry.quantity);
    }
    return map;
  }, [editingCards]);

  const getCardQuantityInDeck = useCallback(
    (cardId: string): number => cardQuantityMap.get(cardId) || 0,
    [cardQuantityMap]
  );

  const handleAddCardToDeck = useCallback(
    (card: CardData) => {
      setInspectedCard(card);

      if (selectedDeck.isPrebuilt) {
        showToast(
          isPt
            ? 'Decks Clássicos são fixos. Clique em "+ Novo" para montar ou clonar seu próprio deck!'
            : 'Classic Decks are locked. Click "+ New" to build or clone your own custom deck!',
          'info'
        );
        return;
      }

      if (deckStats.total >= 60) {
        showToast(
          isPt
            ? 'O deck já atingiu o limite máximo de 60 cartas!'
            : 'Deck has reached the maximum limit of 60 cards!',
          'warning'
        );
        return;
      }

      const currentQty = getCardQuantityInDeck(card.id);
      if (currentQty >= DeckService.MAX_COPIES_PER_CARD) {
        showToast(
          isPt
            ? `Limite de ${DeckService.MAX_COPIES_PER_CARD} cópias por carta atingido para "${card.namePt || card.name}"!`
            : `Maximum of ${DeckService.MAX_COPIES_PER_CARD} copies reached for "${card.name}"!`,
          'warning'
        );
        return;
      }

      soundFX.playPlaceCard();
      setEditingCards((prev) => {
        const exists = prev.find((e) => e.card.id === card.id);
        if (exists) {
          return prev.map((e) =>
            e.card.id === card.id ? { ...e, quantity: e.quantity + 1 } : e
          );
        }
        return [...prev, { card, quantity: 1 }];
      });
      setHasUnsavedChanges(true);
    },
    [selectedDeck.isPrebuilt, deckStats.total, getCardQuantityInDeck, isPt, showToast]
  );

  const handleRemoveCardFromDeck = useCallback(
    (card: CardData, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      setInspectedCard(card);

      if (selectedDeck.isPrebuilt) {
        showToast(
          isPt
            ? 'Decks Clássicos são fixos. Crie um Novo Deck personalizado para editar cartas!'
            : 'Classic Decks are locked. Create a New Custom Deck to edit cards!',
          'info'
        );
        return;
      }

      const currentQty = getCardQuantityInDeck(card.id);
      if (currentQty <= 0) return;

      soundFX.playPlaceCard();
      setEditingCards((prev) =>
        prev
          .map((entry) =>
            entry.card.id === card.id ? { ...entry, quantity: entry.quantity - 1 } : entry
          )
          .filter((entry) => entry.quantity > 0)
      );
      setHasUnsavedChanges(true);
    },
    [selectedDeck.isPrebuilt, getCardQuantityInDeck, isPt, showToast]
  );

  const handleSaveDeck = () => {
    if (selectedDeck.isPrebuilt) {
      handleCreateNewDeck(true);
      return;
    }

    try {
      const updatedModel: DeckModel = {
        ...selectedDeck,
        name: editingName.trim() || 'Deck Personalizado',
        cards: editingCards,
      };
      const updatedList = updateCustomDeck(userNickname, updatedModel, userId);
      setDecks(updatedList);
      setHasUnsavedChanges(false);
      soundFX.playPlaceCard();
      showToast(
        isPt
          ? `Deck "${updatedModel.name}" (${deckStats.total} cartas) salvo com sucesso!`
          : `Deck "${updatedModel.name}" (${deckStats.total} cards) saved successfully!`,
        'save'
      );
    } catch (err: any) {
      showToast(err.message || 'Erro ao salvar deck', 'error');
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = catalogCards.filter((card) => {
      if (filterType === 'MONSTER' && !isMonsterType(card.type)) return false;
      if (filterType === 'FUSION' && !isFusionCard(card)) return false;
      if (filterType === 'RITUAL' && !isRitualCard(card)) return false;
      if (filterType === 'SPELL' && !isSpellType(card.type)) return false;
      if (filterType === 'EQUIP' && !isEquipCard(card)) return false;
      if (filterType === 'TRAP' && !isTrapType(card.type)) return false;

      if (!matchesLevelFilter(card.level, levelFilter)) return false;
      if (raceFilter !== 'ALL' && card.race !== raceFilter) return false;

      if (!q) return true;
      return (
        card.name.toLowerCase().includes(q) ||
        (card.namePt || '').toLowerCase().includes(q) ||
        (card.description || '').toLowerCase().includes(q) ||
        (card.descriptionPt || '').toLowerCase().includes(q) ||
        (card.race || '').toLowerCase().includes(q) ||
        (card.attribute || '').toLowerCase().includes(q) ||
        String(card.id).includes(q)
      );
    });
    return sortCatalogCards(filtered, sortBy);
  }, [catalogCards, searchQuery, filterType, levelFilter, raceFilter, sortBy]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setFilterType('ALL');
    setLevelFilter('ALL');
    setRaceFilter('ALL');
    setSortBy('NAME_ASC');
  };

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#0c0a09] select-none text-stone-100 font-sans relative">
      <WebGPUBackdrop variant="deck" className="z-0 opacity-30" />

      {toastMessage && (
        <div className="fixed top-[2%] left-1/2 -translate-x-1/2 z-50 animate-bounce pointer-events-none max-w-[90%]">
          <div className="bg-[#141210]/95 border-2 border-amber-800/80 text-amber-200 px-4 py-1.5 rounded-full shadow-[0_8px_35px_rgba(0,0,0,0.92)] backdrop-blur-md font-mono font-bold text-[clamp(10px,1.7vh,13px)] tracking-wide flex items-center gap-2">
            {renderToastIcon(toastMessage.tone)}
            <span>{toastMessage.text}</span>
          </div>
        </div>
      )}

      <aside className="relative w-[30%] min-w-[205px] max-w-[384px] bg-[#141210]/95 border-r border-amber-900/60 flex flex-col justify-between p-[clamp(8px,1.8vh,16px)] safe-pad-left shadow-[5px_0_30px_rgba(0,0,0,0.85)] z-20 shrink-0 overflow-y-auto backdrop-blur-md">
        <DeckListSidebar
          isPt={isPt}
          userNickname={userNickname}
          decks={decks}
          selectedDeckId={selectedDeckId}
          customDecksCount={customDecksCount}
          onBackToMenu={onBackToMenu}
          onCreateNewDeck={handleCreateNewDeck}
          onSelectDeck={handleSelectDeck}
          onDeleteCustomDeck={handleDeleteCustomDeck}
          onSetMainDeck={handleSetMainDeck}
        />

        {inspectedCard && (
          <CardInspectorPanel
            card={inspectedCard}
            isPt={isPt}
            isPrebuiltDeck={selectedDeck.isPrebuilt}
            quantityInDeck={getCardQuantityInDeck(inspectedCard.id)}
            totalDeckCards={deckStats.total}
            onAddCard={handleAddCardToDeck}
          />
        )}
      </aside>

      <section className="relative z-10 w-[70%] flex-1 flex flex-col h-full overflow-hidden p-[clamp(6px,1.8vh,20px)] safe-pad-right gap-[clamp(6px,1.5vh,14px)]">
        <DeckEditorPanel
          isPt={isPt}
          selectedDeck={selectedDeck}
          editingName={editingName}
          editingCards={editingCards}
          deckStats={deckStats}
          hasUnsavedChanges={hasUnsavedChanges}
          onNameChange={(nextName) => {
            setEditingName(nextName);
            setHasUnsavedChanges(true);
          }}
          onSetMainDeck={(deckId) => handleSetMainDeck(deckId)}
          onSaveDeck={handleSaveDeck}
          onRemoveCard={(card) => handleRemoveCardFromDeck(card)}
          onInspectCard={setInspectedCard}
        />

        <CatalogBrowserPanel
          isPt={isPt}
          totalCatalogCount={catalogCards.length}
          filteredCatalog={filteredCatalog}
          catalogStats={catalogStats}
          searchQuery={searchQuery}
          filterType={filterType}
          levelFilter={levelFilter}
          raceFilter={raceFilter}
          availableRaces={availableRaces}
          sortBy={sortBy}
          inspectedCardId={inspectedCard?.id}
          isPrebuiltDeck={selectedDeck.isPrebuilt}
          getCardQuantityInDeck={getCardQuantityInDeck}
          onSearchChange={setSearchQuery}
          onFilterChange={setFilterType}
          onLevelFilterChange={setLevelFilter}
          onRaceFilterChange={setRaceFilter}
          onSortChange={setSortBy}
          onResetFilters={handleResetFilters}
          onOpenShop={onOpenShop}
          onInspectCard={setInspectedCard}
          onAddCard={handleAddCardToDeck}
          onRemoveCard={handleRemoveCardFromDeck}
        />
      </section>
    </div>
  );
};
