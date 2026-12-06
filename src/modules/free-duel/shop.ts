/**
 * Star Chip password shop: look up by 8-digit password or exact name,
 * verify Star Chip balance, and add purchased copies to the player's chest.
 */

import {
  getFMCardByName,
  getFMCardByPassword,
  type FMCardRecord,
} from './fm-database.js';

export const FM_CHEST_MAX_COPIES = 250;
export const FM_STARCHIP_MAX = 999999;

export type FMChest = Record<string, number>;

export const lookupShopCard = (query: string): FMCardRecord | undefined => {
  const text = query.trim();
  if (!text) return undefined;
  if (/^\d{1,8}$/.test(text)) return getFMCardByPassword(text);
  return getFMCardByName(text);
};

export const isForSale = (card: FMCardRecord): boolean => card.starchipCost !== null;

export const formatPassword = (card: FMCardRecord): string | null =>
  card.password ? card.password.padStart(8, '0') : null;

export const getChestCount = (chest: FMChest, card: FMCardRecord): number =>
  chest[String(card.id)] ?? 0;

export type FMPurchaseResult =
  | { ok: true; balance: number; chest: FMChest }
  | { ok: false; reason: 'NOT_FOR_SALE' | 'NOT_ENOUGH' | 'CHEST_FULL'; message: string };

export const purchaseCard = (
  balance: number,
  chest: FMChest,
  card: FMCardRecord
): FMPurchaseResult => {
  if (card.starchipCost === null) {
    return { ok: false, reason: 'NOT_FOR_SALE', message: `${card.name} não está à venda.` };
  }
  if (getChestCount(chest, card) >= FM_CHEST_MAX_COPIES) {
    return {
      ok: false,
      reason: 'CHEST_FULL',
      message: `O baú já tem ${FM_CHEST_MAX_COPIES} cópias de ${card.name}.`,
    };
  }
  if (balance < card.starchipCost) {
    return {
      ok: false,
      reason: 'NOT_ENOUGH',
      message: `Faltam ${card.starchipCost - balance} Star Chips.`,
    };
  }
  return {
    ok: true,
    balance: balance - card.starchipCost,
    chest: { ...chest, [String(card.id)]: getChestCount(chest, card) + 1 },
  };
};

export const addToChest = (chest: FMChest, cards: FMCardRecord[]): FMChest => {
  const next = { ...chest };
  for (const card of cards) {
    const key = String(card.id);
    next[key] = Math.min(FM_CHEST_MAX_COPIES, (next[key] ?? 0) + 1);
  }
  return next;
};
