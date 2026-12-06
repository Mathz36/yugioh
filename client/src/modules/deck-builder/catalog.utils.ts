import type { CardData } from '@duel/duel-types';
import type { DeckCardEntry, DeckModel } from '@duel/deck-service';
import { createYugiDeck, createKaibaDeck, CLASSIC_CARDS } from '@duel/starter-decks';
import duelistKingdomCatalog from '../../data/duelist-kingdom-catalog.json';

export type CardFilterType = 'ALL' | 'MONSTER' | 'SPELL' | 'TRAP';

const groupCardList = (cardList: CardData[]): DeckCardEntry[] => {
  const map = new Map<string, DeckCardEntry>();
  for (const card of cardList) {
    const existing = map.get(card.id);
    if (existing) {
      existing.quantity += 1;
    } else {
      map.set(card.id, { card, quantity: 1 });
    }
  }
  return Array.from(map.values());
};

export const getPrebuiltDecksList = (): DeckModel[] => {
  return [
    {
      id: 'prebuilt-yugi-classic',
      name: 'Yugi Muto - Deck Clássico',
      description: 'Deck clássico lendário de Yugi Muto com Mago Negro, Crânio Convocado e defesas táticas.',
      isActive: false,
      isPrebuilt: true,
      cards: groupCardList(createYugiDeck()),
    },
    {
      id: 'prebuilt-kaiba-classic',
      name: 'Seto Kaiba - Deck Clássico',
      description: 'Deck ofensivo implacável de Seto Kaiba liderado pelo Dragão Branco de Olhos Azuis.',
      isActive: false,
      isPrebuilt: true,
      cards: groupCardList(createKaibaDeck()),
    },
  ];
};

export const sanitizeCatalogCards = (cards: CardData[]): CardData[] => {
  const mapById = new Map<string, CardData>();
  const seenNames = new Set<string>();

  for (const card of cards) {
    if (!card || !card.id || !card.name) continue;
    const cleanId = String(card.id).trim();
    const cleanName = card.name.toLowerCase().trim();

    if (mapById.has(cleanId) || seenNames.has(cleanName)) {
      continue;
    }

    mapById.set(cleanId, card);
    seenNames.add(cleanName);
  }

  const result = Array.from(mapById.values());
  result.sort((a, b) => a.name.localeCompare(b.name));
  return result;
};

export const getAllCatalogCards = (): CardData[] => {
  const rawCards: CardData[] =
    Array.isArray(duelistKingdomCatalog) && duelistKingdomCatalog.length > 0
      ? (duelistKingdomCatalog as unknown as CardData[])
      : Object.values(CLASSIC_CARDS);

  return sanitizeCatalogCards(rawCards);
};

export const isMonsterType = (type?: string): boolean =>
  !!type && type.toLowerCase().includes('monster');

export const isSpellType = (type?: string): boolean =>
  !!type &&
  (type.toLowerCase().includes('spell') ||
    type.toLowerCase().includes('magia') ||
    type.toLowerCase().includes('mágica'));

export const isTrapType = (type?: string): boolean =>
  !!type &&
  (type.toLowerCase().includes('trap') ||
    type.toLowerCase().includes('armadilha'));

export const filterCatalogByType = (cards: CardData[], filter: CardFilterType): CardData[] => {
  if (filter === 'MONSTER') return cards.filter((c) => isMonsterType(c.type));
  if (filter === 'SPELL') return cards.filter((c) => isSpellType(c.type));
  if (filter === 'TRAP') return cards.filter((c) => isTrapType(c.type));
  return cards;
};
