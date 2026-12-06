import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { CardData } from '@duel/duel-types';
import { DeckCardEntry, DeckModel, DeckService } from '@duel/deck-service';
import {
  getAllUserDecks,
  setActiveMainDeck,
  createNewCustomDeck,
  updateCustomDeck,
  deleteCustomDeck,
  syncUserDecksWithCloud,
  getCatalogWithChestCards,
  CardFilterType,
  isMonsterType,
  isSpellType,
  isTrapType,
} from '../utils/deckStorage';
import { getUserSettings } from '../utils/settings';
import { soundFX } from '../utils/soundFX';
import { WebGPUBackdrop } from './duel3d/WebGPUBackdrop';
import { Card3DShowcase } from './duel3d/Card3DShowcase';
import {
  ArrowLeftIcon,
  PlusIcon,
  MinusIcon,
  DeckCardsIcon,
  StarIcon,
  TrashIcon,
  SaveIcon,
  CloseIcon,
  MillenniumEyeIcon,
  AlertTriangleIcon,
  SparklesIcon,
  InfoIcon,
  ChevronRightIcon,
  SwordsIcon,
  ShieldIcon,
  SearchIcon,
} from './icons/HudIcons';

type ToastTone = 'info' | 'star' | 'warning' | 'sparkles' | 'error' | 'trash' | 'save';

interface DeckToast {
  text: string;
  tone: ToastTone;
}

export interface DeckBuilderProps {
  userNickname: string;
  userId?: string;
  onBackToMenu: () => void;
}

export const DeckBuilder: React.FC<DeckBuilderProps> = ({ userNickname, userId, onBackToMenu }) => {
  const settings = getUserSettings(userNickname);
  const isPt = settings.language === 'pt';

  // Complete Onda 1 Catalog (493 cards with classic fallback) plus Free Duel chest cards
  const catalogCards = useMemo(() => getCatalogWithChestCards(userNickname), [userNickname]);
  const [decks, setDecks] = useState<DeckModel[]>(() => getAllUserDecks(userNickname));

  useEffect(() => {
    soundFX.setMuted(settings.soundMuted);
  }, [settings.soundMuted]);

  useEffect(() => {
    if (userId && userId !== 'guest') {
      syncUserDecksWithCloud(userId, userNickname).then((synced) => {
        if (Array.isArray(synced) && synced.length > 0) {
          setDecks(synced);
        }
      });
    }
  }, [userId, userNickname]);

  // Initial selected deck is the currently active main deck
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

  // Filters for Card Catalog
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterType, setFilterType] = useState<CardFilterType>('ALL');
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

  const customDecksCount = useMemo(
    () => decks.filter((d) => !d.isPrebuilt).length,
    [decks]
  );

  // Catalog Category Statistics for Quick Filters
  const catalogStats = useMemo(() => {
    let monsters = 0;
    let spells = 0;
    let traps = 0;
    for (const card of catalogCards) {
      if (isMonsterType(card.type)) monsters += 1;
      else if (isSpellType(card.type)) spells += 1;
      else if (isTrapType(card.type)) traps += 1;
    }
    return {
      total: catalogCards.length,
      monsters,
      spells,
      traps,
    };
  }, [catalogCards]);

  // Select a deck from the left sidebar
  const handleSelectDeck = (deck: DeckModel) => {
    setSelectedDeckId(deck.id);
    setEditingName(deck.name);
    setEditingCards(deck.cards.map((c) => ({ card: c.card, quantity: c.quantity })));
    setHasUnsavedChanges(false);
  };

  // Set a deck as Active Main Deck (Principal)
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

  // Create a new custom deck (up to 3 custom decks)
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

  // Delete a custom deck
  const handleDeleteCustomDeck = (deck: DeckModel, e: React.MouseEvent) => {
    e.stopPropagation();
    if (deck.isPrebuilt) return;
    const updated = deleteCustomDeck(userNickname, deck.id, userId);
    setDecks(updated);
    if (selectedDeckId === deck.id) {
      const fallback = updated.find((d) => d.isActive) || updated[0];
      handleSelectDeck(fallback);
    }
    showToast(
      isPt
        ? `Deck "${deck.name}" removido.`
        : `Deck "${deck.name}" deleted.`,
      'trash'
    );
  };

  // Total cards & breakdown in current editing deck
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

  // Fast Map lookup for current quantity of a card in editingCards
  const cardQuantityMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of editingCards) {
      map.set(entry.card.id, entry.quantity);
    }
    return map;
  }, [editingCards]);

  const getCardQuantityInDeck = useCallback(
    (cardId: string): number => {
      return cardQuantityMap.get(cardId) || 0;
    },
    [cardQuantityMap]
  );

  // Add 1 copy of a card to the editing deck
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

  // Remove 1 copy of a card from the editing deck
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
            entry.card.id === card.id
              ? { ...entry, quantity: entry.quantity - 1 }
              : entry
          )
          .filter((entry) => entry.quantity > 0)
      );
      setHasUnsavedChanges(true);
    },
    [selectedDeck.isPrebuilt, getCardQuantityInDeck, isPt, showToast]
  );

  // Save current deck
  const handleSaveDeck = () => {
    if (selectedDeck.isPrebuilt) {
      // Offer quick clone if user clicks Save on a prebuilt deck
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

  // Instant Filtered catalog cards with memoization
  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogCards.filter((card) => {
      if (filterType === 'MONSTER' && !isMonsterType(card.type)) return false;
      if (filterType === 'SPELL' && !isSpellType(card.type)) return false;
      if (filterType === 'TRAP' && !isTrapType(card.type)) return false;

      if (!q) return true;
      const nameEn = card.name.toLowerCase();
      const namePt = (card.namePt || '').toLowerCase();
      const descEn = (card.description || '').toLowerCase();
      const descPt = (card.descriptionPt || '').toLowerCase();
      const race = (card.race || '').toLowerCase();
      const attr = (card.attribute || '').toLowerCase();
      return (
        nameEn.includes(q) ||
        namePt.includes(q) ||
        descEn.includes(q) ||
        descPt.includes(q) ||
        race.includes(q) ||
        attr.includes(q)
      );
    });
  }, [catalogCards, searchQuery, filterType]);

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

  return (
    <div className="ygo-deck-screen flex h-[100dvh] w-full overflow-hidden bg-[#0c0a09] select-none text-stone-100 font-sans relative">
      {/* Camada 3D WebGPU no Fundo do Construtor de Decks */}
      <WebGPUBackdrop variant="deck" className="z-0 opacity-30" />

      {/* Toast Notification (100% SVG icons) */}
      {toastMessage && (
        <div className="fixed top-[2%] left-1/2 -translate-x-1/2 z-50 animate-bounce pointer-events-none max-w-[90%]">
          <div className="bg-[#141210]/95 border-2 border-amber-800/80 text-amber-200 px-4 py-1.5 rounded-full shadow-[0_8px_35px_rgba(0,0,0,0.92)] backdrop-blur-md font-mono font-bold text-[clamp(10px,1.7vh,13px)] tracking-wide flex items-center gap-2">
            {renderToastIcon(toastMessage.tone)}
            <span>{toastMessage.text}</span>
          </div>
        </div>
      )}

      {/* =====================================================================
          LADO ESQUERDO: LISTA DE DECKS + INSPETOR LATERAL (PROPORCIONAL POR %)
         ===================================================================== */}
      <aside className="ygo-deck-sidebar relative w-[30%] min-w-[205px] max-w-[384px] bg-[#141210]/95 border-r border-amber-900/60 flex flex-col justify-between p-[clamp(8px,1.8vh,16px)] safe-pad-left shadow-[5px_0_30px_rgba(0,0,0,0.85)] z-20 shrink-0 overflow-y-auto backdrop-blur-md">
        <div className="space-y-[clamp(6px,1.5vh,14px)]">
          {/* Header e Botão Voltar ao Menu */}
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

          {/* Botões de Ação: Novo Deck e Clonar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-amber-400/80 px-1">
              <span>{isPt ? '[SEUS DECKS]' : '[YOUR DECKS]'}</span>
              <span className="text-amber-300 font-bold">
                {isPt
                  ? `Slots: ${customDecksCount}/${DeckService.MAX_USER_DECKS}`
                  : `Slots: ${customDecksCount}/${DeckService.MAX_USER_DECKS}`}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => handleCreateNewDeck(false)}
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
                onClick={() => handleCreateNewDeck(true)}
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

          {/* Lista Compacta de Decks (Pré-montados e Personalizados) */}
          <div className="space-y-2 max-h-[22vh] overflow-y-auto pr-1">
            {decks.map((deck) => {
              const isSelected = deck.id === selectedDeckId;
              const cardCount = deck.cards.reduce((acc, c) => acc + c.quantity, 0);

              return (
                <div
                  key={deck.id}
                  onClick={() => handleSelectDeck(deck)}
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

                    {/* Botão Excluir para Decks Personalizados */}
                    {!deck.isPrebuilt && (
                      <button
                        onClick={(e) => handleDeleteCustomDeck(deck, e)}
                        className="p-1 rounded text-stone-400 hover:text-red-400 hover:bg-red-950/60 transition-colors cursor-pointer"
                        title={isPt ? 'Excluir Deck Personalizado' : 'Delete Custom Deck'}
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Ação Inferior do Card de Deck: Definir como Principal */}
                  <div className="mt-2 pt-1.5 border-t border-stone-800/80 flex items-center justify-between">
                    <button
                      onClick={(e) => handleSetMainDeck(deck.id, e)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-black flex items-center gap-1 transition-all cursor-pointer ${
                        deck.isActive
                          ? 'bg-amber-400 text-stone-950 shadow font-black'
                          : 'bg-[#1c1917] hover:bg-amber-500/20 text-amber-300 border border-amber-700/60'
                      }`}
                    >
                      <StarIcon className={`w-3 h-3 ${deck.isActive ? 'text-stone-950 fill-stone-950' : 'text-amber-400'}`} />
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

        {/* =====================================================================
            INSPETOR LATERAL AMPLIADO: ARTE EM DESTAQUE E ATRIBUTOS COMPLETOS
           ===================================================================== */}
        {inspectedCard && (
          <div className="mt-3 pt-3 border-t border-amber-900/50 bg-[#141210]/95 rounded-2xl p-3.5 border border-amber-900/60 shadow-2xl flex flex-col gap-2.5">
            <div className="flex items-center justify-between pb-1 border-b border-amber-900/40">
              <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 font-black flex items-center gap-1">
                [INSPETOR DE CARTAS]
              </span>
              {inspectedCard.attribute && (
                <span className="px-1.5 py-0.5 rounded bg-[#1c1917] border border-amber-800/60 text-amber-300 font-mono font-black text-[9px]">
                  [{inspectedCard.attribute}]
                </span>
              )}
            </div>

            {/* Arte Ampliada com Moldura Dourada (Proporcional por % para Mobile Horizontal) */}
            <div className="relative group mx-auto w-[62%] max-w-[176px] aspect-[2/2.8] rounded-xl border-2 border-amber-600/80 shadow-[0_4px_25px_rgba(0,0,0,0.9)] overflow-hidden bg-[#1c1917]">
              <Card3DShowcase
                card={inspectedCard}
                languagePt={isPt}
                className="w-full h-full"
              />
              {/* Badge com quantidade no deck em edição */}
              <div className="pointer-events-none absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-full bg-[#141210]/95 border border-amber-500 text-amber-300 font-mono font-black text-[9px] shadow">
                {getCardQuantityInDeck(inspectedCard.id)}/3
              </div>
            </div>

            {/* Nome da Carta & Tipo / Raça */}
            <div className="text-center">
              <h4 className="text-[clamp(11px,1.9vh,14px)] font-black font-serif text-amber-200 leading-snug">
                {isPt ? inspectedCard.namePt || inspectedCard.name : inspectedCard.name}
              </h4>
              {inspectedCard.namePt && inspectedCard.namePt !== inspectedCard.name && (
                <p className="text-[10px] text-stone-400 font-serif italic">
                  {inspectedCard.name}
                </p>
              )}
              <div className="flex items-center justify-center gap-1.5 mt-1 text-[9.5px] font-mono text-amber-400/80 flex-wrap">
                <span>{inspectedCard.type}</span>
                {inspectedCard.race && <span>• {inspectedCard.race}</span>}
              </div>
              {/* Estrelas de Nível SVG para Monstros */}
              {inspectedCard.level !== undefined && inspectedCard.level > 0 && (
                <div className="inline-flex items-center justify-center gap-1.5 mt-1 bg-[#1c1917] border border-amber-900/60 py-0.5 px-2.5 rounded-lg text-amber-400 text-[11px] font-mono font-black" title={`Nível ${inspectedCard.level}`}>
                  <span>{isPt ? 'NÍVEL' : 'LEVEL'}</span>
                  <StarIcon className="w-3 h-3 text-amber-400" />
                  <span className="text-amber-300">{inspectedCard.level}</span>
                </div>
              )}
            </div>

            {/* Caixa de ATK / DEF em Destaque com SVG (Apenas para Monstros) */}
            {isMonsterType(inspectedCard.type) && inspectedCard.attack !== undefined && (
              <div className="grid grid-cols-2 gap-1.5 text-center mt-0.5">
                <div className="bg-[#1c1917] border border-emerald-900/60 rounded-lg p-1.5 flex items-center justify-between px-2">
                  <span className="inline-flex items-center gap-1 text-[9px] font-mono text-emerald-400/90 uppercase font-black">
                    <SwordsIcon className="w-3 h-3" />
                    <span>ATK</span>
                  </span>
                  <span className="text-xs font-black font-mono text-emerald-300 tabular-nums">
                    {inspectedCard.attack}
                  </span>
                </div>
                <div className="bg-[#1c1917] border border-stone-800 rounded-lg p-1.5 flex items-center justify-between px-2">
                  <span className="inline-flex items-center gap-1 text-[9px] font-mono text-stone-400 uppercase font-black">
                    <ShieldIcon className="w-3 h-3" />
                    <span>DEF</span>
                  </span>
                  <span className="text-xs font-black font-mono text-stone-200 tabular-nums">
                    {inspectedCard.defense ?? 0}
                  </span>
                </div>
              </div>
            )}

            {/* Destaque para Cartas Mágicas */}
            {isSpellType(inspectedCard.type) && (
              <div className="bg-emerald-950/80 rounded-lg p-1.5 border border-emerald-700/60 text-center">
                <span className="text-xs font-mono font-black text-emerald-300 uppercase tracking-wider">
                  [{isPt ? 'CARTA MÁGICA' : 'SPELL CARD'}{inspectedCard.race ? ` • ${inspectedCard.race}` : ''}]
                </span>
              </div>
            )}

            {/* Destaque para Cartas Armadilhas */}
            {isTrapType(inspectedCard.type) && (
              <div className="bg-red-950/80 rounded-lg p-1.5 border border-red-700/60 text-center">
                <span className="text-xs font-mono font-black text-red-300 uppercase tracking-wider">
                  [{isPt ? 'CARTA ARMADILHA' : 'TRAP CARD'}{inspectedCard.race ? ` • ${inspectedCard.race}` : ''}]
                </span>
              </div>
            )}

            {/* Descrição / Efeito da Carta com Rolagem Suave */}
            <div className="bg-[#1c1917] rounded-xl p-2.5 border border-amber-950/60 max-h-24 overflow-y-auto">
              <p className="text-[10px] sm:text-[11px] text-stone-300 leading-relaxed font-sans">
                {isPt
                  ? inspectedCard.descriptionPt || inspectedCard.description
                  : inspectedCard.description}
              </p>
            </div>

            {/* Ação Rápida no Inspetor: Adicionar ao Deck */}
            {!selectedDeck.isPrebuilt && (
              <button
                onClick={() => handleAddCardToDeck(inspectedCard)}
                disabled={getCardQuantityInDeck(inspectedCard.id) >= DeckService.MAX_COPIES_PER_CARD || deckStats.total >= 60}
                className={`py-1.5 rounded-xl font-mono font-black text-xs uppercase tracking-wider border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  getCardQuantityInDeck(inspectedCard.id) >= DeckService.MAX_COPIES_PER_CARD || deckStats.total >= 60
                    ? 'bg-[#1c1917] border-stone-800 text-stone-600 cursor-not-allowed'
                    : 'bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 border-amber-300 shadow-md'
                }`}
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>
                  {getCardQuantityInDeck(inspectedCard.id) >= DeckService.MAX_COPIES_PER_CARD
                    ? isPt ? 'LIMITE 3/3 ATINGIDO' : 'MAX 3/3 REACHED'
                    : isPt ? 'ADICIONAR AO DECK (+1)' : 'ADD TO DECK (+1)'}
                </span>
              </button>
            )}
          </div>
        )}
      </aside>

      {/* =====================================================================
          ÁREA CENTRAL / DIREITA: TOPO (DECK EM EDIÇÃO) + INFERIOR (CATÁLOGO)
         ===================================================================== */}
      <section className="relative z-10 w-[70%] flex-1 flex flex-col h-full overflow-hidden p-[clamp(6px,1.8vh,20px)] safe-pad-right gap-[clamp(6px,1.5vh,14px)]">
        {/* -------------------------------------------------------------------
            CENTRO SUPERIOR: DECK EM EDIÇÃO (INPUT DE NOME, CONTAGEM E SALVAR)
           ------------------------------------------------------------------- */}
        <div className="bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(8px,1.6vh,14px)] shadow-xl flex flex-col gap-2 shrink-0 max-h-[38%] backdrop-blur-md">
          {/* Barra Superior do Deck em Edição */}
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
                  onChange={(e) => {
                    setEditingName(e.target.value);
                    setHasUnsavedChanges(true);
                  }}
                  placeholder={isPt ? 'Digite o apelido do seu deck...' : 'Enter deck name...'}
                  className={`w-full px-2.5 py-1 rounded-lg font-serif font-bold text-[clamp(10px,1.7vh,13px)] border focus:outline-none transition-all ${
                    selectedDeck.isPrebuilt
                      ? 'bg-[#1c1917] border-stone-800 text-stone-500 cursor-not-allowed'
                      : 'bg-[#1c1917] border-amber-800/70 focus:border-amber-400 text-amber-200 shadow-inner'
                  }`}
                />
              </div>

              {/* Contagem de Cartas (ex: 40/60) e Subtotais */}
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

            {/* Botões de Salvar Deck e Definir Principal */}
            <div className="flex items-center gap-1.5 shrink-0">
              {!selectedDeck.isActive && (
                <button
                  onClick={() => handleSetMainDeck(selectedDeck.id)}
                  className="px-2.5 py-1 rounded-xl bg-[#1c1917] hover:bg-amber-500/20 text-amber-300 border border-amber-700/60 text-[clamp(9px,1.45vh,11px)] font-mono font-black flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                >
                  <StarIcon className="w-3 h-3 text-amber-400" />
                  <span>{isPt ? 'PRINCIPAL' : 'SET MAIN'}</span>
                </button>
              )}

              <button
                onClick={handleSaveDeck}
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

          {/* Grade de Cartas dentro do Deck em Edição */}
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
                    onClick={() => handleRemoveCardFromDeck(card)}
                    onMouseEnter={() => setInspectedCard(card)}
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
                    {/* Badge de Quantidade (x1, x2, x3) */}
                    <div className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#141210]/95 border border-amber-500 text-amber-300 font-mono font-black text-[9px] shadow">
                      x{quantity}
                    </div>
                    {/* Overlay de Remover no Hover */}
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

        {/* -------------------------------------------------------------------
            CENTRO / INFERIOR: CATÁLOGO DE CARTAS (PESQUISA + FILTROS + GRID)
           ------------------------------------------------------------------- */}
        <div className="flex-1 bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(8px,1.6vh,14px)] shadow-xl flex flex-col gap-2 overflow-hidden backdrop-blur-md">
          {/* Barra Superior: Título, Quantidade de Cartas Disponíveis, Busca e Filtros */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-900/50">
            {/* Lado Esquerdo: Título e Badge de Cartas Disponíveis no Catálogo */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <MillenniumEyeIcon className="w-5 h-4 text-amber-400 shrink-0" />
                <h2 className="text-[clamp(11px,2vh,16px)] font-black font-serif text-amber-300 uppercase tracking-wider">
                  {isPt ? 'Catálogo de Cartas' : 'Card Catalog'}
                </h2>
              </div>

              {/* Badge de Destaque da Onda 1 (200+ cartas disponíveis) */}
              <div className="px-2 py-0.5 rounded-full bg-[#1c1917] border border-amber-800/60 shadow flex items-center gap-1.5">
                <span className="text-[clamp(8.5px,1.35vh,10px)] font-mono font-black text-amber-200">
                  {isPt
                    ? `${catalogCards.length > 200 ? '200+ cartas' : `${catalogCards.length} cartas`} • ${filteredCatalog.length} exibidas`
                    : `${catalogCards.length > 200 ? '200+ cards' : `${catalogCards.length} cards`} • ${filteredCatalog.length} shown`}
                </span>
              </div>
            </div>

            {/* Centro / Direita: Input de Pesquisa Instantânea com SVG */}
            <div className="flex items-center gap-2 flex-1 max-w-sm min-w-[160px]">
              <div className="relative w-full">
                <SearchIcon className="w-3.5 h-3.5 text-amber-500/70 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isPt
                      ? 'Buscar por nome, tipo ou efeito...'
                      : 'Search by name, type or effect...'
                  }
                  className="w-full pl-8 pr-7 py-1 rounded-xl bg-[#1c1917] border border-amber-900/60 focus:border-amber-400 text-[clamp(10px,1.55vh,12px)] text-stone-100 placeholder-stone-600 focus:outline-none font-mono shadow-inner"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-white cursor-pointer p-0.5"
                    title={isPt ? 'Limpar busca' : 'Clear search'}
                  >
                    <CloseIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Botões de Filtro Rápido com Contadores Dinâmicos */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'ALL', labelPt: 'Todas', labelEn: 'All', count: catalogStats.total },
                  { id: 'MONSTER', labelPt: 'Monstros', labelEn: 'Monsters', count: catalogStats.monsters },
                  { id: 'SPELL', labelPt: 'Magias', labelEn: 'Spells', count: catalogStats.spells },
                  { id: 'TRAP', labelPt: 'Armadilhas', labelEn: 'Traps', count: catalogStats.traps },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilterType(tab.id)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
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
          </div>

          {/* Grade Responsiva de Cartas Otimizada para Alta Performance (Lazy Loading + Content Visibility) */}
          <div className="flex-1 overflow-y-auto pr-1 scroll-smooth">
            {filteredCatalog.length === 0 ? (
              <div className="h-44 flex flex-col items-center justify-center text-stone-400 border border-dashed border-amber-900/50 rounded-xl bg-[#1c1917]/50 gap-2 font-mono text-xs">
                <p>
                  {isPt
                    ? '[Nenhuma carta encontrada com o filtro e busca atuais.]'
                    : '[No cards found matching your search and filter criteria.]'}
                </p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setFilterType('ALL');
                  }}
                  className="px-3 py-1 bg-[#1c1917] hover:bg-[#292524] text-amber-300 rounded-lg text-xs font-mono font-bold border border-amber-800/60 cursor-pointer"
                >
                  {isPt ? '[Limpar Filtros]' : '[Clear Filters]'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
                {filteredCatalog.map((card, index) => {
                  const qtyInDeck = getCardQuantityInDeck(card.id);
                  const isMaxed = qtyInDeck >= DeckService.MAX_COPIES_PER_CARD;
                  const displayName = isPt ? card.namePt || card.name : card.name;
                  const isInspected = inspectedCard?.id === card.id;

                  return (
                    <div
                      key={card.id}
                      style={{ contentVisibility: 'auto', containIntrinsicSize: '140px 220px' }}
                      onMouseEnter={() => setInspectedCard(card)}
                      onClick={() => handleAddCardToDeck(card)}
                      className={`ygo-catalog-card ${index >= 18 ? 'ygo-catalog-card--static' : ''} group rounded-xl overflow-hidden bg-[#1c1917] border-2 flex flex-col justify-between transition-all cursor-pointer hover:-translate-y-0.5 shadow-md ${
                        isInspected
                          ? 'border-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.5)] ring-1 ring-amber-300'
                          : qtyInDeck > 0
                          ? 'border-amber-600/70 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
                          : 'border-stone-800 hover:border-amber-700/70'
                      }`}
                    >
                      <div className="relative">
                        <img
                          src={card.imageUrl}
                          alt={displayName}
                          loading="lazy"
                          decoding="async"
                          className="w-full aspect-[2/2.8] object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />

                        {/* Badge de Cópias no Deck (0/3 a 3/3) */}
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

                        {/* Tag de Atributo discreta na base esquerda (preserva o título da arte da carta) */}
                        {card.attribute && (
                          <div className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-[#141210]/90 border border-amber-800/60 text-amber-300 font-mono text-[clamp(6.5px,1.05vh,8px)] font-bold leading-none">
                            {card.attribute}
                          </div>
                        )}
                      </div>

                      {/* Rodapé da Carta no Catálogo com Informações e Botões Rápidos (- / +) */}
                      <div className="p-2 flex flex-col gap-1 bg-[#141210] border-t border-stone-800">
                        <div className="text-[11px] font-serif font-bold text-amber-100 truncate" title={displayName}>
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

                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={(e) => handleRemoveCardFromDeck(card, e)}
                              disabled={qtyInDeck === 0 || selectedDeck.isPrebuilt}
                              className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${
                                qtyInDeck === 0 || selectedDeck.isPrebuilt
                                  ? 'bg-[#1c1917] border-stone-800 text-stone-600 cursor-not-allowed'
                                  : 'bg-red-950/80 hover:bg-red-600 text-red-200 hover:text-white border-red-700/60 cursor-pointer'
                              }`}
                              title={isPt ? 'Remover 1 cópia' : 'Remove 1 copy'}
                            >
                              <MinusIcon className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => handleAddCardToDeck(card)}
                              disabled={isMaxed || selectedDeck.isPrebuilt}
                              className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${
                                isMaxed || selectedDeck.isPrebuilt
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
      </section>
    </div>
  );
};
