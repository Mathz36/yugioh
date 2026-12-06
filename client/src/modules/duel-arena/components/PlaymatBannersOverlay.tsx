import React from 'react';
import { getCardBackDataUrl } from '../../../components/duel3d/cardTextureGenerator';
import { soundtrackManager } from '../../../shared/audio';
import {
  BoltIcon,
  ClockIcon,
  CloseIcon,
  MillenniumEyeIcon,
  RotateCwIcon,
  SkullIcon,
  SparklesIcon,
  SwordsIcon,
} from '../../../shared/icons';
import { safeCardThumb } from '../playmat.helpers';
import type {
  ActionBanner,
  CelebratoryBannerState,
  FlipEffectBannerState,
  PriorityPrompt,
  TimeWizardRouletteState,
} from '../playmat.types';
import { renderBadgeIcon, renderTacticalActionIcon } from './PlaymatIcons';

export interface PlaymatBannersOverlayProps {
  actionBanner: ActionBanner | null;
  flipEffectBanner: FlipEffectBannerState | null;
  toastMessage: string | null;
  timeWizardRoulette: TimeWizardRouletteState | null;
  raigekiActive: boolean;
  transientFieldVfx: 'RAIGEKI' | 'DARK_HOLE' | 'MIRROR_FORCE' | 'WABOKU' | null;
  celebratoryBanner: CelebratoryBannerState | null;
  priorityPrompt: PriorityPrompt | null;
  countdown: number | null;
  languagePt: boolean;
}

export const PlaymatBannersOverlay: React.FC<PlaymatBannersOverlayProps> = ({
  actionBanner,
  flipEffectBanner,
  toastMessage,
  timeWizardRoulette,
  raigekiActive,
  transientFieldVfx,
  celebratoryBanner,
  priorityPrompt,
  countdown,
  languagePt,
}) => (
  <>
    {actionBanner && (
      <div className="fixed top-[2%] left-1/2 z-50 pointer-events-none animate-slideInTop max-w-[54%] min-w-[210px]">
        <div
          className={`bg-[#141210]/95 border-2 rounded-2xl px-[clamp(10px,1.6vw,20px)] py-[clamp(6px,1.2vh,12px)] shadow-[0_8px_30px_rgba(0,0,0,0.92)] backdrop-blur-md flex items-center gap-[clamp(8px,1.2vw,14px)] ${
            actionBanner.isOpponent ? 'border-red-700/85' : 'border-amber-700/80'
          }`}
        >
          {(actionBanner.cardImage || actionBanner.showCardBack) && (
            <div
              className={`w-[clamp(28px,5.2vh,42px)] aspect-[40/56] shrink-0 rounded border overflow-hidden shadow-md bg-black ${
                actionBanner.isOpponent ? 'border-red-500/80' : 'border-amber-500/80'
              }`}
            >
              <img
                src={
                  actionBanner.showCardBack
                    ? getCardBackDataUrl()
                    : safeCardThumb(actionBanner.cardImage)
                }
                alt={actionBanner.cardName}
                onError={(e) => {
                  e.currentTarget.src = getCardBackDataUrl();
                }}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="flex flex-col text-left min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {actionBanner.ownerLabel && (
                <span
                  className={`inline-flex items-center text-[clamp(7.5px,1.2vh,9.5px)] font-mono font-black px-1.5 py-0.5 rounded border uppercase tracking-wider shrink-0 ${
                    actionBanner.isOpponent
                      ? 'text-red-200 bg-red-950/90 border-red-700/70'
                      : 'text-amber-200 bg-amber-900/70 border-amber-500/70'
                  }`}
                >
                  {actionBanner.ownerLabel}
                </span>
              )}
              {actionBanner.badge && (
                <span className="inline-flex items-center gap-1 text-[clamp(8px,1.3vh,10px)] font-mono font-black text-amber-300 bg-amber-950/90 px-1.5 py-0.5 rounded border border-amber-700/60 uppercase tracking-wider shrink-0">
                  {renderBadgeIcon(actionBanner.badge)}
                  <span>{actionBanner.badge.replace(/^\[|\]$/g, '')}</span>
                </span>
              )}
              <span className="font-serif font-black text-amber-200 text-[clamp(11px,1.9vh,14px)] tracking-wide drop-shadow truncate">
                {actionBanner.cardName}
              </span>
            </div>
            <p className="text-[clamp(9.5px,1.55vh,12px)] text-stone-200 font-sans mt-0.5 leading-snug line-clamp-2">
              {actionBanner.description}
            </p>
          </div>
        </div>
      </div>
    )}

    {flipEffectBanner && !actionBanner && (
      <div className="fixed top-[2%] left-1/2 z-50 pointer-events-none anim-flip-banner max-w-[54%]">
        <div className="bg-[#141210]/95 border-2 border-amber-500/90 rounded-2xl px-[clamp(12px,1.8vw,22px)] py-[clamp(6px,1.2vh,11px)] shadow-[0_0_28px_rgba(245,158,11,0.35),0_8px_30px_rgba(0,0,0,0.92)] backdrop-blur-md flex items-center gap-2.5">
          <div className="w-[clamp(26px,4.5vh,36px)] h-[clamp(26px,4.5vh,36px)] rounded-xl bg-amber-950/90 border border-amber-500/80 flex items-center justify-center text-amber-300 shrink-0">
            <RotateCwIcon className="w-[clamp(14px,2.4vh,18px)] h-[clamp(14px,2.4vh,18px)]" />
          </div>
          <div className="flex flex-col text-left min-w-0">
            <span className="text-[clamp(8px,1.25vh,10px)] font-mono font-black text-amber-400 uppercase tracking-widest">
              {languagePt ? 'EFEITO DE VIRAR (FLIP)' : 'FLIP EFFECT TRIGGERED'}
            </span>
            <span className="text-[clamp(11px,2vh,15px)] font-serif font-black text-amber-100 truncate">
              {flipEffectBanner.cardName}
            </span>
          </div>
          <span className="text-amber-300 shrink-0">
            {renderTacticalActionIcon(flipEffectBanner.action, 'w-4 h-4')}
          </span>
        </div>
      </div>
    )}

    {toastMessage && !actionBanner && !flipEffectBanner && (
      <div className="fixed top-[2%] left-1/2 -translate-x-1/2 z-50 pointer-events-none max-w-[56%] animate-fadeIn">
        <div className="bg-[#141210]/95 border-2 border-amber-600/80 text-amber-200 px-[clamp(10px,1.6vw,20px)] py-[clamp(5px,1vh,9px)] rounded-full shadow-[0_8px_30px_rgba(0,0,0,0.92)] backdrop-blur-md font-serif font-black text-[clamp(10px,1.65vh,13px)] tracking-wide flex items-center gap-2">
          <MillenniumEyeIcon className="w-4 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">{toastMessage.replace(/^\[[^\]]+\]\s*/, '')}</span>
        </div>
      </div>
    )}

    {timeWizardRoulette && (
      <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-[3%] animate-fadeIn">
        <div className="bg-[#141210] border-2 border-amber-600 p-[clamp(14px,3.2vh,32px)] rounded-3xl w-[min(86%,360px)] max-h-[90dvh] overflow-y-auto text-center shadow-[0_10px_40px_rgba(0,0,0,0.95)] flex flex-col items-center">
          <h3 className="font-serif font-black text-amber-300 text-[clamp(1rem,2.8vh,1.25rem)] tracking-widest uppercase mb-2 drop-shadow flex items-center gap-2">
            <ClockIcon className="w-5 h-5 text-amber-400" />
            <span>{languagePt ? 'Roleta do Tempo' : 'Time Roulette'}</span>
          </h3>

          <div className="w-[clamp(72px,18vh,112px)] h-[clamp(72px,18vh,112px)] my-3 rounded-full border-4 border-amber-400 bg-gradient-to-tr from-amber-700 via-amber-400 to-amber-600 flex items-center justify-center shadow-lg relative overflow-hidden">
            <div
              className={`flex flex-col items-center justify-center text-stone-950 ${
                timeWizardRoulette.isSpinning ? 'anim-coin-spin' : ''
              }`}
            >
              {timeWizardRoulette.isSpinning ? (
                <ClockIcon className="w-10 h-10" />
              ) : timeWizardRoulette.outcome === 'HEADS' ? (
                <SparklesIcon className="w-10 h-10" />
              ) : (
                <SkullIcon className="w-10 h-10" />
              )}
              <span className="text-[10px] font-mono font-black uppercase tracking-wider mt-0.5">
                {timeWizardRoulette.isSpinning
                  ? languagePt
                    ? 'GIRANDO'
                    : 'SPIN'
                  : timeWizardRoulette.outcome === 'HEADS'
                  ? languagePt
                    ? 'CARA'
                    : 'HEADS'
                  : languagePt
                  ? 'COROA'
                  : 'TAILS'}
              </span>
            </div>
          </div>

          <div className="mt-2">
            {timeWizardRoulette.isSpinning ? (
              <p className="text-xs sm:text-sm font-mono text-amber-200 tracking-wider animate-pulse">
                {languagePt ? 'GIRANDO O FLUXO TEMPORAL...' : 'SPINNING TIME FLOW...'}
              </p>
            ) : timeWizardRoulette.outcome === 'HEADS' ? (
              <div className="animate-bounce">
                <span className="text-base sm:text-lg font-black text-emerald-400 font-serif tracking-wide inline-flex items-center gap-1.5">
                  <SparklesIcon className="w-4 h-4" />
                  <span>{languagePt ? 'SUCESSO • CARA!' : 'SUCCESS • HEADS!'}</span>
                </span>
                <span className="text-xs text-emerald-200/90 font-sans mt-1 block">
                  {languagePt
                    ? 'O campo do adversário desintegrou-se!'
                    : 'Opponent field disintegrated!'}
                </span>
              </div>
            ) : (
              <div className="animate-bounce">
                <span className="text-base sm:text-lg font-black text-red-500 font-serif tracking-wide inline-flex items-center gap-1.5">
                  <SkullIcon className="w-4 h-4" />
                  <span>{languagePt ? 'FALHA • COROA!' : 'BACKFIRE • TAILS!'}</span>
                </span>
                <span className="text-xs text-red-300/90 font-sans mt-1 block">
                  {languagePt
                    ? 'A magia temporal explodiu contra você!'
                    : 'Time magic backfired against you!'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    )}

    {raigekiActive && (
      <div className="fixed inset-0 z-50 pointer-events-none flex flex-col items-center justify-center bg-gradient-to-b from-amber-500/25 via-yellow-200/35 to-amber-800/25">
        <div className="absolute inset-0 bg-amber-100/45 anim-lightning-flash" />
        <div className="relative text-center p-[clamp(14px,3vh,26px)] rounded-3xl bg-[#141210]/95 border-2 sm:border-4 border-amber-400 shadow-2xl max-w-[75%] animate-fadeIn">
          <div className="flex justify-center text-amber-300 mb-1.5 animate-bounce">
            <BoltIcon className="w-[clamp(30px,7vh,52px)] h-[clamp(30px,7vh,52px)]" />
          </div>
          <h2 className="text-[clamp(1.25rem,4.8vh,2.4rem)] font-serif font-black tracking-widest text-amber-200 uppercase">
            RAIGEKI
          </h2>
          <p className="text-[clamp(10px,1.8vh,14px)] font-sans font-bold text-amber-100 tracking-wider mt-1">
            {languagePt
              ? 'Relâmpagos celestiais aniquilam todas as forças do adversário!'
              : 'Heavenly lightning annihilates all opponent monsters!'}
          </p>
        </div>
      </div>
    )}

    {transientFieldVfx === 'DARK_HOLE' && (
      <div className="fixed inset-0 z-40 pointer-events-none bg-[radial-gradient(circle_at_center,rgba(12,10,9,0.88)_0%,rgba(217,119,6,0.22)_45%,transparent_80%)] anim-lightning-flash" />
    )}
    {transientFieldVfx === 'MIRROR_FORCE' && (
      <div className="fixed inset-0 z-40 pointer-events-none bg-[radial-gradient(circle_at_center,rgba(254,249,195,0.55)_0%,rgba(245,158,11,0.2)_50%,transparent_80%)] anim-lightning-flash" />
    )}

    {celebratoryBanner && (
      <div className="fixed top-[10%] left-1/2 -translate-x-1/2 z-50 max-w-[68%] pointer-events-none animate-fadeIn">
        <div className="bg-[#141210]/95 border-2 border-amber-600 rounded-2xl px-4 py-2.5 text-center shadow-[0_8px_30px_rgba(0,0,0,0.92)] flex items-center justify-center gap-2.5">
          <BoltIcon className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="text-[clamp(11px,2vh,16px)] font-serif font-black text-amber-200 tracking-wide leading-snug">
            {celebratoryBanner.title}
          </div>
          <BoltIcon className="w-4 h-4 text-amber-400 shrink-0" />
        </div>
      </div>
    )}

    {priorityPrompt && (
      <div className="fixed right-[1.2%] top-[15%] z-50 w-[27%] min-w-[205px] max-w-[336px] max-h-[70dvh] flex flex-col animate-slideInRight bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(10px,2vh,16px)] shadow-[0_8px_35px_rgba(0,0,0,0.92)] backdrop-blur-md overflow-y-auto text-center">
        <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-stone-800">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[clamp(8px,1.3vh,10px)] font-mono font-black tracking-widest uppercase border bg-[#1c1917] shadow-inner text-amber-300 border-amber-700/60 truncate">
            {renderBadgeIcon(priorityPrompt.badgeIcon || priorityPrompt.type)}
            <span className="truncate">{priorityPrompt.badge}</span>
          </span>
          <button
            onClick={priorityPrompt.onDecline}
            className="text-stone-400 hover:text-stone-100 p-1 rounded hover:bg-white/10 cursor-pointer transition-colors shrink-0"
            title={languagePt ? 'Fechar / Passar' : 'Close / Pass'}
            aria-label={languagePt ? 'Fechar' : 'Close'}
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        <h3 className="text-[clamp(11px,1.8vh,14px)] font-serif font-black tracking-wider mb-1.5 uppercase drop-shadow text-amber-300">
          {priorityPrompt.title}
        </h3>

        {priorityPrompt.cardImage && (
          <div className="relative w-[30%] max-w-[80px] aspect-[2/2.8] mx-auto mb-1.5 rounded-lg overflow-hidden border border-amber-700/70 shadow-lg shrink-0">
            <img
              src={safeCardThumb(priorityPrompt.cardImage)}
              alt={priorityPrompt.cardName}
              onError={(e) => {
                e.currentTarget.src = getCardBackDataUrl();
              }}
              className="w-full h-full object-contain"
            />
          </div>
        )}

        <div className="text-[clamp(10px,1.7vh,12px)] font-serif font-black text-amber-200 mb-1 drop-shadow-sm">
          {priorityPrompt.cardName}
        </div>

        <div className="text-[clamp(9.5px,1.5vh,11px)] text-stone-200 mb-3 leading-relaxed font-sans px-0.5">
          {priorityPrompt.message}
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            onClick={priorityPrompt.onConfirm}
            className="w-full py-[clamp(6px,1.3vh,10px)] px-3 rounded-xl font-serif font-black text-[clamp(10px,1.6vh,12px)] uppercase tracking-wider text-stone-950 bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 shadow-lg border border-amber-300 transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <BoltIcon className="w-3.5 h-3.5 text-stone-950 shrink-0" />
            <span className="truncate">{priorityPrompt.confirmText}</span>
          </button>

          <button
            onClick={priorityPrompt.onDecline}
            className="w-full py-[clamp(5px,1vh,8px)] px-3 rounded-xl font-serif font-bold text-[clamp(10px,1.5vh,12px)] uppercase tracking-wider bg-[#292524] hover:bg-[#38322e] text-stone-200 hover:text-white border border-stone-700 transition-all shadow-md active:scale-95 cursor-pointer"
          >
            {priorityPrompt.declineText}
          </button>
        </div>
      </div>
    )}

    {countdown !== null && (
      <div
        onClick={() => {
          soundtrackManager.unlockAudioContext();
          if (soundtrackManager.getCurrentTrack() === 'NONE') {
            soundtrackManager.playMatchMusic();
          }
        }}
        className="absolute inset-0 bg-black/95 z-50 flex flex-col items-center justify-center p-[4%] text-center animate-fadeIn cursor-pointer"
      >
        <div className="flex items-center gap-3 text-amber-400 mb-[clamp(8px,2vh,16px)] animate-pulse">
          <SwordsIcon className="w-[clamp(22px,4.5vh,36px)] h-[clamp(22px,4.5vh,36px)]" />
          <MillenniumEyeIcon className="w-[clamp(34px,6.5vh,52px)] h-[clamp(26px,5vh,40px)]" />
          <SwordsIcon className="w-[clamp(22px,4.5vh,36px)] h-[clamp(22px,4.5vh,36px)]" />
        </div>
        <h2 className="text-[clamp(0.95rem,3.2vh,1.5rem)] font-serif tracking-widest text-amber-300 font-black mb-[clamp(8px,2.5vh,24px)] uppercase">
          A PARTIDA VAI INICIAR EM
        </h2>
        <div className="text-[clamp(2.2rem,11vh,6rem)] leading-none font-black font-mono text-amber-400 drop-shadow-[0_4px_24px_rgba(245,158,11,0.45)] transition-transform duration-300 max-w-[92%]">
          {countdown > 0 ? countdown : 'É HORA DO DUELO!'}
        </div>
        <p className="text-[clamp(9px,1.6vh,12px)] text-amber-300/80 mt-[clamp(10px,3vh,32px)] uppercase tracking-widest font-mono">
          {countdown > 0
            ? 'Toque na tela para ativar o som • Embaralhando decks clássicos...'
            : 'Que os Jogos das Sombras comecem!'}
        </p>
      </div>
    )}
  </>
);
