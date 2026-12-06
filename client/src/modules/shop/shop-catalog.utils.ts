import type { CardData } from '@duel/duel-types';
import {
  getAllFMCards,
  isFMFusionResultId,
  normalizeFMName,
  resolveFMCard,
  type FMCardRecord,
} from '../../../../src/modules/free-duel/index.js';
import {
  getAllCatalogCards,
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

    entries.push({
      chestKey,
      fmId: fmRecord?.id ?? null,
      password,
      starchipCost: cost,
      cardData,
      raceLabel: cardData.race || (isSpellType(cardData.type) ? 'Magic' : isTrapType(cardData.type) ? 'Trap' : ''),
      isFusion: fmRecord ? isFMFusionResultId(fmRecord.id) : /fusion/i.test(cardData.type),
    });

    seenIds.add(cleanId);
    seenNames.add(normName);
  }

  // 2. Append remaining printed, non-Ritual FM cards
  for (const raw of getAllFMCards()) {
    if (raw.type === 'Ritual') continue;
    if (UNPRINTED_FM_CARD_IDS.has(raw.id)) continue;

    const normName = normalizeFMName(raw.name);
    const cleanPw = raw.password ? raw.password.replace(/^0+/, '') : '';
    if ((cleanPw && seenIds.has(cleanPw)) || seenNames.has(normName)) continue;

    const curatedPrice = CURATED_SHOP_PRICES[normName];
    const effectiveCost = raw.starchipCost ?? curatedPrice ?? null;
    if (effectiveCost === null) continue;

    const record: FMCardRecord =
      raw.starchipCost === effectiveCost ? raw : { ...raw, starchipCost: effectiveCost };
    const resolved = resolveShopCardData(record);
    const dbImg = cleanPw ? supabaseImageMap[cleanPw] : undefined;
    const imageUrl = dbImg || resolved.imageUrl;
    if (!imageUrl) continue;

    entries.push({
      chestKey: String(record.id),
      fmId: record.id,
      password: record.password ? record.password.padStart(8, '0') : null,
      starchipCost: effectiveCost,
      cardData: { ...resolved, imageUrl },
      raceLabel: record.type,
      isFusion: isFMFusionResultId(record.id),
    });

    if (cleanPw) seenIds.add(cleanPw);
    seenNames.add(normName);
  }

  return entries;
}
