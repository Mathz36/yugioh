import type { CardData } from '../../shared/types/card.types.js';
import {
  CustomDeckInput,
  DeckCardEntry,
  DeckCardIdInput,
  LEGACY_STARTER_KAIBA_ID,
  LEGACY_STARTER_YUGI_ID,
  MAX_CARD_COPIES,
  STARTER_KAIBA_DECK_ID,
  STARTER_YUGI_DECK_ID,
  UUID_REGEX,
} from './decks.types.js';
import { resolveCardData } from './decks.mapper.js';

export function normalizeUserId(userId: string): string {
  const trimmed = (userId || '').trim();
  return trimmed || 'guest';
}

export function canonicalizeStarterDeckId(deckId: string): string {
  if (deckId === LEGACY_STARTER_YUGI_ID) return STARTER_YUGI_DECK_ID;
  if (deckId === LEGACY_STARTER_KAIBA_ID) return STARTER_KAIBA_DECK_ID;
  return deckId;
}

export function isStarterDeckId(deckId: string): boolean {
  const canonical = canonicalizeStarterDeckId(deckId);
  return canonical === STARTER_YUGI_DECK_ID || canonical === STARTER_KAIBA_DECK_ID;
}

export function isSupabaseEligibleUserId(userId: string): boolean {
  if (!userId || userId === 'guest' || userId.toLowerCase().startsWith('guest')) {
    return false;
  }
  return UUID_REGEX.test(userId);
}

export function validateAndSanitizeDeckName(name: string | undefined): string {
  const sanitized = (name || '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!sanitized) {
    throw new Error('O apelido (nome) do deck não pode estar vazio.');
  }
  if (sanitized.length > 60) {
    throw new Error('O apelido do deck deve ter no máximo 60 caracteres.');
  }
  return sanitized;
}

export function validateAndNormalizeCards(deckData: CustomDeckInput): DeckCardEntry[] {
  const rawItems = deckData.cardEntries ?? deckData.cards;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error('O deck deve conter pelo menos 1 carta.');
  }

  const quantityByCardId = new Map<string, number>();
  const cardDataByCardId = new Map<string, CardData>();

  for (const item of rawItems) {
    if (!item) {
      throw new Error('Carta inválida ou nula fornecida ao deck.');
    }

    if (typeof item === 'string') {
      const cardId = item.trim();
      if (!cardId) {
        throw new Error('ID de carta inválido.');
      }
      const nextQty = (quantityByCardId.get(cardId) || 0) + 1;
      quantityByCardId.set(cardId, nextQty);
      cardDataByCardId.set(cardId, resolveCardData(cardId));
    } else if ('quantity' in item && ('card' in item || 'cardId' in item)) {
      const entryCard = (item as DeckCardEntry).card;
      const rawCardId = (item as DeckCardIdInput).cardId || entryCard?.id;
      const cardId = String(rawCardId || '').trim();
      const qty = Number(item.quantity);
      if (!cardId || !Number.isInteger(qty) || qty < 1) {
        throw new Error(`Quantidade inválida para a carta "${cardId}".`);
      }
      const nextQty = (quantityByCardId.get(cardId) || 0) + qty;
      quantityByCardId.set(cardId, nextQty);
      cardDataByCardId.set(cardId, entryCard || resolveCardData(cardId));
    } else if ('id' in item && 'name' in item) {
      const card = item as CardData;
      const cardId = String(card.id).trim();
      if (!cardId) {
        throw new Error('ID de carta inválido.');
      }
      const nextQty = (quantityByCardId.get(cardId) || 0) + 1;
      quantityByCardId.set(cardId, nextQty);
      cardDataByCardId.set(cardId, card);
    } else {
      throw new Error('Formato de carta inválido fornecido ao deck.');
    }
  }

  if (quantityByCardId.size === 0) {
    throw new Error('O deck deve conter pelo menos 1 carta válida.');
  }

  const entries: DeckCardEntry[] = [];
  for (const [cardId, quantity] of quantityByCardId.entries()) {
    const cardData = cardDataByCardId.get(cardId) || resolveCardData(cardId);
    if (quantity > MAX_CARD_COPIES) {
      const cardName = cardData.namePt || cardData.name || cardId;
      throw new Error(
        `Limite máximo de ${MAX_CARD_COPIES} cópias por carta excedido para "${cardName}" (${quantity} cópias).`
      );
    }
    entries.push({
      cardId,
      quantity,
      card: cardData,
    });
  }

  return entries;
}
