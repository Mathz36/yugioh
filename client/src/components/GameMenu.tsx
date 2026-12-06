import React, { useEffect, useState } from 'react';
import { soundtrackManager } from '../utils/SoundtrackManager';
import { soundFX } from '../utils/soundFX';
import { getUserSettings, UserSettings } from '../utils/settings';
import { KAIBA_BOT_ICON_ID, UserProfileModel } from '../utils/profileService';
import { SettingsModal } from './SettingsModal';
import { ProfileModal } from './ProfileModal';
import { SummonerAvatar } from './SummonerAvatar';
import { WebGPUBackdrop } from './duel3d/WebGPUBackdrop';
import {
  PvPIcon,
  DeckCardsIcon,
  SettingsIcon,
  LogoutIcon,
  ChevronRightIcon,
  MillenniumEyeIcon,
  LockIcon,
  StarIcon,
  BotIcon,
} from './icons/HudIcons';

interface GameMenuProps {
  userId?: string;
  userEmail?: string;
  userNickname: string;
  summonerIconId?: string | null;
  avatarUrl?: string | null;
  isGuest?: boolean;
  onProfileUpdated?: (profile: UserProfileModel) => void;
  onPlayVsBot: () => void;
  /** Opens the Forbidden Memories Free Duel mode (optional so existing callers keep working). */
  onPlayFreeDuel?: () => void;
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
  onOpenDeckBuilder,
  onLogout,
}) => {
  const [settings, setSettings] = useState<UserSettings>(() => getUserSettings(userNickname));
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  useEffect(() => {
    const currentSettings = getUserSettings(userNickname);
    setSettings(currentSettings);
    soundtrackManager.setMuted(currentSettings.soundMuted);
    soundFX.setMuted(currentSettings.soundMuted);
    soundtrackManager.playMenuMusic();
  }, [userNickname]);

  const handleStartDuel = () => {
    soundtrackManager.unlockAudioContext();
    onPlayVsBot();
  };

  const handleStartFreeDuel = () => {
    soundtrackManager.unlockAudioContext();
    onPlayFreeDuel?.();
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
    <div className="ygo-menu-screen relative w-full h-[100dvh] overflow-hidden bg-[#0c0a09] select-none text-stone-100 font-sans">
      {/* 1. Background 3D WebGPU Nativo (VideoTexture + Partículas + Geometria Sagrada) */}
      <WebGPUBackdrop
        variant="menu"
        videoSrc="/video/banner.mp4"
        className="z-0"
      />

      {/* 2. Gradiente Dark Stone restrito apenas à coluna esquerda */}
      <div
        className="absolute inset-0 pointer-events-none z-[3]"
        style={{
          background:
            'linear-gradient(90deg, rgba(12,10,9,0.95) 0%, rgba(20,18,16,0.85) 30%, rgba(20,18,16,0.2) 52%, rgba(0,0,0,0) 72%)',
        }}
      />

      {/* 3. Coluna Lateral do Menu no Lado Esquerdo (Proporcional por % para Mobile Horizontal e Desktop) */}
      <aside className="ygo-menu-panel relative z-10 h-full w-[min(48%,448px)] min-w-[270px] flex flex-col justify-between p-[clamp(10px,2.8vh,32px)] safe-pad-left overflow-y-auto bg-[#141210]/95 border-r border-amber-900/60 shadow-[8px_0_35px_rgba(0,0,0,0.85)] backdrop-blur-md">
        
        {/* Topo: Emblema SVG e Título */}
        <div className="space-y-[clamp(4px,1.4vh,16px)] shrink-0">
          <div className="flex items-center space-x-2.5">
            <span className="ygo-menu-emblem text-amber-400 drop-shadow-[0_2px_12px_rgba(245,158,11,0.5)]">
              <MillenniumEyeIcon className="w-[clamp(26px,4.8vh,40px)] h-[clamp(20px,3.8vh,30px)]" />
            </span>
            <div className="h-[clamp(14px,2.8vh,24px)] w-[2px] bg-amber-600/40" />
            <span className="text-[clamp(9px,1.5vh,12px)] font-mono tracking-widest text-amber-400/80 uppercase">
              DUEL MONSTERS
            </span>
          </div>

          <div>
            <h1 className="ygo-menu-title text-[clamp(1.15rem,4.6vh,2.9rem)] leading-[1.05] font-black font-serif tracking-wider text-amber-300 uppercase drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
              {isPt ? 'Reino dos' : 'Duelist'}
              <br />
              {isPt ? 'Duelistas' : 'Kingdom'}
            </h1>
          </div>
        </div>

        {/* Centro: Opções Verticais do Menu Tático */}
        <nav aria-label="Menu Principal" className="ygo-menu-nav w-full space-y-[clamp(6px,1.4vh,14px)] my-[clamp(8px,2vh,28px)]">
          
          {/* Opção 1: Duelo Solo (vs Bot - Seto Kaiba) */}
          <button
            onClick={handleStartDuel}
            className="ygo-menu-action ygo-menu-action--duel w-full p-[clamp(7px,1.6vh,16px)] rounded-xl sm:rounded-2xl bg-gradient-to-r from-amber-950/40 via-[#1c1917] to-[#141210] border-2 border-amber-600/80 hover:border-amber-400 shadow-[0_4px_25px_rgba(0,0,0,0.85)] hover:shadow-[0_4px_30px_rgba(245,158,11,0.25)] transition-all duration-200 group flex items-center justify-between gap-2 text-left cursor-pointer transform hover:-translate-y-0.5 active:scale-[0.99]"
          >
            <div className="flex items-center space-x-[clamp(8px,1.4vw,14px)] min-w-0">
              <SummonerAvatar
                iconId={KAIBA_BOT_ICON_ID}
                nickname="Seto Kaiba"
                sizeClassName="w-[clamp(32px,6.2vh,54px)] h-[clamp(32px,6.2vh,54px)]"
                className="group-hover:scale-105 transition-transform"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-[clamp(11px,2.1vh,16px)] font-black text-amber-300 group-hover:text-amber-200 font-serif tracking-wide truncate">
                    {isPt ? 'Duelo Solo (vs Bot)' : 'Solo Duel (vs Bot)'}
                  </h2>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[clamp(7.5px,1.25vh,9px)] font-mono font-black uppercase tracking-wider rounded bg-amber-500 text-stone-950 shrink-0">
                    <BotIcon className="w-2.5 h-2.5" />
                    <span>KAIBA</span>
                  </span>
                </div>
                <p className="text-[clamp(9px,1.45vh,12px)] text-stone-300/80 mt-0.5 leading-snug line-clamp-1">
                  {isPt
                    ? 'Desafie a IA de Seto Kaiba com seu deck principal ativo.'
                    : 'Challenge Seto Kaiba AI with your active main deck.'}
                </p>
              </div>
            </div>
            <span className="text-amber-400 group-hover:translate-x-1.5 transition-transform pr-0.5 shrink-0">
              <ChevronRightIcon className="w-[clamp(14px,2.4vh,20px)] h-[clamp(14px,2.4vh,20px)]" />
            </span>
          </button>

          {/* Opção 1b: Free Duel no estilo Forbidden Memories (8 duelistas, Star Chips) */}
          <button
            onClick={handleStartFreeDuel}
            className="ygo-menu-action ygo-menu-action--duel w-full p-[clamp(7px,1.6vh,16px)] rounded-xl sm:rounded-2xl bg-[#1c1917]/90 border border-amber-800/70 hover:border-amber-400 shadow-[0_4px_25px_rgba(0,0,0,0.85)] hover:shadow-[0_4px_30px_rgba(245,158,11,0.25)] transition-all duration-200 group flex items-center justify-between gap-2 text-left cursor-pointer transform hover:-translate-y-0.5 active:scale-[0.99]"
          >
            <div className="flex items-center space-x-[clamp(8px,1.4vw,14px)] min-w-0">
              <SummonerAvatar
                iconId="dark-magician"
                nickname="Free Duel"
                sizeClassName="w-[clamp(32px,6.2vh,54px)] h-[clamp(32px,6.2vh,54px)]"
                className="group-hover:scale-105 transition-transform"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-[clamp(11px,2.1vh,16px)] font-black text-amber-300 group-hover:text-amber-200 font-serif tracking-wide truncate">
                    Free Duel · Forbidden Memories
                  </h2>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[clamp(7.5px,1.25vh,9px)] font-mono font-black uppercase tracking-wider rounded bg-amber-500 text-stone-950 shrink-0">
                    <BotIcon className="w-2.5 h-2.5" />
                    <span>FREE DUEL</span>
                  </span>
                </div>
                <p className="text-[clamp(9px,1.45vh,12px)] text-stone-300/80 mt-0.5 leading-snug line-clamp-1">
                  {isPt
                    ? 'Fusões, equipamentos, armadilhas e loja de Star Chips contra 8 duelistas.'
                    : 'Fusions, equips, traps and a Star Chip shop against 8 duelists.'}
                </p>
              </div>
            </div>
            <span className="text-amber-400 group-hover:translate-x-1.5 transition-transform pr-0.5 shrink-0">
              <ChevronRightIcon className="w-[clamp(14px,2.4vh,20px)] h-[clamp(14px,2.4vh,20px)]" />
            </span>
          </button>

          {/* Opção 2: Duelo Online (PvP) */}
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

          {/* Opção 3: Construtor de Decks */}
          <button
            onClick={handleOpenDeckBuilder}
            className="ygo-menu-action ygo-menu-action--deck w-full p-[clamp(7px,1.6vh,16px)] rounded-xl sm:rounded-2xl bg-[#1c1917]/90 border border-amber-800/70 hover:border-amber-500 shadow-md hover:shadow-[0_4px_20px_rgba(245,158,11,0.25)] transition-all duration-200 group flex items-center justify-between gap-2 text-left cursor-pointer transform hover:-translate-y-0.5"
          >
            <div className="flex items-center space-x-[clamp(8px,1.4vw,14px)] min-w-0">
              <div className="w-[clamp(32px,6.2vh,54px)] h-[clamp(32px,6.2vh,54px)] rounded-xl bg-[#292524] border border-amber-700/60 flex items-center justify-center text-amber-300 shadow-inner shrink-0 group-hover:scale-105 transition-transform">
                <DeckCardsIcon className="w-[clamp(16px,3vh,24px)] h-[clamp(16px,3vh,24px)]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-[clamp(11px,2.1vh,16px)] font-bold text-stone-100 group-hover:text-amber-300 font-serif tracking-wide transition-colors truncate">
                    {isPt ? 'Construtor de Decks' : 'Deck Builder'}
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

        {/* Rodapé: Perfil do Duelista à esquerda e Botão de Desconectar à direita */}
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

      {/* Botão flutuante de Configurações (Engrenagem) no canto inferior direito */}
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

      {/* Modal de Configurações Persistentes */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        userNickname={userNickname}
        onSettingsChanged={handleSettingsChanged}
      />

      {/* Modal de Perfil do Duelista (Nickname Único & Ícones de Invocador) */}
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
    </div>
  );
};
