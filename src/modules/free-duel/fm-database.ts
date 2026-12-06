/**
 * Read-only access to Free Duel card metadata, fusion table, and equip table.
 * Data source: sg4e/YGOFM-gamedata (MIT, see data/LICENSE-YGOFM-gamedata.txt).
 * Guardian Stars are intentionally excluded per project rules.
 */

import type { CardData, CardEffectDefinition, CardEffectType } from '../../shared/types/card.types.js';
import rawCards from './data/fm-cards.json';
import rawEquips from './data/fm-equips.json';
import rawFusions from './data/fm-fusions.json';

export type FMCardKind = 'MONSTER' | 'MAGIC' | 'EQUIP' | 'TRAP' | 'RITUAL';

export interface FMCardRecord {
  id: number;
  name: string;
  namePt?: string;
  type: string;
  attack: number;
  defense: number;
  level: number | null;
  password: string | null;
  description: string;
  descriptionPt?: string;
  starchipCost: number | null;
}

const NON_MONSTER_TYPES: Readonly<Record<string, FMCardKind>> = {
  Magic: 'MAGIC',
  Equip: 'EQUIP',
  Trap: 'TRAP',
  Ritual: 'RITUAL',
};

export function normalizeFMName(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function stripLeadingZeros(value: string): string {
  return value.trim().replace(/^0+/, '');
}

const CARDS: readonly FMCardRecord[] = rawCards as FMCardRecord[];
const BY_ID = new Map<number, FMCardRecord>();
const BY_PASSWORD = new Map<string, FMCardRecord>();
const BY_NAME = new Map<string, FMCardRecord>();

for (const card of CARDS) {
  BY_ID.set(card.id, card);
  if (card.password) {
    BY_PASSWORD.set(stripLeadingZeros(card.password), card);
  }
  const normalized = normalizeFMName(card.name);
  if (!BY_NAME.has(normalized)) {
    BY_NAME.set(normalized, card);
  }
}

const FUSION_MAP = new Map<number, number>();
const FUSION_RECIPES_BY_RESULT = new Map<number, [number, number][]>();
const encodePair = (a: number, b: number): number => a * 10000 + b;
for (const [a, b, result] of rawFusions as [number, number, number][]) {
  FUSION_MAP.set(encodePair(a, b), result);
  FUSION_MAP.set(encodePair(b, a), result);
  let list = FUSION_RECIPES_BY_RESULT.get(result);
  if (!list) {
    list = [];
    FUSION_RECIPES_BY_RESULT.set(result, list);
  }
  if (list.length < 5) {
    list.push([a, b]);
  }
}

/**
 * Canonical Yu-Gi-Oh! Fusion Monsters present in the 722-card FM set,
 * mapped to their official required Fusion Materials.
 */
export const OFFICIAL_FUSION_MONSTERS: Readonly<Record<number, readonly string[]>> = {
  15: ['Flame Manipulator', 'Masaki the Legendary Swordsman'], // Flame Swordsman
  30: ['Skull Servant', 'Battle Warrior'], // Zombie Warrior
  37: ['Gaia the Fierce Knight', 'Curse of Dragon'], // Gaia the Dragon Champion
  43: ['M-Warrior #1', 'M-Warrior #2'], // Karbonala Warrior
  69: ['Time Wizard', 'Baby Dragon'], // Thousand Dragon
  86: ['Frenzied Panda', 'Ryu-Kishin'], // Barox
  92: ['Battle Ox', 'Mystic Horseman'], // Rabid Horseman
  133: ['Monster Egg', 'Hinotama Soul'], // Charubin the Fire Knight
  168: ['Firegrass', 'Petit Dragon'], // Darkfire Dragon
  189: ['Petit Angel', 'Mystical Sheep #2'], // Fusionist
  215: ['Skull Servant', 'Dissolverock'], // Flame Ghost
  217: ['Summoned Skull', 'Red-Eyes B. Dragon'], // B. Skull Dragon
  223: ['Mystic Lamp', 'Hyosube'], // Roaring Ocean Snake
  230: ['Fusionist', 'Enchanting Mermaid'], // Rare Fish
  272: ['Tyhone', 'Wings of Wicked Flame'], // Mavelus
  294: ['Armaill', 'One-Eyed Shield Dragon'], // Dragoness the Wicked Knight
  370: ['Giga-Tech Wolf', 'Cannon Soldier'], // Labyrinth Tank
  380: ['Blue-Eyes White Dragon', 'Blue-Eyes White Dragon', 'Blue-Eyes White Dragon'], // Blue-Eyes Ultimate Dragon
  385: ['Crass Clown', 'Dream Clown'], // Bickuribox
  389: ['Guardian of the Labyrinth', 'Protector of the Throne'], // Giltia the D. Knight
  409: ['Steel Ogre Grotto #1', 'Lesser Dragon'], // Metal Dragon
  427: ['Winged Dragon #1', 'Fairy Dragon'], // Kaiser Dragon
  437: ['Bottom Dweller', 'Tongyo'], // Deepsea Shark
  442: ['Fairy Dragon', 'Amazon of the Seas', 'Zone Eater'], // Aqua Dragon
  458: ['Ocubeam', 'Mega Thunderball'], // Kaminari Attack
  465: ['Blue-Winged Crown', 'Niwatori'], // Punished Eagle
  467: ['Faith Bird', 'Skull Red Bird'], // Crimson Sunbird
  471: ['Lord of the Lamp', 'Invader from Another Dimension'], // Soul Hunter
  482: ['Trakadon', 'Flame Viper'], // Pragtical
  487: ['Silver Fang', 'Darkworld Thorns'], // Flower Wolf
  495: ['Witch of the Black Forest', 'Lady of Faith'], // Musician King
  508: ['Blast Juggler', 'Two-Headed King Rex'], // Cyber Saurus
  509: ['Two-Headed King Rex', 'Crawling Dragon #2'], // Bracchio-raidus
  521: ['Takuhee', 'Temple of Skulls'], // Skullbird
  531: ['Giant Soldier of Stone', 'Ancient Elf'], // Mystical Sand
  533: ['Kuwagata a', 'Hercules Beetle'], // Kwagar Hercules
  545: ['The Snake Hair', 'Blackland Fire Dragon'], // Skelgon
  564: ['The Snake Hair', 'Dragon Zombie'], // Great Mammoth of Goldfine
  565: ['Sea Kamen', 'Gruesome Goo', 'Amazon of the Seas'], // Man-Eating Black Shark
  572: ["Queen's Double", 'Hibikime'], // Empress Judge
  594: ['Feral Imp', 'Snakeyashi'], // Rose Spectre of Dunn
  613: ['Thunder Dragon', 'Thunder Dragon'], // Twin-Headed Thunder Dragon
  617: ['Water Magician', 'Behegon'], // Marine Beast
  618: ['Sonic Maid', 'Beautiful Headhuntress'], // Warrior of Tradition
  707: ['Tainted Wisdom', 'Ancient Brain'], // Skull Knight
  713: ['Red-Eyes B. Dragon', 'Meteor Dragon'], // Meteor B. Dragon
};

const EQUIP_SET = new Set<number>();
for (const [equipId, monsterId] of rawEquips as [number, number][]) {
  EQUIP_SET.add(encodePair(equipId, monsterId));
}

const FM_SPELL_TRAP_EFFECTS: Readonly<
  Record<string, { effectType: CardEffectType; effectDefinition: CardEffectDefinition }>
> = {
  // Burn & Heal Spells
  'sparks': { effectType: 'NORMAL', effectDefinition: { action: 'INFLICT_DAMAGE', value: 500 } },
  'hinotama': { effectType: 'NORMAL', effectDefinition: { action: 'INFLICT_DAMAGE', value: 500 } },
  'final flame': { effectType: 'NORMAL', effectDefinition: { action: 'INFLICT_DAMAGE', value: 600 } },
  'ookazi': { effectType: 'NORMAL', effectDefinition: { action: 'INFLICT_DAMAGE', value: 800 } },
  'tremendous fire': { effectType: 'NORMAL', effectDefinition: { action: 'INFLICT_DAMAGE', value: 1000 } },
  'mooyan curry': { effectType: 'NORMAL', effectDefinition: { action: 'GAIN_LP', value: 200 } },
  'red medicine': { effectType: 'NORMAL', effectDefinition: { action: 'GAIN_LP', value: 500 } },
  'goblin s secret remedy': { effectType: 'NORMAL', effectDefinition: { action: 'GAIN_LP', value: 1000 } },
  'soul of the pure': { effectType: 'NORMAL', effectDefinition: { action: 'GAIN_LP', value: 2000 } },
  'dian keto the cure master': { effectType: 'NORMAL', effectDefinition: { action: 'GAIN_LP', value: 5000 } },
  // Mass Removal Spells
  'dark hole': { effectType: 'NORMAL', effectDefinition: { action: 'DESTROY_ALL_MONSTERS' } },
  'raigeki': { effectType: 'NORMAL', effectDefinition: { action: 'DESTROY_OPPONENT_MONSTERS' } },
  'harpie s feather duster': {
    effectType: 'NORMAL',
    effectDefinition: { action: 'DESTROY_ALL_OPPONENT_SPELL_TRAPS' },
  },
  'crush card': {
    effectType: 'NORMAL',
    effectDefinition: { action: 'DESTROY_OPPONENT_MONSTERS_ATK_MIN', minAtk: 1500 },
  },
  'dragon capture jar': {
    effectType: 'NORMAL',
    effectDefinition: { action: 'DESTROY_MONSTERS_BY_RACE', race: 'Dragon' },
  },
  'warrior elimination': {
    effectType: 'NORMAL',
    effectDefinition: { action: 'DESTROY_MONSTERS_BY_RACE', race: 'Warrior' },
  },
  'eternal rest': {
    effectType: 'NORMAL',
    effectDefinition: { action: 'DESTROY_MONSTERS_BY_RACE', race: 'Zombie' },
  },
  'stain storm': {
    effectType: 'NORMAL',
    effectDefinition: { action: 'DESTROY_MONSTERS_BY_RACE', race: 'Machine' },
  },
  'eradicating aerosol': {
    effectType: 'NORMAL',
    effectDefinition: { action: 'DESTROY_MONSTERS_BY_RACE', race: 'Insect' },
  },
  'breath of light': {
    effectType: 'NORMAL',
    effectDefinition: { action: 'DESTROY_MONSTERS_BY_RACE', race: 'Rock' },
  },
  'eternal draught': {
    effectType: 'NORMAL',
    effectDefinition: { action: 'DESTROY_MONSTERS_BY_RACE', race: 'Fish' },
  },
  'exile of the wicked': {
    effectType: 'NORMAL',
    effectDefinition: { action: 'DESTROY_MONSTERS_BY_RACE', race: 'Fiend' },
  },
  'last day of witch': {
    effectType: 'NORMAL',
    effectDefinition: { action: 'DESTROY_MONSTERS_BY_RACE', race: 'Spellcaster' },
  },
  // 10 FM Traps
  'house of adhesive tape': {
    effectType: 'TRIGGER',
    effectDefinition: { action: 'FM_ATTACK_TRAP', maxAtk: 500 },
  },
  'adhesive tape': {
    effectType: 'TRIGGER',
    effectDefinition: { action: 'FM_ATTACK_TRAP', maxAtk: 500 },
  },
  'eatgaboon': {
    effectType: 'TRIGGER',
    effectDefinition: { action: 'FM_ATTACK_TRAP', maxAtk: 500 },
  },
  'bear trap': {
    effectType: 'TRIGGER',
    effectDefinition: { action: 'FM_ATTACK_TRAP', maxAtk: 1500 },
  },
  'invisible wire': {
    effectType: 'TRIGGER',
    effectDefinition: { action: 'FM_ATTACK_TRAP', maxAtk: 2000 },
  },
  'acid trap hole': {
    effectType: 'TRIGGER',
    effectDefinition: { action: 'FM_ATTACK_TRAP', maxAtk: 3000 },
  },
  'widespread ruin': {
    effectType: 'TRIGGER',
    effectDefinition: { action: 'FM_ATTACK_TRAP', maxAtk: 999999 },
  },
  'fake trap': {
    effectType: 'TRIGGER',
    effectDefinition: { action: 'FM_FAKE_TRAP' },
  },
  'goblin fan': {
    effectType: 'TRIGGER',
    effectDefinition: { action: 'FM_REFLECT_BURN_TRAP' },
  },
  'bad reaction to simochi': {
    effectType: 'TRIGGER',
    effectDefinition: { action: 'FM_REVERSE_HEAL_TRAP' },
  },
  'reverse trap': {
    effectType: 'TRIGGER',
    effectDefinition: { action: 'FM_REVERSE_EQUIP_TRAP' },
  },
};

export function getAllFMCards(): readonly FMCardRecord[] {
  return CARDS;
}

export function getFMCardById(fmId: number): FMCardRecord | undefined {
  return BY_ID.get(fmId);
}

export function getFMCardByPassword(password: string): FMCardRecord | undefined {
  const clean = stripLeadingZeros(password);
  return clean ? BY_PASSWORD.get(clean) : undefined;
}

export function getFMCardByName(name: string): FMCardRecord | undefined {
  return BY_NAME.get(normalizeFMName(name));
}

export function resolveFMCard(card: Pick<CardData, 'id' | 'name'>): FMCardRecord | undefined {
  if (card.id) {
    const byPw = getFMCardByPassword(card.id);
    if (byPw) return byPw;
    const numericId = Number.parseInt(card.id, 10);
    if (Number.isFinite(numericId) && BY_ID.has(numericId)) {
      return BY_ID.get(numericId);
    }
  }
  return getFMCardByName(card.name);
}

export function getFMCardKind(record: FMCardRecord): FMCardKind {
  return NON_MONSTER_TYPES[record.type] ?? 'MONSTER';
}

export function findFMFusionResult(fmIdA: number, fmIdB: number): FMCardRecord | undefined {
  const resultId = FUSION_MAP.get(encodePair(fmIdA, fmIdB));
  return resultId !== undefined ? BY_ID.get(resultId) : undefined;
}

export function isFMFusionResultId(fmId: number): boolean {
  return fmId in OFFICIAL_FUSION_MONSTERS;
}

export function isFMFusionResultCard(card: Pick<CardData, 'id' | 'name' | 'type'>): boolean {
  if (!/monster/i.test(card.type)) return false;
  if (/fusion/i.test(card.type)) return true;
  const record = resolveFMCard(card);
  return record ? record.id in OFFICIAL_FUSION_MONSTERS : false;
}

export interface FusionMaterialsInfo {
  canonicalMaterials: readonly string[];
  fmPairs: [string, string][];
}

export function getFusionMaterialsForCard(
  card: Pick<CardData, 'id' | 'name' | 'type'>
): FusionMaterialsInfo | null {
  if (!isFMFusionResultCard(card)) return null;
  const record = resolveFMCard(card);
  if (!record) return null;

  const canonicalMaterials = OFFICIAL_FUSION_MONSTERS[record.id] ?? [];
  const rawPairs = FUSION_RECIPES_BY_RESULT.get(record.id) ?? [];
  const fmPairs: [string, string][] = [];
  for (const [aId, bId] of rawPairs) {
    const a = BY_ID.get(aId);
    const b = BY_ID.get(bId);
    if (a && b) {
      fmPairs.push([a.name, b.name]);
    }
    if (fmPairs.length >= 3) break;
  }

  return { canonicalMaterials, fmPairs };
}

export function isFMEquipCompatible(equipFmId: number, monsterFmId: number): boolean {
  return EQUIP_SET.has(encodePair(equipFmId, monsterFmId));
}

export function getFMEquipBonus(equipName: string): number {
  return normalizeFMName(equipName) === 'megamorph' ? 1000 : 500;
}

export function toCardDataFromFM(record: FMCardRecord): CardData {
  const kind = getFMCardKind(record);
  const publicId = record.password ? stripLeadingZeros(record.password) : `fm_${record.id}`;
  const imageId = record.password ? stripLeadingZeros(record.password) : null;
  const normalized = normalizeFMName(record.name);
  const mappedEffect = FM_SPELL_TRAP_EFFECTS[normalized];

  let typeLabel = record.id in OFFICIAL_FUSION_MONSTERS ? 'Fusion Monster' : 'Normal Monster';
  let effectType: CardEffectType | undefined = mappedEffect?.effectType;
  let effectDefinition: CardEffectDefinition | undefined = mappedEffect?.effectDefinition;

  if (kind === 'MAGIC') {
    typeLabel = 'Spell Card';
  } else if (kind === 'EQUIP') {
    typeLabel = 'Spell Card';
    effectType = 'NORMAL';
    effectDefinition = {
      action: 'EQUIP_MONSTER',
      value: getFMEquipBonus(record.name),
    };
  } else if (kind === 'TRAP') {
    typeLabel = 'Trap Card';
  } else if (kind === 'RITUAL') {
    typeLabel = 'Ritual Monster';
  }

  return {
    id: publicId,
    name: record.name,
    namePt: record.namePt,
    type: typeLabel,
    level: kind === 'MONSTER' || kind === 'RITUAL' ? (record.level ?? 1) : 0,
    attack: kind === 'MONSTER' || kind === 'RITUAL' ? record.attack : 0,
    defense: kind === 'MONSTER' || kind === 'RITUAL' ? record.defense : 0,
    description: record.description,
    descriptionPt: record.descriptionPt,
    race: record.type,
    imageUrl: imageId ? `https://images.ygoprodeck.com/images/cards/${imageId}.jpg` : undefined,
    effectType,
    effectDefinition,
  };
}
