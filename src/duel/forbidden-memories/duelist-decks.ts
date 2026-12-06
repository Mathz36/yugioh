/**
 * Deck composition tables for the first Free Duel opponents.
 * Probabilities are copied from FM Castell Mods' original-disc-derived guide.
 * Values are rounded percentages as published by the source; they are normalized
 * by the sampler before use. This is not a byte-for-byte reproduction of the PS1 RNG.
 */

export type FMCardKind = 'MONSTER' | 'MAGIC' | 'TRAP' | 'RITUAL' | 'EQUIP' | 'FIELD';

export interface FMDeckEntry {
  name: string;
  kind: FMCardKind;
  race?: string;
  attack: number;
  defense: number;
  weight: number;
}

export interface FMDuelistDefinition {
  id: 'teana' | 'jono' | 'seto';
  name: string;
  title: string;
  difficulty: 'EASY' | 'NORMAL' | 'HARD';
  deck: FMDeckEntry[];
}

const rows = (source: string): FMDeckEntry[] =>
  source
    .trim()
    .split('\n')
    .map((line) => {
      const [name, kind, race, attack, defense, weight] = line.split('|');
      return {
        name,
        kind: kind as FMCardKind,
        race: race || undefined,
        attack: Number(attack || 0),
        defense: Number(defense || 0),
        weight: Number(weight),
      };
    });

export const FM_DUELISTS: FMDuelistDefinition[] = [
  {
    id: 'teana',
    name: 'Teana',
    title: 'A guardiã do campo',
    difficulty: 'EASY',
    deck: rows(`
Zone Eater|MONSTER|Aqua|250|200|19.5
Skull Servant|MONSTER|Zombie|300|200|14.6
Kuriboh|MONSTER|Fiend|300|200|14.6
Mooyan Curry|MAGIC||0|0|14.6
Dancing Elf|MONSTER|Fairy|300|200|14.6
Swordsman from a Foreign Land|MONSTER|Warrior|250|250|14.6
Hinotama|MAGIC||0|0|5.86
Shadow Specter|MONSTER|Zombie|500|200|0.10
Larvae Moth|MONSTER|Insect|500|400|0.10
Tomozaurus|MONSTER|Dinosaur|500|400|0.10
Dark Plant|MONSTER|Plant|300|400|0.10
Ancient Jar|MONSTER|Rock|400|200|0.10
Key Mace|MONSTER|Fairy|400|300|0.10
Mech Mole Zombie|MONSTER|Zombie|500|400|0.10
Petit Moth|MONSTER|Insect|300|200|0.10
Change Slime|MONSTER|Aqua|400|300|0.10
Mystic Lamp|MONSTER|Spellcaster|400|300|0.10
Steel Scorpion|MONSTER|Machine|250|300|0.10
Leghul|MONSTER|Insect|300|350|0.10
Ooguchi|MONSTER|Aqua|300|250|0.10
Monster Eye|MONSTER|Fiend|250|350|0.10
`),
  },
  {
    id: 'jono',
    name: 'Jono',
    title: 'O duelista da vila',
    difficulty: 'NORMAL',
    deck: rows(`
Shadow Specter|MONSTER|Zombie|500|200|5.86
Dark Plant|MONSTER|Plant|300|400|5.86
Key Mace|MONSTER|Fairy|400|300|5.86
Change Slime|MONSTER|Aqua|400|300|5.86
Hinotama|MAGIC||0|0|5.86
Mystic Lamp|MONSTER|Spellcaster|400|300|5.86
Leghul|MONSTER|Insect|300|350|5.86
Bat|MONSTER|Machine|300|350|5.86
Magician of Faith|MONSTER|Spellcaster|300|400|5.86
Ameba|MONSTER|Aqua|300|350|5.86
Fungi of the Musk|MONSTER|Fiend|400|300|5.86
Griggle|MONSTER|Plant|350|300|5.86
Bone Mouse|MONSTER|Zombie|400|300|5.86
Queen's Double|MONSTER|Warrior|350|300|5.86
Ancient Jar|MONSTER|Rock|400|200|3.52
Red Medicine|MAGIC||0|0|3.52
Monster Eye|MONSTER|Fiend|250|350|3.52
Armed Ninja|MONSTER|Warrior|300|300|3.52
Pot the Trick|MONSTER|Rock|400|400|3.52
Baby Dragon|MONSTER|Dragon|1200|700|0.10
Time Wizard|MONSTER|Spellcaster|500|400|0.10
Mountain Warrior|MONSTER|Beast-Warrior|600|1000|0.10
Battle Warrior|MONSTER|Warrior|700|1000|0.10
`),
  },
  {
    id: 'seto',
    name: 'Seto',
    title: 'O desafiante de alta pressão',
    difficulty: 'HARD',
    deck: rows(`
Beaver Warrior|MONSTER|Beast-Warrior|1200|1500|3.12
Kuriboh|MONSTER|Fiend|300|200|3.12
Dark Plant|MONSTER|Plant|300|400|3.12
Dark Hole|MAGIC||0|0|3.12
Rainbow Flower|MONSTER|Plant|400|500|3.12
Griggle|MONSTER|Plant|350|300|3.12
Pot the Trick|MONSTER|Rock|400|400|3.12
Flame Viper|MONSTER|Pyro|400|450|3.12
Black Luster Ritual|RITUAL||0|0|3.12
Shadow Specter|MONSTER|Zombie|500|200|2.34
Time Wizard|MONSTER|Spellcaster|500|400|2.34
Tomozaurus|MONSTER|Dinosaur|500|400|2.34
Key Mace|MONSTER|Fairy|400|300|2.34
Mech Mole Zombie|MONSTER|Zombie|500|400|2.34
Change Slime|MONSTER|Aqua|400|300|2.34
Mystic Lamp|MONSTER|Spellcaster|400|300|2.34
Mechanical Spider|MONSTER|Machine|400|500|2.34
Jinzo #7|MONSTER|Machine|500|400|2.34
Magician of Faith|MONSTER|Spellcaster|300|400|2.34
White Dolphin|MONSTER|Fish|500|400|2.34
Fungi of the Musk|MONSTER|Fiend|400|300|2.34
Muka Muka|MONSTER|Rock|600|300|2.34
Bone Mouse|MONSTER|Zombie|400|300|2.34
Weather Control|MONSTER|Fairy|600|400|1.56
Mystery Hand|MONSTER|Fiend|500|500|1.56
Ancient Jar|MONSTER|Rock|400|200|1.56
Air Marmot of Nefariousness|MONSTER|Beast|400|600|1.56
Haniwa|MONSTER|Rock|500|500|1.56
Swords of Revealing Light|MAGIC||0|0|1.56
Spellbinding Circle|TRAP||0|0|1.56
Leghul|MONSTER|Insect|300|350|1.56
Monster Eye|MONSTER|Fiend|250|350|1.56
Bat|MONSTER|Machine|300|350|1.56
Turu-Purun|MONSTER|Aqua|450|500|1.56
Armed Ninja|MONSTER|Warrior|300|300|1.56
Ameba|MONSTER|Aqua|300|350|1.56
Korogashi|MONSTER|Insect|550|400|1.56
Hane-Hane|MONSTER|Beast|450|500|1.56
Wretched Ghost of the Attic|MONSTER|Fiend|550|400|1.56
Queen's Double|MONSTER|Warrior|350|300|1.56
Hitotsu-me Giant|MONSTER|Beast-Warrior|1200|1000|0.59
Ryu-kishin|MONSTER|Fiend|1000|500|0.59
The Wicked Worm Beast|MONSTER|Beast|1400|700|0.59
Battle Ox|MONSTER|Beast-Warrior|1700|1000|0.59
Saggi the Dark Clown|MONSTER|Spellcaster|600|1500|0.59
Grappler|MONSTER|Reptile|1300|1200|0.59
Mystic Horseman|MONSTER|Beast|1300|1550|0.59
Hinotama Soul|MONSTER|Pyro|600|500|0.59
Forest|FIELD||0|0|0.59
Wasteland|FIELD||0|0|0.59
Mountain|FIELD||0|0|0.59
Sogen|FIELD||0|0|0.59
Umi|FIELD||0|0|0.59
Yami|FIELD||0|0|0.59
Ryu-kishin Powered|MONSTER|Fiend|1600|1200|0.59
La Jinn the Mystical Genie|MONSTER|Fiend|1800|1000|0.59
Tentacle Plant|MONSTER|Plant|500|600|0.59
Soul of the Pure|MAGIC||0|0|0.49
Ookazi|MAGIC||0|0|0.49
Gaia the Fierce Knight|MONSTER|Warrior|2300|2100|0.39
Abyss Flower|MONSTER|Plant|750|400|0.20
Mushroom Man|MONSTER|Plant|800|600|0.05
Dragon Piper|MONSTER|Pyro|200|1800|0.05
Man-eating Plant|MONSTER|Plant|800|600|0.05
Krokodilus|MONSTER|Reptile|1100|1200|0.05
Wings of Wicked Flame|MONSTER|Pyro|700|600|0.05
Charubin the Fire Knight|MONSTER|Pyro|1100|800|0.05
Firegrass|MONSTER|Plant|700|600|0.05
Man Eater|MONSTER|Plant|800|600|0.05
Fire Eye|MONSTER|Pyro|800|600|0.05
Arlownay|MONSTER|Plant|800|1000|0.05
Yashinoki|MONSTER|Plant|800|600|0.05
Ancient Tree of Enlightenment|MONSTER|Plant|600|1500|0.05
Green Phantom King|MONSTER|Plant|500|1600|0.05
Fireyarou|MONSTER|Pyro|1300|1000|0.05
Barrel Lily|MONSTER|Plant|1100|600|0.05
Laughing Flower|MONSTER|Plant|900|500|0.05
Bean Soldier|MONSTER|Plant|1400|1300|0.05
Darkworld Thorns|MONSTER|Plant|1200|900|0.05
Living Vase|MONSTER|Plant|900|1100|0.05
Snakeyashi|MONSTER|Plant|1000|1200|0.05
`),
  },
];

export const getFMDuelist = (id: string): FMDuelistDefinition | undefined =>
  FM_DUELISTS.find((duelist) => duelist.id === id);
