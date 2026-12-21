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

export interface RitualMonsterMetadata {
  cardId: number;
  namePt: string;
  descriptionPt: string;
  attribute: string;
  ritualSpell: string;
  ritualSpellPt: string;
  materials: readonly string[];
  starchipCost: number;
}

/**
 * Canonical Yu-Gi-Oh! Ritual Monsters (blue frame) present in the classic anime &
 * Forbidden Memories set, mapped to their official YGOPRODeck IDs, Ritual Spells,
 * and required sacrifice materials.
 */
export const OFFICIAL_RITUAL_MONSTERS: Readonly<Record<number, RitualMonsterMetadata>> = {
  364: {
    cardId: 5405694,
    namePt: 'Soldado do Lustro Negro',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Ritual do Lustro Negro". Guerreiro lendário dotado de poder equivalente ao Dragão Branco de Olhos Azuis.',
    attribute: 'EARTH',
    ritualSpell: 'Black Luster Ritual',
    ritualSpellPt: 'Ritual do Lustro Negro',
    materials: ['Gaia the Fierce Knight', 'Kuriboh', 'Beaver Warrior'],
    starchipCost: 850,
  },
  722: {
    cardId: 30208479,
    namePt: 'Mago do Caos Negro',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Ritual da Magia Negra". A forma suprema do Mago Negro banhada pela magia do caos.',
    attribute: 'DARK',
    ritualSpell: 'Dark Magic Ritual',
    ritualSpellPt: 'Ritual da Magia Negra',
    materials: ['Dark Magician', 'Time Wizard', 'Curtain of the Dark Ones'],
    starchipCost: 780,
  },
  360: {
    cardId: 69123138,
    namePt: 'Zera, a Mantícora',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Ritual de Zera". Um guerreiro demoníaco corrompido pelo poder das trevas.',
    attribute: 'DARK',
    ritualSpell: 'Zera Ritual',
    ritualSpellPt: 'Ritual de Zera',
    materials: ['King of Yamimakai', 'Ryu-Kishin Powered', 'Wicked Dragon with the Ersatz Head'],
    starchipCost: 720,
  },
  710: {
    cardId: 91782219,
    namePt: 'Tartaruga Caranguejo',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Juramento da Tartaruga". Uma fortaleza aquática blindada com garras devastadoras.',
    attribute: 'WATER',
    ritualSpell: 'Turtle Oath',
    ritualSpellPt: 'Juramento da Tartaruga',
    materials: ['Catapult Turtle', 'Kanikabuto', '30,000-Year White Turtle'],
    starchipCost: 600,
  },
  717: {
    cardId: 26932788,
    namePt: 'Besouro Dardo',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Pacto do Besouro Dardo". Um inseto colossal de carapaça impenetrável.',
    attribute: 'EARTH',
    ritualSpell: 'Javelin Beetle Pact',
    ritualSpellPt: 'Pacto do Besouro Dardo',
    materials: ['Hercules Beetle', 'Kuwagata a', 'Kwagar Hercules'],
    starchipCost: 580,
  },
  716: {
    cardId: 90844184,
    namePt: 'Espada Garma',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Juramento da Espada Garma". Um espadachim sombrio cuja lâmina corta qualquer armadura.',
    attribute: 'DARK',
    ritualSpell: 'Garma Sword Oath',
    ritualSpellPt: 'Juramento da Espada Garma',
    materials: ['Swordstalker', 'Succubus Knight', 'Vishwar Randi'],
    starchipCost: 560,
  },
  709: {
    cardId: 65393205,
    namePt: 'Chakra',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Ressurreição de Chakra". Uma entidade ancestral de múltiplos braços invocada das profundezas.',
    attribute: 'DARK',
    ritualSpell: 'Resurrection of Chakra',
    ritualSpellPt: 'Ressurreição de Chakra',
    materials: ['Versago the Destroyer', 'Dark Artist', 'Claw Reacher'],
    starchipCost: 520,
  },
  718: {
    cardId: 62337487,
    namePt: 'Baleia Fortaleza',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Juramento da Baleia Fortaleza". Uma baleia mecânica gigante que domina os mares.',
    attribute: 'WATER',
    ritualSpell: "Fortress Whale's Oath",
    ritualSpellPt: 'Juramento da Baleia Fortaleza',
    materials: ['White Dolphin', 'Mech Bass', 'Misairuzame'],
    starchipCost: 480,
  },
  356: {
    cardId: 33951077,
    namePt: 'Super Leão de Guerra',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Ritual do Leão de Guerra". O rei feroz das feras em armadura de combate.',
    attribute: 'EARTH',
    ritualSpell: 'War-Lion Ritual',
    ritualSpellPt: 'Ritual do Leão de Guerra',
    materials: ['Leogun', 'Frenzied Panda', 'Garvas'],
    starchipCost: 460,
  },
  704: {
    cardId: 3627449,
    namePt: 'Guardião Caveira',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Prece de Novox". Um cavaleiro sagrado que protege o templo com defesa impenetrável.',
    attribute: 'LIGHT',
    ritualSpell: "Novox's Prayer",
    ritualSpellPt: 'Prece de Novox',
    materials: ['Skull Stalker', 'Winged Cleaver', 'Hoshiningen'],
    starchipCost: 420,
  },
  365: {
    cardId: 31890399,
    namePt: 'Espelho do Demônio',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Ritual do Espelho Bestial". Um espelho amaldiçoado que aprisiona a alma de seus inimigos.',
    attribute: 'DARK',
    ritualSpell: 'Beastly Mirror Ritual',
    ritualSpellPt: 'Ritual do Espelho Bestial',
    materials: ['Fiend Reflection #2', 'Wicked Mirror', 'Illusionist Faceless Mage'],
    starchipCost: 340,
  },
  702: {
    cardId: 30243636,
    namePt: 'Hambúrguer Faminto',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Receita de Hambúrguer". Um clássico cult invocado por uma receita secreta.',
    attribute: 'DARK',
    ritualSpell: 'Hamburger Recipe',
    ritualSpellPt: 'Receita de Hambúrguer',
    materials: ['Battle Steer', 'Bio Plant', 'Griggle'],
    starchipCost: 300,
  },
  701: {
    cardId: 4849037,
    namePt: 'Performance da Espada',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Dança de Abertura". Uma espadachim graciosa que dança entre golpes mortais.',
    attribute: 'EARTH',
    ritualSpell: 'Commencement Dance',
    ritualSpellPt: 'Dança de Abertura',
    materials: ['Water Omotics', 'Dancing Elf', 'Bean Soldier'],
    starchipCost: 280,
  },
  719: {
    cardId: 99721536,
    namePt: 'Dokurorider',
    descriptionPt:
      'Você pode Invocar este card por Invocação-Ritual com "Revivificação de Dokurorider". Um motociclista esquelético que rasga o campo em alta velocidade.',
    attribute: 'DARK',
    ritualSpell: 'Revival of Dokurorider',
    ritualSpellPt: 'Revivificação de Dokurorider',
    materials: ['Tainted Wisdom', 'Ancient Brain', 'Clown Zombie'],
    starchipCost: 260,
  },
};

// Index official Ritual Monster YGOPRODeck IDs in BY_PASSWORD so DB inventory (user_cards) resolves them cleanly
for (const [fmIdStr, ritualMeta] of Object.entries(OFFICIAL_RITUAL_MONSTERS)) {
  const rec = BY_ID.get(Number(fmIdStr));
  if (rec) {
    BY_PASSWORD.set(String(ritualMeta.cardId), rec);
  }
}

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

export function isFMRitualMonsterId(fmId: number): boolean {
  return fmId in OFFICIAL_RITUAL_MONSTERS;
}

export function isFMRitualMonsterCard(card: Pick<CardData, 'id' | 'name' | 'type'>): boolean {
  if (/ritual/i.test(card.type) && /monster/i.test(card.type)) return true;
  const record = resolveFMCard(card);
  return record ? record.id in OFFICIAL_RITUAL_MONSTERS : false;
}

export interface RitualMaterialsInfo {
  ritualSpell: string;
  ritualSpellPt: string;
  materials: readonly string[];
}

export function getRitualMaterialsForCard(
  card: Pick<CardData, 'id' | 'name' | 'type'>
): RitualMaterialsInfo | null {
  const record = resolveFMCard(card);
  if (!record) return null;
  const meta = OFFICIAL_RITUAL_MONSTERS[record.id];
  if (!meta) return null;
  return {
    ritualSpell: meta.ritualSpell,
    ritualSpellPt: meta.ritualSpellPt,
    materials: meta.materials,
  };
}

export interface FusionMaterialsInfo {
  canonicalMaterials: readonly string[];
  fmPairs: [string, string][];
}

export function getFMCombinablePairsForCard(
  card: Pick<CardData, 'id' | 'name' | 'type'>,
  limit = 4
): [string, string][] {
  if (!/monster/i.test(card.type)) return [];
  const record = resolveFMCard(card);
  if (!record) return [];
  const rawPairs = FUSION_RECIPES_BY_RESULT.get(record.id) ?? [];
  const fmPairs: [string, string][] = [];
  for (const [aId, bId] of rawPairs) {
    const a = BY_ID.get(aId);
    const b = BY_ID.get(bId);
    if (a && b) {
      fmPairs.push([a.name, b.name]);
    }
    if (fmPairs.length >= limit) break;
  }
  return fmPairs;
}

export function getFusionMaterialsForCard(
  card: Pick<CardData, 'id' | 'name' | 'type'>
): FusionMaterialsInfo | null {
  if (!isFMFusionResultCard(card)) return null;
  const record = resolveFMCard(card);
  if (!record) return null;

  const canonicalMaterials = OFFICIAL_FUSION_MONSTERS[record.id] ?? [];
  const fmPairs = getFMCombinablePairsForCard(card, 3);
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
  const ritualMeta = OFFICIAL_RITUAL_MONSTERS[record.id];
  const publicId = ritualMeta
    ? String(ritualMeta.cardId)
    : record.password
    ? stripLeadingZeros(record.password)
    : `fm_${record.id}`;
  const imageId = ritualMeta
    ? String(ritualMeta.cardId)
    : record.password
    ? stripLeadingZeros(record.password)
    : null;
  const normalized = normalizeFMName(record.name);
  const mappedEffect = FM_SPELL_TRAP_EFFECTS[normalized];

  let typeLabel = ritualMeta
    ? 'Ritual Monster'
    : record.id in OFFICIAL_FUSION_MONSTERS
    ? 'Fusion Monster'
    : 'Normal Monster';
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
    namePt: ritualMeta?.namePt ?? record.namePt,
    type: typeLabel,
    level: kind === 'MONSTER' || kind === 'RITUAL' ? (record.level ?? 1) : 0,
    attack: kind === 'MONSTER' || kind === 'RITUAL' ? record.attack : 0,
    defense: kind === 'MONSTER' || kind === 'RITUAL' ? record.defense : 0,
    description: record.description,
    descriptionPt: ritualMeta?.descriptionPt ?? record.descriptionPt,
    race: record.type,
    attribute: ritualMeta?.attribute,
    imageUrl: imageId ? `https://images.ygoprodeck.com/images/cards/${imageId}.jpg` : undefined,
    effectType,
    effectDefinition,
  };
}
