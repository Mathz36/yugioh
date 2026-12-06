export interface UserSession {
  id?: string;
  email: string;
  nickname: string;
  summonerIconId?: string | null;
  avatarUrl?: string | null;
  isGuest?: boolean;
}

export type AppView = 'AUTH' | 'PASSWORD_RECOVERY' | 'MENU' | 'DECK_BUILDER' | 'SHOP' | 'DUEL_BOT' | 'FM_DLC';
