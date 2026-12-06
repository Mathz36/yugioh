/**
 * Star Chip password shop, as in Forbidden Memories: enter a card's 8-digit
 * password, see it and its price, and buy one copy into the chest ("baú").
 * Prices are the original game's (sg4e/YGOFM-gamedata, MIT). Cards the game
 * does not sell (price 999999 on the disc) have no price here.
 */
import { findFMCardByName, findFMCardByPassword, type FMCardRecord } from './fm-database.js';

/** Most copies of one card the chest holds, like the original's 250. */
export const FM_CHEST_MAX_COPIES = 250;
/** Star Chip balance cap, like the original's 999999. */
export const FM_STARCHIP_MAX = 999999;

export type FMChest = Record<string, number>;

/** Finds a card by password (leading zeros optional) or, failing that, by exact name. */
export const lookupShopCard = (query: string): FMCardRecord | undefined => {
  const text = query.trim();
  if (!text) return undefined;
  if (/^\d{1,8}$/.test(text)) return findFMCardByPassword(text);
  return findFMCardByName(text);
};

export const isForSale = (card: FMCardRecord): boolean => card.starchipCost !== null;

/** 8-digit password as printed on the card (zero-padded), or null. */
export const formatPassword = (card: FMCardRecord): string | null =>
  card.password ? card.password.padStart(8, '0') : null;

export const getChestCount = (chest: FMChest, card: FMCardRecord): number => chest[String(card.id)] ?? 0;

export type FMPurchaseResult =
  | { ok: true; balance: number; chest: FMChest }
  | { ok: false; reason: 'NOT_FOR_SALE' | 'NOT_ENOUGH' | 'CHEST_FULL'; message: string };

/** Buys one copy: deducts the price and adds the card to the chest (pure). */
export const purchaseCard = (balance: number, chest: FMChest, card: FMCardRecord): FMPurchaseResult => {
  if (card.starchipCost === null) return { ok: false, reason: 'NOT_FOR_SALE', message: `${card.name} não está à venda.` };
  if (getChestCount(chest, card) >= FM_CHEST_MAX_COPIES) {
    return { ok: false, reason: 'CHEST_FULL', message: `O baú já tem ${FM_CHEST_MAX_COPIES} cópias de ${card.name}.` };
  }
  if (balance < card.starchipCost) {
    return { ok: false, reason: 'NOT_ENOUGH', message: `Faltam ${card.starchipCost - balance} Star Chips.` };
  }
  return {
    ok: true,
    balance: balance - card.starchipCost,
    chest: { ...chest, [String(card.id)]: getChestCount(chest, card) + 1 },
  };
};

/** Adds cards to a chest (pure), respecting the per-card cap. */
export const addToChest = (chest: FMChest, cards: FMCardRecord[]): FMChest => {
  const next = { ...chest };
  for (const card of cards) {
    const key = String(card.id);
    next[key] = Math.min(FM_CHEST_MAX_COPIES, (next[key] ?? 0) + 1);
  }
  return next;
};
