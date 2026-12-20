import React, { useEffect, useState } from 'react';
import { soundFX, soundtrackManager } from '../../shared/audio';
import { getUserSettings, SettingsModal, type UserSettings } from '../../shared/settings';
import {
  ProfileModal,
  SummonerAvatar,
  type UserProfileModel,
} from '../profile';
import { WebGPUBackdrop } from '../../shared/webgpu';
import {
  BotIcon,
  ChevronRightIcon,
  DeckCardsIcon,
  LockIcon,
  LogoutIcon,
  MillenniumEyeIcon,
  PvPIcon,
  SettingsIcon,
  StarIcon,
  SwordsIcon,
} from '../../shared/icons';
import type { FMDuelistDefinition } from '../../../../src/modules/free-duel/index.js';
import { syncFMProgressFromSupabase } from '../../utils/fmProgress';
import { FM_SIGNATURE_CARDS, preloadFreeDuelPortraits } from './FMDuelistPortrait';
import { FreeDuelModal } from './FreeDuelModal';

export interface GameMenuProps {
  userId?: string;
  userEmail?: string;
  userNickname: string;
  summonerIconId?: string | null;
  avatarUrl?: string | null;
  isGuest?: boolean;
  onProfileUpdated?: (profile: UserProfileModel) => void;
  onPlayVsBot?: () => void;
  onPlayFreeDuel?: (duelist: FMDuelistDefinition) => void;
  onOpenShop?: () => void;
  /** Opens the separate Forbidden Memories DLC mode (optional). */
  onOpenFMDlc?: () => void;
  onOpenDeckBuilder: () => void;
  onLogout: () => void;
}

export const GameMenu: React.FC<GameMenuProps> = ({
  userId,
  userEmail = '',
  userNickname,
  summonerIconId,
  avatarUrl,
  isGuest = false,
  onProfileUpdated,
  onPlayVsBot,
  onPlayFreeDuel,
  onOpenShop,
  onOpenFMDlc,
  onOpenDeckBuilder,
  onLogout,
}) => {
  const [settings, setSettings] = useState<UserSettings>(() => getUserSettings(userNickname));
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isFreeDuelOpen, setIsFreeDuelOpen] = useState(false);

  useEffect(() => {
    const currentSettings = getUserSettings(userNickname);
    setSettings(currentSettings);
    soundtrackManager.setMuted(currentSettings.soundMuted);
    soundFX.setMuted(currentSettings.soundMuted);
    soundtrackManager.playMenuMusic();
    if (!isGuest && userId && userId !== 'guest') {
      void syncFMProgressFromSupabase(userId, false);
    }
    const timer = window.setTimeout(() => {
      preloadFreeDuelPortraits(Object.keys(FM_SIGNATURE_CARDS));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [userId, userNickname, isGuest]);

  const handleStartDuel = () => {
    soundtrackManager.unlockAudioContext();
    onPlayVsBot?.();
  };

  const handleOpenDeckBuilder = () => {
    soundtrackManager.unlockAudioContext();
    onOpenDeckBuilder();
  };

  const handleSettingsChanged = (newSettings: UserSettings) => {
    setSettings(newSettings);
  };

  const isPt = settings.language === 'pt';

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#0c0a09] select-none text-stone-100 font-sans">
      {/* 1. Native WebGPU 3D background matching the Login screen (centered beside the left menu) */}
      <WebGPUBackdrop variant="auth" artifactOffsetX={2.35} className="z-0" />

      {/* 2. Dark Stone gradient restricted to the left sidebar */}
      <div
        className="absolute inset-0 pointer-events-none z-[3]"
        style={{
          background:
            'linear-gradient(90deg, rgba(12,10,9,0.95) 0%, rgba(20,18,16,0.85) 30%, rgba(20,18,16,0.2) 52%, rgba(0,0,0,0) 72%)',
        }}
      />

      {/* 3. Floating Left Menu Card (proportional % spacing matching Settings button) */}
      <aside className="fixed top-[clamp(12px,2.6vh,24px)] bottom-[clamp(12px,2.6vh,24px)] left-[max(clamp(12px,2vw,24px),env(safe-area-inset-left,0px))] z-10 w-[min(46%,440px)] min-w-[270px] flex flex-col justify-between p-[clamp(12px,2.6vh,28px)] overflow-y-auto rounded-2xl bg-[#141210]/95 border-2 border-amber-800/75 shadow-[0_8px_35px_rgba(0,0,0,0.9)] backdrop-blur-md">
        {/* Top: SVG emblem and title */}
        <div className="space-y-[clamp(4px,1.4vh,16px)] shrink-0">
          <div className="flex items-center space-x-2.5">
            <span className="text-amber-400 drop-shadow-[0_2px_12px_rgba(245,158,11,0.5)]">
              <MillenniumEyeIcon className="w-[clamp(26px,4.8vh,40px)] h-[clamp(20px,3.8vh,30px)]" />
            </span>
            <div className="h-[clamp(14px,2.8vh,24px)] w-[2px] bg-amber-600/40" />
            <span className="text-[clamp(9px,1.5vh,12px)] font-mono tracking-widest text-amber-400/80 uppercase">
              DUEL MONSTERS
            </span>
          </div>

          <div>
            <h1 className="text-[clamp(1.15rem,4.6vh,2.9rem)] leading-[1.05] font-black font-serif tracking-wider text-amber-300 uppercase drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
              {isPt ? 'Reino dos' : 'Duelist'}
              <br />
              {isPt ? 'Duelistas' : 'Kingdom'}
            </h1>
          </div>
        </div>

        {/* Center: Vertical tactical menu options */}
        <nav aria-label="Menu Principal" className="w-full space-y-[clamp(6px,1.4vh,14px)] my-[clamp(8px,2vh,28px)]">
          {/* Option 1: Free Duel (Primary Mode - 8 Duelists including Seto Kaiba) */}
          <button
            onClick={() => {
              soundtrackManager.unlockAudioContext();
              if (onPlayFreeDuel) {
                setIsFreeDuelOpen(true);
              } else {
                handleStartDuel();
              }
            }}
            className="w-full p-[clamp(7px,1.6vh,16px)] rounded-xl sm:rounded-2xl bg-gradient-to-r from-amber-950/40 via-[#1c1917] to-[#141210] border-2 border-amber-600/80 hover:border-amber-400 shadow-[0_4px_25px_rgba(0,0,0,0.85)] hover:shadow-[0_4px_30px_rgba(245,158,11,0.25)] transition-all duration-200 group flex items-center justify-between gap-2 text-left cursor-pointer transform hover:-translate-y-0.5 active:scale-[0.99]"
          >
            <div className="flex items-center space-x-[clamp(8px,1.4vw,14px)] min-w-0">
              <div className="w-[clamp(32px,6.2vh,54px)] h-[clamp(32px,6.2vh,54px)] rounded-xl bg-gradient-to-br from-amber-900/70 via-[#292524] to-[#141210] border-2 border-amber-500/80 flex items-center justify-center text-amber-300 shadow-inner shrink-0 group-hover:scale-105 transition-transform">
                <SwordsIcon className="w-[clamp(18px,3.2vh,26px)] h-[clamp(18px,3.2vh,26px)]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-[clamp(11px,2.1vh,16px)] font-black text-amber-300 group-hover:text-amber-200 font-serif tracking-wide truncate">
                    Free Duel
                  </h2>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[clamp(7.5px,1.25vh,9px)] font-mono font-black uppercase tracking-wider rounded bg-amber-500 text-stone-950 shrink-0">
                    <BotIcon className="w-2.5 h-2.5" />
                    <span>{isPt ? '8 DUELISTAS' : '8 DUELISTS'}</span>
                  </span>
                </div>
                <p className="text-[clamp(9px,1.45vh,12px)] text-stone-300/80 mt-0.5 leading-snug line-clamp-1">
                  {isPt
                    ? 'Desafie 8 oponentes clássicos (incluindo Seto Kaiba) e ganhe Star Chips.'
                    : 'Challenge 8 classic opponents (including Seto Kaiba) and earn Star Chips.'}
                </p>
              </div>
            </div>
            <span className="text-amber-400 group-hover:translate-x-1.5 transition-transform pr-0.5 shrink-0">
              <ChevronRightIcon className="w-[clamp(14px,2.4vh,20px)] h-[clamp(14px,2.4vh,20px)]" />
            </span>
          </button>

          {/* Option 2: Online Duel (PvP) */}
          <div className="w-full p-[clamp(7px,1.6vh,16px)] rounded-xl sm:rounded-2xl bg-[#141210]/80 border border-stone-800/80 flex items-center justify-between gap-2 text-left opacity-60">
            <div className="flex items-center space-x-[clamp(8px,1.4vw,14px)] min-w-0">
              <div className="w-[clamp(32px,6.2vh,54px)] h-[clamp(32px,6.2vh,54px)] rounded-xl bg-[#1c1917] border border-stone-800 flex items-center justify-center text-stone-500 shrink-0">
                <PvPIcon className="w-[clamp(16px,3vh,24px)] h-[clamp(16px,3vh,24px)]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-[clamp(11px,2.1vh,16px)] font-bold text-stone-400 font-serif tracking-wide truncate">
                    {isPt ? 'Duelo Online (PvP)' : 'Online Duel (PvP)'}
                  </h2>
                  <span className="px-1.5 py-0.5 rounded text-[clamp(7.5px,1.25vh,9px)] font-mono font-black uppercase tracking-wider bg-stone-800 text-stone-400 border border-stone-700 shrink-0">
                    {isPt ? 'EM BREVE' : 'SOON'}
                  </span>
                </div>
                <p className="text-[clamp(9px,1.45vh,12px)] text-stone-500 mt-0.5 line-clamp-1">
                  {isPt
                    ? 'Partidas competitivas em tempo real contra outros duelistas.'
                    : 'Real-time competitive matches against other duelists.'}
                </p>
              </div>
            </div>
            <span
              className="text-stone-500 flex items-center gap-1 font-mono text-[9px] font-bold pr-0.5 shrink-0"
              title={isPt ? 'Bloqueado' : 'Locked'}
            >
              <LockIcon className="w-3.5 h-3.5" />
            </span>
          </div>

          {/* Option 3: Card Shop (Star Chips) */}
          {onOpenShop && (
            <button
              onClick={() => {
                soundtrackManager.unlockAudioContext();
                onOpenShop();
              }}
              className="w-full p-[clamp(7px,1.6vh,16px)] rounded-xl sm:rounded-2xl bg-[#1c1917]/90 border border-amber-800/70 hover:border-amber-500 shadow-md hover:shadow-[0_4px_20px_rgba(245,158,11,0.25)] transition-all duration-200 group flex items-center justify-between gap-2 text-left cursor-pointer transform hover:-translate-y-0.5"
            >
              <div className="flex items-center space-x-[clamp(8px,1.4vw,14px)] min-w-0">
                <div className="w-[clamp(32px,6.2vh,54px)] h-[clamp(32px,6.2vh,54px)] rounded-xl bg-[#292524] border border-amber-700/60 flex items-center justify-center text-amber-300 shadow-inner shrink-0 group-hover:scale-105 transition-transform">
                  <StarIcon className="w-[clamp(16px,3vh,24px)] h-[clamp(16px,3vh,24px)]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="text-[clamp(11px,2.1vh,16px)] font-bold text-stone-100 group-hover:text-amber-300 font-serif tracking-wide transition-colors truncate">
                      {isPt ? 'Loja de Cartas' : 'Card Shop'}
                    </h2>
                    <span className="px-1.5 py-0.5 rounded text-[clamp(7.5px,1.25vh,9px)] font-mono font-black uppercase tracking-wider bg-amber-950/90 text-amber-300 border border-amber-700/60 shrink-0">
                      STAR CHIPS
                    </span>
                  </div>
                  <p className="text-[clamp(9px,1.45vh,12px)] text-stone-300/80 mt-0.5 leading-snug line-clamp-1">
                    {isPt
                      ? 'Compre novas cartas com seus Star Chips para liberar no Baú.'
                      : 'Buy new cards with Star Chips to unlock them in your Chest.'}
                  </p>
                </div>
              </div>
              <span className="text-amber-400 group-hover:translate-x-1.5 transition-transform pr-0.5 shrink-0">
                <ChevronRightIcon className="w-[clamp(14px,2.4vh,20px)] h-[clamp(14px,2.4vh,20px)]" />
              </span>
            </button>
          )}

          {/* Option 3b: Forbidden Memories DLC (separate mode with its own saves) */}
          {onOpenFMDlc && (
            <button
              onClick={() => {
                soundtrackManager.unlockAudioContext();
                onOpenFMDlc();
              }}
              className="w-full p-[clamp(7px,1.6vh,16px)] rounded-xl sm:rounded-2xl bg-[#1c1917]/90 border border-amber-800/70 hover:border-amber-500 shadow-md hover:shadow-[0_4px_20px_rgba(245,158,11,0.25)] transition-all duration-200 group flex items-center justify-between gap-2 text-left cursor-pointer transform hover:-translate-y-0.5"
            >
              <div className="flex items-center space-x-[clamp(8px,1.4vw,14px)] min-w-0">
                <div className="w-[clamp(32px,6.2vh,54px)] h-[clamp(32px,6.2vh,54px)] rounded-xl bg-[#292524] border border-amber-700/60 flex items-center justify-center text-amber-300 shadow-inner shrink-0 group-hover:scale-105 transition-transform">
                  <StarIcon className="w-[clamp(16px,3vh,24px)] h-[clamp(16px,3vh,24px)]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="text-[clamp(11px,2.1vh,16px)] font-bold text-stone-100 group-hover:text-amber-300 font-serif tracking-wide transition-colors truncate">
                      Forbidden Memories
                    </h2>
                    <span className="px-1.5 py-0.5 rounded text-[clamp(7.5px,1.25vh,9px)] font-mono font-black uppercase tracking-wider bg-amber-950/90 text-amber-300 border border-amber-700/60 shrink-0">
                      DLC
                    </span>
                  </div>
                  <p className="text-[clamp(9px,1.45vh,12px)] text-stone-300/80 mt-0.5 leading-snug line-clamp-1">
                    {isPt
                      ? 'Modo à parte, fiel ao FM: 16 duelistas, deck de 40 e cartas ganhas.'
                      : 'Separate FM-faithful mode: 16 duelists, 40-card decks and card drops.'}
                  </p>
                </div>
              </div>
              <span className="text-amber-400 group-hover:translate-x-1.5 transition-transform pr-0.5 shrink-0">
                <ChevronRightIcon className="w-[clamp(14px,2.4vh,20px)] h-[clamp(14px,2.4vh,20px)]" />
              </span>
            </button>
          )}

          {/* Option 4: Deck Builder & Chest */}
          <button
            onClick={handleOpenDeckBuilder}
            className="w-full p-[clamp(7px,1.6vh,16px)] rounded-xl sm:rounded-2xl bg-[#1c1917]/90 border border-amber-800/70 hover:border-amber-500 shadow-md hover:shadow-[0_4px_20px_rgba(245,158,11,0.25)] transition-all duration-200 group flex items-center justify-between gap-2 text-left cursor-pointer transform hover:-translate-y-0.5"
          >
            <div className="flex items-center space-x-[clamp(8px,1.4vw,14px)] min-w-0">
              <div className="w-[clamp(32px,6.2vh,54px)] h-[clamp(32px,6.2vh,54px)] rounded-xl bg-[#292524] border border-amber-700/60 flex items-center justify-center text-amber-300 shadow-inner shrink-0 group-hover:scale-105 transition-transform">
                <DeckCardsIcon className="w-[clamp(16px,3vh,24px)] h-[clamp(16px,3vh,24px)]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-[clamp(11px,2.1vh,16px)] font-bold text-stone-100 group-hover:text-amber-300 font-serif tracking-wide transition-colors truncate">
                    {isPt ? 'Construtor & Baú' : 'Deck Builder & Chest'}
                  </h2>
                  <span className="px-1.5 py-0.5 rounded text-[clamp(7.5px,1.25vh,9px)] font-mono font-black uppercase tracking-wider bg-amber-950/90 text-amber-300 border border-amber-700/60 shrink-0">
                    {isPt ? '3 DECKS' : '3 SLOTS'}
                  </span>
                </div>
                <p className="text-[clamp(9px,1.45vh,12px)] text-stone-300/80 mt-0.5 flex items-center gap-1 truncate">
                  <span className="truncate">
                    {isPt
                      ? 'Monte até 3 decks personalizados e defina o Principal'
                      : 'Build up to 3 custom decks and set your Active Main'}
                  </span>
                  <StarIcon className="w-3 h-3 text-amber-400 shrink-0 inline-block" />
                </p>
              </div>
            </div>
            <span className="text-stone-400 group-hover:text-amber-400 group-hover:translate-x-1.5 transition-transform pr-0.5 shrink-0">
              <ChevronRightIcon className="w-[clamp(14px,2.4vh,20px)] h-[clamp(14px,2.4vh,20px)]" />
            </span>
          </button>
        </nav>

        {/* Footer: Duelist profile on the left and Logout button on the right */}
        <footer className="pt-[clamp(8px,1.6vh,16px)] border-t border-amber-900/40 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsProfileOpen(true)}
            aria-label={isPt ? 'Abrir Perfil do Duelista' : 'Open Duelist Profile'}
            title={isPt ? 'Alterar nickname e ícone de invocador' : 'Change nickname and summoner icon'}
            className="min-w-0 flex-1 flex items-center gap-2 p-1 pr-2.5 rounded-xl bg-[#1c1917]/80 hover:bg-[#292524]/90 border border-amber-900/50 hover:border-amber-500/70 transition-all cursor-pointer text-left group"
          >
            <SummonerAvatar
              iconId={summonerIconId}
              imageUrl={avatarUrl}
              nickname={userNickname}
              sizeClassName="w-[clamp(28px,4.8vh,38px)] h-[clamp(28px,4.8vh,38px)]"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[clamp(7.5px,1.15vh,9px)] text-amber-400/75 font-mono uppercase tracking-widest leading-none">
                {isPt ? 'Duelista' : 'Duelist'}
              </p>
              <p className="text-[clamp(10px,1.7vh,13px)] text-amber-300 group-hover:text-amber-200 font-mono font-bold truncate mt-0.5">
                {userNickname}
              </p>
            </div>
          </button>

          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-[clamp(8.5px,1.4vh,10px)] text-red-400 hover:text-red-200 bg-[#1c1917] hover:bg-red-950/40 border border-stone-800 hover:border-red-900/60 font-mono font-black uppercase tracking-wider transition-all cursor-pointer shrink-0"
          >
            <LogoutIcon className="w-3.5 h-3.5 text-red-400" />
            <span>{isPt ? 'SAIR' : 'LOGOUT'}</span>
          </button>
        </footer>
      </aside>

      {/* Floating settings button (gear) in bottom-right corner */}
      <button
        type="button"
        onClick={() => setIsSettingsOpen(true)}
        aria-label={isPt ? 'Abrir Configurações' : 'Open Settings'}
        title={
          isPt
            ? `Configurações • Áudio: ${settings.soundMuted ? 'Mudo' : 'Ativo'} • Idioma: PT-BR`
            : `Settings • Audio: ${settings.soundMuted ? 'Muted' : 'Active'} • Language: EN`
        }
        className="fixed bottom-[clamp(12px,2.6vh,24px)] right-[clamp(12px,2vw,24px)] z-20 w-[clamp(40px,6.8vh,52px)] h-[clamp(40px,6.8vh,52px)] rounded-xl bg-[#141210]/90 hover:bg-[#1c1917] border-2 border-amber-800/75 hover:border-amber-400 text-amber-300 hover:text-amber-200 shadow-[0_6px_25px_rgba(0,0,0,0.9)] hover:shadow-[0_0_20px_rgba(245,158,11,0.3)] backdrop-blur-md flex items-center justify-center transition-all cursor-pointer active:scale-95 group"
      >
        <SettingsIcon className="w-[clamp(20px,3.4vh,26px)] h-[clamp(20px,3.4vh,26px)] group-hover:rotate-45 transition-transform duration-200" />
      </button>

      {/* Persistent settings modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        userNickname={userNickname}
        onSettingsChanged={handleSettingsChanged}
      />

      {/* Duelist profile modal (unique nickname & summoner icons) */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        userId={userId}
        userEmail={userEmail}
        userNickname={userNickname}
        summonerIconId={summonerIconId}
        avatarUrl={avatarUrl}
        isGuest={isGuest}
        isPt={isPt}
        onProfileUpdated={(updatedProfile) => {
          onProfileUpdated?.(updatedProfile);
        }}
      />
      {/* Free Duel Opponent Selection Modal */}
      {onPlayFreeDuel && (
        <FreeDuelModal
          isOpen={isFreeDuelOpen}
          userId={userId}
          userNickname={userNickname}
          isGuest={isGuest}
          isPt={isPt}
          onClose={() => setIsFreeDuelOpen(false)}
          onStartFreeDuel={(duelist) => {
            setIsFreeDuelOpen(false);
            onPlayFreeDuel(duelist);
          }}
          onOpenShop={
            onOpenShop
              ? () => {
                  setIsFreeDuelOpen(false);
                  onOpenShop();
                }
              : undefined
          }
          onOpenDecks={() => {
            setIsFreeDuelOpen(false);
            handleOpenDeckBuilder();
          }}
        />
      )}
    </div>
  );
};
