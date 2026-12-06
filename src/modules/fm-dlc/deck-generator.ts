import type { CardData, CardInstance } from '../../duel/duel-types.js';
import { FM_DUELISTS, type FMCardKind, type FMDeckEntry, type FMDuelistDefinition } from './duelist-decks.js';
import { findFMCardByName, findFMCardFor, fmRecordToCardData } from './fm-database.js';

export interface FMCardData extends CardData {
  fmKind: FMCardKind;
  race?: string;
  /** Level from the FM card data; 0 only when the card is not in the FM database. */
  level: number;
}

const normalizeName = (value: string): string =>
  value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export const toFMCardData = (entry: FMDeckEntry, imageCatalog: CardData[] = []): FMCardData => {
  // Pool entries are original FM cards: prefer the imported FM data (level, image, text).
  const record = findFMCardByName(entry.name);
  if (record) return { ...fmRecordToCardData(record, imageCatalog), fmKind: entry.kind };
  const type = entry.kind === 'MONSTER'
    ? 'Normal Monster'
    : entry.kind === 'TRAP'
      ? 'Trap Card'
      : entry.kind === 'RITUAL'
        ? 'Ritual Spell'
        : entry.kind === 'EQUIP'
          ? 'Equip Spell'
          : entry.kind === 'FIELD'
            ? 'Field Spell'
            : 'Spell Card';
  const imageMatch = imageCatalog.find((card) => normalizeName(card.name) === normalizeName(entry.name) && Boolean(card.imageUrl));
  return {
    id: `fm-${normalizeName(entry.name).replace(/\s+/g, '-')}`,
    fmKind: entry.kind,
    name: entry.name,
    namePt: imageMatch?.namePt || entry.name,
    type,
    level: 0,
    attack: entry.attack,
    defense: entry.defense,
    description: `Carta de Yu-Gi-Oh! Forbidden Memories. Tipo: ${entry.kind}.`,
    descriptionPt: `Carta de Yu-Gi-Oh! Forbidden Memories. Tipo: ${entry.kind}.`,
    imageUrl: imageMatch?.imageUrl,
    race: entry.race,
  } as FMCardData;
};

export const getDuelistCardPool = (duelist: FMDuelistDefinition) =>
  duelist.deck.map((entry) => ({ entry, data: toFMCardData(entry) }));

export const createSeededRandom = (seed: number): (() => number) => {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const weightedPick = <T extends { weight: number }>(items: T[], random: () => number): T => {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
  if (total <= 0) throw new Error('The duelists deck pool must have a positive total weight.');
  let roll = random() * total;
  for (const item of items) {
    roll -= Math.max(0, item.weight);
    if (roll < 0) return item;
  }
  return items[items.length - 1];
};

export const createInstance = (data: CardData, uid: string): CardInstance => ({
  uid,
  data,
  position: 'ATTACK',
  hasAttacked: false,
  hasChangedPositionThisTurn: false,
  turnSummoned: 0,
  monstersDestroyedCount: 0,
  hasAttackedDirectly: false,
});

export const generateDuelistDeck = (
  duelistOrId: FMDuelistDefinition | string,
  seed: number,
  cardCount = 40,
  imageCatalog: CardData[] = []
): CardInstance[] => {
  const duelist = typeof duelistOrId === 'string'
    ? FM_DUELISTS.find((item) => item.id === duelistOrId)
    : duelistOrId;
  if (!duelist) throw new Error(`Unknown Forbidden Memories duelist: ${String(duelistOrId)}`);
  if (!Number.isInteger(cardCount) || cardCount < 1) throw new Error('cardCount must be a positive integer.');

  const random = createSeededRandom(seed);
  const pool = duelist.deck.map((entry) => ({
    entry,
    data: toFMCardData(entry, imageCatalog),
    weight: entry.weight,
    key: normalizeName(entry.name),
  }));
  const copies = new Map<string, number>();
  const deck: CardInstance[] = [];

  // Forbidden Memories limits a deck to three copies of a card.
  for (let index = 0; index < cardCount; index++) {
    const available = pool.filter((item) => (copies.get(item.key) ?? 0) < maxCopiesForName(item.entry.name));
    if (available.length === 0) {
      throw new Error(`The ${duelist.name} pool cannot fill ${cardCount} cards within copy limits.`);
    }
    const picked = weightedPick(available, random);
    copies.set(picked.key, (copies.get(picked.key) ?? 0) + 1);
    deck.push(createInstance(picked.data, `${duelist.id}-${seed}-${index}`));
  }

  // Fisher-Yates shuffle keeps the result deterministic for a given seed.
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
};

const maxCopiesForName = (name: string): number =>
  /^(right arm|left arm|right leg|left leg) of the forbidden one$|^exodia the forbidden one$/i.test(name.trim()) ? 1 : 3;

export const expandUserDeck = (cards: CardData[] | undefined, seed: number, imageCatalog: CardData[] = []): CardInstance[] => {
  const valid = Array.isArray(cards) ? cards.filter((card) => card && card.id && card.name) : [];
  const copies = new Map<string, number>();
  const base: CardInstance[] = [];

  // The existing deck builder remains the player's deck source, but only cards that
  // exist in Forbidden Memories are kept (matched by password, then exact name) and
  // they use FM stats. The result follows FM's 40-card and copy-limit constraints.
  for (const card of valid) {
    if (base.length >= 40) break;
    const record = findFMCardFor(card);
    if (!record) continue;
    const data = fmRecordToCardData(record, imageCatalog);
    const key = normalizeName(data.name);
    const nextCount = (copies.get(key) ?? 0) + 1;
    if (nextCount > maxCopiesForName(data.name)) continue;
    copies.set(key, nextCount);
    base.push(createInstance(data, `player-${seed}-${base.length}`));
  }

  // If an imported/legacy deck is short, fill only the missing slots from a
  // unique, provisional pool of FM monsters. This is not the original starter deck.
  const uniqueMonsters = new Map<string, FMDeckEntry>();
  for (const entry of FM_DUELISTS.flatMap((duelist) => duelist.deck)) {
    if (entry.kind === 'MONSTER') uniqueMonsters.set(normalizeName(entry.name), entry);
  }
  const fallbackPool = Array.from(uniqueMonsters.values()).map((entry) => ({
    entry,
    weight: 1,
    key: normalizeName(entry.name),
  }));
  const random = createSeededRandom(seed);
  while (base.length < 40) {
    const available = fallbackPool.filter((item) => (copies.get(item.key) ?? 0) < maxCopiesForName(item.entry.name));
    if (available.length === 0) throw new Error('Unable to complete the player deck within Forbidden Memories copy limits.');
    const picked = weightedPick(available, random);
    copies.set(picked.key, (copies.get(picked.key) ?? 0) + 1);
    base.push(createInstance(toFMCardData(picked.entry, imageCatalog), `player-${seed}-fallback-${base.length}`));
  }
  return base;
};

export const isFMMonster = (card: CardInstance): boolean => {
  const fmKind = (card.data as FMCardData).fmKind;
  if (fmKind) return fmKind === 'MONSTER';
  return /monster/i.test(card.data.type) && !/ritual/i.test(card.data.type);
};

export const isFMTrap = (card: CardInstance): boolean =>
  (card.data as FMCardData).fmKind === 'TRAP' || /trap|armadilha/i.test(card.data.type);

export const getCardKind = (card: CardInstance): FMCardKind => {
  const explicit = (card.data as FMCardData).fmKind;
  if (explicit) return explicit;
  if (/monster/i.test(card.data.type)) return 'MONSTER';
  if (/trap|armadilha/i.test(card.data.type)) return 'TRAP';
  if (/ritual/i.test(card.data.type)) return 'RITUAL';
  if (/equip/i.test(card.data.type)) return 'EQUIP';
  if (/field/i.test(card.data.type)) return 'FIELD';
  return 'MAGIC';
};
