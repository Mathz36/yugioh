export const NICKNAME_MIN_LENGTH = 3;
export const NICKNAME_MAX_LENGTH = 24;
export const DEFAULT_SUMMONER_ICON_ID = 'yami-yugi';
export const KAIBA_BOT_ICON_ID = 'seto-kaiba';

export interface SummonerIconModel {
  id: string;
  name: string;
  namePt: string;
  description: string;
  category: string;
  imageUrl: string;
  storageImagePath?: string | null;
  isDefault?: boolean;
  sortOrder?: number;
}

export interface UserProfileModel {
  id: string;
  nickname: string;
  summonerIconId: string;
  avatarUrl: string | null;
  updatedAt?: string;
}

export interface NicknameValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export interface NicknameAvailabilityResult {
  available: boolean;
  normalized: string;
  isCurrentNickname?: boolean;
  error?: string;
}

export interface LoadIconsResult {
  icons: SummonerIconModel[];
  source: 'cloud' | 'fallback';
}

export interface UpdateProfileParams {
  userId: string;
  currentNickname: string;
  nextNickname: string;
  nextIconId: string;
  availableIcons?: SummonerIconModel[];
}

export interface UpdateProfileResult {
  success: boolean;
  profile?: UserProfileModel;
  error?: string;
  nicknameTaken?: boolean;
}

/**
 * Official baseline summoner icons mirroring the 7 synced assets in Supabase
 * Storage ('summoner-icons') and 'public.summoner_icons'.
 */
export const DEFAULT_SUMMONER_ICONS: SummonerIconModel[] = [
  {
    id: 'yami-yugi',
    name: 'Yami Yugi',
    namePt: 'Yami Yugi',
    description: 'O Rei dos Jogos, portador do Enigma do Milênio.',
    category: 'DUELIST',
    imageUrl: '/icons/summoner/yami-yugi.png',
    isDefault: true,
    sortOrder: 1,
  },
  {
    id: 'seto-kaiba',
    name: 'Seto Kaiba',
    namePt: 'Seto Kaiba',
    description: 'Presidente da KaibaCorp e mestre dos Dragões Brancos.',
    category: 'DUELIST',
    imageUrl: '/icons/summoner/seto-kaiba.png',
    isDefault: false,
    sortOrder: 2,
  },
  {
    id: 'dark-magician',
    name: 'Dark Magician',
    namePt: 'Mago Negro',
    description: 'O mago definitivo em termos de ataque e defesa.',
    category: 'MONSTER',
    imageUrl: '/icons/summoner/dark-magician.png',
    isDefault: false,
    sortOrder: 3,
  },
  {
    id: 'blue-eyes-white-dragon',
    name: 'Blue-Eyes White Dragon',
    namePt: 'Dragão Branco de Olhos Azuis',
    description: 'Este dragão lendário é uma poderosa máquina de destruição.',
    category: 'MONSTER',
    imageUrl: '/icons/summoner/blue-eyes-white-dragon.png',
    isDefault: false,
    sortOrder: 4,
  },
  {
    id: 'slifer-the-sky-dragon',
    name: 'Slifer the Sky Dragon',
    namePt: 'Slifer, o Dragão Celeste',
    description: 'Os céus se tornam escuros e o trovão ruge com sua chegada.',
    category: 'DIVINE',
    imageUrl: '/icons/summoner/slifer-the-sky-dragon.png',
    isDefault: false,
    sortOrder: 5,
  },
  {
    id: 'obelisk-the-tormentor',
    name: 'Obelisk the Tormentor',
    namePt: 'Obelisco, o Atormentador',
    description: 'Sua descida faz a terra tremer e os ventos uivarem.',
    category: 'DIVINE',
    imageUrl: '/icons/summoner/obelisk-the-tormentor.png',
    isDefault: false,
    sortOrder: 6,
  },
  {
    id: 'winged-dragon-of-ra',
    name: 'The Winged Dragon of Ra',
    namePt: 'O Dragão Alado de Rá',
    description: 'A divindade solar suprema entre os Deuses Egípcios.',
    category: 'DIVINE',
    imageUrl: '/icons/summoner/winged-dragon-of-ra.png',
    isDefault: false,
    sortOrder: 7,
  },
];
