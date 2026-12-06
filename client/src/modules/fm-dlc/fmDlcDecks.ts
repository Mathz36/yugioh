import type { CardData } from '@duel/duel-types';
import { fmRecordToCardData, getFMCardById } from '../../../../src/modules/fm-dlc/fm-database';
import { getStarterDeckRecords, type FMProgress } from './fmProgress';

/**
 * Forbidden Memories DLC decks, kept apart from the main game's decks.
 * As in the original game a deck has exactly 40 cards, at most 3 copies of a
 * card, and only cards the chest holds (starter deck, cards won or bought).
 */
export const FM_DLC_DECK_SIZE = 40;
export const FM_DLC_MAX_COPIES = 3;
export const FM_DLC_MAX_CUSTOM_DECKS = 3;
export const FM_DLC_STARTER_DECK_ID = 'starter';

export interface FMDlcDeck {
  id: string;
  name: string;
  /** FM card ids, one entry per copy. */
  cards: number[];
  readOnly?: boolean;
}

interface FMDlcDeckStore {
  activeId: string;
  decks: FMDlcDeck[];
}

const storageKey = (nickname?: string): string => {
  const clean = nickname && nickname.trim() ? nickname.trim().toLowerCase() : 'guest';
  return `ygo_fm_dlc_decks_${clean}`;
};

const readStore = (nickname?: string): FMDlcDeckStore => {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey(nickname));
    const parsed = raw ? (JSON.parse(raw) as Partial<FMDlcDeckStore>) : {};
    const decks = Array.isArray(parsed.decks)
      ? parsed.decks.filter((deck): deck is FMDlcDeck => Boolean(deck && typeof deck.id === 'string' && Array.isArray(deck.cards)))
      : [];
    return { activeId: typeof parsed.activeId === 'string' ? parsed.activeId : FM_DLC_STARTER_DECK_ID, decks };
  } catch {
    return { activeId: FM_DLC_STARTER_DECK_ID, decks: [] };
  }
};

const writeStore = (nickname: string | undefined, store: FMDlcDeckStore): void => {
  try {
    globalThis.localStorage?.setItem(storageKey(nickname), JSON.stringify(store));
  } catch {
    // Storage full or blocked: changes last only for this session.
  }
};

const countCopies = (cards: number[]): Map<number, number> => {
  const counts = new Map<number, number>();
  for (const id of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
};

/** Most copies of a card a deck may hold: 3, or fewer if the chest has fewer. */
export const copyLimit = (progress: FMProgress, cardId: number): number =>
  Math.min(FM_DLC_MAX_COPIES, progress.chest[String(cardId)] ?? 0);

/** Why a deck cannot be used, or null when it is valid. */
export const validateDlcDeck = (progress: FMProgress, cards: number[]): string | null => {
  if (cards.length !== FM_DLC_DECK_SIZE) return `O deck precisa ter exatamente ${FM_DLC_DECK_SIZE} cartas (tem ${cards.length}).`;
  for (const [id, quantity] of countCopies(cards)) {
    const card = getFMCardById(id);
    if (!card) return 'O deck tem uma carta desconhecida.';
    if (quantity > copyLimit(progress, id)) return `${card.name}: ${quantity} cópias, mas o baú permite ${copyLimit(progress, id)}.`;
  }
  return null;
};

/** The starter deck (read-only) followed by the player's own decks. */
export const listDlcDecks = (nickname: string | undefined, progress: FMProgress): { activeId: string; decks: FMDlcDeck[] } => {
  const store = readStore(nickname);
  const starter: FMDlcDeck = {
    id: FM_DLC_STARTER_DECK_ID,
    name: 'Deck inicial',
    cards: getStarterDeckRecords(progress).map((card) => card.id),
    readOnly: true,
  };
  const decks = [starter, ...store.decks];
  const activeId = decks.some((deck) => deck.id === store.activeId) ? store.activeId : FM_DLC_STARTER_DECK_ID;
  return { activeId, decks };
};

export const setActiveDlcDeck = (nickname: string | undefined, deckId: string): void => {
  writeStore(nickname, { ...readStore(nickname), activeId: deckId });
};

/** Creates a deck from the given cards, keeping only copies the chest allows. */
export const createDlcDeck = (
  nickname: string | undefined,
  progress: FMProgress,
  name: string,
  cards: number[] = []
): FMDlcDeck | { error: string } => {
  const store = readStore(nickname);
  if (store.decks.length >= FM_DLC_MAX_CUSTOM_DECKS) return { error: `Máximo de ${FM_DLC_MAX_CUSTOM_DECKS} decks próprios.` };
  const kept: number[] = [];
  for (const id of cards) {
    if (kept.filter((item) => item === id).length < copyLimit(progress, id)) kept.push(id);
  }
  const deck: FMDlcDeck = { id: `deck-${Date.now().toString(36)}-${store.decks.length}`, name: name.trim().slice(0, 40) || 'Meu deck', cards: kept };
  writeStore(nickname, { activeId: store.activeId, decks: [...store.decks, deck] });
  return deck;
};

/** Saves a deck; only valid 40-card decks made of chest cards are accepted. */
export const saveDlcDeck = (nickname: string | undefined, progress: FMProgress, deck: FMDlcDeck): string | null => {
  if (deck.readOnly || deck.id === FM_DLC_STARTER_DECK_ID) return 'O deck inicial não pode ser alterado; crie uma cópia.';
  const error = validateDlcDeck(progress, deck.cards);
  if (error) return error;
  const store = readStore(nickname);
  writeStore(nickname, {
    ...store,
    decks: store.decks.map((item) => (item.id === deck.id ? { id: deck.id, name: deck.name.trim().slice(0, 40) || item.name, cards: deck.cards } : item)),
  });
  return null;
};

export const deleteDlcDeck = (nickname: string | undefined, deckId: string): void => {
  const store = readStore(nickname);
  writeStore(nickname, {
    activeId: store.activeId === deckId ? FM_DLC_STARTER_DECK_ID : store.activeId,
    decks: store.decks.filter((deck) => deck.id !== deckId),
  });
};

/** Deck used in duels: the active one when valid, otherwise the starter deck. */
export const getActiveDlcDeck = (nickname: string | undefined, progress: FMProgress): { name: string; cards: CardData[] } => {
  const { activeId, decks } = listDlcDecks(nickname, progress);
  const active = decks.find((deck) => deck.id === activeId);
  const usable = active && (active.readOnly || !validateDlcDeck(progress, active.cards)) ? active : decks[0];
  return {
    name: usable.name,
    cards: usable.cards.flatMap((id) => {
      const record = getFMCardById(id);
      return record ? [fmRecordToCardData(record)] : [];
    }),
  };
};
