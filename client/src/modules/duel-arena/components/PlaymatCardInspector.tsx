import React from 'react';
import type { CardInstance, PlayerDuelState } from '@duel/duel-types';
import type { DuelMatchSession } from '@duel/duel-match-session';
import { Card3DShowcase } from '../../../shared/card-3d';
import {
  ArrowUpIcon,
  BoltIcon,
  ClockIcon,
  EyeOffIcon,
  LayersIcon,
  MillenniumEyeIcon,
  MinusIcon,
  PlusIcon,
  ShieldIcon,
  SparklesIcon,
  StarIcon,
  SwordsIcon,
} from '../../../shared/icons';
import { formatCardType } from '../playmat.helpers';
import {
  localizeCardAttribute,
  localizeCardRace,
} from '../../deck-builder/catalog.utils';

export interface PlaymatCardInspectorProps {
  isCollapsed: boolean;
  inspectedCard: CardInstance | null;
  player1: PlayerDuelState;
  player2: PlayerDuelState;
  session: DuelMatchSession;
  phase: string;
  isPlayerTurn: boolean;
  languagePt: boolean;
  onSetCollapsed: (collapsed: boolean) => void;
  onActivateTimeWizard: (zoneIndex: number) => void;
}

export const PlaymatCardInspector: React.FC<PlaymatCardInspectorProps> = ({
  isCollapsed,
  inspectedCard,
  player1: p1,
  player2: p2,
  session,
  phase,
  isPlayerTurn,
  languagePt,
  onSetCollapsed,
  onActivateTimeWizard,
}) => {
  if (isCollapsed) {
    return (
      <div className="fixed left-[1.2%] top-[2%] z-30">
        <button
          onClick={() => onSetCollapsed(false)}
          className="bg-[#141210]/95 border border-amber-800/75 hover:border-amber-500 text-amber-200/90 hover:text-amber-100 px-[clamp(8px,1.2vw,12px)] py-[clamp(5px,1vh,8px)] rounded-xl shadow-lg font-mono text-[clamp(8.5px,1.45vh,10.5px)] font-black tracking-wider cursor-pointer transition-all hover:scale-105 active:scale-95 backdrop-blur-md flex items-center gap-1.5"
          title={languagePt ? 'Expandir Inspetor de Cartas' : 'Expand Card Inspector'}
        >
          <PlusIcon className="w-3.5 h-3.5 text-amber-400" />
          <span>{languagePt ? 'INSPETOR' : 'INSPECTOR'}</span>
        </button>
      </div>
    );
  }

  return (
    <aside className="fixed left-[1.2%] top-[2%] bottom-[17%] w-[25%] min-w-[190px] max-w-[356px] z-30 flex flex-col bg-[#141210]/95 border border-amber-900/75 text-stone-200 rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.92)] backdrop-blur-md overflow-hidden">
      {inspectedCard ? (
        (() => {
          const isPlayerOwned =
            p1.monsterZones.some((m) => m?.uid === inspectedCard.uid) ||
            p1.spellTrapZones.some((st) => st?.uid === inspectedCard.uid) ||
            p1.hand.some((c) => c.uid === inspectedCard.uid);
          const isOpponentOwned =
            p2.monsterZones.some((m) => m?.uid === inspectedCard.uid) ||
            p2.spellTrapZones.some((st) => st?.uid === inspectedCard.uid);
          const isFaceDown = inspectedCard.isFaceDown;
          const cardTypeLower = inspectedCard.data.type.toLowerCase();
          const isSpell =
            cardTypeLower.includes('spell') || cardTypeLower.includes('mágic');
          const isTrap =
            cardTypeLower.includes('trap') || cardTypeLower.includes('armadilha');
          const isSpellOrTrap = isSpell || isTrap;

          if (isOpponentOwned && isFaceDown) {
            const titleText = isSpellOrTrap
              ? languagePt
                ? 'Magia/Armadilha Oculta'
                : 'Hidden Spell/Trap'
              : languagePt
              ? 'Carta Oculta do Oponente'
              : 'Opponent Hidden Card';
            const descText = isSpellOrTrap
              ? languagePt
                ? 'Esta carta mágica ou armadilha está virada para baixo no campo do oponente. Seu efeito será ativado no momento oportuno!'
                : 'This spell or trap card is set face-down on the opponent field. Its effect will activate at the right moment!'
              : languagePt
              ? 'Esta carta está virada para baixo no campo do oponente. Seus segredos só serão revelados quando for atacada ou virada!'
              : 'This card is set face-down on the opponent field. Its secrets will remain hidden until attacked or flipped!';

            return (
              <>
                <div className="bg-[#1c1917] border-b border-amber-900/50 px-3 py-1.5 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-xs font-black text-amber-300 truncate">{titleText}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="inline-flex items-center gap-1 text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-[#292524] border border-amber-800/60 text-amber-200">
                      <EyeOffIcon className="w-2.5 h-2.5" />
                      <span>{languagePt ? 'OCULTA' : 'SET'}</span>
                    </span>
                    <button
                      onClick={() => onSetCollapsed(true)}
                      className="text-stone-400 hover:text-stone-100 p-0.5 rounded hover:bg-stone-800/50 cursor-pointer transition-colors"
                      title={languagePt ? 'Recolher Painel' : 'Collapse Panel'}
                      aria-label="Recolher"
                    >
                      <MinusIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-[clamp(6px,1.2vh,10px)] flex flex-col gap-[clamp(6px,1.2vh,10px)]">
                  <div className="w-[74%] max-w-[260px] aspect-[2/2.88] mx-auto shrink-0 rounded-lg overflow-hidden border border-amber-800/60 bg-black/70 shadow-2xl relative">
                    <Card3DShowcase isBack={true} languagePt={languagePt} className="w-full h-full" />
                  </div>

                  <div className="py-1 px-2.5 rounded-lg bg-[#292524] border border-amber-800/50 text-amber-200 font-mono text-[clamp(9px,1.45vh,11px)] font-black text-center shrink-0 inline-flex items-center justify-center gap-1.5">
                    <EyeOffIcon className="w-3 h-3 text-amber-400" />
                    <span>{languagePt ? 'STATUS: SECRETO' : 'STATUS: HIDDEN'}</span>
                  </div>

                  {!isSpellOrTrap && (
                    <div className="grid grid-cols-2 gap-1.5 shrink-0">
                      <div className="px-2 py-1 rounded-lg bg-[#1c1917] border border-stone-700 text-stone-400 font-mono text-[clamp(10px,1.6vh,12px)] font-black flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-[9px]">
                          <SwordsIcon className="w-3 h-3" />
                          <span>ATK</span>
                        </span>
                        <span>???</span>
                      </div>
                      <div className="px-2 py-1 rounded-lg bg-[#1c1917] border border-stone-700 text-stone-400 font-mono text-[clamp(10px,1.6vh,12px)] font-black flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-[9px]">
                          <ShieldIcon className="w-3 h-3" />
                          <span>DEF</span>
                        </span>
                        <span>???</span>
                      </div>
                    </div>
                  )}

                  <div className="bg-[#0f0d0b]/95 p-[clamp(8px,1.4vh,12px)] rounded-lg border border-amber-950/80 text-left shadow-inner">
                    <div className="text-[clamp(10px,1.55vh,12px)] font-bold text-amber-300 mb-1 font-mono">
                      {languagePt ? 'Carta Oculta' : 'Face-Down Card'}
                    </div>
                    <p className="text-[clamp(10px,1.55vh,12px)] text-stone-200 leading-relaxed font-sans">
                      {descText}
                    </p>
                  </div>
                </div>
              </>
            );
          }

          const displayCardName =
            languagePt && inspectedCard.data.namePt
              ? inspectedCard.data.namePt
              : inspectedCard.data.name;
          const displayCardDesc =
            languagePt && inspectedCard.data.descriptionPt
              ? inspectedCard.data.descriptionPt
              : inspectedCard.data.description;
          const attributeLabel = isSpell
            ? languagePt
              ? 'MAGIA'
              : 'SPELL'
            : isTrap
            ? languagePt
              ? 'ARMADILHA'
              : 'TRAP'
            : localizeCardAttribute(inspectedCard.data.attribute || 'MONSTER', languagePt);

          const effectiveAtk = !isSpellOrTrap
            ? isPlayerOwned
              ? session.getEffectiveAttack(inspectedCard, p1, p2)
              : session.getEffectiveAttack(inspectedCard, p2, p1)
            : 0;
          const isBuffed = !isSpellOrTrap && effectiveAtk > inspectedCard.data.attack;
          const effectiveDef = !isSpellOrTrap ? session.getEffectiveDefense(inspectedCard) : 0;
          const isDefBuffed = !isSpellOrTrap && effectiveDef > inspectedCard.data.defense;

          const playerZoneIdx = p1.monsterZones.findIndex((m) => m?.uid === inspectedCard.uid);
          const isPlayerTimeWizardOnField =
            playerZoneIdx !== -1 &&
            (inspectedCard.data.id === '71625222' ||
              inspectedCard.data.name.toLowerCase().includes('time wizard'));
          const canUseTimeWizard =
            isPlayerTimeWizardOnField &&
            isPlayerTurn &&
            (phase === 'MAIN1' || phase === 'MAIN2') &&
            !inspectedCard.hasUsedEffectThisTurn;

          return (
            <>
              <div className="bg-[#1c1917] border-b border-amber-900/50 px-3 py-1.5 flex items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-black text-amber-300 truncate" title={displayCardName}>
                  {displayCardName}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-[#292524] border border-amber-700/60 text-amber-200 uppercase">
                    [{attributeLabel}]
                  </span>
                  <button
                    onClick={() => onSetCollapsed(true)}
                    className="text-stone-400 hover:text-stone-100 p-0.5 rounded hover:bg-stone-800/50 cursor-pointer transition-colors"
                    title={languagePt ? 'Recolher Painel' : 'Collapse Panel'}
                    aria-label="Recolher"
                  >
                    <MinusIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-[clamp(6px,1.2vh,10px)] flex flex-col gap-[clamp(6px,1.2vh,10px)]">
                <div className="w-[74%] max-w-[260px] aspect-[2/2.88] mx-auto shrink-0 rounded-lg overflow-hidden border border-amber-700/70 bg-black/70 shadow-2xl relative">
                  <Card3DShowcase
                    card={inspectedCard.data}
                    languagePt={languagePt}
                    className="w-full h-full"
                  />
                  {isPlayerOwned && isFaceDown && (
                    <div className="pointer-events-none absolute bottom-1.5 left-2 right-2 bg-[#292524]/95 border border-amber-600/80 text-amber-200 text-[9px] font-mono font-black py-0.5 px-1 rounded inline-flex items-center justify-center gap-1">
                      <EyeOffIcon className="w-2.5 h-2.5" />
                      <span>{languagePt ? 'OCULTA' : 'SET'}</span>
                    </div>
                  )}
                </div>

                {!isSpellOrTrap ? (
                  <div className="flex items-center justify-center flex-wrap gap-1 py-1 px-2 rounded-lg bg-[#1c1917] border border-amber-900/60 shadow-inner shrink-0">
                    <span className="text-[clamp(9px,1.45vh,11px)] font-mono font-black text-amber-300 uppercase tracking-wider mr-0.5">
                      {languagePt ? 'NÍVEL' : 'LVL'} {inspectedCard.data.level}
                    </span>
                    <div className="flex items-center gap-0.5 text-amber-400 drop-shadow-[0_1px_3px_rgba(245,158,11,0.6)]">
                      {Array.from({ length: Math.min(12, inspectedCard.data.level || 0) }).map(
                        (_, i) => (
                          <StarIcon
                            key={i}
                            className="w-[clamp(9px,1.5vh,13px)] h-[clamp(9px,1.5vh,13px)]"
                          />
                        )
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    className={`py-1 px-2.5 rounded-lg border font-mono text-[clamp(9.5px,1.5vh,12px)] font-black text-center shrink-0 inline-flex items-center justify-center gap-1.5 ${
                      isSpell
                        ? 'bg-emerald-950/85 border-emerald-700/60 text-emerald-300'
                        : 'bg-red-950/85 border-red-800/60 text-red-200'
                    }`}
                  >
                    {isSpell ? (
                      <SparklesIcon className="w-3.5 h-3.5" />
                    ) : (
                      <BoltIcon className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isSpell
                        ? languagePt
                          ? 'CARTA MÁGICA'
                          : 'SPELL CARD'
                        : languagePt
                        ? 'CARTA ARMADILHA'
                        : 'TRAP CARD'}
                    </span>
                  </div>
                )}

                {!isSpellOrTrap && (
                  <div className="grid grid-cols-2 gap-1.5 shrink-0">
                    <div
                      className={`px-2 py-1 rounded-lg border font-mono text-xs font-black flex items-center justify-between transition-all ${
                        isBuffed
                          ? 'bg-emerald-950/90 border-emerald-600 text-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                          : 'bg-[#1c1917] border-amber-800/60 text-amber-200'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 text-amber-400 font-bold text-[9px]">
                        <SwordsIcon className="w-3 h-3" />
                        <span>ATK</span>
                      </span>
                      <span className="text-[clamp(11px,1.8vh,14px)] font-black tracking-wide inline-flex items-center gap-0.5 tabular-nums">
                        <span>{effectiveAtk}</span>
                        {isBuffed && <ArrowUpIcon className="w-3 h-3 text-emerald-400" />}
                      </span>
                    </div>
                    <div
                      className={`px-2 py-1 rounded-lg border font-mono text-xs font-black flex items-center justify-between transition-all ${
                        isDefBuffed
                          ? 'bg-emerald-950/90 border-emerald-600 text-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                          : 'bg-[#1c1917] border-stone-700 text-stone-200'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 text-stone-400 font-bold text-[9px]">
                        <ShieldIcon className="w-3 h-3" />
                        <span>DEF</span>
                      </span>
                      <span className="text-[clamp(11px,1.8vh,14px)] font-black tracking-wide inline-flex items-center gap-0.5 tabular-nums">
                        <span>{effectiveDef}</span>
                        {isDefBuffed && <ArrowUpIcon className="w-3 h-3 text-emerald-400" />}
                      </span>
                    </div>
                  </div>
                )}

                {!isSpellOrTrap && inspectedCard.equippedCards && inspectedCard.equippedCards.length > 0 && (
                  <div className="px-2 py-1.5 rounded-lg bg-cyan-950/75 border border-cyan-600/70 text-cyan-200 text-[10px] font-mono space-y-0.5 shrink-0">
                    <div className="font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1">
                      <ShieldIcon className="w-3 h-3 text-cyan-400" />
                      <span>
                        {languagePt
                          ? `Equipado (${inspectedCard.equippedCards.length})`
                          : `Equipped (${inspectedCard.equippedCards.length})`}
                      </span>
                    </div>
                    {inspectedCard.equippedCards.map((eq) => (
                      <div key={eq.uid} className="flex items-center justify-between text-[9.5px] text-cyan-100/90">
                        <span className="truncate">{eq.namePt || eq.name}</span>
                        <span className="text-emerald-300 font-bold shrink-0">+{eq.atkBonus}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="bg-[#0f0d0b]/95 p-[clamp(8px,1.4vh,12px)] rounded-lg border border-amber-950/80 text-left flex flex-col justify-between gap-2 shadow-inner">
                  <div>
                    <div className="text-[clamp(9.5px,1.5vh,12px)] font-bold text-amber-300 mb-1 font-mono">
                      {inspectedCard.data.race
                        ? localizeCardRace(inspectedCard.data.race, languagePt)
                        : formatCardType(inspectedCard.data.type, languagePt)}
                    </div>
                    <p className="text-[clamp(9.5px,1.5vh,12px)] text-stone-200 leading-relaxed font-sans">
                      {displayCardDesc}
                    </p>
                  </div>

                  {isPlayerTimeWizardOnField && (
                    <div className="pt-1.5 border-t border-stone-800 shrink-0">
                      <button
                        onClick={() => onActivateTimeWizard(playerZoneIdx)}
                        disabled={!canUseTimeWizard}
                        className={`w-full py-1.5 px-2.5 rounded-lg font-serif font-black text-[clamp(9.5px,1.5vh,12px)] tracking-wider uppercase transition-all shadow-lg flex items-center justify-center gap-1.5 ${
                          canUseTimeWizard
                            ? 'bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 border border-amber-300 cursor-pointer'
                            : 'bg-[#292524] text-stone-500 border border-stone-700 cursor-not-allowed opacity-60'
                        }`}
                      >
                        <ClockIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {inspectedCard.hasUsedEffectThisTurn
                            ? 'Roleta Já Utilizada'
                            : 'Girar Roleta do Tempo'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </>
          );
        })()
      ) : (
        <>
          <div className="bg-[#1c1917] border-b border-amber-900/50 px-3 py-1.5 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-black text-amber-300 truncate">
              {languagePt ? 'Inspetor de Cartas' : 'Card Inspector'}
            </span>
            <button
              onClick={() => onSetCollapsed(true)}
              className="text-stone-400 hover:text-stone-100 p-0.5 rounded hover:bg-stone-800/50 cursor-pointer transition-colors"
              title={languagePt ? 'Recolher Painel' : 'Collapse Panel'}
              aria-label="Recolher"
            >
              <MinusIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-[clamp(6px,1.2vh,10px)] flex flex-col gap-[clamp(6px,1.2vh,10px)]">
            <div className="w-[74%] max-w-[260px] aspect-[2/2.88] mx-auto shrink-0 rounded-lg overflow-hidden border border-amber-800/50 bg-black/60 shadow-2xl relative">
              <Card3DShowcase isBack={true} languagePt={languagePt} className="w-full h-full" />
            </div>
            <div className="py-1 px-2.5 rounded-lg bg-[#292524] border border-amber-800/50 text-amber-300 font-mono text-[clamp(9.5px,1.5vh,11.5px)] font-black text-center shrink-0 inline-flex items-center justify-center gap-1.5">
              <MillenniumEyeIcon className="w-4 h-3 text-amber-400" />
              <span>GRIMOIRE TÁTICO</span>
            </div>
            <div className="bg-[#0f0d0b]/95 p-[clamp(8px,1.4vh,12px)] rounded-lg border border-amber-950/80 text-left space-y-2 shadow-inner">
              <p className="text-[clamp(9.5px,1.5vh,12px)] text-stone-300 leading-relaxed font-sans">
                {languagePt
                  ? 'Toque ou passe o cursor em qualquer carta 3D na mão ou no campo para inspecionar seus atributos e efeitos.'
                  : 'Tap or hover any 3D card in your hand or on the field to inspect its stats and effects.'}
              </p>
              <div className="pt-1.5 border-t border-stone-800/80 text-[clamp(9px,1.4vh,11px)] text-stone-300 space-y-1 font-mono">
                <div className="font-bold text-amber-400/90 mb-0.5 inline-flex items-center gap-1">
                  <LayersIcon className="w-3 h-3" />
                  <span>{languagePt ? 'Resumo do Campo' : 'Field Summary'}</span>
                </div>
                <div className="truncate">
                  {p1.nickname}: {languagePt ? 'Mão' : 'Hand'} {p1.hand.length} • Deck{' '}
                  {p1.deck.length} • {languagePt ? 'Cem.' : 'GY'} {p1.graveyard.length}
                </div>
                <div className="truncate">
                  {p2.nickname}: {languagePt ? 'Mão' : 'Hand'} {p2.hand.length} • Deck{' '}
                  {p2.deck.length} • {languagePt ? 'Cem.' : 'GY'} {p2.graveyard.length}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </aside>
  );
};
