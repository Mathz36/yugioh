import type { CardData, CardEffectType } from '../../shared/types/card.types.js';
import {
  CLASSIC_CARDS,
  createKaibaDeck,
  createYugiDeck,
} from '../catalog/index.js';
import duelistKingdomCatalog from '../../../client/src/data/duelist-kingdom-catalog.json';
import {
  DeckCardEntry,
  DeckModel,
  MAX_CARD_COPIES,
  STARTER_KAIBA_DECK_ID,
  STARTER_YUGI_DECK_ID,
  StoredCustomDeckRecord,
  UserDeck,
} from './decks.types.js';

const CLASSIC_CARD_BY_ID: Map<string, CardData> = new Map();

// Seed catalog cards from Duelist Kingdom Wave 1
if (Array.isArray(duelistKingdomCatalog)) {
  for (const raw of duelistKingdomCatalog as any[]) {
    if (raw && raw.id) {
      CLASSIC_CARD_BY_ID.set(String(raw.id), {
        id: String(raw.id),
        name: String(raw.name),
        namePt: raw.namePt || raw.name_pt || undefined,
        type: String(raw.type || 'Normal Monster'),
        level: Number(raw.level ?? 4),
        attack: Number(raw.attack ?? 0),
        defense: Number(raw.defense ?? 0),
        race: raw.race || undefined,
        attribute: raw.attribute || undefined,
        description: String(raw.description || ''),
        descriptionPt: raw.descriptionPt || raw.description_pt || undefined,
        imageUrl: raw.imageUrl || raw.image_url || undefined,
        effectType: (raw.effectType || raw.effect_type) as CardEffectType | undefined,
        effectDefinition: raw.effectDefinition || raw.effect_definition || undefined,
      });
    }
  }
}

// Overlay classic cards from starter decks (preserving any custom effectDefinitions)
for (const card of Object.values(CLASSIC_CARDS)) {
  CLASSIC_CARD_BY_ID.set(String(card.id), card);
}

/**
 * Resolves canonical CardData by card ID (handling leading-zero normalization) with optional DB row fallback.
 */
export function resolveCardData(cardId: string, fallbackRow?: Record<string, any>): CardData {
  const rawKey = String(cardId).trim();
  const strippedKey = rawKey.replace(/^0+/, '');
  const classic =
    CLASSIC_CARD_BY_ID.get(rawKey) ||
    (strippedKey ? CLASSIC_CARD_BY_ID.get(strippedKey) : undefined) ||
    (strippedKey ? CLASSIC_CARD_BY_ID.get(strippedKey.padStart(8, '0')) : undefined);
  if (classic) {
    return {
      ...classic,
      effectDefinition: classic.effectDefinition ? { ...classic.effectDefinition } : undefined,
    };
  }

  if (fallbackRow) {
    return {
      id: String(fallbackRow.id ?? cardId),
      name: String(fallbackRow.name || `Card #${cardId}`),
      namePt: fallbackRow.namePt || fallbackRow.name_pt || undefined,
      type: String(fallbackRow.type || 'Normal Monster'),
      level: Number(fallbackRow.level ?? 4),
      attack: Number(fallbackRow.attack ?? fallbackRow.atk ?? 0),
      defense: Number(fallbackRow.defense ?? fallbackRow.def ?? 0),
      race: fallbackRow.race || undefined,
      description: String(fallbackRow.description || ''),
      descriptionPt: fallbackRow.descriptionPt || fallbackRow.description_pt || undefined,
      imageUrl: fallbackRow.imageUrl || fallbackRow.image_url || undefined,
      effectType: (fallbackRow.effectType || fallbackRow.effect_type) as CardEffectType | undefined,
      effectDefinition: fallbackRow.effectDefinition || fallbackRow.effect_definition || undefined,
    };
  }

  return {
    id: String(cardId),
    name: `Card #${cardId}`,
    type: 'Normal Monster',
    level: 4,
    attack: 1000,
    defense: 1000,
    description: 'Custom catalog card.',
  };
}

/**
 * Expands a DeckModel into a flat CardData[] array ready for DuelMatchSession, capped at MAX_CARD_COPIES per card.
 */
export function expandDeckCards(deck: DeckModel): CardData[] {
  const expanded: CardData[] = [];
  for (const entry of deck.cards) {
    const qty = Math.min(MAX_CARD_COPIES, Math.max(0, entry.quantity));
    for (let i = 0; i < qty; i++) {
      expanded.push({ ...entry.card });
    }
  }
  return expanded;
}

export function expandCardsFromEntries(entries: DeckCardEntry[]): CardData[] {
  const expanded: CardData[] = [];
  for (const entry of entries) {
    const cardData = entry.card || resolveCardData(String(entry.cardId || ''));
    for (let i = 0; i < entry.quantity; i++) {
      expanded.push({ ...cardData });
    }
  }
  return expanded;
}

export function compressCardsToEntries(cards: CardData[]): DeckCardEntry[] {
  const map = new Map<string, DeckCardEntry>();
  for (const card of cards) {
    const existing = map.get(card.id);
    if (existing) {
      existing.quantity += 1;
    } else {
      map.set(card.id, {
        cardId: card.id,
        quantity: 1,
        card: { ...card },
      });
    }
  }
  return Array.from(map.values());
}

export function buildStarterDecks(userId: string): UserDeck[] {
  const yugiCards = createYugiDeck();
  const kaibaCards = createKaibaDeck();
  const yugiEntries = compressCardsToEntries(yugiCards);
  const kaibaEntries = compressCardsToEntries(kaibaCards);
  const fixedTimestamp = '2026-10-17T00:00:00.000Z';

  return [
    {
      id: STARTER_YUGI_DECK_ID,
      userId,
      name: 'Yugi Muto - Deck Clássico',
      description: 'Deck clássico lendário de Yugi Muto com Mago Negro, Crânio Convocado e defesas táticas.',
      isPrebuilt: true,
      isPreset: true,
      isCustom: false,
      isActive: false,
      isMain: false,
      cards: yugiEntries,
      cardEntries: yugiEntries,
      expandedCards: yugiCards,
      createdAt: fixedTimestamp,
      updatedAt: fixedTimestamp,
    },
    {
      id: STARTER_KAIBA_DECK_ID,
      userId,
      name: 'Seto Kaiba - Deck Clássico',
      description: 'Deck ofensivo implacável de Seto Kaiba liderado pelo Dragão Branco de Olhos Azuis.',
      isPrebuilt: true,
      isPreset: true,
      isCustom: false,
      isActive: false,
      isMain: false,
      cards: kaibaEntries,
      cardEntries: kaibaEntries,
      expandedCards: kaibaCards,
      createdAt: fixedTimestamp,
      updatedAt: fixedTimestamp,
    },
  ];
}

export function hydrateCustomDeck(record: StoredCustomDeckRecord): UserDeck {
  const rawEntries = Array.isArray(record.cards) ? record.cards : [];
  const entries: DeckCardEntry[] = rawEntries.map((entry) => {
    const cId = String(entry.cardId || entry.card?.id || '');
    const canonical = resolveCardData(cId);
    const cardData: CardData = entry.card
      ? {
          ...canonical,
          ...entry.card,
          description: canonical.effectDefinition ? canonical.description : entry.card.description,
          descriptionPt: canonical.descriptionPt ?? entry.card.descriptionPt,
          namePt: canonical.namePt ?? entry.card.namePt,
          effectType: canonical.effectType ?? entry.card.effectType,
          effectDefinition: canonical.effectDefinition
            ? { ...canonical.effectDefinition }
            : entry.card.effectDefinition,
        }
      : canonical;
    return {
      cardId: cId,
      quantity: entry.quantity,
      card: cardData,
    };
  });

  return {
    id: record.id,
    userId: record.userId,
    name: record.name,
    description: record.description,
    isPrebuilt: false,
    isPreset: false,
    isCustom: true,
    isActive: Boolean(record.isActive),
    isMain: Boolean(record.isActive),
    cards: entries,
    cardEntries: entries,
    expandedCards: expandCardsFromEntries(entries),
    createdAt: record.createdAt || new Date().toISOString(),
    updatedAt: record.updatedAt || new Date().toISOString(),
  };
}
