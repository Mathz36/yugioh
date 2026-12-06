import type { CardData, CardInstance } from '../duel/duel.types.js';
import {
  FM_DUELISTS,
  type FMCardKind,
  type FMDeckEntry,
  type FMDuelistDefinition,
} from './duelist-decks.js';
import {
  getFMCardByName,
  normalizeFMName,
  resolveFMCard,
  toCardDataFromFM,
} from './fm-database.js';

export interface FMCardData extends CardData {
  fmKind: FMCardKind;
  race?: string;
  level: number;
}

export const toFMCardData = (entry: FMDeckEntry, imageCatalog: CardData[] = []): FMCardData => {
  const record = getFMCardByName(entry.name);
  if (record) {
    const base = toCardDataFromFM(record);
    const match = imageCatalog.find(
      (c) => normalizeFMName(c.name) === normalizeFMName(record.name) && Boolean(c.imageUrl)
    );
    return {
      ...base,
      namePt: match?.namePt ?? base.namePt,
      descriptionPt: match?.descriptionPt ?? base.descriptionPt,
      imageUrl: match?.imageUrl ?? base.imageUrl,
      effectType: match?.effectType ?? base.effectType,
      effectDefinition: match?.effectDefinition ?? base.effectDefinition,
      fmKind: entry.kind,
    };
  }

  const type =
    entry.kind === 'MONSTER'
      ? 'Normal Monster'
      : entry.kind === 'TRAP'
        ? 'Trap Card'
        : entry.kind === 'RITUAL'
          ? 'Ritual Monster'
          : 'Spell Card';
  const imageMatch = imageCatalog.find(
    (card) => normalizeFMName(card.name) === normalizeFMName(entry.name) && Boolean(card.imageUrl)
  );
  return {
    id: `fm-${normalizeFMName(entry.name).replace(/\s+/g, '-')}`,
    fmKind: entry.kind,
    name: entry.name,
    namePt: imageMatch?.namePt || entry.name,
    type,
    level: entry.kind === 'MONSTER' ? 4 : 0,
    attack: entry.attack,
    defense: entry.defense,
    description: `Carta de Yu-Gi-Oh! Forbidden Memories. Tipo: ${entry.kind}.`,
    descriptionPt: `Carta de Yu-Gi-Oh! Forbidden Memories. Tipo: ${entry.kind}.`,
    imageUrl: imageMatch?.imageUrl,
    race: entry.race,
  };
};

export const createSeededRandom = (seed: number): (() => number) => {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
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

const maxCopiesForName = (name: string): number =>
  /^(right arm|left arm|right leg|left leg) of the forbidden one$|^exodia the forbidden one$/i.test(
    name.trim()
  )
    ? 1
    : 3;

export const generateDuelistDeck = (
  duelistOrId: FMDuelistDefinition | string,
  seed: number,
  cardCount = 40,
  imageCatalog: CardData[] = []
): CardData[] => {
  const duelist =
    typeof duelistOrId === 'string'
      ? FM_DUELISTS.find((item) => item.id === duelistOrId)
      : duelistOrId;
  if (!duelist) throw new Error(`Unknown Free Duel opponent: ${String(duelistOrId)}`);
  if (!Number.isInteger(cardCount) || cardCount < 1) {
    throw new Error('cardCount must be a positive integer.');
  }

  const random = createSeededRandom(seed);
  const pool = duelist.deck.map((entry) => ({
    entry,
    data: toFMCardData(entry, imageCatalog),
    weight: entry.weight,
    key: normalizeFMName(entry.name),
  }));
  const copies = new Map<string, number>();
  const deck: CardData[] = [];

  for (let index = 0; index < cardCount; index++) {
    const available = pool.filter(
      (item) => (copies.get(item.key) ?? 0) < maxCopiesForName(item.entry.name)
    );
    if (available.length === 0) {
      throw new Error(`The ${duelist.name} pool cannot fill ${cardCount} cards within copy limits.`);
    }
    const picked = weightedPick(available, random);
    copies.set(picked.key, (copies.get(picked.key) ?? 0) + 1);
    deck.push(picked.data);
  }

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
};

export const expandUserDeckForFreeDuel = (
  cards: CardData[] | undefined,
  seed: number,
  imageCatalog: CardData[] = []
): CardData[] => {
  const valid = Array.isArray(cards) ? cards.filter((c) => c && c.id && c.name) : [];
  const copies = new Map<string, number>();
  const base: CardData[] = [];

  for (const card of valid) {
    if (base.length >= 40) break;
    const record = resolveFMCard(card);
    const data = record ? toCardDataFromFM(record) : card;
    const key = normalizeFMName(data.name);
    const nextCount = (copies.get(key) ?? 0) + 1;
    if (nextCount > maxCopiesForName(data.name)) continue;
    copies.set(key, nextCount);
    base.push({
      ...data,
      namePt: card.namePt ?? data.namePt,
      descriptionPt: card.descriptionPt ?? data.descriptionPt,
      imageUrl: card.imageUrl ?? data.imageUrl,
    });
  }

  return base;
};

export const isFMCardInstance = (card: CardInstance): boolean =>
  Boolean((card.data as Partial<FMCardData>).fmKind);
