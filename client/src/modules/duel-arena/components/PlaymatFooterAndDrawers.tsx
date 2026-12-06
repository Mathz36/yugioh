import React from 'react';
import type { PlayerDuelState } from '@duel/duel-types';
import {
  BoltIcon,
  CloseIcon,
  FlameIcon,
  InfoIcon,
  LayersIcon,
  LogIcon,
  RotateCwIcon,
  SettingsIcon,
  SparklesIcon,
  SurrenderIcon,
  SwordsIcon,
} from '../../../shared/icons';
import type { FormattedLogEntry } from '../playmat.types';

export interface PlaymatFooterAndDrawersProps {
  player1: PlayerDuelState;
  player2: PlayerDuelState;
  matchLog: string[];
  isFieldInfoOpen: boolean;
  isLogOpen: boolean;
  languagePt: boolean;
  formatLogEntry: (rawLine: string) => FormattedLogEntry;
  onOpenSettings: () => void;
  onOpenSurrender: () => void;
  onToggleFieldInfo: () => void;
  onCloseFieldInfo: () => void;
  onToggleLog: () => void;
  onCloseLog: () => void;
}

export const PlaymatFooterAndDrawers: React.FC<PlaymatFooterAndDrawersProps> = ({
  player1: p1,
  player2: p2,
  matchLog,
  isFieldInfoOpen,
  isLogOpen,
  languagePt,
  formatLogEntry,
  onOpenSettings,
  onOpenSurrender,
  onToggleFieldInfo,
  onCloseFieldInfo,
  onToggleLog,
  onCloseLog,
}) => (
  <>
    <div className="fixed bottom-[2%] right-[1.2%] z-30 flex items-center gap-[clamp(4px,0.7vw,8px)]">
      <button
        onClick={onOpenSettings}
        className="w-[clamp(30px,6vh,40px)] h-[clamp(30px,6vh,40px)] rounded-full bg-[#141210]/95 border border-amber-800/75 hover:border-amber-500 text-amber-300 hover:text-amber-200 shadow-lg flex items-center justify-center cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95 backdrop-blur-md group"
        title={languagePt ? 'Configurações de Áudio e Idioma' : 'Audio and Language Settings'}
        aria-label={languagePt ? 'Abrir Configurações' : 'Open Settings'}
      >
        <SettingsIcon className="w-[clamp(13px,2.2vh,16px)] h-[clamp(13px,2.2vh,16px)] transition-transform group-hover:rotate-45" />
      </button>

      <button
        onClick={onOpenSurrender}
        className="h-[clamp(30px,6vh,40px)] px-[clamp(8px,1.1vw,14px)] rounded-full bg-[#141210]/95 border border-amber-800/75 hover:border-red-600/80 text-amber-200/90 hover:text-red-300 font-mono text-[clamp(8px,1.35vh,10px)] font-black tracking-wider shadow-lg flex items-center gap-1 cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95 backdrop-blur-md group"
        title={languagePt ? 'Sair ou Render-se do Duelo' : 'Surrender or Exit Duel'}
      >
        <SurrenderIcon className="w-[clamp(12px,2vh,14px)] h-[clamp(12px,2vh,14px)] text-amber-400 group-hover:text-red-400 transition-colors shrink-0" />
        <span className="hidden sm:inline">{languagePt ? 'RENDER-SE' : 'SURRENDER'}</span>
      </button>

      <button
        onClick={onToggleFieldInfo}
        className={`w-[clamp(30px,6vh,40px)] h-[clamp(30px,6vh,40px)] rounded-full bg-[#141210]/95 border font-mono text-[10px] font-black shadow-lg flex items-center justify-center cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95 backdrop-blur-md ${
          isFieldInfoOpen
            ? 'border-amber-400 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.4)]'
            : 'border-amber-800/75 hover:border-amber-500 text-amber-300/80 hover:text-amber-200'
        }`}
        title={languagePt ? 'Resumo de Cartas no Campo' : 'Field Cards Summary'}
        aria-label={languagePt ? 'Informações do Campo' : 'Field Info'}
      >
        <InfoIcon className="w-[clamp(13px,2.2vh,16px)] h-[clamp(13px,2.2vh,16px)]" />
      </button>

      <button
        onClick={onToggleLog}
        className={`w-[clamp(30px,6vh,40px)] h-[clamp(30px,6vh,40px)] rounded-full bg-[#141210]/95 border font-mono text-[10px] font-black shadow-lg flex items-center justify-center cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95 backdrop-blur-md ${
          isLogOpen
            ? 'border-amber-400 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.4)]'
            : 'border-amber-800/75 hover:border-amber-500 text-amber-300/80 hover:text-amber-200'
        }`}
        title={languagePt ? 'Histórico de Ações do Duelo' : 'Duel Action Log'}
        aria-label={languagePt ? 'Histórico de Duelo' : 'Duel Log'}
      >
        <LogIcon className="w-[clamp(13px,2.2vh,16px)] h-[clamp(13px,2.2vh,16px)]" />
      </button>
    </div>

    {isFieldInfoOpen && (
      <div className="fixed bottom-[13%] right-[1.2%] z-40 w-[min(36%,290px)] min-w-[215px] bg-[#141210]/95 border border-amber-800/75 rounded-xl p-2.5 shadow-2xl backdrop-blur-md text-[clamp(9.5px,1.5vh,12px)] font-mono text-stone-200 animate-fadeIn">
        <div className="flex items-center justify-between border-b border-stone-800 pb-1.5 mb-2">
          <span className="font-black text-amber-400 inline-flex items-center gap-1.5">
            <LayersIcon className="w-3.5 h-3.5" />
            <span>{languagePt ? 'STATUS DO CAMPO' : 'FIELD STATUS'}</span>
          </span>
          <button
            onClick={onCloseFieldInfo}
            className="text-stone-400 hover:text-stone-100 p-0.5 rounded hover:bg-stone-800/50 cursor-pointer transition-colors"
            aria-label="Fechar"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="space-y-1.5 text-[clamp(9px,1.4vh,11px)]">
          <div className="flex justify-between gap-2">
            <span className="text-amber-300 font-bold truncate">{p1.nickname}:</span>
            <span className="shrink-0">
              {languagePt ? 'Mão' : 'Hand'} {p1.hand.length} | Deck {p1.deck.length} |{' '}
              {languagePt ? 'Cem.' : 'GY'} {p1.graveyard.length}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-red-300 font-bold truncate">{p2.nickname}:</span>
            <span className="shrink-0">
              {languagePt ? 'Mão' : 'Hand'} {p2.hand.length} | Deck {p2.deck.length} |{' '}
              {languagePt ? 'Cem.' : 'GY'} {p2.graveyard.length}
            </span>
          </div>
        </div>
      </div>
    )}

    {isLogOpen && (
      <div className="fixed bottom-[13%] right-[1.2%] z-40 w-[min(40%,330px)] min-w-[225px] max-h-[46dvh] bg-[#141210]/95 border border-amber-800/75 rounded-xl p-2.5 overflow-y-auto shadow-2xl backdrop-blur-md text-[clamp(8.5px,1.4vh,10.5px)] font-mono text-stone-300 animate-fadeIn">
        <div className="flex items-center justify-between border-b border-stone-800 pb-1.5 mb-2 sticky top-0 bg-[#141210]/95">
          <span className="font-black text-amber-400 inline-flex items-center gap-1.5">
            <LogIcon className="w-3.5 h-3.5" />
            <span>{languagePt ? 'HISTÓRICO DO DUELO' : 'DUEL LOG'}</span>
          </span>
          <button
            onClick={onCloseLog}
            className="text-stone-400 hover:text-stone-100 p-0.5 rounded hover:bg-stone-800/50 cursor-pointer transition-colors"
            aria-label="Fechar"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="space-y-1">
          {matchLog.slice(-12).map((line, idx) => {
            const parsed = formatLogEntry(line);
            return (
              <div
                key={idx}
                className="leading-snug border-b border-stone-800/70 py-1 flex items-start gap-1.5"
              >
                <span className="mt-0.5 shrink-0">
                  {parsed.kind === 'battle' ? (
                    <SwordsIcon className="w-3 h-3 text-red-400" />
                  ) : parsed.kind === 'destroy' ? (
                    <FlameIcon className="w-3 h-3 text-amber-500" />
                  ) : parsed.kind === 'trap' ? (
                    <BoltIcon className="w-3 h-3 text-amber-300" />
                  ) : parsed.kind === 'flip' ? (
                    <RotateCwIcon className="w-3 h-3 text-amber-400" />
                  ) : parsed.kind === 'spell' ? (
                    <SparklesIcon className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <InfoIcon className="w-3 h-3 text-stone-500" />
                  )}
                </span>
                <span className="break-words">{parsed.text}</span>
              </div>
            );
          })}
        </div>
      </div>
    )}
  </>
);
