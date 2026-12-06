import React from 'react';
import type { BattlePosition, CardInstance } from '@duel/duel-types';
import type { FMRankResult } from '../../../../../src/modules/free-duel/index.js';
import { getCardBackDataUrl } from '../../../shared/card-3d';
import {
  BoltIcon,
  CloseIcon,
  EyeOffIcon,
  RotateCwIcon,
  ShieldIcon,
  SkullIcon,
  SparklesIcon,
  SurrenderIcon,
  SwordsIcon,
  TrophyIcon,
} from '../../../shared/icons';
import { safeCardThumb } from '../playmat.helpers';
import type {
  SpellChoiceModalState,
  SummonChoiceModalState,
} from '../playmat.types';

export interface PlaymatModalsProps {
  summonChoiceModal: SummonChoiceModalState | null;
  spellChoiceModal: SpellChoiceModalState | null;
  showSurrenderModal: boolean;
  isGameOver: boolean;
  winnerPlayerId: string | null;
  player1Id: string;
  winReason: string | null;
  languagePt: boolean;
  opponentNickname?: string;
  freeDuelRankResult?: FMRankResult | null;
  isGuestFreeDuel?: boolean;
  onCloseSummonModal: () => void;
  onExecuteSummon: (
    zoneIndex: number,
    tributeIndices: number[],
    position: BattlePosition,
    isFaceDown: boolean
  ) => void;
  onCloseSpellModal: () => void;
  onActivateSpell: (card: CardInstance, zoneIndex?: number) => void;
  onSetSpellTrap: (card: CardInstance, zoneIndex: number) => void;
  onConfirmSurrender: () => void;
  onCloseSurrenderModal: () => void;
  onResetMatch: () => void;
  onExitToMenu?: () => void;
}

export const PlaymatModals: React.FC<PlaymatModalsProps> = ({
  summonChoiceModal,
  spellChoiceModal,
  showSurrenderModal,
  isGameOver,
  winnerPlayerId,
  player1Id,
  winReason,
  languagePt,
  opponentNickname = 'Seto Kaiba',
  freeDuelRankResult,
  isGuestFreeDuel = false,
  onCloseSummonModal,
  onExecuteSummon,
  onCloseSpellModal,
  onActivateSpell,
  onSetSpellTrap,
  onConfirmSurrender,
  onCloseSurrenderModal,
  onResetMatch,
  onExitToMenu,
}) => (
  <>
    {summonChoiceModal && (
      <div className="fixed right-[1.2%] top-[15%] z-50 w-[27%] min-w-[205px] max-w-[336px] max-h-[70dvh] flex flex-col animate-slideInRight bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(10px,2vh,16px)] shadow-[0_8px_35px_rgba(0,0,0,0.92)] backdrop-blur-md overflow-y-auto text-center">
        <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-stone-800">
          <span className="inline-flex items-center gap-1 text-[clamp(8px,1.3vh,10px)] font-mono font-black text-amber-300 bg-amber-950/90 px-2 py-0.5 rounded border border-amber-700/60 uppercase tracking-wider">
            <SwordsIcon className="w-3 h-3" />
            <span>{languagePt ? 'INVOCAÇÃO' : 'SUMMON'}</span>
          </span>
          <button
            onClick={onCloseSummonModal}
            className="text-stone-400 hover:text-stone-100 p-1 rounded hover:bg-white/10 cursor-pointer transition-colors"
            aria-label={languagePt ? 'Fechar' : 'Close'}
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        <h3 className="text-[clamp(11px,1.9vh,15px)] font-serif font-black text-amber-300 mb-0.5">
          {languagePt ? 'POSIÇÃO DE BATALHA' : 'BATTLE POSITION'}
        </h3>
        <p className="text-[clamp(9px,1.45vh,11px)] text-stone-300 mb-2">
          {languagePt ? 'Escolha a postura do monstro no campo:' : 'Choose how to place this monster:'}
        </p>

        <div className="flex justify-center mb-2 shrink-0">
          <div className="w-[30%] max-w-[80px] aspect-[2/2.8] rounded-lg p-0.5 bg-gradient-to-br from-[#7a4e23] to-[#1a0f05] border border-amber-600/80 shadow-md overflow-hidden">
            <img
              src={safeCardThumb(summonChoiceModal.card.data.imageUrl)}
              alt={summonChoiceModal.card.data.name}
              onError={(e) => {
                e.currentTarget.src = getCardBackDataUrl();
              }}
              className="w-full h-full object-contain rounded"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            onClick={() =>
              onExecuteSummon(
                summonChoiceModal.zoneIndex,
                summonChoiceModal.tributeIndices,
                'ATTACK',
                false
              )
            }
            className="w-full py-[clamp(6px,1.2vh,9px)] px-2.5 bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-[clamp(9.5px,1.55vh,12px)] uppercase tracking-wider rounded-xl shadow-lg transition-transform hover:scale-[1.02] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <SwordsIcon className="w-3.5 h-3.5 text-stone-950 shrink-0" />
            <span className="truncate">{languagePt ? 'Invocar em Ataque' : 'Summon in Attack'}</span>
          </button>

          <button
            onClick={() =>
              onExecuteSummon(
                summonChoiceModal.zoneIndex,
                summonChoiceModal.tributeIndices,
                'DEFENSE',
                true
              )
            }
            className="w-full py-[clamp(6px,1.2vh,9px)] px-2.5 bg-[#292524] hover:bg-[#38322e] text-stone-100 border border-amber-800/70 font-black text-[clamp(9.5px,1.55vh,12px)] uppercase tracking-wider rounded-xl shadow-lg transition-transform hover:scale-[1.02] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ShieldIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{languagePt ? 'Baixar em Defesa' : 'Set Face-Down'}</span>
          </button>

          <button
            onClick={onCloseSummonModal}
            className="w-full py-1 text-stone-400 hover:text-stone-200 text-[clamp(9px,1.4vh,11px)] font-bold uppercase transition-colors cursor-pointer"
          >
            {languagePt ? 'Cancelar' : 'Cancel'}
          </button>
        </div>
      </div>
    )}

    {spellChoiceModal && (
      <div className="fixed right-[1.2%] top-[15%] z-50 w-[27%] min-w-[205px] max-w-[336px] max-h-[70dvh] flex flex-col animate-slideInRight bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(10px,2vh,16px)] shadow-[0_8px_35px_rgba(0,0,0,0.92)] backdrop-blur-md overflow-y-auto text-center">
        <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-stone-800">
          <span className="inline-flex items-center gap-1 text-[clamp(8px,1.3vh,10px)] font-mono font-black text-emerald-300 bg-emerald-950/90 px-2 py-0.5 rounded border border-emerald-700/60 uppercase tracking-wider">
            <SparklesIcon className="w-3 h-3" />
            <span>{languagePt ? 'MAGIA' : 'SPELL'}</span>
          </span>
          <button
            onClick={onCloseSpellModal}
            className="text-stone-400 hover:text-stone-100 p-1 rounded hover:bg-white/10 cursor-pointer transition-colors"
            aria-label={languagePt ? 'Fechar' : 'Close'}
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="w-[30%] max-w-[80px] aspect-[2/2.8] mx-auto mb-1.5 rounded-lg overflow-hidden border border-emerald-700/80 shadow-lg shrink-0">
          <img
            src={safeCardThumb(spellChoiceModal.card.data.imageUrl)}
            alt={spellChoiceModal.card.data.name}
            onError={(e) => {
              e.currentTarget.src = getCardBackDataUrl();
            }}
            className="w-full h-full object-contain"
          />
        </div>

        <h3 className="text-[clamp(11px,1.8vh,14px)] font-serif font-black text-amber-300 mb-0.5 truncate">
          {languagePt && spellChoiceModal.card.data.namePt
            ? spellChoiceModal.card.data.namePt
            : spellChoiceModal.card.data.name}
        </h3>
        <p className="text-[clamp(9px,1.45vh,11px)] text-stone-300 mb-2.5">
          {spellChoiceModal.isFromField
            ? languagePt
              ? 'Deseja ativar esta Carta Mágica virada para baixo?'
              : 'Do you want to activate this face-down Spell card?'
            : languagePt
            ? 'Como deseja utilizar esta Carta Mágica?'
            : 'How would you like to play this Spell card?'}
        </p>

        <div className="flex flex-col gap-1.5">
          <button
            onClick={() => onActivateSpell(spellChoiceModal.card, spellChoiceModal.zoneIndex)}
            className="w-full py-[clamp(6px,1.2vh,9px)] px-2.5 bg-gradient-to-b from-emerald-700 to-emerald-800 hover:from-emerald-600 hover:to-emerald-700 text-stone-100 font-black text-[clamp(9.5px,1.55vh,12px)] uppercase tracking-wider rounded-xl shadow-lg transition-transform hover:scale-[1.02] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <BoltIcon className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span className="truncate">
              {spellChoiceModal.isFromField
                ? languagePt
                  ? 'Ativar Magia'
                  : 'Activate Spell'
                : languagePt
                ? 'Ativar Agora'
                : 'Activate Now'}
            </span>
          </button>

          {!spellChoiceModal.isFromField && (
            <button
              onClick={() => onSetSpellTrap(spellChoiceModal.card, spellChoiceModal.zoneIndex)}
              className="w-full py-[clamp(6px,1.2vh,9px)] px-2.5 bg-[#292524] hover:bg-[#38322e] text-stone-200 border border-amber-800/70 font-black text-[clamp(9.5px,1.55vh,12px)] uppercase tracking-wider rounded-xl shadow-lg transition-transform hover:scale-[1.02] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <EyeOffIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{languagePt ? 'Baixar Oculta' : 'Set Face-Down'}</span>
            </button>
          )}

          <button
            onClick={onCloseSpellModal}
            className="w-full py-1 text-stone-400 hover:text-stone-200 text-[clamp(9px,1.4vh,11px)] font-bold uppercase transition-colors cursor-pointer"
          >
            {languagePt ? 'Cancelar' : 'Cancel'}
          </button>
        </div>
      </div>
    )}

    {showSurrenderModal && (
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-[3%] z-50 animate-fadeIn">
        <div className="bg-[#141210] border-2 border-red-800 rounded-2xl p-[clamp(16px,3vh,24px)] text-center w-[min(86%,380px)] shadow-2xl">
          <div className="w-11 h-11 mx-auto mb-2 rounded-xl bg-red-950/80 border border-red-700/70 flex items-center justify-center text-red-400">
            <SurrenderIcon className="w-6 h-6" />
          </div>
          <h3 className="text-[clamp(1rem,2.6vh,1.25rem)] font-serif font-black text-red-400 mb-1.5">
            {languagePt ? 'DESEJA SAIR DO DUELO?' : 'SURRENDER DUEL?'}
          </h3>
          <p className="text-xs text-stone-300 mb-4">
            {languagePt
              ? `Ao sair agora, você concederá a vitória a ${opponentNickname} por rendição.`
              : `Leaving now will concede victory to ${opponentNickname} by surrender.`}
          </p>

          <div className="flex gap-2.5 justify-center">
            <button
              onClick={onConfirmSurrender}
              className="flex-1 py-2 bg-red-800 hover:bg-red-700 text-stone-100 font-bold rounded-lg text-xs uppercase shadow cursor-pointer"
            >
              {languagePt ? 'Sim, Desistir' : 'Yes, Surrender'}
            </button>
            <button
              onClick={onCloseSurrenderModal}
              className="flex-1 py-2 bg-[#292524] hover:bg-[#38322e] text-stone-200 border border-stone-700 font-bold rounded-lg text-xs uppercase shadow cursor-pointer"
            >
              {languagePt ? 'Continuar' : 'Continue'}
            </button>
          </div>
        </div>
      </div>
    )}

    {isGameOver && (
      <div className="fixed inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center p-[3%] z-50 animate-fadeIn">
        <div
          className={`border-2 rounded-2xl p-[clamp(16px,3.6vh,32px)] text-center w-[min(88%,440px)] max-h-[92dvh] overflow-y-auto shadow-2xl ${
            winnerPlayerId === player1Id
              ? 'bg-[#141210] border-amber-500'
              : 'bg-[#161212] border-red-800'
          }`}
        >
          <div
            className={`w-[clamp(52px,11vh,76px)] h-[clamp(52px,11vh,76px)] mx-auto mb-3 rounded-2xl border-2 flex items-center justify-center ${
              winnerPlayerId === player1Id
                ? 'bg-amber-950/70 border-amber-400 text-amber-300 animate-bounce'
                : 'bg-red-950/70 border-red-700 text-red-400 animate-pulse'
            }`}
          >
            {winnerPlayerId === player1Id ? (
              <TrophyIcon className="w-[clamp(28px,6vh,42px)] h-[clamp(28px,6vh,42px)]" />
            ) : (
              <SkullIcon className="w-[clamp(28px,6vh,42px)] h-[clamp(28px,6vh,42px)]" />
            )}
          </div>
          <h1
            className={`text-[clamp(1.35rem,4.5vh,2rem)] font-black mb-1.5 font-serif tracking-widest ${
              winnerPlayerId === player1Id ? 'text-amber-300' : 'text-red-500'
            }`}
          >
            {winnerPlayerId === player1Id
              ? languagePt
                ? 'VITÓRIA!'
                : 'VICTORY!'
              : languagePt
              ? 'DERROTA!'
              : 'DEFEAT!'}
          </h1>
          <p className="text-stone-200 font-semibold mb-4 text-[clamp(11px,1.9vh,14px)]">
            {winReason}
          </p>
          {freeDuelRankResult && winnerPlayerId === player1Id && (
            <div className="mb-4 p-3 rounded-xl bg-amber-950/50 border border-amber-600/60 flex items-center justify-around text-xs font-mono">
              <div>
                <span className="text-stone-400 block text-[10px] uppercase">Rank</span>
                <span className="text-amber-300 font-black text-base">
                  {freeDuelRankResult.letter}-{freeDuelRankResult.style}
                </span>
              </div>
              <div className="h-8 w-[1px] bg-amber-800/60" />
              <div>
                <span className="text-stone-400 block text-[10px] uppercase">Star Chips</span>
                <span className="text-emerald-300 font-black text-base">
                  +{freeDuelRankResult.starchips} ★
                </span>
              </div>
            </div>
          )}
          {isGuestFreeDuel && (
            <div className="mb-4 p-3 rounded-xl bg-amber-950/40 border border-amber-700/60 text-xs font-mono text-amber-200 leading-relaxed">
              {languagePt
                ? 'Modo Convidado: Star Chips, vitórias e derrotas não são salvos. Faça login em uma conta para acumular pontos e desbloquear cartas.'
                : 'Guest Mode: Star Chips and win/loss stats are not saved. Sign in to earn points and unlock cards.'}
            </div>
          )}
          <div className="flex flex-row gap-2.5 justify-center items-center">
            <button
              onClick={onResetMatch}
              className={`flex-1 px-4 py-2.5 font-black uppercase tracking-wider rounded-xl shadow-lg transition-transform hover:scale-105 text-xs cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                winnerPlayerId === player1Id
                  ? 'bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950'
                  : 'bg-gradient-to-b from-red-700 to-red-800 hover:from-red-600 hover:to-red-700 text-white'
              }`}
            >
              <RotateCwIcon className="w-3.5 h-3.5" />
              <span>{languagePt ? 'Novo Duelo' : 'New Duel'}</span>
            </button>
            {onExitToMenu && (
              <button
                onClick={onExitToMenu}
                className="flex-1 px-4 py-2.5 bg-[#292524] hover:bg-[#38322e] text-stone-200 border border-amber-800/60 font-bold uppercase tracking-wider rounded-xl shadow transition-transform hover:scale-105 text-xs cursor-pointer"
              >
                {languagePt ? 'Menu Principal' : 'Main Menu'}
              </button>
            )}
          </div>
        </div>
      </div>
    )}
  </>
);
