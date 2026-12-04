import React, { useState, useEffect } from 'react';
import { soundtrackManager } from '../utils/SoundtrackManager';
import { soundFX } from '../utils/soundFX';
import { getUserSettings, saveUserSettings, UserSettings } from '../utils/settings';
import {
  CloseIcon,
  VolumeIcon,
  VolumeMuteIcon,
  GlobeIcon,
  CheckIcon,
  MillenniumEyeIcon,
} from './icons/HudIcons';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  userNickname: string;
  onSettingsChanged?: (newSettings: UserSettings) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  userNickname,
  onSettingsChanged,
}) => {
  const [settings, setSettings] = useState<UserSettings>(() => getUserSettings(userNickname));

  useEffect(() => {
    if (isOpen) {
      setSettings(getUserSettings(userNickname));
    }
  }, [isOpen, userNickname]);

  if (!isOpen) return null;

  const isPt = settings.language === 'pt';

  const handleToggleMute = () => {
    soundtrackManager.unlockAudioContext();
    const nextMuted = !settings.soundMuted;
    soundtrackManager.setMuted(nextMuted);
    soundFX.setMuted(nextMuted);

    const updated = saveUserSettings(userNickname, { soundMuted: nextMuted });
    setSettings(updated);
    onSettingsChanged?.(updated);
  };

  const handleSelectLanguage = (lang: 'pt' | 'en') => {
    if (settings.language === lang) return;
    const updated = saveUserSettings(userNickname, { language: lang });
    setSettings(updated);
    onSettingsChanged?.(updated);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-[2.5%] bg-black/85 backdrop-blur-md animate-fadeIn select-none overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-[min(90%,440px)] max-h-[92dvh] overflow-y-auto bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(14px,3.4vh,30px)] shadow-[0_8px_35px_rgba(0,0,0,0.92)] flex flex-col items-center backdrop-blur-md">
        {/* Glow atmosférico suave Dark Stone & Aged Gold */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-amber-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-amber-700/10 rounded-full blur-3xl pointer-events-none" />

        {/* Botão fechar no canto superior */}
        <button
          onClick={onClose}
          aria-label={isPt ? 'Fechar configurações' : 'Close settings'}
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-[#1c1917] border border-amber-900/60 hover:border-amber-500 text-stone-400 hover:text-amber-300 flex items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95"
        >
          <CloseIcon className="w-4 h-4" />
        </button>

        {/* Emblema e Título */}
        <div className="flex items-center space-x-2 mb-1 text-amber-400">
          <MillenniumEyeIcon className="w-9 h-7 drop-shadow-[0_2px_10px_rgba(245,158,11,0.5)]" />
        </div>

        <h2
          id="settings-title"
          className="text-[clamp(1rem,3.4vh,1.5rem)] font-black font-serif tracking-widest text-amber-300 uppercase text-center"
        >
          {isPt ? 'Configurações' : 'Settings'}
        </h2>
        <p className="text-[clamp(9px,1.5vh,10px)] text-amber-200/70 font-mono tracking-widest mt-0.5 mb-[clamp(10px,2.5vh,24px)] text-center uppercase">
          {isPt ? 'PREFERÊNCIAS DE ÁUDIO E IDIOMA' : 'AUDIO AND LANGUAGE PREFERENCES'}
        </p>

        {/* Lista de Configurações */}
        <div className="w-full space-y-3.5">
          {/* 1. Trilha Sonora */}
          <div className="p-3.5 rounded-xl bg-[#1c1917] border border-amber-900/60 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-lg bg-[#292524] border border-amber-700/60 flex items-center justify-center text-amber-300 shrink-0">
                {settings.soundMuted ? (
                  <VolumeMuteIcon className="w-5 h-5 text-stone-400" />
                ) : (
                  <VolumeIcon className="w-5 h-5 text-amber-300" />
                )}
              </div>
              <div>
                <h3 className="text-sm font-bold text-stone-200 font-serif tracking-wide">
                  {isPt ? 'Trilha Sonora' : 'Soundtrack Music'}
                </h3>
                <p className="text-[11px] text-stone-400 font-mono">
                  {settings.soundMuted
                    ? isPt ? 'Áudio mutado' : 'Audio muted'
                    : isPt ? 'Música ativa' : 'Music active'}
                </p>
              </div>
            </div>

            <button
              onClick={handleToggleMute}
              className={`px-3 py-1.5 rounded-lg font-mono font-black text-xs uppercase tracking-wider transition-all border shadow-sm cursor-pointer flex items-center gap-1.5 ${
                settings.soundMuted
                  ? 'bg-[#292524] border-stone-700 text-stone-400 hover:text-stone-200'
                  : 'bg-gradient-to-b from-amber-500 to-amber-600 text-stone-950 border-amber-300'
              }`}
            >
              {settings.soundMuted ? (
                <>
                  <VolumeIcon className="w-3.5 h-3.5" />
                  <span>{isPt ? 'ATIVAR' : 'UNMUTE'}</span>
                </>
              ) : (
                <>
                  <VolumeMuteIcon className="w-3.5 h-3.5" />
                  <span>{isPt ? 'MUTAR' : 'MUTE'}</span>
                </>
              )}
            </button>
          </div>

          {/* 2. Idioma */}
          <div className="p-3.5 rounded-xl bg-[#1c1917] border border-amber-900/60 flex flex-col space-y-2.5">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-lg bg-[#292524] border border-amber-700/60 flex items-center justify-center text-amber-300 shrink-0">
                <GlobeIcon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-stone-200 font-serif tracking-wide">
                  {isPt ? 'Idioma do Duelo' : 'Duel Language'}
                </h3>
                <p className="text-[11px] text-stone-400 font-mono">
                  {isPt
                    ? 'Nomes e descrições oficiais de cartas'
                    : 'Official card names and lore'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => handleSelectLanguage('pt')}
                className={`py-2 px-3 rounded-lg font-mono font-black text-xs flex items-center justify-center gap-1.5 transition-all border cursor-pointer ${
                  isPt
                    ? 'bg-gradient-to-b from-amber-500 to-amber-600 text-stone-950 border-amber-300 shadow'
                    : 'bg-[#292524] border-stone-700 text-stone-400 hover:text-stone-200'
                }`}
              >
                <span>Português (BR)</span>
              </button>

              <button
                onClick={() => handleSelectLanguage('en')}
                className={`py-2 px-3 rounded-lg font-mono font-black text-xs flex items-center justify-center gap-1.5 transition-all border cursor-pointer ${
                  !isPt
                    ? 'bg-gradient-to-b from-amber-500 to-amber-600 text-stone-950 border-amber-300 shadow'
                    : 'bg-[#292524] border-stone-700 text-stone-400 hover:text-stone-200'
                }`}
              >
                <span>English (US)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Rodapé: Concluir */}
        <div className="w-full mt-6 pt-4 border-t border-amber-900/50 flex items-center justify-between">
          <span className="text-[10px] text-amber-400 font-mono flex items-center gap-1.5">
            <CheckIcon className="w-3.5 h-3.5 text-emerald-400" />
            <span>{isPt ? 'Salvo no navegador' : 'Saved in browser'}</span>
          </span>
          <button
            onClick={onClose}
            className="px-5 py-1.5 bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black font-mono text-xs uppercase tracking-wider rounded-lg shadow border border-amber-300 cursor-pointer flex items-center gap-1"
          >
            <span>{isPt ? 'CONCLUIR' : 'DONE'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

