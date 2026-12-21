import type { CardData } from '@duel/duel-types';
import type { DeckCardEntry, DeckModel } from '@duel/deck-service';
import { createYugiDeck, createKaibaDeck, CLASSIC_CARDS } from '@duel/starter-decks';
import {
  generateFMStarterCardDataDeck,
  isFMFusionResultCard,
  isFMRitualMonsterCard,
  normalizeFMName,
  toCardDataFromFM,
  type FMCardRecord,
} from '../../../../src/modules/free-duel/index.js';
import { getChestFMCardRecords, loadFMProgress } from '../../utils/fmProgress';
import duelistKingdomCatalog from '../../data/duelist-kingdom-catalog.json';

export type CardFilterType = 'ALL' | 'MONSTER' | 'FUSION' | 'RITUAL' | 'SPELL' | 'EQUIP' | 'TRAP';
export type CardLevelFilter = 'ALL' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9+';
export type CardSortOption = 'NAME_ASC' | 'ATK_DESC' | 'DEF_DESC' | 'LEVEL_DESC';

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
    {
      id: 'prebuilt-fm-starter',
      name: 'Deck Inicial (Forbidden Memories)',
      description: 'Deck inicial balanceado de 40 cartas no estilo clássico de Forbidden Memories.',
      isActive: false,
      isPrebuilt: true,
      cards: groupCardList(generateFMStarterCardDataDeck(2026)),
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

export const getCatalogWithChestCards = (scope?: string, isGuest = false): CardData[] => {
  const base = getAllCatalogCards();
  const progress = loadFMProgress(scope, isGuest);
  const chestRecords = getChestFMCardRecords(progress.chest);
  if (chestRecords.length === 0) return base;
  const chestCards = chestRecords.map((record) => toCardDataFromFM(record));
  return sanitizeCatalogCards([...base, ...chestCards]);
};

/**
 * Returns only cards unlocked for the player: cards from the 3 starter decks
 * (Yugi, Kaiba, FM Starter) plus cards purchased in the Star Chip Shop (Chest).
 * Guests only have access to the 3 starter decks.
 */
export const getUnlockedDeckBuilderCards = (scope?: string, isGuest = false): CardData[] => {
  const starterCards: CardData[] = [];
  for (const deck of getPrebuiltDecksList()) {
    for (const entry of deck.cards) {
      starterCards.push(entry.card);
    }
  }
  const progress = loadFMProgress(scope, isGuest);
  const chestCards: CardData[] = getChestFMCardRecords(progress.chest).map((record) =>
    resolveShopCardData(record)
  );

  // Also resolve curated Duelist Kingdom cards purchased in the Shop ("dk:<cardId>")
  const { byId } = getCatalogLookup();
  for (const [key, qty] of Object.entries(progress.chest)) {
    if (qty <= 0 || !key.startsWith('dk:')) continue;
    const cleanId = key.slice(3).replace(/^0+/, '');
    const dkMatch = byId.get(cleanId);
    if (dkMatch) {
      chestCards.push(dkMatch);
    }
  }

  return sanitizeCatalogCards([...starterCards, ...chestCards]);
};

let cachedCatalogLookup: {
  byId: Map<string, CardData>;
  byName: Map<string, CardData>;
} | null = null;

function getCatalogLookup() {
  if (cachedCatalogLookup) return cachedCatalogLookup;
  const byId = new Map<string, CardData>();
  const byName = new Map<string, CardData>();
  for (const card of getAllCatalogCards()) {
    byId.set(String(card.id).replace(/^0+/, ''), card);
    byName.set(normalizeFMName(card.name), card);
  }
  cachedCatalogLookup = { byId, byName };
  return cachedCatalogLookup;
}

/**
 * Resolves an FM shop record into full CardData, prioritizing Supabase/catalog
 * artwork and PT-BR translations when available.
 */
export const resolveShopCardData = (record: FMCardRecord): CardData => {
  const base = toCardDataFromFM(record);
  const { byId, byName } = getCatalogLookup();
  const cleanId = record.password ? record.password.replace(/^0+/, '') : '';
  const match = (cleanId ? byId.get(cleanId) : undefined) ?? byName.get(normalizeFMName(record.name));
  if (!match) return base;
  return {
    ...base,
    namePt: match.namePt ?? base.namePt,
    descriptionPt: match.descriptionPt ?? base.descriptionPt,
    imageUrl: match.imageUrl || base.imageUrl,
    attribute: match.attribute ?? base.attribute,
    effectType: match.effectType ?? base.effectType,
    effectDefinition: match.effectDefinition ?? base.effectDefinition,
  };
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

export const isEquipCard = (card: Pick<CardData, 'type' | 'race' | 'effectDefinition'>): boolean =>
  card.effectDefinition?.action === 'EQUIP_MONSTER' ||
  (card.race ?? '').toLowerCase() === 'equip' ||
  card.type.toLowerCase().includes('equip');

export const isFusionCard = (card: Pick<CardData, 'id' | 'name' | 'type'>): boolean =>
  isFMFusionResultCard(card);

export const isRitualCard = (card: Pick<CardData, 'id' | 'name' | 'type'>): boolean =>
  isFMRitualMonsterCard(card);

export const matchesLevelFilter = (level: number | null | undefined, filter: CardLevelFilter): boolean => {
  if (filter === 'ALL') return true;
  const lvl = typeof level === 'number' ? level : 0;
  if (filter === '9+') return lvl >= 9;
  return lvl === Number(filter);
};

export const filterCatalogByType = (cards: CardData[], filter: CardFilterType): CardData[] => {
  if (filter === 'MONSTER') return cards.filter((c) => isMonsterType(c.type));
  if (filter === 'FUSION') return cards.filter((c) => isFusionCard(c));
  if (filter === 'RITUAL') return cards.filter((c) => isRitualCard(c));
  if (filter === 'SPELL') return cards.filter((c) => isSpellType(c.type));
  if (filter === 'EQUIP') return cards.filter((c) => isEquipCard(c));
  if (filter === 'TRAP') return cards.filter((c) => isTrapType(c.type));
  return cards;
};

const CARD_TYPE_PT: Readonly<Record<string, string>> = {
  'normal monster': 'Monstro Normal',
  'effect monster': 'Monstro de Efeito',
  'flip effect monster': 'Monstro de Efeito Virar',
  'fusion monster': 'Monstro de Fusão',
  'ritual monster': 'Monstro de Ritual',
  'spell card': 'Carta Mágica',
  'trap card': 'Carta Armadilha',
};

const CARD_RACE_PT: Readonly<Record<string, string>> = {
  aqua: 'Água',
  beast: 'Besta',
  'beast-warrior': 'Besta-Guerreira',
  continuous: 'Contínua',
  counter: 'Resposta',
  dinosaur: 'Dinossauro',
  dragon: 'Dragão',
  equip: 'Equipamento',
  fairy: 'Fada',
  field: 'Campo',
  fiend: 'Demônio',
  fish: 'Peixe',
  immortal: 'Imortal',
  insect: 'Inseto',
  machine: 'Máquina',
  magic: 'Magia',
  normal: 'Normal',
  plant: 'Planta',
  pyro: 'Piro',
  'quick-play': 'Rápida',
  reptile: 'Réptil',
  ritual: 'Ritual',
  rock: 'Rocha',
  'sea serpent': 'Serpente Marinha',
  spellcaster: 'Mago',
  thunder: 'Trovão',
  trap: 'Armadilha',
  warrior: 'Guerreiro',
  'winged beast': 'Besta Alada',
  zombie: 'Zumbi',
};

const CARD_ATTRIBUTE_PT: Readonly<Record<string, string>> = {
  dark: 'TREVAS',
  light: 'LUZ',
  earth: 'TERRA',
  water: 'ÁGUA',
  fire: 'FOGO',
  wind: 'VENTO',
  divine: 'DIVINO',
  monster: 'MONSTRO',
};

export const localizeCardType = (type: string | undefined, isPt: boolean): string => {
  if (!type) return '';
  if (!isPt) return type;
  return CARD_TYPE_PT[type.trim().toLowerCase()] ?? type;
};

export const localizeCardRace = (race: string | undefined, isPt: boolean): string => {
  if (!race) return '';
  if (!isPt) return race;
  return CARD_RACE_PT[race.trim().toLowerCase()] ?? race;
};

export const localizeCardAttribute = (attr: string | undefined, isPt: boolean): string => {
  if (!attr) return '';
  if (!isPt) return attr;
  return CARD_ATTRIBUTE_PT[attr.trim().toLowerCase()] ?? attr;
};

export const sortCatalogCards = (cards: CardData[], sortBy: CardSortOption): CardData[] => {
  const list = [...cards];
  switch (sortBy) {
    case 'ATK_DESC':
      return list.sort((a, b) => (b.attack ?? -1) - (a.attack ?? -1) || a.name.localeCompare(b.name));
    case 'DEF_DESC':
      return list.sort((a, b) => (b.defense ?? -1) - (a.defense ?? -1) || a.name.localeCompare(b.name));
    case 'LEVEL_DESC':
      return list.sort((a, b) => (b.level ?? 0) - (a.level ?? 0) || (b.attack ?? 0) - (a.attack ?? 0));
    case 'NAME_ASC':
    default:
      return list.sort((a, b) => a.name.localeCompare(b.name));
  }
};
