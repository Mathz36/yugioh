/**
 * Deck composition tables for the Free Duel opponents.
 * Teana, Jono and Seto: probabilities from FM Castell Mods' original-disc-derived guide.
 * Simon Muran, Heishin, Rex Raptor, Weevil Underwood, Mai Valentine, Bandit Keith,
 * Shadi, Yami Bakura, Pegasus, Isis, Kaiba, Mage Soldier and Ocean Mage: the "Deck"
 * pools of sg4e/YGOFM-gamedata (MIT), converted from n/2048 to percentages.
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

/** Free Duel opponents, in the original game's duelist order. */
export type FMDuelistId =
  | 'simon' | 'teana' | 'jono' | 'seto' | 'heishin' | 'rex' | 'weevil' | 'mai'
  | 'keith' | 'shadi' | 'bakura' | 'pegasus' | 'isis' | 'kaiba' | 'magesoldier' | 'oceanmage';

export interface FMDuelistDefinition {
  id: FMDuelistId;
  name: string;
  title: string;
  difficulty: 'EASY' | 'NORMAL' | 'HARD' | 'EXPERT';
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
    id: 'simon',
    name: 'Simon Muran',
    title: 'O velho mestre do palácio',
    difficulty: 'EASY',
    deck: rows(`
Sparks|MAGIC||0|0|4.88
Ancient Jar|MONSTER|Rock|400|200|3.91
Steel Scorpion|MONSTER|Machine|250|300|3.91
Ooguchi|MONSTER|Aqua|300|250|3.91
Monster Eye|MONSTER|Fiend|250|350|3.91
Bat|MONSTER|Machine|300|350|3.91
Armed Ninja|MONSTER|Warrior|300|300|3.91
Sinister Serpent|MONSTER|Reptile|300|250|3.91
Ameba|MONSTER|Aqua|300|350|3.91
Kattapillar|MONSTER|Insect|250|300|3.91
Milus Radiant|MONSTER|Beast|300|250|3.91
Griggle|MONSTER|Plant|350|300|3.91
Queen's Double|MONSTER|Warrior|350|300|3.91
Magician of Faith|MONSTER|Spellcaster|300|400|3.66
Shadow Specter|MONSTER|Zombie|500|200|3.52
Skull Servant|MONSTER|Zombie|300|200|3.52
Kuriboh|MONSTER|Fiend|300|200|3.52
Dark Plant|MONSTER|Plant|300|400|3.52
Key Mace|MONSTER|Fairy|400|300|3.52
Change Slime|MONSTER|Aqua|400|300|3.52
Mystic Lamp|MONSTER|Spellcaster|400|300|3.52
Dancing Elf|MONSTER|Fairy|300|200|3.52
Fungi of the Musk|MONSTER|Fiend|400|300|3.52
Bone Mouse|MONSTER|Zombie|400|300|3.52
Leghul|MONSTER|Insect|300|350|3.42
Swordsman from a Foreign Land|MONSTER|Warrior|250|250|3.42
Mooyan Curry|MAGIC||0|0|2.34
Right Leg of the Forbidden One|MONSTER|Spellcaster|200|300|0.05
Left Leg of the Forbidden One|MONSTER|Spellcaster|200|300|0.05
Right Arm of the Forbidden One|MONSTER|Spellcaster|200|300|0.05
Left Arm of the Forbidden One|MONSTER|Spellcaster|200|300|0.05
Exodia the Forbidden|MONSTER|Spellcaster|1000|1000|0.05
`),
  },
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
  {
    id: 'heishin',
    name: 'Heishin',
    title: 'O sumo sacerdote traidor',
    difficulty: 'EXPERT',
    deck: rows(`
Right Leg of the Forbidden One|MONSTER|Spellcaster|200|300|1.56
Left Leg of the Forbidden One|MONSTER|Spellcaster|200|300|1.56
Right Arm of the Forbidden One|MONSTER|Spellcaster|200|300|1.56
Left Arm of the Forbidden One|MONSTER|Spellcaster|200|300|1.56
Exodia the Forbidden|MONSTER|Spellcaster|1000|1000|1.56
Dark Magician|MONSTER|Spellcaster|2500|2100|1.56
Gaia the Dragon Champion|MONSTER|Dragon|2600|2100|1.56
Gaia the Fierce Knight|MONSTER|Warrior|2300|2100|1.56
Great Moth|MONSTER|Insect|2600|2500|1.56
Perfectly Ultimate Great Moth|MONSTER|Insect|3500|3000|1.56
Thousand Dragon|MONSTER|Dragon|2400|2000|1.56
B. Skull Dragon|MONSTER|Dragon|3200|2500|1.56
Stop Defense|MAGIC||0|0|1.56
Raigeki|MAGIC||0|0|1.56
Dian Keto the Cure Master|MAGIC||0|0|1.56
Tremendous Fire|MAGIC||0|0|1.56
Super War-lion|MONSTER|Beast|2300|2100|1.56
Seiyaryu|MONSTER|Dragon|2500|2300|1.56
Zera The Mant|MONSTER|Fiend|2800|2300|1.56
Wall Shadow|MONSTER|Warrior|1600|3000|1.56
Labyrinth Tank|MONSTER|Machine|2400|2400|1.56
Sanga of the Thunder|MONSTER|Thunder|2600|2200|1.56
Kazejin|MONSTER|Spellcaster|2400|2200|1.56
Suijin|MONSTER|Aqua|2500|2400|1.56
Bickuribox|MONSTER|Fiend|2300|2000|1.56
Harpie's Pet Dragon|MONSTER|Dragon|2000|2500|1.56
Launcher Spider|MONSTER|Machine|2200|2500|1.56
Zoa|MONSTER|Fiend|2600|1900|1.56
Ushi Oni|MONSTER|Fiend|2150|1950|1.56
Machine King|MONSTER|Machine|2200|2000|1.56
Stone D.|MONSTER|Rock|2000|2300|1.56
Kaiser Dragon|MONSTER|Dragon|2300|2000|1.56
Aqua Dragon|MONSTER|Sea Serpent|2250|1900|1.56
Millennium Golem|MONSTER|Rock|2000|2200|1.56
Crimson Sunbird|MONSTER|Winged Beast|2300|1800|1.56
Soul Hunter|MONSTER|Fiend|2200|1800|1.56
Dragon Seeker|MONSTER|Fiend|2000|2100|1.56
Bracchio-raidus|MONSTER|Dinosaur|2200|2000|1.56
Great Mammoth of Goldfine|MONSTER|Zombie|2200|1800|1.56
Twin-headed Thunder Dragon|MONSTER|Thunder|2800|2100|1.56
Royal Guard|MONSTER|Machine|1900|2200|1.56
Megamorph|EQUIP||0|0|1.56
Crush Card|MAGIC||0|0|1.56
Shadow Spell|MAGIC||0|0|1.56
Harpie's Feather Duster|MAGIC||0|0|1.56
Widespread Ruin|TRAP||0|0|1.56
Goblin Fan|TRAP||0|0|1.56
Bad Reaction to Simochi|TRAP||0|0|1.56
Reverse Trap|TRAP||0|0|1.56
Sengenjin|MONSTER|Beast-Warrior|2750|2500|1.56
Skull Guardian|MONSTER|Warrior|2050|2500|1.56
Tri-horned Dragon|MONSTER|Dragon|2850|2350|1.56
Serpent Night Dragon|MONSTER|Dragon|2350|2400|1.56
Skull Knight|MONSTER|Spellcaster|2650|2250|1.56
Cosmo Queen|MONSTER|Spellcaster|2900|2450|1.56
Chakra|MONSTER|Fiend|2450|2000|1.56
Crab Turtle|MONSTER|Aqua|2550|2500|1.56
Mikazukinoyaiba|MONSTER|Dragon|2200|2350|1.56
Meteor B. Dragon|MONSTER|Dragon|3500|2000|1.56
Firewing Pegasus|MONSTER|Beast|2250|1800|1.56
Psycho-Puppet|MONSTER|Fiend|2000|2350|1.56
Garma Sword|MONSTER|Warrior|2550|2150|1.56
Javelin Beetle|MONSTER|Insect|2450|2550|1.56
Fortress Whale|MONSTER|Fish|2350|2150|1.56
`),
  },
  {
    id: 'rex',
    name: 'Rex Raptor',
    title: 'O domador de dinossauros',
    difficulty: 'NORMAL',
    deck: rows(`
Raise Body Heat|EQUIP||0|0|3.12
Wasteland|FIELD||0|0|1.95
Frog The Jam|MONSTER|Aqua|700|500|1.76
Abyss Flower|MONSTER|Plant|750|400|1.66
Little Chimera|MONSTER|Beast|600|550|1.66
Penguin Soldier|MONSTER|Aqua|750|500|1.66
Hiro's Shadow Scout|MONSTER|Fiend|650|500|1.66
Basic Insect|MONSTER|Insect|500|700|1.56
Wings of Wicked Flame|MONSTER|Pyro|700|600|1.56
Mask of Darkness|MONSTER|Fiend|900|400|1.56
Curtain of the Dark Ones|MONSTER|Spellcaster|600|500|1.56
Yamatano Dragon Scroll|MONSTER|Dragon|900|300|1.56
Fiend's Hand|MONSTER|Zombie|600|600|1.56
The Melting Red Shadow|MONSTER|Aqua|500|700|1.56
Fire Reaper|MONSTER|Zombie|700|500|1.56
Firegrass|MONSTER|Plant|700|600|1.56
Dig Beak|MONSTER|Beast|500|800|1.56
Hurricail|MONSTER|Spellcaster|900|200|1.56
Phantom Dewan|MONSTER|Spellcaster|700|600|1.56
Masked Clown|MONSTER|Warrior|500|700|1.56
Eyearmor|MONSTER|Warrior|600|500|1.56
LaLa Li-oon|MONSTER|Thunder|600|600|1.56
Kagemusha of the Blue Flame|MONSTER|Warrior|800|400|1.56
Candle of Fate|MONSTER|Fiend|600|600|1.56
Meda Bat|MONSTER|Fiend|800|400|1.56
Embryonic Beast|MONSTER|Fiend|500|750|1.56
Sectarian of Secrets|MONSTER|Spellcaster|700|500|1.56
Cyber-Stein|MONSTER|Machine|700|500|1.56
Boo Koo|MONSTER|Spellcaster|650|500|1.56
Hoshiningen|MONSTER|Fairy|500|700|1.56
Gale Dogra|MONSTER|Insect|650|600|1.56
Happy Lover|MONSTER|Fairy|800|500|1.46
Petit Dragon|MONSTER|Dragon|600|700|1.46
Droll Bird|MONSTER|Winged Beast|600|500|1.46
Hinotama Soul|MONSTER|Pyro|600|500|1.46
Kaminarikozou|MONSTER|Thunder|700|600|1.46
Meotoko|MONSTER|Beast|700|600|1.46
Hitodenchak|MONSTER|Aqua|600|700|1.46
Hourglass of Life|MONSTER|Fairy|700|600|1.46
Wicked Mirror|MONSTER|Fiend|700|600|1.46
Serpent Marauder|MONSTER|Reptile|700|600|1.46
Zarigun|MONSTER|Aqua|600|700|1.46
Skelengel|MONSTER|Fairy|900|400|1.46
Tentacle Plant|MONSTER|Plant|500|600|1.46
Morphing Jar|MONSTER|Rock|700|600|1.46
Bladefly|MONSTER|Insect|600|700|1.46
Clown Zombie|MONSTER|Zombie|1350|0|1.17
Man-eater Bug|MONSTER|Insect|450|600|1.17
Star Boy|MONSTER|Aqua|550|500|1.17
Mega Thunderball|MONSTER|Thunder|750|600|1.17
Needle Worm|MONSTER|Insect|750|600|1.17
Witch's Apprentice|MONSTER|Spellcaster|550|500|1.17
Mushroom Man|MONSTER|Plant|800|600|0.78
Man-eating Plant|MONSTER|Plant|800|600|0.78
Tomozaurus|MONSTER|Dinosaur|500|400|0.78
Kageningen|MONSTER|Warrior|800|600|0.78
Weather Control|MONSTER|Fairy|600|400|0.78
Mystical Capture Chain|MONSTER|Fairy|700|700|0.78
Mystery Hand|MONSTER|Fiend|500|500|0.78
The Bewitching Phantom Thief|MONSTER|Spellcaster|700|700|0.78
Man Eater|MONSTER|Plant|800|600|0.78
Fire Eye|MONSTER|Pyro|800|600|0.78
Lucky Trinket|MONSTER|Spellcaster|600|800|0.78
Doron|MONSTER|Warrior|900|500|0.78
Air Marmot of Nefariousness|MONSTER|Beast|400|600|0.78
Phantom Ghost|MONSTER|Zombie|600|800|0.78
Winged Cleaver|MONSTER|Insect|700|700|0.78
Midnight Fiend|MONSTER|Fiend|800|600|0.78
Madjinn Gunn|MONSTER|Fiend|600|800|0.78
Haniwa|MONSTER|Rock|500|500|0.78
Yashinoki|MONSTER|Plant|800|600|0.78
Psychic Kappa|MONSTER|Aqua|400|1000|0.78
Ganigumo|MONSTER|Insect|600|800|0.78
Laughing Flower|MONSTER|Plant|900|500|0.78
Mechaleon|MONSTER|Reptile|800|600|0.78
Dharma Cannon|MONSTER|Machine|900|500|0.78
The Wandering Doomed|MONSTER|Zombie|800|600|0.78
Two-mouth Darkruler|MONSTER|Dinosaur|900|700|0.2
Anthrosaurus|MONSTER|Dinosaur|1000|850|0.1
Mammoth Graveyard|MONSTER|Dinosaur|1200|800|0.05
Uraby|MONSTER|Dinosaur|1500|800|0.05
Trakadon|MONSTER|Dinosaur|1300|800|0.05
Little D|MONSTER|Dinosaur|1100|700|0.05
`),
  },
  {
    id: 'weevil',
    name: 'Weevil Underwood',
    title: 'O estrategista dos insetos',
    difficulty: 'NORMAL',
    deck: rows(`
Killer Needle|MONSTER|Insect|1200|1000|3.52
Laser Cannon Armor|EQUIP||0|0|2.44
Insect Armor with Laser Cannon|EQUIP||0|0|2.44
Kumootoko|MONSTER|Insect|700|1400|2.34
Ancient Tree of Enlightenment|MONSTER|Plant|600|1500|2.34
Green Phantom King|MONSTER|Plant|500|1600|2.34
Forest|FIELD||0|0|2.34
Jirai Gumo|MONSTER|Insect|2200|100|2.34
Kuwagata a|MONSTER|Insect|1250|1000|2.34
Darkworld Thorns|MONSTER|Plant|1200|900|2.34
Giant Scorpion of the Tundra|MONSTER|Insect|1100|1000|2.34
Snakeyashi|MONSTER|Plant|1000|1200|2.34
Larvae Moth|MONSTER|Insect|500|400|1.56
Cocoon of Evolution|MONSTER|Insect|0|2000|1.56
Spiked Snail|MONSTER|Insect|700|1300|1.17
Living Vase|MONSTER|Plant|900|1100|1.17
Hitotsu-me Giant|MONSTER|Beast-Warrior|1200|1000|0.78
Blackland Fire Dragon|MONSTER|Dragon|1500|800|0.78
The Wicked Worm Beast|MONSTER|Beast|1400|700|0.78
Horn Imp|MONSTER|Fiend|1300|1000|0.78
Goddess with the Third Eye|MONSTER|Fairy|1200|1000|0.78
That Which Feeds on Life|MONSTER|Fiend|1200|1000|0.78
Trial of Nightmares|MONSTER|Fiend|1300|900|0.78
Temple of Skulls|MONSTER|Zombie|900|1300|0.78
Big Eye|MONSTER|Fiend|1200|1000|0.78
Arma Knight|MONSTER|Aqua|1000|1200|0.78
Frenzied Panda|MONSTER|Beast|1200|1000|0.78
Fiend Sword|MONSTER|Warrior|1400|800|0.78
Guardian of the Labyrinth|MONSTER|Warrior|1000|1200|0.78
Master & Expert|MONSTER|Beast|1200|1000|0.78
Dimensional Warrior|MONSTER|Warrior|1200|1000|0.78
Mavelus|MONSTER|Winged Beast|1300|900|0.78
Masaki the Legendary Swordsman|MONSTER|Warrior|1100|1100|0.78
Flying Penguin|MONSTER|Aqua|1200|1000|0.78
Water Girl|MONSTER|Aqua|1250|1000|0.78
Stone Ghost|MONSTER|Rock|1200|1000|0.78
Wilmee|MONSTER|Beast|1000|1200|0.78
Tongyo|MONSTER|Fish|1350|800|0.78
Wow Warrior|MONSTER|Fish|1250|900|0.78
Winged Dragon #2|MONSTER|Winged Beast|1200|1000|0.78
Lesser Dragon|MONSTER|Dragon|1200|1000|0.78
Key Mace #2|MONSTER|Fiend|1050|1200|0.78
Armored Starfish|MONSTER|Aqua|850|1400|0.78
Zombie Warrior|MONSTER|Zombie|1200|900|0.59
Saggi the Dark Clown|MONSTER|Spellcaster|600|1500|0.59
Krokodilus|MONSTER|Reptile|1100|1200|0.59
Uraby|MONSTER|Dinosaur|1500|800|0.59
Job-change Mirror|MONSTER|Fiend|800|1300|0.59
Hero of the East|MONSTER|Warrior|1100|1000|0.59
Dream Clown|MONSTER|Warrior|1200|900|0.59
The 13th Grave|MONSTER|Zombie|1200|900|0.59
Dokuroizo the Grim Reaper|MONSTER|Zombie|900|1200|0.59
Tainted Wisdom|MONSTER|Fiend|1250|800|0.59
Lord of Zemia|MONSTER|Fiend|1300|1000|0.59
The Judgement Hand|MONSTER|Warrior|1400|700|0.59
Solitude|MONSTER|Beast-Warrior|1050|1000|0.59
Masked Sorcerer|MONSTER|Spellcaster|900|1400|0.59
Wodan the Resident of the Forest|MONSTER|Warrior|900|1200|0.59
One Who Hunts Souls|MONSTER|Beast-Warrior|1100|1000|0.59
Enchanting Mermaid|MONSTER|Fish|1200|900|0.59
Beastking of the Swamps|MONSTER|Aqua|1000|1100|0.59
Ancient Sorcerer|MONSTER|Spellcaster|1000|1300|0.59
The Little Swordsman of Aile|MONSTER|Warrior|800|1300|0.59
Rock Ogre Grotto #2|MONSTER|Rock|700|1400|0.59
Protector of the Throne|MONSTER|Warrior|800|1500|0.59
Tao the Chanter|MONSTER|Spellcaster|1200|900|0.59
Moon Envoy|MONSTER|Warrior|1100|1000|0.59
Fireyarou|MONSTER|Pyro|1300|1000|0.59
Dragoness the Wicked Knight|MONSTER|Warrior|1200|900|0.59
Sonic Maid|MONSTER|Warrior|1200|900|0.59
Stuffed Animal|MONSTER|Warrior|1200|900|0.59
Yaiba Robo|MONSTER|Machine|1000|1300|0.59
Shovel Crusher|MONSTER|Machine|900|1200|0.59
Ice Water|MONSTER|Aqua|1150|900|0.59
Guardian of the Sea|MONSTER|Aqua|1300|1000|0.59
Kappa Avenger|MONSTER|Aqua|1200|900|0.59
Barrel Rock|MONSTER|Rock|1000|1300|0.59
Brave Scizzar|MONSTER|Machine|1300|1000|0.59
Behegon|MONSTER|Aqua|1350|1000|0.59
Mushroom Man #2|MONSTER|Warrior|1250|800|0.59
Invader from Another Dimension|MONSTER|Fiend|950|1400|0.59
Yormungarde|MONSTER|Reptile|1200|900|0.59
Trakadon|MONSTER|Dinosaur|1300|800|0.59
Witch of the Black Forest|MONSTER|Spellcaster|1100|1200|0.59
Binding Chain|MONSTER|Fairy|1000|1100|0.59
Violent Rain|MONSTER|Aqua|1550|800|0.59
Tenderness|MONSTER|Fairy|700|1400|0.59
Fairy Dragon|MONSTER|Dragon|1100|1200|0.59
Hourglass of Courage|MONSTER|Fairy|1100|1200|0.59
Armored Rat|MONSTER|Beast|950|1100|0.59
Mystical Sheep #1|MONSTER|Beast|1150|900|0.59
Disk Magician|MONSTER|Machine|1350|1000|0.59
Rock Ogre Grotto #1|MONSTER|Rock|800|1200|0.39
Dragon Piper|MONSTER|Pyro|200|1800|0.39
Mammoth Graveyard|MONSTER|Dinosaur|1200|800|0.39
Great White|MONSTER|Fish|1600|800|0.39
Wolf|MONSTER|Beast|1200|800|0.39
Tiger Axe|MONSTER|Beast-Warrior|1300|1100|0.39
Silver Fang|MONSTER|Beast|1200|800|0.39
Kamion Wizard|MONSTER|Spellcaster|1300|1100|0.39
Supporter in the Shadows|MONSTER|Warrior|1000|1000|0.39
Sleeping Lion|MONSTER|Beast|700|1700|0.39
Dragon Statue|MONSTER|Warrior|1100|900|0.39
Toad Master|MONSTER|Aqua|1000|1000|0.39
Dark King of the Abyss|MONSTER|Fiend|1200|800|0.39
Armaill|MONSTER|Warrior|700|1300|0.39
Dark Shade|MONSTER|Fiend|1000|1000|0.39
Wood Clown|MONSTER|Warrior|800|1200|0.39
Dark Titan of Terror|MONSTER|Fiend|1300|1100|0.39
Beautiful Headhuntress|MONSTER|Warrior|1600|800|0.39
Dark Assailant|MONSTER|Zombie|1200|1200|0.39
Hyo|MONSTER|Warrior|800|1200|0.39
Nekogal #1|MONSTER|Beast|1100|900|0.39
Stone Armadiller|MONSTER|Rock|800|1200|0.39
Versago the Destroyer|MONSTER|Fiend|1100|900|0.39
Ray & Temperature|MONSTER|Fairy|1000|1000|0.39
Dark Artist|MONSTER|Fiend|600|1400|0.39
One-eyed Shield Dragon|MONSTER|Dragon|700|1300|0.39
Fairy's Gift|MONSTER|Spellcaster|1400|1000|0.39
Toon Alligator|MONSTER|Reptile|800|1600|0.39
Water Magician|MONSTER|Aqua|1400|1000|0.39
Sea Kamen|MONSTER|Aqua|1100|1300|0.39
D. Human|MONSTER|Warrior|1300|1100|0.39
Patrol Robo|MONSTER|Machine|1100|900|0.39
Shining Friendship|MONSTER|Fairy|1300|1100|0.39
Gruesome Goo|MONSTER|Aqua|1300|700|0.39
Hyosube|MONSTER|Aqua|1500|900|0.39
Arlownay|MONSTER|Plant|800|1000|0.1
Insect Soldiers of the Sky|MONSTER|Insect|1000|800|0.1
Mushroom Man|MONSTER|Plant|800|600|0.05
Basic Insect|MONSTER|Insect|500|700|0.05
Man-eating Plant|MONSTER|Plant|800|600|0.05
Nightmare Scorpion|MONSTER|Insect|900|800|0.05
Dark Plant|MONSTER|Plant|300|400|0.05
Firegrass|MONSTER|Plant|700|600|0.05
Man Eater|MONSTER|Plant|800|600|0.05
Winged Cleaver|MONSTER|Insect|700|700|0.05
Yashinoki|MONSTER|Plant|800|600|0.05
Petit Moth|MONSTER|Insect|300|200|0.05
Leghul|MONSTER|Insect|300|350|0.05
Ganigumo|MONSTER|Insect|600|800|0.05
Alinsection|MONSTER|Insect|950|700|0.05
Cockroach Knight|MONSTER|Insect|800|900|0.05
Korogashi|MONSTER|Insect|550|400|0.05
Rainbow Flower|MONSTER|Plant|400|500|0.05
Barrel Lily|MONSTER|Plant|1100|600|0.05
Kattapillar|MONSTER|Insect|250|300|0.05
Man-eater Bug|MONSTER|Insect|450|600|0.05
Gale Dogra|MONSTER|Insect|650|600|0.05
Laughing Flower|MONSTER|Plant|900|500|0.05
Minar|MONSTER|Insect|850|750|0.05
Griggle|MONSTER|Plant|350|300|0.05
Needle Worm|MONSTER|Insect|750|600|0.05
Abyss Flower|MONSTER|Plant|750|400|0.05
Tentacle Plant|MONSTER|Plant|500|600|0.05
Bladefly|MONSTER|Insect|600|700|0.05
Acid Crawler|MONSTER|Insect|900|700|0.05
`),
  },
  {
    id: 'mai',
    name: 'Mai Valentine',
    title: 'A rainha das harpias',
    difficulty: 'HARD',
    deck: rows(`
Harpie Lady|MONSTER|Winged Beast|1300|1400|3.91
Elegant Egotist|EQUIP||0|0|3.91
Tyhone|MONSTER|Winged Beast|1200|1400|3.12
Spirit of the Books|MONSTER|Winged Beast|1400|1200|3.12
Faith Bird|MONSTER|Winged Beast|1500|1100|3.12
Fiend Refrection #2|MONSTER|Winged Beast|1100|1400|2.34
Fiend Refrection #1|MONSTER|Winged Beast|1300|1400|2.34
Skull Red Bird|MONSTER|Winged Beast|1550|1200|1.95
Takuhee|MONSTER|Winged Beast|1450|1000|1.95
Blue-winged Crown|MONSTER|Winged Beast|1600|1200|1.56
Winged Dragon #1|MONSTER|Dragon|1400|1200|0.98
Celtic Guardian|MONSTER|Warrior|1400|1200|0.98
Rogue Doll|MONSTER|Spellcaster|1600|1000|0.98
Gokibore|MONSTER|Insect|1200|1400|0.98
Fiend Kraken|MONSTER|Aqua|1200|1400|0.98
Electro-whip|EQUIP||0|0|0.98
Cyber Shield|EQUIP||0|0|0.98
Malevolent Nuzzler|EQUIP||0|0|0.98
Mountain|FIELD||0|0|0.98
Dark Hole|MAGIC||0|0|0.98
Goblin's Secret Remedy|MAGIC||0|0|0.98
Spellbinding Circle|MAGIC||0|0|0.98
Mechanicalchacer|MONSTER|Machine|1850|800|0.98
Blocker|MONSTER|Machine|850|1800|0.98
Ancient Elf|MONSTER|Spellcaster|1450|1200|0.98
Kamakiriman|MONSTER|Insect|1150|1400|0.98
Leo Wizard|MONSTER|Spellcaster|1350|1200|0.98
Great Bill|MONSTER|Beast|1250|1300|0.98
Harpie's Feather Duster|MAGIC||0|0|0.98
Bear Trap|TRAP||0|0|0.98
Fake Trap|TRAP||0|0|0.98
Feral Imp|MONSTER|Fiend|1300|1400|0.78
Battle Ox|MONSTER|Beast-Warrior|1700|1000|0.78
Beaver Warrior|MONSTER|Beast-Warrior|1200|1500|0.78
Koumori Dragon|MONSTER|Dragon|1500|1200|0.78
The Snake Hair|MONSTER|Zombie|1500|1200|0.78
Karbonala Warrior|MONSTER|Warrior|1500|1200|0.78
Griffore|MONSTER|Beast|1200|1500|0.78
Big Insect|MONSTER|Insect|1200|1500|0.78
Armored Lizard|MONSTER|Reptile|1500|1200|0.78
Giant Flea|MONSTER|Insect|1500|1200|0.78
Kojikocy|MONSTER|Warrior|1500|1200|0.78
Jellyfish|MONSTER|Aqua|1200|1500|0.78
Grappler|MONSTER|Reptile|1300|1200|0.78
Witty Phantom|MONSTER|Fiend|1400|1300|0.78
Lord of the Lamp|MONSTER|Fiend|1400|1200|0.78
Rhaimundos of the Red Sword|MONSTER|Warrior|1200|1300|0.78
Lisark|MONSTER|Beast|1300|1300|0.78
Mysterious Puppeteer|MONSTER|Warrior|1000|1500|0.78
Turtle Tiger|MONSTER|Aqua|1000|1500|0.78
Terra the Terrible|MONSTER|Fiend|1200|1300|0.78
Dryad|MONSTER|Spellcaster|1200|1400|0.78
Rare Fish|MONSTER|Fish|1500|1200|0.78
Water Omotics|MONSTER|Aqua|1400|1200|0.78
Prevent Rat|MONSTER|Beast|500|2000|0.78
Ground Attacker Bugroth|MONSTER|Machine|1500|1000|0.78
Mystic Clown|MONSTER|Fiend|1500|1000|0.78
Ogre of the Black Shadow|MONSTER|Beast-Warrior|1200|1400|0.78
Cyber Soldier of Darkworld|MONSTER|Machine|1400|1200|0.78
Takriminos|MONSTER|Sea Serpent|1500|1200|0.78
Dark Rabbit|MONSTER|Beast|1100|1500|0.78
Giga-tech Wolf|MONSTER|Machine|1200|1400|0.78
Golgoil|MONSTER|Machine|900|1600|0.78
7 Colored Fish|MONSTER|Fish|1800|800|0.78
Giant Red Seasnake|MONSTER|Aqua|1800|800|0.78
Destroyer Golem|MONSTER|Rock|1500|1000|0.78
Minomushi Warrior|MONSTER|Rock|1300|1200|0.78
Tripwire Beast|MONSTER|Thunder|1200|1300|0.78
Magical Ghost|MONSTER|Zombie|1300|1400|0.78
Yado Karu|MONSTER|Aqua|900|1700|0.78
Bean Soldier|MONSTER|Plant|1400|1300|0.78
Cannon Soldier|MONSTER|Machine|1400|1300|0.78
The Statue of Easter Island|MONSTER|Rock|1100|1400|0.78
Mon Larvas|MONSTER|Beast|1300|1400|0.78
Pale Beast|MONSTER|Beast|1500|1200|0.78
The Thing That Hides in the Mud|MONSTER|Rock|1200|1300|0.78
Fairy of the Fountain|MONSTER|Aqua|1600|1100|0.78
Amazon of the Seas|MONSTER|Fish|1300|1400|0.78
Ancient Lizard Warrior|MONSTER|Reptile|1400|1100|0.78
Crass Clown|MONSTER|Fiend|1350|1400|0.59
Darkfire Dragon|MONSTER|Dragon|1500|1250|0.59
Weather Report|MONSTER|Aqua|950|1500|0.59
Night Lizard|MONSTER|Aqua|1150|1300|0.59
Hibikime|MONSTER|Warrior|1450|1000|0.59
Mystical Elf|MONSTER|Spellcaster|800|2000|0.39
Two-headed King Rex|MONSTER|Dinosaur|1600|1200|0.39
Great White|MONSTER|Fish|1600|800|0.39
Tiger Axe|MONSTER|Beast-Warrior|1300|1100|0.39
Crawling Dragon #2|MONSTER|Dinosaur|1600|1200|0.39
Kamion Wizard|MONSTER|Spellcaster|1300|1100|0.39
Sleeping Lion|MONSTER|Beast|700|1700|0.39
Spirit of the Harp|MONSTER|Fairy|800|2000|0.39
Dark Titan of Terror|MONSTER|Fiend|1300|1100|0.39
Beautiful Headhuntress|MONSTER|Warrior|1600|800|0.39
Dark Assailant|MONSTER|Zombie|1200|1200|0.39
Yaranzo|MONSTER|Zombie|1300|1500|0.39
Kanan the Swordmistress|MONSTER|Warrior|1400|1400|0.39
Fairy's Gift|MONSTER|Spellcaster|1400|1000|0.39
Ryu-kishin Powered|MONSTER|Fiend|1600|1200|0.39
La Jinn the Mystical Genie|MONSTER|Fiend|1800|1000|0.39
Toon Alligator|MONSTER|Reptile|800|1600|0.39
Water Magician|MONSTER|Aqua|1400|1000|0.39
The Immortal of Thunder|MONSTER|Thunder|1500|1300|0.39
Sea Kamen|MONSTER|Aqua|1100|1300|0.39
D. Human|MONSTER|Warrior|1300|1100|0.39
Crazy Fish|MONSTER|Fish|1600|1200|0.39
The Bistro Butcher|MONSTER|Fiend|1800|1000|0.39
Gemini Elf|MONSTER|Spellcaster|1900|900|0.39
Dark Elf|MONSTER|Spellcaster|2000|800|0.39
Ghoul with an Appetite|MONSTER|Zombie|1600|1200|0.39
Shining Friendship|MONSTER|Fairy|1300|1100|0.39
Maiden of the Moonlight|MONSTER|Spellcaster|1500|1300|0.39
Hyosube|MONSTER|Aqua|1500|900|0.39
Harpie Lady Sisters|MONSTER|Winged Beast|1950|2100|0.1
Droll Bird|MONSTER|Winged Beast|600|500|0.05
Mavelus|MONSTER|Winged Beast|1300|900|0.05
Kurama|MONSTER|Winged Beast|800|800|0.05
Harpie's Pet Dragon|MONSTER|Dragon|2000|2500|0.05
Niwatori|MONSTER|Winged Beast|900|800|0.05
Winged Dragon #2|MONSTER|Winged Beast|1200|1000|0.05
`),
  },
  {
    id: 'keith',
    name: 'Bandit Keith',
    title: 'O trapaceiro americano',
    difficulty: 'HARD',
    deck: rows(`
The Snake Hair|MONSTER|Zombie|1500|1200|4.05
Machine Conversion Factory|EQUIP||0|0|3.91
Metalmorph|EQUIP||0|0|3.13
Yaranzo|MONSTER|Zombie|1300|1500|2.64
Ghoul with an Appetite|MONSTER|Zombie|1600|1200|2.64
Crass Clown|MONSTER|Fiend|1350|1400|2.54
Shadow Ghoul|MONSTER|Zombie|1600|1300|2.15
Magical Ghost|MONSTER|Zombie|1300|1400|2.15
Cannon Soldier|MONSTER|Machine|1400|1300|2.15
Machine Attacker|MONSTER|Machine|1600|1300|2.15
Saber Slasher|MONSTER|Machine|1450|1500|1.71
Mechanicalchacer|MONSTER|Machine|1850|800|1.71
Blocker|MONSTER|Machine|850|1800|1.71
Mystical Elf|MONSTER|Spellcaster|800|2000|1.22
Two-headed King Rex|MONSTER|Dinosaur|1600|1200|1.22
Crawling Dragon #2|MONSTER|Dinosaur|1600|1200|1.22
Axe Raider|MONSTER|Warrior|1700|1150|1.17
Castle of Dark Illusions|MONSTER|Fiend|920|1930|1.17
Spirit of the Harp|MONSTER|Fairy|800|2000|1.17
Cyber Soldier of Darkworld|MONSTER|Machine|1400|1200|1.17
Kanan the Swordmistress|MONSTER|Warrior|1400|1400|1.17
Ryu-kishin Powered|MONSTER|Fiend|1600|1200|1.17
La Jinn the Mystical Genie|MONSTER|Fiend|1800|1000|1.17
Giga-tech Wolf|MONSTER|Machine|1200|1400|1.17
The Immortal of Thunder|MONSTER|Thunder|1500|1300|1.17
Crazy Fish|MONSTER|Fish|1600|1200|1.17
The Bistro Butcher|MONSTER|Fiend|1800|1000|1.17
Gemini Elf|MONSTER|Spellcaster|1900|900|1.17
Dark Elf|MONSTER|Spellcaster|2000|800|1.17
Maiden of the Moonlight|MONSTER|Spellcaster|1500|1300|1.17
Blue-winged Crown|MONSTER|Winged Beast|1600|1200|1.17
Skull Red Bird|MONSTER|Winged Beast|1550|1200|1.12
Morinphen|MONSTER|Fiend|1550|1300|1.12
Darkfire Dragon|MONSTER|Dragon|1500|1250|1.07
Feral Imp|MONSTER|Fiend|1300|1400|0.98
Battle Ox|MONSTER|Beast-Warrior|1700|1000|0.98
Beaver Warrior|MONSTER|Beast-Warrior|1200|1500|0.98
Koumori Dragon|MONSTER|Dragon|1500|1200|0.98
Karbonala Warrior|MONSTER|Warrior|1500|1200|0.98
Griffore|MONSTER|Beast|1200|1500|0.98
Big Insect|MONSTER|Insect|1200|1500|0.98
Armored Lizard|MONSTER|Reptile|1500|1200|0.98
Giant Flea|MONSTER|Insect|1500|1200|0.98
Harpie Lady|MONSTER|Winged Beast|1300|1400|0.98
Kojikocy|MONSTER|Warrior|1500|1200|0.98
Jellyfish|MONSTER|Aqua|1200|1500|0.98
Mystic Horseman|MONSTER|Beast|1300|1550|0.98
Ansatsu|MONSTER|Warrior|1700|1200|0.98
LaMoon|MONSTER|Spellcaster|1200|1700|0.98
Witty Phantom|MONSTER|Fiend|1400|1300|0.98
Rare Fish|MONSTER|Fish|1500|1200|0.98
Takriminos|MONSTER|Sea Serpent|1500|1200|0.98
Spike Seadra|MONSTER|Sea Serpent|1600|1300|0.98
Bolt Escargot|MONSTER|Thunder|1400|1500|0.98
Bean Soldier|MONSTER|Plant|1400|1300|0.98
Sand Stone|MONSTER|Rock|1300|1600|0.98
Mon Larvas|MONSTER|Beast|1300|1400|0.98
Fiend Refrection #1|MONSTER|Winged Beast|1300|1400|0.98
Pale Beast|MONSTER|Beast|1500|1200|0.98
Fairy of the Fountain|MONSTER|Aqua|1600|1100|0.98
Amazon of the Seas|MONSTER|Fish|1300|1400|0.98
Barox|MONSTER|Fiend|1380|1530|0.88
Tatsunootoshigo|MONSTER|Beast|1350|1600|0.78
Ancient Elf|MONSTER|Spellcaster|1450|1200|0.78
Maha Vailo|MONSTER|Spellcaster|1550|1400|0.78
Succubus Knight|MONSTER|Warrior|1650|1300|0.78
High Tide Gyojin|MONSTER|Aqua|1650|1300|0.78
Winged Dragon #1|MONSTER|Dragon|1400|1200|0.59
Tyhone|MONSTER|Winged Beast|1200|1400|0.59
Celtic Guardian|MONSTER|Warrior|1400|1200|0.59
Rogue Doll|MONSTER|Spellcaster|1600|1000|0.59
Gokibore|MONSTER|Insect|1200|1400|0.59
Fiend Kraken|MONSTER|Aqua|1200|1400|0.59
Zoa|MONSTER|Fiend|2600|1900|0.59
Spirit of the Books|MONSTER|Winged Beast|1400|1200|0.49
Faith Bird|MONSTER|Winged Beast|1500|1100|0.49
Lord of the Lamp|MONSTER|Fiend|1400|1200|0.49
Lisark|MONSTER|Beast|1300|1300|0.49
Dryad|MONSTER|Spellcaster|1200|1400|0.49
Water Omotics|MONSTER|Aqua|1400|1200|0.49
Ogre of the Black Shadow|MONSTER|Beast-Warrior|1200|1400|0.49
Dark Rabbit|MONSTER|Beast|1100|1500|0.49
7 Colored Fish|MONSTER|Fish|1800|800|0.49
Giant Red Seasnake|MONSTER|Aqua|1800|800|0.49
Yado Karu|MONSTER|Aqua|900|1700|0.49
Ground Attacker Bugroth|MONSTER|Machine|1500|1000|0.20
Golgoil|MONSTER|Machine|900|1600|0.20
Shadow Specter|MONSTER|Zombie|500|200|0.05
Skull Servant|MONSTER|Zombie|300|200|0.05
Zombie Warrior|MONSTER|Zombie|1200|900|0.05
Armored Zombie|MONSTER|Zombie|1500|0|0.05
Dragon Zombie|MONSTER|Zombie|1600|0|0.05
Clown Zombie|MONSTER|Zombie|1350|0|0.05
Graveyard and the Hand of Invitation|MONSTER|Zombie|700|900|0.05
The 13th Grave|MONSTER|Zombie|1200|900|0.05
Fiend's Hand|MONSTER|Zombie|600|600|0.05
Blue-eyed Silver Zombie|MONSTER|Zombie|900|700|0.05
Temple of Skulls|MONSTER|Zombie|900|1300|0.05
Dokuroizo the Grim Reaper|MONSTER|Zombie|900|1200|0.05
Fire Reaper|MONSTER|Zombie|700|500|0.05
Mech Mole Zombie|MONSTER|Zombie|500|400|0.05
Phantom Ghost|MONSTER|Zombie|600|800|0.05
Flame Ghost|MONSTER|Zombie|1000|800|0.05
Wood Remains|MONSTER|Zombie|1000|900|0.05
Dark Assailant|MONSTER|Zombie|1200|1200|0.05
Holograh|MONSTER|Machine|1100|700|0.05
Three-legged Zombies|MONSTER|Zombie|1100|800|0.05
Steel Scorpion|MONSTER|Machine|250|300|0.05
Yaiba Robo|MONSTER|Machine|1000|1300|0.05
Mechanical Spider|MONSTER|Machine|400|500|0.05
Bat|MONSTER|Machine|300|350|0.05
Shovel Crusher|MONSTER|Machine|900|1200|0.05
Blast Juggler|MONSTER|Machine|800|900|0.05
Cyber-Stein|MONSTER|Machine|700|500|0.05
Cyber Commander|MONSTER|Machine|750|700|0.05
Jinzo #7|MONSTER|Machine|500|400|0.05
Brave Scizzar|MONSTER|Machine|1300|1000|0.05
Corroding Shark|MONSTER|Zombie|1100|700|0.05
Dharma Cannon|MONSTER|Machine|900|500|0.05
Bone Mouse|MONSTER|Zombie|400|300|0.05
The Wandering Doomed|MONSTER|Zombie|800|600|0.05
Patrol Robo|MONSTER|Machine|1100|900|0.05
Mechanical Snail|MONSTER|Machine|800|1000|0.05
Disk Magician|MONSTER|Machine|1350|1000|0.05
`),
  },
  {
    id: 'shadi',
    name: 'Shadi',
    title: 'O guardião dos Itens do Milênio',
    difficulty: 'NORMAL',
    deck: rows(`
Turu-Purun|MONSTER|Aqua|450|500|6.45
Star Boy|MONSTER|Aqua|550|500|6.45
White Dolphin|MONSTER|Fish|500|400|4.88
The Melting Red Shadow|MONSTER|Aqua|500|700|3.13
Frog The Jam|MONSTER|Aqua|700|500|3.13
Umi|FIELD||0|0|2.34
Weather Control|MONSTER|Fairy|600|400|2.20
Mystery Hand|MONSTER|Fiend|500|500|2.20
Air Marmot of Nefariousness|MONSTER|Beast|400|600|1.95
Haniwa|MONSTER|Rock|500|500|1.95
Korogashi|MONSTER|Insect|550|400|1.95
Man-eater Bug|MONSTER|Insect|450|600|1.95
Hane-Hane|MONSTER|Beast|450|500|1.95
Wretched Ghost of the Attic|MONSTER|Fiend|550|400|1.95
Witch's Apprentice|MONSTER|Spellcaster|550|500|1.95
Steel Shell|EQUIP||0|0|1.76
Stop Defense|MAGIC||0|0|1.76
Goblin's Secret Remedy|MAGIC||0|0|1.76
Time Wizard|MONSTER|Spellcaster|500|400|1.56
Curtain of the Dark Ones|MONSTER|Spellcaster|600|500|1.56
Tomozaurus|MONSTER|Dinosaur|500|400|1.56
Hurricail|MONSTER|Spellcaster|900|200|1.56
Eyearmor|MONSTER|Warrior|600|500|1.56
Mech Mole Zombie|MONSTER|Zombie|500|400|1.56
Droll Bird|MONSTER|Winged Beast|600|500|1.56
Hinotama Soul|MONSTER|Pyro|600|500|1.56
Mechanical Spider|MONSTER|Machine|400|500|1.56
Jinzo #7|MONSTER|Machine|500|400|1.56
Rainbow Flower|MONSTER|Plant|400|500|1.56
Muka Muka|MONSTER|Rock|600|300|1.56
Tentacle Plant|MONSTER|Plant|500|600|1.56
Cursebreaker|MAGIC||0|0|1.56
Boo Koo|MONSTER|Spellcaster|650|500|1.46
Abyss Flower|MONSTER|Plant|750|400|1.46
Little Chimera|MONSTER|Beast|600|550|1.46
Penguin Soldier|MONSTER|Aqua|750|500|1.46
Hiro's Shadow Scout|MONSTER|Fiend|650|500|1.46
Flame Viper|MONSTER|Pyro|400|450|1.46
Basic Insect|MONSTER|Insect|500|700|0.98
Yamatano Dragon Scroll|MONSTER|Dragon|900|300|0.98
Fiend's Hand|MONSTER|Zombie|600|600|0.98
Fire Reaper|MONSTER|Zombie|700|500|0.98
Masked Clown|MONSTER|Warrior|500|700|0.98
LaLa Li-oon|MONSTER|Thunder|600|600|0.98
Kagemusha of the Blue Flame|MONSTER|Warrior|800|400|0.98
Candle of Fate|MONSTER|Fiend|600|600|0.98
Meda Bat|MONSTER|Fiend|800|400|0.98
Sectarian of Secrets|MONSTER|Spellcaster|700|500|0.98
Cyber-Stein|MONSTER|Machine|700|500|0.98
Hoshiningen|MONSTER|Fairy|500|700|0.98
Pot the Trick|MONSTER|Rock|400|400|0.98
Hitodenchak|MONSTER|Aqua|600|700|0.78
Serpent Marauder|MONSTER|Reptile|700|600|0.78
Change Slime|MONSTER|Aqua|400|300|0.78
Zarigun|MONSTER|Aqua|600|700|0.78
Ameba|MONSTER|Aqua|300|350|0.49
Psychic Kappa|MONSTER|Aqua|400|1000|0.20
Mechaleon|MONSTER|Reptile|800|600|0.20
Armored Lizard|MONSTER|Reptile|1500|1200|0.05
Great White|MONSTER|Fish|1600|800|0.05
Fiend Kraken|MONSTER|Aqua|1200|1400|0.05
Jellyfish|MONSTER|Aqua|1200|1500|0.05
Krokodilus|MONSTER|Reptile|1100|1200|0.05
Grappler|MONSTER|Reptile|1300|1200|0.05
Toad Master|MONSTER|Aqua|1000|1000|0.05
Monsturtle|MONSTER|Aqua|800|1000|0.05
Turtle Tiger|MONSTER|Aqua|1000|1500|0.05
Arma Knight|MONSTER|Aqua|1000|1200|0.05
Penguin Knight|MONSTER|Aqua|900|800|0.05
Dorover|MONSTER|Aqua|900|800|0.05
Twin Long Rods #1|MONSTER|Aqua|900|700|0.05
Rare Fish|MONSTER|Fish|1500|1200|0.05
Water Element|MONSTER|Aqua|900|700|0.05
Root Water|MONSTER|Fish|900|800|0.05
Water Omotics|MONSTER|Aqua|1400|1200|0.05
Enchanting Mermaid|MONSTER|Fish|1200|900|0.05
Beastking of the Swamps|MONSTER|Aqua|1000|1100|0.05
The Furious Sea King|MONSTER|Aqua|800|700|0.05
Wetha|MONSTER|Aqua|1000|900|0.05
Takriminos|MONSTER|Sea Serpent|1500|1200|0.05
Flying Penguin|MONSTER|Aqua|1200|1000|0.05
Toon Alligator|MONSTER|Reptile|800|1600|0.05
Zone Eater|MONSTER|Aqua|250|200|0.05
Ooguchi|MONSTER|Aqua|300|250|0.05
Water Magician|MONSTER|Aqua|1400|1000|0.05
Ice Water|MONSTER|Aqua|1150|900|0.05
Waterdragon Fairy|MONSTER|Aqua|1100|700|0.05
Water Girl|MONSTER|Aqua|1250|1000|0.05
7 Colored Fish|MONSTER|Fish|1800|800|0.05
Guardian of the Sea|MONSTER|Aqua|1300|1000|0.05
Aqua Snake|MONSTER|Aqua|1050|900|0.05
Giant Red Seasnake|MONSTER|Aqua|1800|800|0.05
Spike Seadra|MONSTER|Sea Serpent|1600|1300|0.05
Kappa Avenger|MONSTER|Aqua|1200|900|0.05
Kanikabuto|MONSTER|Aqua|650|900|0.05
Sea Kamen|MONSTER|Aqua|1100|1300|0.05
Sinister Serpent|MONSTER|Reptile|300|250|0.05
Yado Karu|MONSTER|Aqua|900|1700|0.05
Turtle Raccoon|MONSTER|Aqua|700|900|0.05
Crazy Fish|MONSTER|Fish|1600|1200|0.05
Tongyo|MONSTER|Fish|1350|800|0.05
Wow Warrior|MONSTER|Fish|1250|900|0.05
Behegon|MONSTER|Aqua|1350|1000|0.05
Yormungarde|MONSTER|Reptile|1200|900|0.05
Drooling Lizard|MONSTER|Reptile|900|800|0.05
Weather Report|MONSTER|Aqua|950|1500|0.05
Beaked Snake|MONSTER|Reptile|800|900|0.05
Violent Rain|MONSTER|Aqua|1550|800|0.05
Liquid Beast|MONSTER|Aqua|950|800|0.05
Twin Long Rods #2|MONSTER|Aqua|850|700|0.05
Armored Starfish|MONSTER|Aqua|850|1400|0.05
High Tide Gyojin|MONSTER|Aqua|1650|1300|0.05
Fairy of the Fountain|MONSTER|Aqua|1600|1100|0.05
Amazon of the Seas|MONSTER|Fish|1300|1400|0.05
Ancient Lizard Warrior|MONSTER|Reptile|1400|1100|0.05
Night Lizard|MONSTER|Aqua|1150|1300|0.05
Gruesome Goo|MONSTER|Aqua|1300|700|0.05
Hyosube|MONSTER|Aqua|1500|900|0.05
`),
  },
  {
    id: 'bakura',
    name: 'Yami Bakura',
    title: 'O espírito do Anel do Milênio',
    difficulty: 'HARD',
    deck: rows(`
Spellbinding Circle|MAGIC||0|0|3.91
Doma The Angel of Silence|MONSTER|Fairy|1600|1400|3.52
Maha Vailo|MONSTER|Spellcaster|1550|1400|3.13
Spirit of the Winds|MONSTER|Spellcaster|1700|1400|2.34
LaMoon|MONSTER|Spellcaster|1200|1700|2.34
Spirit of the Mountain|MONSTER|Spellcaster|1300|1800|2.34
Ill Witch|MONSTER|Spellcaster|1600|1500|2.34
Winged Egg of New Life|MONSTER|Fairy|1400|1700|2.34
Mystical Elf|MONSTER|Spellcaster|800|2000|1.56
Dark Chimera|MONSTER|Fiend|1610|1460|1.56
Catapult Turtle|MONSTER|Aqua|1000|2000|1.56
Crawling Dragon|MONSTER|Dragon|1600|1400|1.56
Octoberser|MONSTER|Aqua|1600|1400|1.56
Spirit of the Harp|MONSTER|Fairy|800|2000|1.56
Aqua Madoor|MONSTER|Spellcaster|1200|2000|1.56
Black Pendant|EQUIP||0|0|1.56
Book of Secret Arts|EQUIP||0|0|1.56
Dark Hole|MAGIC||0|0|1.56
Soul of the Pure|MAGIC||0|0|1.56
Millennium Shield|MONSTER|Warrior|0|3000|1.56
Labyrinth Wall|MONSTER|Rock|0|3000|1.56
Ocubeam|MONSTER|Fairy|1550|1650|1.56
Gemini Elf|MONSTER|Spellcaster|1900|900|1.56
Misairuzame|MONSTER|Fish|1400|1600|1.56
Dark Elf|MONSTER|Spellcaster|2000|800|1.56
Hunter Spider|MONSTER|Insect|1600|1400|1.56
Succubus Knight|MONSTER|Warrior|1650|1300|1.56
High Tide Gyojin|MONSTER|Aqua|1650|1300|1.56
Maiden of the Moonlight|MONSTER|Spellcaster|1500|1300|1.56
Invader of the Throne|MONSTER|Warrior|1350|1700|1.56
Bear Trap|TRAP||0|0|1.56
Reverse Trap|TRAP||0|0|1.56
Fake Trap|TRAP||0|0|1.56
Battle Steer|MONSTER|Beast-Warrior|1800|1300|1.17
Castle of Dark Illusions|MONSTER|Fiend|920|1930|1.17
Barox|MONSTER|Fiend|1380|1530|1.17
Ancient Tool|MONSTER|Machine|1700|1400|1.17
Akihiron|MONSTER|Aqua|1700|1400|1.17
Mabarrel|MONSTER|Fiend|1700|1400|1.17
Tatsunootoshigo|MONSTER|Beast|1350|1600|1.17
Saber Slasher|MONSTER|Machine|1450|1500|1.17
Thunder Dragon|MONSTER|Thunder|1600|1500|1.17
Fire Kraken|MONSTER|Aqua|1600|1500|1.17
Stone Ogre Grotto|MONSTER|Rock|1600|1500|1.17
Machine Attacker|MONSTER|Machine|1600|1300|1.17
Axe Raider|MONSTER|Warrior|1700|1150|0.78
Mystic Horseman|MONSTER|Beast|1300|1550|0.78
Zanki|MONSTER|Warrior|1500|1700|0.78
Ansatsu|MONSTER|Warrior|1700|1200|0.78
Yami|FIELD||0|0|0.78
Shadow Ghoul|MONSTER|Zombie|1600|1300|0.78
Ryu-kishin Powered|MONSTER|Fiend|1600|1200|0.78
La Jinn the Mystical Genie|MONSTER|Fiend|1800|1000|0.78
Cyber Soldier|MONSTER|Machine|1500|1700|0.78
Spike Seadra|MONSTER|Sea Serpent|1600|1300|0.78
Bolt Escargot|MONSTER|Thunder|1400|1500|0.78
Queen Bird|MONSTER|Winged Beast|1200|2000|0.78
Flower Wolf|MONSTER|Beast|1800|1400|0.78
Peacock|MONSTER|Winged Beast|1700|1500|0.78
Morinphen|MONSTER|Fiend|1550|1300|0.78
Cyber Saurus|MONSTER|Machine|1800|1400|0.78
Sand Stone|MONSTER|Rock|1300|1600|0.78
The Bistro Butcher|MONSTER|Fiend|1800|1000|0.78
Steel Ogre Grotto #1|MONSTER|Machine|1400|1800|0.78
Giant Turtle Who Feeds on Flames|MONSTER|Aqua|1400|1800|0.78
Ghoul with an Appetite|MONSTER|Zombie|1600|1200|0.78
Blue-winged Crown|MONSTER|Winged Beast|1600|1200|0.78
Amphibious Bugroth|MONSTER|Aqua|1850|1300|0.78
Two-headed King Rex|MONSTER|Dinosaur|1600|1200|0.59
Crawling Dragon #2|MONSTER|Dinosaur|1600|1200|0.59
Yaranzo|MONSTER|Zombie|1300|1500|0.59
Kanan the Swordmistress|MONSTER|Warrior|1400|1400|0.59
The Immortal of Thunder|MONSTER|Thunder|1500|1300|0.59
Crazy Fish|MONSTER|Fish|1600|1200|0.59
Musician King|MONSTER|Spellcaster|1750|1500|0.39
Orion the Battle King|MONSTER|Fairy|1800|1500|0.20
Time Wizard|MONSTER|Spellcaster|500|400|0.05
Saggi the Dark Clown|MONSTER|Spellcaster|600|1500|0.05
Illusionist Faceless Mage|MONSTER|Spellcaster|1200|2200|0.05
Rogue Doll|MONSTER|Spellcaster|1600|1000|0.05
Curtain of the Dark Ones|MONSTER|Spellcaster|600|500|0.05
Goddess with the Third Eye|MONSTER|Fairy|1200|1000|0.05
White Magical Hat|MONSTER|Spellcaster|1000|700|0.05
Kamion Wizard|MONSTER|Spellcaster|1300|1100|0.05
Nemuriko|MONSTER|Spellcaster|800|700|0.05
Weather Control|MONSTER|Fairy|600|400|0.05
Mystical Capture Chain|MONSTER|Fairy|700|700|0.05
Flame Manipulator|MONSTER|Spellcaster|900|1000|0.05
Necrolancer the Timelord|MONSTER|Spellcaster|800|900|0.05
Djinn the Watcher of the Wind|MONSTER|Spellcaster|700|900|0.05
The Bewitching Phantom Thief|MONSTER|Spellcaster|700|700|0.05
Hurricail|MONSTER|Spellcaster|900|200|0.05
Phantom Dewan|MONSTER|Spellcaster|700|600|0.05
Lucky Trinket|MONSTER|Spellcaster|600|800|0.05
Genin|MONSTER|Spellcaster|600|900|0.05
Akakieisu|MONSTER|Spellcaster|1000|800|0.05
Key Mace|MONSTER|Fairy|400|300|0.05
Happy Lover|MONSTER|Fairy|800|500|0.05
Petit Angel|MONSTER|Fairy|600|900|0.05
Dryad|MONSTER|Spellcaster|1200|1400|0.05
Masked Sorcerer|MONSTER|Spellcaster|900|1400|0.05
Hourglass of Life|MONSTER|Fairy|700|600|0.05
Angelwitch|MONSTER|Spellcaster|800|1000|0.05
Ancient Sorcerer|MONSTER|Spellcaster|1000|1300|0.05
Lunar Queen Elzaim|MONSTER|Fairy|750|1100|0.05
Wing Egg Elf|MONSTER|Fairy|500|1300|0.05
Sectarian of Secrets|MONSTER|Spellcaster|700|500|0.05
Ray & Temperature|MONSTER|Fairy|1000|1000|0.05
Tao the Chanter|MONSTER|Spellcaster|1200|900|0.05
Fairy's Gift|MONSTER|Spellcaster|1400|1000|0.05
Mystic Lamp|MONSTER|Spellcaster|400|300|0.05
Dancing Elf|MONSTER|Fairy|300|200|0.05
Magician of Faith|MONSTER|Spellcaster|300|400|0.05
Goddess of Whim|MONSTER|Fairy|950|700|0.05
Ancient Elf|MONSTER|Spellcaster|1450|1200|0.05
Boo Koo|MONSTER|Spellcaster|650|500|0.05
Hoshiningen|MONSTER|Fairy|500|700|0.05
Eldeen|MONSTER|Spellcaster|950|1000|0.05
Skelengel|MONSTER|Fairy|900|400|0.05
Witch of the Black Forest|MONSTER|Spellcaster|1100|1200|0.05
Leo Wizard|MONSTER|Spellcaster|1350|1200|0.05
Binding Chain|MONSTER|Fairy|1000|1100|0.05
Muse-A|MONSTER|Fairy|850|900|0.05
Tenderness|MONSTER|Fairy|700|1400|0.05
Shining Friendship|MONSTER|Fairy|1300|1100|0.05
Lady of Faith|MONSTER|Spellcaster|1100|800|0.05
Hourglass of Courage|MONSTER|Fairy|1100|1200|0.05
Witch's Apprentice|MONSTER|Spellcaster|550|500|0.05
`),
  },
  {
    id: 'pegasus',
    name: 'Pegasus',
    title: 'O criador ilusionista',
    difficulty: 'EXPERT',
    deck: rows(`
Raigeki|MAGIC||0|0|7.81
Dragon Capture Jar|MAGIC||0|0|5.86
Bright Castle|EQUIP||0|0|5.86
Harpie's Feather Duster|MAGIC||0|0|5.86
Invisible Wire|TRAP||0|0|5.86
Fake Trap|TRAP||0|0|5.86
Crow Goblin|MONSTER|Winged Beast|1850|1600|3.12
Illusionist Faceless Mage|MONSTER|Spellcaster|1200|2200|2.34
Yamadron|MONSTER|Dragon|1600|1800|2.34
Toon Alligator|MONSTER|Reptile|800|1600|2.34
Rude Kaiser|MONSTER|Beast-Warrior|1800|1600|2.34
Parrot Dragon|MONSTER|Dragon|2000|1300|2.34
Dark Rabbit|MONSTER|Beast|1100|1500|2.34
Bickuribox|MONSTER|Fiend|2300|2000|2.34
Togex|MONSTER|Beast|1600|1800|2.34
Meteor Dragon|MONSTER|Dragon|1800|2000|2.34
Flame Swordsman|MONSTER|Warrior|1800|1600|1.56
Monster Tamer|MONSTER|Warrior|1800|1600|1.56
Dice Armadillo|MONSTER|Machine|1650|1800|1.56
Vermillion Sparrow|MONSTER|Pyro|1900|1500|1.17
Pragtical|MONSTER|Dinosaur|1900|1500|1.17
Man-eating Black Shark|MONSTER|Fish|2100|1300|1.17
Hitotsu-me Giant|MONSTER|Beast-Warrior|1200|1000|0.39
Baby Dragon|MONSTER|Dragon|1200|700|0.39
Winged Dragon #1|MONSTER|Dragon|1400|1200|0.39
Blackland Fire Dragon|MONSTER|Dragon|1500|800|0.39
Tyhone|MONSTER|Winged Beast|1200|1400|0.39
Battle Steer|MONSTER|Beast-Warrior|1800|1300|0.39
The Wicked Worm Beast|MONSTER|Beast|1400|700|0.39
Battle Ox|MONSTER|Beast-Warrior|1700|1000|0.39
Beaver Warrior|MONSTER|Beast-Warrior|1200|1500|0.39
Mountain Warrior|MONSTER|Beast-Warrior|600|1000|0.39
Koumori Dragon|MONSTER|Dragon|1500|1200|0.39
Dragon Piper|MONSTER|Pyro|200|1800|0.39
Rogue Doll|MONSTER|Spellcaster|1600|1000|0.39
Oscillo Hero #2|MONSTER|Thunder|1000|500|0.39
Griffore|MONSTER|Beast|1200|1500|0.39
Torike|MONSTER|Beast|1200|600|0.39
Wolf|MONSTER|Beast|1200|800|0.39
Harpie Lady|MONSTER|Winged Beast|1300|1400|0.39
Tiger Axe|MONSTER|Beast-Warrior|1300|1100|0.39
Silver Fang|MONSTER|Beast|1200|800|0.39
Garoozis|MONSTER|Beast-Warrior|1800|1500|0.39
Mystic Horseman|MONSTER|Beast|1300|1550|0.39
Crawling Dragon|MONSTER|Dragon|1600|1400|0.39
Dark Gray|MONSTER|Beast|800|900|0.39
Spirit of the Books|MONSTER|Winged Beast|1400|1200|0.39
Sleeping Lion|MONSTER|Beast|700|1700|0.39
Yamatano Dragon Scroll|MONSTER|Dragon|900|300|0.39
Faith Bird|MONSTER|Winged Beast|1500|1100|0.39
Larvas|MONSTER|Beast|800|1000|0.39
Dig Beak|MONSTER|Beast|500|800|0.39
Lisark|MONSTER|Beast|1300|1300|0.39
Darkfire Dragon|MONSTER|Dragon|1500|1250|0.39
Fiend Refrection #2|MONSTER|Winged Beast|1100|1400|0.39
Gate Deeg|MONSTER|Beast|700|800|0.39
Synchar|MONSTER|Beast|800|900|0.39
Fusionist|MONSTER|Beast|900|700|0.39
Petit Dragon|MONSTER|Dragon|600|700|0.39
Frenzied Panda|MONSTER|Beast|1200|1000|0.39
Air Marmot of Nefariousness|MONSTER|Beast|400|600|0.39
Droll Bird|MONSTER|Winged Beast|600|500|0.39
Meotoko|MONSTER|Beast|700|600|0.39
Solitude|MONSTER|Beast-Warrior|1050|1000|0.39
One Who Hunts Souls|MONSTER|Beast-Warrior|1100|1000|0.39
Master & Expert|MONSTER|Beast|1200|1000|0.39
Nekogal #1|MONSTER|Beast|1100|900|0.39
Prevent Rat|MONSTER|Beast|500|2000|0.39
Mavelus|MONSTER|Winged Beast|1300|900|0.39
Mystical Sheep #2|MONSTER|Beast|800|1000|0.39
Ogre of the Black Shadow|MONSTER|Beast-Warrior|1200|1400|0.39
One-eyed Shield Dragon|MONSTER|Dragon|700|1300|0.39
Wicked Dragon with the Ersatz Head|MONSTER|Dragon|900|900|0.39
Kurama|MONSTER|Winged Beast|800|800|0.39
Leogun|MONSTER|Beast|1750|1550|0.39
Tatsunootoshigo|MONSTER|Beast|1350|1600|0.39
Wing Eagle|MONSTER|Winged Beast|1800|1500|0.39
Skull Red Bird|MONSTER|Winged Beast|1550|1200|0.39
Queen Bird|MONSTER|Winged Beast|1200|2000|0.39
Burglar|MONSTER|Beast|850|800|0.39
Flower Wolf|MONSTER|Beast|1800|1400|0.39
Peacock|MONSTER|Winged Beast|1700|1500|0.39
Wilmee|MONSTER|Beast|1000|1200|0.39
Milus Radiant|MONSTER|Beast|300|250|0.39
Niwatori|MONSTER|Winged Beast|900|800|0.39
Hane-Hane|MONSTER|Beast|450|500|0.39
Winged Dragon #2|MONSTER|Winged Beast|1200|1000|0.39
Lesser Dragon|MONSTER|Dragon|1200|1000|0.39
Takuhee|MONSTER|Winged Beast|1450|1000|0.39
Mon Larvas|MONSTER|Beast|1300|1400|0.39
Fiend Refrection #1|MONSTER|Winged Beast|1300|1400|0.39
Pale Beast|MONSTER|Beast|1500|1200|0.39
Little Chimera|MONSTER|Beast|600|550|0.39
Fairy Dragon|MONSTER|Dragon|1100|1200|0.39
Obese Marmot of Nefariousness|MONSTER|Beast|750|800|0.39
Great Bill|MONSTER|Beast|1250|1300|0.39
Armored Rat|MONSTER|Beast|950|1100|0.39
Blue-winged Crown|MONSTER|Winged Beast|1600|1200|0.39
Mystical Sheep #1|MONSTER|Beast|1150|900|0.39
Meteor B. Dragon|MONSTER|Dragon|3500|2000|0.39
`),
  },
  {
    id: 'isis',
    name: 'Isis',
    title: 'A guardiã do Colar do Milênio',
    difficulty: 'EXPERT',
    deck: rows(`
Swords of Revealing Light|MAGIC||0|0|7.81
Catapult Turtle|MONSTER|Aqua|1000|2000|3.91
Roaring Ocean Snake|MONSTER|Aqua|2100|1800|3.91
Umi|FIELD||0|0|3.91
Soul of the Pure|MAGIC||0|0|3.91
Spellbinding Circle|MAGIC||0|0|3.91
Aqua Dragon|MONSTER|Sea Serpent|2250|1900|3.91
Sea King Dragon|MONSTER|Sea Serpent|2000|1700|3.91
30,000-Year White Turtle|MONSTER|Aqua|1250|2100|3.91
Kanikabuto|MONSTER|Aqua|650|900|3.91
Eternal Draught|MAGIC||0|0|3.91
Harpie's Feather Duster|MAGIC||0|0|3.91
Turtle Oath|RITUAL||0|0|3.91
Yado Karu|MONSTER|Aqua|900|1700|0.59
Crazy Fish|MONSTER|Fish|1600|1200|0.59
Fire Kraken|MONSTER|Aqua|1600|1500|0.59
Misairuzame|MONSTER|Fish|1400|1600|0.59
Tongyo|MONSTER|Fish|1350|800|0.59
Wow Warrior|MONSTER|Fish|1250|900|0.59
Frog The Jam|MONSTER|Aqua|700|500|0.59
Behegon|MONSTER|Aqua|1350|1000|0.59
Man-eating Black Shark|MONSTER|Fish|2100|1300|0.59
Weather Report|MONSTER|Aqua|950|1500|0.59
Giant Turtle Who Feeds on Flames|MONSTER|Aqua|1400|1800|0.59
Violent Rain|MONSTER|Aqua|1550|800|0.59
Penguin Soldier|MONSTER|Aqua|750|500|0.59
Liquid Beast|MONSTER|Aqua|950|800|0.59
Twin Long Rods #2|MONSTER|Aqua|850|700|0.59
Twin-headed Thunder Dragon|MONSTER|Thunder|2800|2100|0.59
Armored Starfish|MONSTER|Aqua|850|1400|0.59
Marine Beast|MONSTER|Fish|1700|1600|0.59
High Tide Gyojin|MONSTER|Aqua|1650|1300|0.59
Fairy of the Fountain|MONSTER|Aqua|1600|1100|0.59
Amazon of the Seas|MONSTER|Fish|1300|1400|0.59
Night Lizard|MONSTER|Aqua|1150|1300|0.59
Amphibious Bugroth|MONSTER|Aqua|1850|1300|0.59
Gruesome Goo|MONSTER|Aqua|1300|700|0.59
Hyosube|MONSTER|Aqua|1500|900|0.59
Baby Dragon|MONSTER|Dragon|1200|700|0.49
Winged Dragon #1|MONSTER|Dragon|1400|1200|0.49
Blackland Fire Dragon|MONSTER|Dragon|1500|800|0.49
Koumori Dragon|MONSTER|Dragon|1500|1200|0.49
Great White|MONSTER|Fish|1600|800|0.49
Fiend Kraken|MONSTER|Aqua|1200|1400|0.49
Jellyfish|MONSTER|Aqua|1200|1500|0.49
Kairyu-shin|MONSTER|Sea Serpent|1800|1500|0.49
Crawling Dragon|MONSTER|Dragon|1600|1400|0.49
Yamatano Dragon Scroll|MONSTER|Dragon|900|300|0.49
Octoberser|MONSTER|Aqua|1600|1400|0.49
Toad Master|MONSTER|Aqua|1000|1000|0.49
Akihiron|MONSTER|Aqua|1700|1400|0.49
The Melting Red Shadow|MONSTER|Aqua|500|700|0.49
Darkfire Dragon|MONSTER|Dragon|1500|1250|0.49
Monsturtle|MONSTER|Aqua|800|1000|0.49
Turtle Tiger|MONSTER|Aqua|1000|1500|0.49
Arma Knight|MONSTER|Aqua|1000|1200|0.49
Penguin Knight|MONSTER|Aqua|900|800|0.49
Petit Dragon|MONSTER|Dragon|600|700|0.49
Dorover|MONSTER|Aqua|900|800|0.49
Twin Long Rods #1|MONSTER|Aqua|900|700|0.49
B. Skull Dragon|MONSTER|Dragon|3200|2500|0.49
Hitodenchak|MONSTER|Aqua|600|700|0.49
Rare Fish|MONSTER|Fish|1500|1200|0.49
Water Element|MONSTER|Aqua|900|700|0.49
Root Water|MONSTER|Fish|900|800|0.49
Water Omotics|MONSTER|Aqua|1400|1200|0.49
Enchanting Mermaid|MONSTER|Fish|1200|900|0.49
Beastking of the Swamps|MONSTER|Aqua|1000|1100|0.49
The Furious Sea King|MONSTER|Aqua|800|700|0.49
Wetha|MONSTER|Aqua|1000|900|0.49
Change Slime|MONSTER|Aqua|400|300|0.49
Psychic Kappa|MONSTER|Aqua|400|1000|0.49
One-eyed Shield Dragon|MONSTER|Dragon|700|1300|0.49
Wicked Dragon with the Ersatz Head|MONSTER|Dragon|900|900|0.49
Takriminos|MONSTER|Sea Serpent|1500|1200|0.49
Yamadron|MONSTER|Dragon|1600|1800|0.49
Flying Penguin|MONSTER|Aqua|1200|1000|0.49
Parrot Dragon|MONSTER|Dragon|2000|1300|0.49
Zone Eater|MONSTER|Aqua|250|200|0.49
Ooguchi|MONSTER|Aqua|300|250|0.49
Water Magician|MONSTER|Aqua|1400|1000|0.49
Ice Water|MONSTER|Aqua|1150|900|0.49
Waterdragon Fairy|MONSTER|Aqua|1100|700|0.49
Water Girl|MONSTER|Aqua|1250|1000|0.49
White Dolphin|MONSTER|Fish|500|400|0.49
Bottom Dweller|MONSTER|Fish|1650|1700|0.49
7 Colored Fish|MONSTER|Fish|1800|800|0.49
Turu-Purun|MONSTER|Aqua|450|500|0.49
Guardian of the Sea|MONSTER|Aqua|1300|1000|0.49
Aqua Snake|MONSTER|Aqua|1050|900|0.49
Giant Red Seasnake|MONSTER|Aqua|1800|800|0.49
Spike Seadra|MONSTER|Sea Serpent|1600|1300|0.49
Kappa Avenger|MONSTER|Aqua|1200|900|0.49
Zarigun|MONSTER|Aqua|600|700|0.49
Sea Kamen|MONSTER|Aqua|1100|1300|0.49
Ameba|MONSTER|Aqua|300|350|0.49
Rainbow Marine Mermaid|MONSTER|Fish|1550|1700|0.49
Turtle Raccoon|MONSTER|Aqua|700|900|0.49
Lesser Dragon|MONSTER|Dragon|1200|1000|0.49
Fairy Dragon|MONSTER|Dragon|1100|1200|0.49
Star Boy|MONSTER|Aqua|550|500|0.39
`),
  },
  {
    id: 'kaiba',
    name: 'Kaiba',
    title: 'O presidente da Kaiba Corp',
    difficulty: 'EXPERT',
    deck: rows(`
Parrot Dragon|MONSTER|Dragon|2000|1300|3.13
Crush Card|MAGIC||0|0|3.13
Blue-eyes White Dragon|MONSTER|Dragon|3000|2500|2.20
Ultimate Dragon|RITUAL||0|0|2.20
Zanki|MONSTER|Warrior|1500|1700|1.56
Crawling Dragon|MONSTER|Dragon|1600|1400|1.56
Aqua Madoor|MONSTER|Spellcaster|1200|2000|1.56
Stop Defense|MAGIC||0|0|1.56
Dark Hole|MAGIC||0|0|1.56
Swords of Revealing Light|MAGIC||0|0|1.56
Yamadron|MONSTER|Dragon|1600|1800|1.56
Ocubeam|MONSTER|Fairy|1550|1650|1.56
Cyber Soldier|MONSTER|Machine|1500|1700|1.56
Beautiful Beast Trainer|MONSTER|Warrior|1750|1500|1.56
Queen Bird|MONSTER|Winged Beast|1200|2000|1.56
Flower Wolf|MONSTER|Beast|1800|1400|1.56
Peacock|MONSTER|Winged Beast|1700|1500|1.56
Rainbow Marine Mermaid|MONSTER|Fish|1550|1700|1.56
Musician King|MONSTER|Spellcaster|1750|1500|1.56
Cyber Saurus|MONSTER|Machine|1800|1400|1.56
Guardian of the Throne Room|MONSTER|Machine|1650|1600|1.56
Steel Ogre Grotto #1|MONSTER|Machine|1400|1800|1.56
Giant Turtle Who Feeds on Flames|MONSTER|Aqua|1400|1800|1.56
Amphibious Bugroth|MONSTER|Aqua|1850|1300|1.56
Whiptail Crow|MONSTER|Fiend|1650|1600|1.56
Shadow Spell|MAGIC||0|0|1.56
Swamp Battleguard|MONSTER|Warrior|1800|1500|1.17
Battle Steer|MONSTER|Beast-Warrior|1800|1300|1.17
Garoozis|MONSTER|Beast-Warrior|1800|1500|1.17
Kairyu-shin|MONSTER|Sea Serpent|1800|1500|1.17
Giant Soldier of Stone|MONSTER|Rock|1300|2000|1.17
Reaper of the Cards|MONSTER|Fiend|1380|1930|1.17
Dark Chimera|MONSTER|Fiend|1610|1460|1.17
Metal Guardian|MONSTER|Fiend|1150|2150|1.17
Spirit of the Winds|MONSTER|Spellcaster|1700|1400|1.17
Ancient Tool|MONSTER|Machine|1700|1400|1.17
Orion the Battle King|MONSTER|Fairy|1800|1500|1.17
Akihiron|MONSTER|Aqua|1700|1400|1.17
Mabarrel|MONSTER|Fiend|1700|1400|1.17
Gatekeeper|MONSTER|Machine|1500|1800|1.17
Megasonic Eye|MONSTER|Machine|1500|1800|1.17
Dungeon Worm|MONSTER|Insect|1800|1500|1.17
Giltia the D. Knight|MONSTER|Warrior|1850|1500|1.17
Emperor of the Land and Sea|MONSTER|Reptile|1800|1500|1.17
Leogun|MONSTER|Beast|1750|1550|1.17
Thunder Dragon|MONSTER|Thunder|1600|1500|1.17
Bottom Dweller|MONSTER|Fish|1650|1700|1.17
Mech Bass|MONSTER|Machine|1800|1500|1.17
30,000-Year White Turtle|MONSTER|Aqua|1250|2100|1.17
Kaminari Attack|MONSTER|Thunder|1900|1400|1.17
Wing Eagle|MONSTER|Winged Beast|1800|1500|1.17
Fire Kraken|MONSTER|Aqua|1600|1500|1.17
Spirit of the Mountain|MONSTER|Spellcaster|1300|1800|1.17
Marine Beast|MONSTER|Fish|1700|1600|1.17
Ill Witch|MONSTER|Spellcaster|1600|1500|1.17
Stone Ogre Grotto|MONSTER|Rock|1600|1500|1.17
Winged Egg of New Life|MONSTER|Fairy|1400|1700|1.17
Trent|MONSTER|Plant|1500|1800|1.17
Queen of Autumn Leaves|MONSTER|Plant|1800|1500|1.17
Invader of the Throne|MONSTER|Warrior|1350|1700|1.17
Lava Battleguard|MONSTER|Warrior|1550|1800|1.12
Flame Swordsman|MONSTER|Warrior|1800|1600|0.88
Illusionist Faceless Mage|MONSTER|Spellcaster|1200|2200|0.88
Catapult Turtle|MONSTER|Aqua|1000|2000|0.78
Doma The Angel of Silence|MONSTER|Fairy|1600|1400|0.78
Octoberser|MONSTER|Aqua|1600|1400|0.78
Millennium Shield|MONSTER|Warrior|0|3000|0.78
Labyrinth Wall|MONSTER|Rock|0|3000|0.78
Monster Tamer|MONSTER|Warrior|1800|1600|0.78
Rude Kaiser|MONSTER|Beast-Warrior|1800|1600|0.78
Vermillion Sparrow|MONSTER|Pyro|1900|1500|0.78
Pragtical|MONSTER|Dinosaur|1900|1500|0.78
Togex|MONSTER|Beast|1600|1800|0.78
Misairuzame|MONSTER|Fish|1400|1600|0.78
Man-eating Black Shark|MONSTER|Fish|2100|1300|0.78
Hunter Spider|MONSTER|Insect|1600|1400|0.78
Dice Armadillo|MONSTER|Machine|1650|1800|0.39
Crow Goblin|MONSTER|Winged Beast|1850|1600|0.39
Mystic Horseman|MONSTER|Beast|1300|1550|0.20
Darkfire Dragon|MONSTER|Dragon|1500|1250|0.10
Ryu-kishin Powered|MONSTER|Fiend|1600|1200|0.10
La Jinn the Mystical Genie|MONSTER|Fiend|1800|1000|0.10
Hitotsu-me Giant|MONSTER|Beast-Warrior|1200|1000|0.05
Baby Dragon|MONSTER|Dragon|1200|700|0.05
Ryu-kishin|MONSTER|Fiend|1000|500|0.05
Winged Dragon #1|MONSTER|Dragon|1400|1200|0.05
Blackland Fire Dragon|MONSTER|Dragon|1500|800|0.05
The Wicked Worm Beast|MONSTER|Beast|1400|700|0.05
Battle Ox|MONSTER|Beast-Warrior|1700|1000|0.05
Koumori Dragon|MONSTER|Dragon|1500|1200|0.05
Saggi the Dark Clown|MONSTER|Spellcaster|600|1500|0.05
Thousand Dragon|MONSTER|Dragon|2400|2000|0.05
Grappler|MONSTER|Reptile|1300|1200|0.05
Yamatano Dragon Scroll|MONSTER|Dragon|900|300|0.05
Petit Dragon|MONSTER|Dragon|600|700|0.05
One-eyed Shield Dragon|MONSTER|Dragon|700|1300|0.05
Wicked Dragon with the Ersatz Head|MONSTER|Dragon|900|900|0.05
Lesser Dragon|MONSTER|Dragon|1200|1000|0.05
Fairy Dragon|MONSTER|Dragon|1100|1200|0.05
`),
  },
  {
    id: 'magesoldier',
    name: 'Mage Soldier',
    title: 'O soldado mago do palácio',
    difficulty: 'NORMAL',
    deck: rows(`
Dark Titan of Terror|MONSTER|Fiend|1300|1100|2.34
Invader from Another Dimension|MONSTER|Fiend|950|1400|2.15
Horn Imp|MONSTER|Fiend|1300|1000|2.05
Lord of Zemia|MONSTER|Fiend|1300|1000|1.95
Terra the Terrible|MONSTER|Fiend|1200|1300|1.95
Mystic Clown|MONSTER|Fiend|1500|1000|1.95
Key Mace #2|MONSTER|Fiend|1050|1200|1.56
Great White|MONSTER|Fish|1600|800|1.17
Tiger Axe|MONSTER|Beast-Warrior|1300|1100|1.17
That Which Feeds on Life|MONSTER|Fiend|1200|1000|1.17
Kamion Wizard|MONSTER|Spellcaster|1300|1100|1.17
Trial of Nightmares|MONSTER|Fiend|1300|900|1.17
Sleeping Lion|MONSTER|Beast|700|1700|1.17
Lord of the Lamp|MONSTER|Fiend|1400|1200|1.17
Big Eye|MONSTER|Fiend|1200|1000|1.17
Beautiful Headhuntress|MONSTER|Warrior|1600|800|1.17
Dark Assailant|MONSTER|Zombie|1200|1200|1.17
Soul of the Pure|MAGIC||0|0|1.17
Fairy's Gift|MONSTER|Spellcaster|1400|1000|1.17
Toon Alligator|MONSTER|Reptile|800|1600|1.17
Water Magician|MONSTER|Aqua|1400|1000|1.17
Sea Kamen|MONSTER|Aqua|1100|1300|1.17
D. Human|MONSTER|Warrior|1300|1100|1.17
Shining Friendship|MONSTER|Fairy|1300|1100|1.17
Hyosube|MONSTER|Aqua|1500|900|1.17
Blackland Fire Dragon|MONSTER|Dragon|1500|800|0.98
Krokodilus|MONSTER|Reptile|1100|1200|0.98
Grappler|MONSTER|Reptile|1300|1200|0.98
Uraby|MONSTER|Dinosaur|1500|800|0.98
Rhaimundos of the Red Sword|MONSTER|Warrior|1200|1300|0.98
Mysterious Puppeteer|MONSTER|Warrior|1000|1500|0.98
Fiend Refrection #2|MONSTER|Winged Beast|1100|1400|0.98
Turtle Tiger|MONSTER|Aqua|1000|1500|0.98
Masked Sorcerer|MONSTER|Spellcaster|900|1400|0.98
Prevent Rat|MONSTER|Beast|500|2000|0.98
Ancient Sorcerer|MONSTER|Spellcaster|1000|1300|0.98
Ground Attacker Bugroth|MONSTER|Machine|1500|1000|0.98
Protector of the Throne|MONSTER|Warrior|800|1500|0.98
Fireyarou|MONSTER|Pyro|1300|1000|0.98
Jirai Gumo|MONSTER|Insect|2200|100|0.98
Yaiba Robo|MONSTER|Machine|1000|1300|0.98
Golgoil|MONSTER|Machine|900|1600|0.98
Guardian of the Sea|MONSTER|Aqua|1300|1000|0.98
Destroyer Golem|MONSTER|Rock|1500|1000|0.98
Barrel Rock|MONSTER|Rock|1000|1300|0.98
Minomushi Warrior|MONSTER|Rock|1300|1200|0.98
Tripwire Beast|MONSTER|Thunder|1200|1300|0.98
Brave Scizzar|MONSTER|Machine|1300|1000|0.98
The Statue of Easter Island|MONSTER|Rock|1100|1400|0.98
Behegon|MONSTER|Aqua|1350|1000|0.98
Witch of the Black Forest|MONSTER|Spellcaster|1100|1200|0.98
Takuhee|MONSTER|Winged Beast|1450|1000|0.98
Weather Report|MONSTER|Aqua|950|1500|0.98
Violent Rain|MONSTER|Aqua|1550|800|0.98
Fairy Dragon|MONSTER|Dragon|1100|1200|0.98
Hourglass of Courage|MONSTER|Fairy|1100|1200|0.98
The Thing That Hides in the Mud|MONSTER|Rock|1200|1300|0.98
Ancient Lizard Warrior|MONSTER|Reptile|1400|1100|0.98
Night Lizard|MONSTER|Aqua|1150|1300|0.98
Disk Magician|MONSTER|Machine|1350|1000|0.98
Hibikime|MONSTER|Warrior|1450|1000|0.98
Water Girl|MONSTER|Aqua|1250|1000|0.78
Kuwagata a|MONSTER|Insect|1250|1000|0.78
Kamakiriman|MONSTER|Insect|1150|1400|0.78
Leo Wizard|MONSTER|Spellcaster|1350|1200|0.78
Great Bill|MONSTER|Beast|1250|1300|0.78
Armored Starfish|MONSTER|Aqua|850|1400|0.78
Hitotsu-me Giant|MONSTER|Beast-Warrior|1200|1000|0.59
Winged Dragon #1|MONSTER|Dragon|1400|1200|0.59
Tyhone|MONSTER|Winged Beast|1200|1400|0.59
Celtic Guardian|MONSTER|Warrior|1400|1200|0.59
Rogue Doll|MONSTER|Spellcaster|1600|1000|0.59
Killer Needle|MONSTER|Insect|1200|1000|0.59
Gokibore|MONSTER|Insect|1200|1400|0.59
Fiend Kraken|MONSTER|Aqua|1200|1400|0.59
Goddess with the Third Eye|MONSTER|Fairy|1200|1000|0.59
Spirit of the Books|MONSTER|Winged Beast|1400|1200|0.59
Faith Bird|MONSTER|Winged Beast|1500|1100|0.59
Temple of Skulls|MONSTER|Zombie|900|1300|0.59
Lisark|MONSTER|Beast|1300|1300|0.59
Arma Knight|MONSTER|Aqua|1000|1200|0.59
Frenzied Panda|MONSTER|Beast|1200|1000|0.59
Dryad|MONSTER|Spellcaster|1200|1400|0.59
Fiend Sword|MONSTER|Warrior|1400|800|0.59
Guardian of the Labyrinth|MONSTER|Warrior|1000|1200|0.59
Master & Expert|MONSTER|Beast|1200|1000|0.59
Water Omotics|MONSTER|Aqua|1400|1200|0.59
Dimensional Warrior|MONSTER|Warrior|1200|1000|0.59
Mavelus|MONSTER|Winged Beast|1300|900|0.59
Ogre of the Black Shadow|MONSTER|Beast-Warrior|1200|1400|0.59
Masaki the Legendary Swordsman|MONSTER|Warrior|1100|1100|0.59
Cyber Soldier of Darkworld|MONSTER|Machine|1400|1200|0.59
Yami|FIELD||0|0|0.59
Ookazi|MAGIC||0|0|0.59
Flying Penguin|MONSTER|Aqua|1200|1000|0.59
Dark Rabbit|MONSTER|Beast|1100|1500|0.59
Giga-tech Wolf|MONSTER|Machine|1200|1400|0.59
7 Colored Fish|MONSTER|Fish|1800|800|0.59
Giant Red Seasnake|MONSTER|Aqua|1800|800|0.59
Stone Ghost|MONSTER|Rock|1200|1000|0.59
Wilmee|MONSTER|Beast|1000|1200|0.59
Yado Karu|MONSTER|Aqua|900|1700|0.59
Winged Dragon #2|MONSTER|Winged Beast|1200|1000|0.59
Lesser Dragon|MONSTER|Dragon|1200|1000|0.59
Snakeyashi|MONSTER|Plant|1000|1200|0.59
Feral Imp|MONSTER|Fiend|1300|1400|0.29
Job-change Mirror|MONSTER|Fiend|800|1300|0.20
Witty Phantom|MONSTER|Fiend|1400|1300|0.20
Crass Clown|MONSTER|Fiend|1350|1400|0.10
Tainted Wisdom|MONSTER|Fiend|1250|800|0.10
Ryu-kishin|MONSTER|Fiend|1000|500|0.05
Sangan|MONSTER|Fiend|1000|600|0.05
Kuriboh|MONSTER|Fiend|300|200|0.05
Castle of Dark Illusions|MONSTER|Fiend|920|1930|0.05
Reaper of the Cards|MONSTER|Fiend|1380|1930|0.05
Barox|MONSTER|Fiend|1380|1530|0.05
Dark Chimera|MONSTER|Fiend|1610|1460|0.05
Metal Guardian|MONSTER|Fiend|1150|2150|0.05
Mask of Darkness|MONSTER|Fiend|900|400|0.05
Mystery Hand|MONSTER|Fiend|500|500|0.05
The Shadow Who Controls the Dark|MONSTER|Fiend|800|700|0.05
Dark King of the Abyss|MONSTER|Fiend|1200|800|0.05
Dark Prisoner|MONSTER|Fiend|600|1000|0.05
Ancient Brain|MONSTER|Fiend|1000|700|0.05
Claw Reacher|MONSTER|Fiend|1000|800|0.05
Dark Shade|MONSTER|Fiend|1000|1000|0.05
Mabarrel|MONSTER|Fiend|1700|1400|0.05
Midnight Fiend|MONSTER|Fiend|800|600|0.05
Madjinn Gunn|MONSTER|Fiend|600|800|0.05
The Drdek|MONSTER|Fiend|700|800|0.05
Candle of Fate|MONSTER|Fiend|600|600|0.05
Meda Bat|MONSTER|Fiend|800|400|0.05
Embryonic Beast|MONSTER|Fiend|500|750|0.05
Wicked Mirror|MONSTER|Fiend|700|600|0.05
Versago the Destroyer|MONSTER|Fiend|1100|900|0.05
Megirus Light|MONSTER|Fiend|900|600|0.05
Gorgon Egg|MONSTER|Fiend|300|1300|0.05
King Fog|MONSTER|Fiend|1000|900|0.05
Dark Artist|MONSTER|Fiend|600|1400|0.05
Bio Plant|MONSTER|Fiend|600|1300|0.05
Ryu-kishin Powered|MONSTER|Fiend|1600|1200|0.05
La Jinn the Mystical Genie|MONSTER|Fiend|1800|1000|0.05
Monster Eye|MONSTER|Fiend|250|350|0.05
Needle Ball|MONSTER|Fiend|750|700|0.05
Morinphen|MONSTER|Fiend|1550|1300|0.05
Fungi of the Musk|MONSTER|Fiend|400|300|0.05
The Bistro Butcher|MONSTER|Fiend|1800|1000|0.05
Wretched Ghost of the Attic|MONSTER|Fiend|550|400|0.05
Hiro's Shadow Scout|MONSTER|Fiend|650|500|0.05
Whiptail Crow|MONSTER|Fiend|1650|1600|0.05
`),
  },
  {
    id: 'oceanmage',
    name: 'Ocean Mage',
    title: 'A maga do santuário do oceano',
    difficulty: 'HARD',
    deck: rows(`
Umi|FIELD||0|0|7.81
Eternal Draught|MAGIC||0|0|5.86
Kairyu-shin|MONSTER|Sea Serpent|1800|1500|2.34
Octoberser|MONSTER|Aqua|1600|1400|2.34
Akihiron|MONSTER|Aqua|1700|1400|2.34
Roaring Ocean Snake|MONSTER|Aqua|2100|1800|2.34
Swords of Revealing Light|MAGIC||0|0|2.34
Emperor of the Land and Sea|MONSTER|Reptile|1800|1500|2.34
Thunder Dragon|MONSTER|Thunder|1600|1500|2.34
White Dolphin|MONSTER|Fish|500|400|2.34
Deepsea Shark|MONSTER|Fish|1900|1600|2.34
Bottom Dweller|MONSTER|Fish|1650|1700|2.34
Mech Bass|MONSTER|Machine|1800|1500|2.34
Sea King Dragon|MONSTER|Sea Serpent|2000|1700|2.34
30,000-Year White Turtle|MONSTER|Aqua|1250|2100|2.34
Kaminari Attack|MONSTER|Thunder|1900|1400|2.34
Rainbow Marine Mermaid|MONSTER|Fish|1550|1700|2.34
Boulder Tortoise|MONSTER|Aqua|1450|2200|2.34
Fire Kraken|MONSTER|Aqua|1600|1500|2.34
Turtle Bird|MONSTER|Aqua|1900|1700|2.34
Misairuzame|MONSTER|Fish|1400|1600|2.34
Man-eating Black Shark|MONSTER|Fish|2100|1300|2.34
Giant Turtle Who Feeds on Flames|MONSTER|Aqua|1400|1800|2.34
Electric Lizard|MONSTER|Thunder|850|800|2.34
Marine Beast|MONSTER|Fish|1700|1600|2.34
Amphibious Bugroth|MONSTER|Aqua|1850|1300|2.34
Fortress Whale's Oath|RITUAL||0|0|2.34
Catapult Turtle|MONSTER|Aqua|1000|2000|1.95
Armored Lizard|MONSTER|Reptile|1500|1200|0.78
Rare Fish|MONSTER|Fish|1500|1200|0.78
Water Omotics|MONSTER|Aqua|1400|1200|0.78
Takriminos|MONSTER|Sea Serpent|1500|1200|0.78
7 Colored Fish|MONSTER|Fish|1800|800|0.78
Giant Red Seasnake|MONSTER|Aqua|1800|800|0.78
Spike Seadra|MONSTER|Sea Serpent|1600|1300|0.78
Bolt Escargot|MONSTER|Thunder|1400|1500|0.78
The Immortal of Thunder|MONSTER|Thunder|1500|1300|0.78
Yado Karu|MONSTER|Aqua|900|1700|0.78
Crazy Fish|MONSTER|Fish|1600|1200|0.78
High Tide Gyojin|MONSTER|Aqua|1650|1300|0.78
Fairy of the Fountain|MONSTER|Aqua|1600|1100|0.78
Amazon of the Seas|MONSTER|Fish|1300|1400|0.78
Great White|MONSTER|Fish|1600|800|0.39
Fiend Kraken|MONSTER|Aqua|1200|1400|0.39
Jellyfish|MONSTER|Aqua|1200|1500|0.39
Krokodilus|MONSTER|Reptile|1100|1200|0.39
Grappler|MONSTER|Reptile|1300|1200|0.39
Toad Master|MONSTER|Aqua|1000|1000|0.39
Turtle Tiger|MONSTER|Aqua|1000|1500|0.39
Arma Knight|MONSTER|Aqua|1000|1200|0.39
Enchanting Mermaid|MONSTER|Fish|1200|900|0.39
Beastking of the Swamps|MONSTER|Aqua|1000|1100|0.39
Flying Penguin|MONSTER|Aqua|1200|1000|0.39
Toon Alligator|MONSTER|Reptile|800|1600|0.39
Water Magician|MONSTER|Aqua|1400|1000|0.39
Ice Water|MONSTER|Aqua|1150|900|0.39
Water Girl|MONSTER|Aqua|1250|1000|0.39
Guardian of the Sea|MONSTER|Aqua|1300|1000|0.39
Kappa Avenger|MONSTER|Aqua|1200|900|0.39
Tripwire Beast|MONSTER|Thunder|1200|1300|0.39
Bolt Penguin|MONSTER|Thunder|1100|800|0.39
Sea Kamen|MONSTER|Aqua|1100|1300|0.39
Turtle Raccoon|MONSTER|Aqua|700|900|0.39
Tongyo|MONSTER|Fish|1350|800|0.39
Wow Warrior|MONSTER|Fish|1250|900|0.39
Behegon|MONSTER|Aqua|1350|1000|0.39
Yormungarde|MONSTER|Reptile|1200|900|0.39
Drooling Lizard|MONSTER|Reptile|900|800|0.39
Weather Report|MONSTER|Aqua|950|1500|0.39
Beaked Snake|MONSTER|Reptile|800|900|0.39
Violent Rain|MONSTER|Aqua|1550|800|0.39
Liquid Beast|MONSTER|Aqua|950|800|0.39
Armored Starfish|MONSTER|Aqua|850|1400|0.39
Ancient Lizard Warrior|MONSTER|Reptile|1400|1100|0.39
Night Lizard|MONSTER|Aqua|1150|1300|0.39
Gruesome Goo|MONSTER|Aqua|1300|700|0.39
Hyosube|MONSTER|Aqua|1500|900|0.39
Electric Snake|MONSTER|Thunder|800|900|0.29
Monsturtle|MONSTER|Aqua|800|1000|0.10
Penguin Knight|MONSTER|Aqua|900|800|0.10
Dorover|MONSTER|Aqua|900|800|0.10
Twin Long Rods #1|MONSTER|Aqua|900|700|0.10
Water Element|MONSTER|Aqua|900|700|0.10
Root Water|MONSTER|Fish|900|800|0.10
Wetha|MONSTER|Aqua|1000|900|0.10
Waterdragon Fairy|MONSTER|Aqua|1100|700|0.10
Aqua Snake|MONSTER|Aqua|1050|900|0.10
`),
  },
];

export const getFMDuelist = (id: string): FMDuelistDefinition | undefined =>
  FM_DUELISTS.find((duelist) => duelist.id === id);
