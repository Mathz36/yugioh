import type { CardData } from '@duel/duel-types';
import {
  getAllFMCards,
  getFMCombinablePairsForCard,
  isFMFusionResultId,
  isFMRitualMonsterId,
  normalizeFMName,
  OFFICIAL_RITUAL_MONSTERS,
  resolveFMCard,
  type FMCardRecord,
  type FMChest,
} from '../../../../src/modules/free-duel/index.js';
import {
  getAllCatalogCards,
  getPrebuiltDecksList,
  isMonsterType,
  isSpellType,
  isTrapType,
  resolveShopCardData,
} from '../deck-builder/catalog.utils';

export interface UnifiedShopEntry {
  /** Stable chest key (FM numeric id string for FM cards, or "dk:<cardId>" for catalog-only cards). */
  chestKey: string;
  /** Numeric FM id if present, otherwise null. */
  fmId: number | null;
  password: string | null;
  starchipCost: number;
  cardData: CardData;
  raceLabel: string;
  isFusion: boolean;
  isRitual: boolean;
  hasFmFusionPairs: boolean;
}

/**
 * Video-game-only cards from PS1 Forbidden Memories that were never printed in TCG/OCG
 * (so they have no official card artwork).
 */
const UNPRINTED_FM_CARD_IDS = new Set<number>([
  655, // Cursebreaker
  659, // Winged Trumpeter
  668, // Bright Castle
]);

/**
 * Star Chip prices for cards whose PS1 FM table had starchipCost: null
 * or curated Duelist Kingdom cards with custom effects.
 */
const CURATED_SHOP_PRICES: Readonly<Record<string, number>> = {
  'house of adhesive tape': 60,
  'eatgaboon': 60,
  'bear trap': 120,
  'invisible wire': 160,
  'acid trap hole': 240,
  'widespread ruin': 320,
  'fake trap': 80,
  'goblin fan': 100,
  'bad reaction to simochi': 140,
  'reverse trap': 140,
  'mirror force': 350,
  'waboku': 180,
  'castle walls': 120,
  'reinforcements': 120,
  'trap hole': 180,
  'de spell': 100,
  'raimei': 80,
  'dian keto the cure master': 250,
  'pot of greed': 300,
  'raigeki': 400,
  'fissure': 160,
  'harpie s feather duster': 350,
  'crush card': 320,
  'dragon capture jar': 140,
  'red eyes black dragon': 600,
  'red eyes b dragon': 600,
  'blue eyes white dragon': 800,
  'harpie lady': 180,
  'tri horned dragon': 700,
  'serpent night dragon': 550,
};

function estimateCatalogPrice(card: CardData): number {
  const curated = CURATED_SHOP_PRICES[normalizeFMName(card.name)];
  if (curated !== undefined) return curated;

  if (isTrapType(card.type)) return 150;
  if (isSpellType(card.type)) return 140;

  const atk = card.attack ?? 0;
  const def = card.defense ?? 0;
  const statSum = atk + def;
  if (statSum >= 5000) return 650;
  if (statSum >= 4000) return 420;
  if (statSum >= 3200) return 260;
  if (statSum >= 2400) return 150;
  if (statSum >= 1600) return 80;
  return 40;
}

/**
 * Builds the complete Shop catalog merging 100% of the user's curated Duelist Kingdom
 * catalog (preserving every custom effectDefinition, PT-BR translation, and image)
 * with all printed non-Ritual Forbidden Memories cards.
 */
export function buildUnifiedShopEntries(
  supabaseImageMap: Record<string, string> = {}
): UnifiedShopEntry[] {
  const entries: UnifiedShopEntry[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  // 1. User's curated Duelist Kingdom catalog takes absolute priority
  for (const dkCard of getAllCatalogCards()) {
    const cleanId = String(dkCard.id).replace(/^0+/, '');
    const normName = normalizeFMName(dkCard.name);
    const fmRecord = resolveFMCard(dkCard);

    const curatedPrice = CURATED_SHOP_PRICES[normName];
    const cost =
      curatedPrice ??
      (fmRecord && fmRecord.starchipCost !== null ? fmRecord.starchipCost : estimateCatalogPrice(dkCard));

    const dbImg = supabaseImageMap[cleanId];
    const cardData: CardData = {
      ...dkCard,
      imageUrl: dbImg || dkCard.imageUrl,
    };

    const chestKey = fmRecord ? String(fmRecord.id) : `dk:${cleanId}`;
    const password = fmRecord?.password ?? (/^\d{1,8}$/.test(cleanId) ? cleanId.padStart(8, '0') : null);

    const isFusion = fmRecord ? isFMFusionResultId(fmRecord.id) : /fusion/i.test(cardData.type);
    const isRitual = fmRecord ? isFMRitualMonsterId(fmRecord.id) : /ritual/i.test(cardData.type);
    const hasFmFusionPairs = !isFusion && !isRitual && getFMCombinablePairsForCard(cardData, 1).length > 0;

    entries.push({
      chestKey,
      fmId: fmRecord?.id ?? null,
      password,
      starchipCost: cost,
      cardData,
      raceLabel: cardData.race || (isSpellType(cardData.type) ? 'Magic' : isTrapType(cardData.type) ? 'Trap' : ''),
      isFusion,
      isRitual,
      hasFmFusionPairs,
    });

    seenIds.add(cleanId);
    seenNames.add(normName);
  }

  // 2. Append remaining printed, non-Ritual-Spell FM cards + official blue Ritual Monsters
  for (const raw of getAllFMCards()) {
    if (raw.type === 'Ritual') continue;
    if (UNPRINTED_FM_CARD_IDS.has(raw.id)) continue;

    const ritualMeta = OFFICIAL_RITUAL_MONSTERS[raw.id];
    const normName = normalizeFMName(raw.name);
    const cleanPw = ritualMeta
      ? String(ritualMeta.cardId)
      : raw.password
      ? raw.password.replace(/^0+/, '')
      : '';
    if ((cleanPw && seenIds.has(cleanPw)) || seenNames.has(normName)) continue;

    const curatedPrice = CURATED_SHOP_PRICES[normName];
    const effectiveCost = ritualMeta?.starchipCost ?? raw.starchipCost ?? curatedPrice ?? null;
    if (effectiveCost === null) continue;

    const record: FMCardRecord =
      raw.starchipCost === effectiveCost ? raw : { ...raw, starchipCost: effectiveCost };
    const resolved = resolveShopCardData(record);
    const dbImg = cleanPw ? supabaseImageMap[cleanPw] : undefined;
    const imageUrl = dbImg || resolved.imageUrl;
    if (!imageUrl) continue;

    const isFusion = isFMFusionResultId(record.id);
    const isRitual = Boolean(ritualMeta);
    const finalCardData: CardData = { ...resolved, imageUrl };
    const hasFmFusionPairs =
      !isFusion && !isRitual && getFMCombinablePairsForCard(finalCardData, 1).length > 0;

    entries.push({
      chestKey: String(record.id),
      fmId: record.id,
      password: cleanPw ? cleanPw.padStart(8, '0') : null,
      starchipCost: effectiveCost,
      cardData: finalCardData,
      raceLabel: record.type,
      isFusion,
      isRitual,
      hasFmFusionPairs,
    });

    if (cleanPw) seenIds.add(cleanPw);
    seenNames.add(normName);
  }

  return entries;
}

interface StarterCardIndex {
  ids: Set<string>;
  names: Set<string>;
  fmIds: Set<number>;
}

let cachedStarterCardIndex: StarterCardIndex | null = null;

/**
 * Indexes all cards already unlocked by default across the 3 prebuilt starter decks
 * (Yugi Classic, Kaiba Classic, and FM Starter) so they are never offered for purchase in the Shop.
 */
export function getStarterDeckCardIndex(): StarterCardIndex {
  if (cachedStarterCardIndex) return cachedStarterCardIndex;

  const ids = new Set<string>();
  const names = new Set<string>();
  const fmIds = new Set<number>();

  for (const deck of getPrebuiltDecksList()) {
    for (const entry of deck.cards) {
      const card = entry.card;
      const cleanId = String(card.id).trim().replace(/^0+/, '');
      if (cleanId) ids.add(cleanId);
      if (card.name) names.add(normalizeFMName(card.name));
      const fmRecord = resolveFMCard(card);
      if (fmRecord) {
        fmIds.add(fmRecord.id);
        if (fmRecord.password) {
          const cleanPw = fmRecord.password.trim().replace(/^0+/, '');
          if (cleanPw) ids.add(cleanPw);
        }
        names.add(normalizeFMName(fmRecord.name));
      }
    }
  }

  cachedStarterCardIndex = { ids, names, fmIds };
  return cachedStarterCardIndex;
}

export function isStarterDeckCardEntry(entry: UnifiedShopEntry): boolean {
  const index = getStarterDeckCardIndex();
  const cleanCardId = String(entry.cardData.id).trim().replace(/^0+/, '');
  const cleanPassword = entry.password ? entry.password.trim().replace(/^0+/, '') : '';
  const normName = normalizeFMName(entry.cardData.name);

  if (cleanCardId && index.ids.has(cleanCardId)) return true;
  if (cleanPassword && index.ids.has(cleanPassword)) return true;
  if (entry.fmId !== null && index.fmIds.has(entry.fmId)) return true;
  if (normName && index.names.has(normName)) return true;
  return false;
}

export function isShopEntryOwnedInChest(entry: UnifiedShopEntry, chest: FMChest): boolean {
  if ((chest[entry.chestKey] ?? 0) > 0) return true;
  if (entry.fmId !== null && (chest[String(entry.fmId)] ?? 0) > 0) return true;
  const cleanCardId = String(entry.cardData.id).trim().replace(/^0+/, '');
  if (cleanCardId && (chest[`dk:${cleanCardId}`] ?? 0) > 0) return true;
  const cleanPassword = entry.password ? entry.password.trim().replace(/^0+/, '') : '';
  if (cleanPassword && (chest[`dk:${cleanPassword}`] ?? 0) > 0) return true;
  return false;
}

/**
 * Returns only Shop entries not yet available to the player:
 * excludes all cards from the 3 default starter decks (Yugi, Kaiba, FM)
 * and any card the player has already purchased into their Chest / Inventory.
 */
export function filterAvailableShopEntries(
  entries: readonly UnifiedShopEntry[],
  chest: FMChest = {}
): UnifiedShopEntry[] {
  return entries.filter(
    (entry) => !isStarterDeckCardEntry(entry) && !isShopEntryOwnedInChest(entry, chest)
  );
}
