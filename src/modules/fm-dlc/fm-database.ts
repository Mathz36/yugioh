/**
 * Read-only access to Forbidden Memories card facts and the fusion table.
 * Data: sg4e/YGOFM-gamedata `sqlite/fm-sqlite3.db` (MIT, see data/LICENSE-YGOFM-gamedata.txt),
 * exported by scripts/import-fm-dlc-gamedata.ts. Text facts only; no artwork or audio.
 */
import type { CardData } from '../../duel/duel-types.js';
import type { FMCardData } from './deck-generator.js';
import type { FMCardKind } from './duelist-decks.js';
import { isGuardianStar, type GuardianStar } from './guardian-stars.js';
import rawCards from './data/fm-cards.json';
import rawFusions from './data/fm-fusions.json';
import rawEquips from './data/fm-equips.json';

export interface FMCardRecord {
  id: number;
  name: string;
  /** Monster race (e.g. "Dragon") or one of Magic / Equip / Trap / Ritual. */
  type: string;
  attack: number;
  defense: number;
  level: number | null;
  /** Two stars for monsters, empty for non-monsters. */
  guardianStars: GuardianStar[];
  /** Card password, null for the 24 cards without one. */
  password: string | null;
  description: string;
  /** Password-shop price in Star Chips; null when the game does not sell the card. */
  starchipCost: number | null;
}

const NON_MONSTER_TYPES: Readonly<Record<string, FMCardKind>> = {
  Magic: 'MAGIC',
  Equip: 'EQUIP',
  Trap: 'TRAP',
  Ritual: 'RITUAL',
};

export const normalizeFMName = (value: string): string =>
  value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

type RawCard = Omit<FMCardRecord, 'guardianStars'> & { guardianStars: string[] };
const stripZeros = (value: string): string => value.trim().replace(/^0+/, '');

const CARDS: readonly FMCardRecord[] = (rawCards as RawCard[])
  .map((card) => ({ ...card, guardianStars: card.guardianStars.filter(isGuardianStar) }));
const BY_ID = new Map<number, FMCardRecord>(CARDS.map((card) => [card.id, card]));
const BY_NAME = new Map<string, FMCardRecord>(CARDS.map((card) => [normalizeFMName(card.name), card]));
const BY_PASSWORD = new Map<string, FMCardRecord>(
  CARDS.flatMap((card) => (card.password ? [[stripZeros(card.password), card] as [string, FMCardRecord]] : []))
);
const FUSIONS = new Map<string, number>(
  (rawFusions as [number, number, number][]).map(([a, b, result]) => [`${a}:${b}`, result])
);

export const getFMCardCount = (): number => CARDS.length;
export const getFMFusionCount = (): number => FUSIONS.size;
const EQUIPS = new Set<string>((rawEquips as [number, number][]).map(([equip, monster]) => `${equip}:${monster}`));

/** True when the equip card fits the monster (the game's equip table, 4,041 pairs). */
export const canEquip = (equipId: number, monsterId: number): boolean => EQUIPS.has(`${equipId}:${monsterId}`);

/** ATK/DEF raise of an equip: +500 per level; Megamorph is two levels (+1000). */
export const getEquipBonus = (equip: FMCardRecord): number => (equip.name === 'Megamorph' ? 1000 : 500);
export const getFMCardById = (id: number): FMCardRecord | undefined => BY_ID.get(id);

/** Every FM card record, in card id order. */
export const getAllFMCardRecords = (): readonly FMCardRecord[] => CARDS;

/** Exact (normalized) name match only: no alias guessing between TCG and FM names. */
export const findFMCardByName = (name: string): FMCardRecord | undefined => BY_NAME.get(normalizeFMName(name));

/** Password match (leading zeros ignored). Card passwords are shared with other Yu-Gi-Oh! catalogs. */
export const findFMCardByPassword = (password: string | number): FMCardRecord | undefined =>
  BY_PASSWORD.get(stripZeros(String(password)));

/** Maps any catalog card to its FM record: by password first, then by exact normalized name. */
export const findFMCardFor = (card: { id?: string | number; name: string }): FMCardRecord | undefined =>
  (card.id !== undefined ? findFMCardByPassword(card.id) : undefined) ?? findFMCardByName(card.name);

export const isFMRecordMonster = (card: FMCardRecord): boolean => !(card.type in NON_MONSTER_TYPES);

export const getFMRecordKind = (card: FMCardRecord): FMCardKind => {
  if (card.type === 'Magic' && /^(forest|wasteland|mountain|sogen|umi|yami)$/i.test(card.name)) return 'FIELD';
  return NON_MONSTER_TYPES[card.type] ?? 'MONSTER';
};

/**
 * Fusion table lookup. The table stores each unordered pair once; like
 * sg4e's FMDB.fuseImpl, both orders are checked so the lookup is commutative.
 */
export const lookupFusion = (firstId: number, secondId: number): FMCardRecord | undefined => {
  const resultId = FUSIONS.get(`${firstId}:${secondId}`) ?? FUSIONS.get(`${secondId}:${firstId}`);
  return resultId === undefined ? undefined : BY_ID.get(resultId);
};

const IMAGE_HOST = 'https://images.ygoprodeck.com/images/cards';

/** Converts an FM record into card data with FM stats. Monsters are typed as Normal Monster unless marked as a fusion result. */
export const fmRecordToCardData = (card: FMCardRecord, imageCatalog: CardData[] = [], options: { fusionResult?: boolean } = {}): FMCardData => {
  const kind = getFMRecordKind(card);
  const imageMatch = imageCatalog.find((item) => normalizeFMName(item.name) === normalizeFMName(card.name) && Boolean(item.imageUrl));
  const typeLabel: Record<FMCardKind, string> = {
    MONSTER: options.fusionResult ? 'Fusion Monster' : 'Normal Monster',
    MAGIC: 'Spell Card',
    EQUIP: 'Equip Spell',
    FIELD: 'Field Spell',
    TRAP: 'Trap Card',
    RITUAL: 'Ritual Spell',
  };
  return {
    id: card.password ?? `fm-${card.id}`,
    fmKind: kind,
    name: card.name,
    namePt: imageMatch?.namePt || card.name,
    type: typeLabel[kind],
    level: card.level ?? 0,
    attack: card.attack,
    defense: card.defense,
    description: card.description || `Carta de Yu-Gi-Oh! Forbidden Memories. Tipo: ${card.type}.`,
    descriptionPt: imageMatch?.descriptionPt,
    imageUrl: imageMatch?.imageUrl ?? (card.password ? `${IMAGE_HOST}/${stripZeros(card.password)}.jpg` : undefined),
    race: kind === 'MONSTER' ? card.type : undefined,
  };
};

/** The full 722-card Forbidden Memories catalog as card data (deck builder source). */
export const getFMCatalogCards = (): FMCardData[] => CARDS.map((card) => fmRecordToCardData(card));
