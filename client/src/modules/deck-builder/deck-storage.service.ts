import type { CardData } from '@duel/duel-types';
import { type DeckCardEntry, type DeckModel, DeckService, deckService } from '@duel/deck-service';
import { createYugiDeck } from '@duel/starter-decks';
import { getAllCatalogCards, getPrebuiltDecksList } from './catalog.utils';

const getDeckStorageKey = (nickname?: string): string => {
  const cleanNick = nickname && nickname.trim() ? nickname.trim().toLowerCase() : 'guest';
  return `ygo_decks_${cleanNick}`;
};

interface StoredDeckData {
  activeDeckId: string;
  customDecks: DeckModel[];
}

const loadStoredData = (nickname?: string): StoredDeckData => {
  const defaultData: StoredDeckData = {
    activeDeckId: 'prebuilt-yugi-classic',
    customDecks: [],
  };

  if (typeof window === 'undefined' || !window.localStorage) {
    return defaultData;
  }

  try {
    const raw = window.localStorage.getItem(getDeckStorageKey(nickname));
    if (!raw) return defaultData;
    const parsed = JSON.parse(raw);
    return {
      activeDeckId:
        typeof parsed.activeDeckId === 'string' ? parsed.activeDeckId : 'prebuilt-yugi-classic',
      customDecks: Array.isArray(parsed.customDecks) ? parsed.customDecks : [],
    };
  } catch (err) {
    console.warn('[DeckStorage] Failed to load decks from localStorage:', err);
    return defaultData;
  }
};

const saveStoredData = (nickname: string | undefined, data: StoredDeckData): void => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getDeckStorageKey(nickname), JSON.stringify(data));
  } catch (err) {
    console.warn('[DeckStorage] Failed to save decks to localStorage:', err);
  }
};

export const getAllUserDecks = (nickname?: string): DeckModel[] => {
  const stored = loadStoredData(nickname);
  const prebuilt = getPrebuiltDecksList();
  const all = [...prebuilt, ...stored.customDecks.slice(0, DeckService.MAX_USER_DECKS)];

  const activeExists = all.some((d) => d.id === stored.activeDeckId);
  const effectiveActiveId = activeExists ? stored.activeDeckId : 'prebuilt-yugi-classic';

  return all.map((d) => ({
    ...d,
    isActive: d.id === effectiveActiveId,
  }));
};

export const setActiveMainDeck = (
  nickname: string | undefined,
  deckId: string,
  userId?: string
): DeckModel[] => {
  const stored = loadStoredData(nickname);
  stored.activeDeckId = deckId;
  saveStoredData(nickname, stored);

  if (userId && userId !== 'guest') {
    deckService.setMainDeck(userId, deckId).catch(() => {});
  }

  return getAllUserDecks(nickname);
};

export const createNewCustomDeck = (
  nickname: string | undefined,
  name: string,
  initialCards?: DeckCardEntry[],
  userId?: string
): { decks: DeckModel[]; createdDeck: DeckModel } => {
  const stored = loadStoredData(nickname);
  if (stored.customDecks.length >= DeckService.MAX_USER_DECKS) {
    throw new Error(
      `Limite atingido: Você pode ter no máximo ${DeckService.MAX_USER_DECKS} decks personalizados.`
    );
  }

  const newDeck: DeckModel = {
    id: `custom-deck-${Date.now()}`,
    userId: nickname,
    name: name.trim() || `Deck Personalizado ${stored.customDecks.length + 1}`,
    description: 'Deck personalizado construído pelo duelista.',
    isActive: true,
    isPrebuilt: false,
    cards: initialCards ? initialCards.map((c) => ({ card: c.card, quantity: c.quantity })) : [],
  };

  stored.customDecks.push(newDeck);
  stored.activeDeckId = newDeck.id;
  saveStoredData(nickname, stored);

  if (userId && userId !== 'guest') {
    deckService
      .saveCustomDeck(userId, {
        id: newDeck.id,
        name: newDeck.name,
        description: newDeck.description,
        isActive: newDeck.isActive,
        cards: newDeck.cards,
      })
      .catch(() => {});
  }

  return {
    decks: getAllUserDecks(nickname),
    createdDeck: newDeck,
  };
};

export const updateCustomDeck = (
  nickname: string | undefined,
  updatedDeck: DeckModel,
  userId?: string
): DeckModel[] => {
  if (updatedDeck.isPrebuilt) {
    throw new Error('Decks pré-montados clássicos não podem ser alterados diretamente.');
  }

  for (const entry of updatedDeck.cards) {
    if (entry.quantity > DeckService.MAX_COPIES_PER_CARD) {
      const cardName = entry.card.namePt || entry.card.name;
      throw new Error(
        `A carta "${cardName}" excede o limite de ${DeckService.MAX_COPIES_PER_CARD} cópias.`
      );
    }
  }

  const stored = loadStoredData(nickname);
  const idx = stored.customDecks.findIndex((d) => d.id === updatedDeck.id);
  if (idx === -1) {
    if (stored.customDecks.length >= DeckService.MAX_USER_DECKS) {
      throw new Error(
        `Limite máximo de ${DeckService.MAX_USER_DECKS} decks personalizados atingido.`
      );
    }
    stored.customDecks.push({
      ...updatedDeck,
      cards: updatedDeck.cards.filter((c) => c.quantity > 0),
    });
  } else {
    stored.customDecks[idx] = {
      ...updatedDeck,
      name: updatedDeck.name.trim() || 'Deck sem Nome',
      cards: updatedDeck.cards.filter((c) => c.quantity > 0),
    };
  }

  saveStoredData(nickname, stored);

  if (userId && userId !== 'guest') {
    deckService
      .saveCustomDeck(userId, {
        id: updatedDeck.id,
        name: updatedDeck.name,
        description: updatedDeck.description,
        isActive: updatedDeck.isActive,
        cards: updatedDeck.cards,
      })
      .catch(() => {});
  }

  return getAllUserDecks(nickname);
};

export const deleteCustomDeck = (
  nickname: string | undefined,
  deckId: string,
  userId?: string
): DeckModel[] => {
  const stored = loadStoredData(nickname);
  stored.customDecks = stored.customDecks.filter((d) => d.id !== deckId);
  if (stored.activeDeckId === deckId) {
    stored.activeDeckId = 'prebuilt-yugi-classic';
  }
  saveStoredData(nickname, stored);

  if (userId && userId !== 'guest') {
    deckService.deleteCustomDeck(userId, deckId).catch(() => {});
  }

  return getAllUserDecks(nickname);
};

export const syncUserDecksWithCloud = async (
  userId: string,
  nickname?: string
): Promise<DeckModel[]> => {
  if (!userId || userId === 'guest') {
    return getAllUserDecks(nickname);
  }

  try {
    const cloudDecks = await deckService.getUserDecks(userId);
    if (Array.isArray(cloudDecks) && cloudDecks.length > 0) {
      const stored = loadStoredData(nickname);
      const customOnly = cloudDecks
        .filter((d) => !d.isPrebuilt)
        .slice(0, DeckService.MAX_USER_DECKS);
      const activeCloud = cloudDecks.find((d) => d.isActive);

      if (customOnly.length > 0) {
        stored.customDecks = customOnly;
      }
      if (activeCloud) {
        stored.activeDeckId = activeCloud.id;
      }
      saveStoredData(nickname, stored);
    }
  } catch {
    // Graceful fallback to local cache
  }

  return getAllUserDecks(nickname);
};

export const getActiveDeckForDuel = (
  nickname?: string
): { deckName: string; cards: CardData[] } => {
  const allDecks = getAllUserDecks(nickname);
  const activeDeck = allDecks.find((d) => d.isActive) || allDecks[0];

  const catalogByKey = new Map<string, CardData>();
  for (const card of getAllCatalogCards()) {
    const rawId = String(card.id).trim();
    const stripped = rawId.replace(/^0+/, '');
    catalogByKey.set(rawId, card);
    if (stripped) catalogByKey.set(stripped, card);
  }

  const expanded: CardData[] = [];
  for (const entry of activeDeck.cards) {
    const qty = Math.min(DeckService.MAX_COPIES_PER_CARD, Math.max(0, entry.quantity));
    const rawId = String(entry.card.id).trim();
    const canonical =
      catalogByKey.get(rawId) || catalogByKey.get(rawId.replace(/^0+/, ''));
    const hydrated: CardData = canonical
      ? {
          ...entry.card,
          namePt: canonical.namePt ?? entry.card.namePt,
          description: canonical.description || entry.card.description,
          descriptionPt: canonical.descriptionPt ?? entry.card.descriptionPt,
          effectType: canonical.effectType ?? entry.card.effectType,
          effectDefinition: canonical.effectDefinition
            ? { ...canonical.effectDefinition }
            : entry.card.effectDefinition,
        }
      : { ...entry.card };

    for (let i = 0; i < qty; i++) {
      expanded.push({
        ...hydrated,
        effectDefinition: hydrated.effectDefinition ? { ...hydrated.effectDefinition } : undefined,
      });
    }
  }

  if (expanded.length < 5) {
    return {
      deckName: 'Yugi Muto - Deck Clássico (Padrão)',
      cards: createYugiDeck(),
    };
  }

  return {
    deckName: activeDeck.name,
    cards: expanded,
  };
};
