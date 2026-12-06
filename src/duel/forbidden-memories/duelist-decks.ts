/**
 * Deck composition tables for the Free Duel opponents.
 * Teana, Jono and Seto: probabilities from FM Castell Mods' original-disc-derived guide.
 * Simon Muran, Rex Raptor, Weevil Underwood, Mai Valentine and Pegasus: the "Deck"
 * pools of sg4e/yugioh-fm-database (MIT), converted from n/2048 to percentages.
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
export type FMDuelistId = 'simon' | 'teana' | 'jono' | 'seto' | 'rex' | 'weevil' | 'mai' | 'pegasus';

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
];

export const getFMDuelist = (id: string): FMDuelistDefinition | undefined =>
  FM_DUELISTS.find((duelist) => duelist.id === id);
