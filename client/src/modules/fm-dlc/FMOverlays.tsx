import React, { useEffect, useRef, useState } from 'react';
import type { CardInstance } from '@duel/duel-types';
import type { FusionCurrent, FusionSuccess } from '../../../../src/modules/fm-dlc/fusion';
import { fmRecordToCardData, type FMCardRecord } from '../../../../src/modules/fm-dlc/fm-database';
import { createInstance } from '../../../../src/modules/fm-dlc/deck-generator';
import { getGuardianStarRelations, type GuardianStar } from '../../../../src/modules/fm-dlc/guardian-stars';
import { FMCardFace, STAR_LABELS_PT, StarChip, cardKindLabelPt } from './FMCardFace';

const panelButton = 'rounded-lg border border-amber-700/70 bg-[#2b2115] px-3 py-2 text-[11px] font-black uppercase tracking-wider text-amber-100 transition hover:border-amber-400 hover:bg-[#48331a] disabled:cursor-not-allowed disabled:opacity-40';
const choiceButton = (active: boolean) => `rounded-lg border px-3 py-2 text-[11px] font-black uppercase tracking-wider transition ${active ? 'border-amber-300 bg-[#5a3d17] text-amber-50 shadow-[0_0_12px_rgba(251,191,36,0.35)]' : 'border-amber-900/70 bg-[#1d150d] text-amber-200/70 hover:border-amber-600'}`;

export const recordToInstance = (record: FMCardRecord, uid: string): CardInstance =>
  createInstance(fmRecordToCardData(record), uid);

/* ------------------------------------------------------------------ */
/* Placement: position, face-down and Guardian Star after picking a zone */
/* ------------------------------------------------------------------ */

export interface PlacementChoice {
  position: 'ATTACK' | 'DEFENSE';
  faceDown: boolean;
  guardianStar?: GuardianStar;
}

const PREVIEW_CARD_WIDTH = 168;

/**
 * Card preview for the placement dialog that follows the chosen options:
 * it flips to its back when set face-down and turns sideways in Defense.
 */
const PlacementPreview: React.FC<{
  card: CardInstance;
  stars: GuardianStar[];
  activeStar?: GuardianStar;
  faceDown: boolean;
  defense: boolean;
}> = ({ card, stars, activeStar, faceDown, defense }) => {
  // A square box fits the card both upright and sideways.
  const box = Math.round(PREVIEW_CARD_WIDTH * 1.02 + 64);
  return (
    <div className="relative mx-auto flex shrink-0 items-center justify-center" style={{ width: box, height: box, perspective: 900 }}>
      <div
        className="relative transition-transform duration-500 ease-out"
        style={{ transformStyle: 'preserve-3d', transform: `rotateZ(${defense ? -90 : 0}deg) rotateY(${faceDown ? 180 : 0}deg)` }}
      >
        <div style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
          <FMCardFace card={card} stars={stars} activeStar={activeStar} width={PREVIEW_CARD_WIDTH} />
        </div>
        <div className="absolute inset-0" style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
          <FMCardFace card={card} faceDown width={PREVIEW_CARD_WIDTH} className="h-full" />
        </div>
      </div>
      <span className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-800/70 bg-black/70 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-amber-200">
        {defense ? 'Defesa' : 'Ataque'}{faceDown ? ' · virada' : ''}
      </span>
    </div>
  );
};

export const FMPlacementDialog: React.FC<{
  card: CardInstance;
  stars: GuardianStar[];
  isMonster: boolean;
  allowFaceDown: boolean;
  allowCancel: boolean;
  title: string;
  confirmLabel?: string;
  onConfirm: (choice: PlacementChoice) => void;
  onCancel: () => void;
}> = ({ card, stars, isMonster, allowFaceDown, allowCancel, title, confirmLabel = 'Confirmar', onConfirm, onCancel }) => {
  const [position, setPosition] = useState<'ATTACK' | 'DEFENSE'>('ATTACK');
  const [faceDown, setFaceDown] = useState(false);
  const [star, setStar] = useState<GuardianStar | undefined>(stars[0]);

  return (
    <div className="pointer-events-auto absolute inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 backdrop-blur-[2px] fm-fade">
      <div className="fm-pop flex w-full max-w-xl flex-col gap-4 rounded-2xl border border-amber-700/70 bg-[#17110b]/95 p-4 shadow-2xl sm:flex-row">
        <PlacementPreview card={card} stars={stars} activeStar={star} faceDown={faceDown} defense={isMonster && position === 'DEFENSE'} />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.3em] text-amber-500">{title}</p>
            <h3 className="font-serif text-xl font-black text-amber-100">{card.data.name}</h3>
            <p className="text-[11px] text-stone-400">{cardKindLabelPt(card)}{card.data.race ? ` · ${card.data.race}` : ''}{card.data.level ? ` · Nível ${card.data.level}` : ''}</p>
          </div>

          {isMonster && (
            <div>
              <p className="mb-1 text-[9px] font-bold uppercase tracking-widest text-stone-500">Posição</p>
              <div className="flex gap-2">
                <button className={choiceButton(position === 'ATTACK' && !faceDown)} onClick={() => { setPosition('ATTACK'); setFaceDown(false); }}>Ataque</button>
                <button className={choiceButton(position === 'DEFENSE')} onClick={() => setPosition('DEFENSE')}>Defesa</button>
              </div>
            </div>
          )}

          {allowFaceDown && (
            <div>
              <p className="mb-1 text-[9px] font-bold uppercase tracking-widest text-stone-500">{isMonster ? 'Face' : 'Uso'}</p>
              <div className="flex gap-2">
                <button className={choiceButton(!faceDown)} onClick={() => setFaceDown(false)}>{isMonster ? 'Para cima' : 'Ativar agora'}</button>
                <button className={choiceButton(faceDown)} onClick={() => { setFaceDown(true); if (isMonster) setPosition('DEFENSE'); }}>{isMonster ? 'Para baixo' : 'Baixar'}</button>
              </div>
            </div>
          )}

          {isMonster && stars.length > 0 && (
            <div>
              <p className="mb-1 text-[9px] font-bold uppercase tracking-widest text-stone-500">Guardian Star</p>
              <div className="grid grid-cols-2 gap-2">
                {stars.map((option) => {
                  const relation = getGuardianStarRelations(option);
                  return (
                    <button key={option} className={`${choiceButton(star === option)} flex flex-col items-start gap-1 normal-case tracking-normal`} onClick={() => setStar(option)}>
                      <StarChip star={option} active={star === option} size="md" />
                      <span className="text-[10px] font-semibold text-stone-400">Vence {STAR_LABELS_PT[relation.beats]} · perde p/ {STAR_LABELS_PT[relation.losesTo]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-auto flex justify-end gap-2">
            {allowCancel && <button className={panelButton} onClick={onCancel}>Voltar</button>}
            <button className={`${panelButton} border-amber-400 bg-[#5a3d17]`} onClick={() => onConfirm({ position, faceDown, guardianStar: isMonster ? star : undefined })}>{confirmLabel}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Fusion sequence animation (driven by the engine's resolution steps) */
/* ------------------------------------------------------------------ */

const STEP_MS = 1150;

export const FMFusionAnimation: React.FC<{
  materials: CardInstance[];
  resolution: FusionSuccess;
  onDone: () => void;
  title?: string;
}> = ({ materials, resolution, onDone, title = 'Fusão' }) => {
  const [stepIndex, setStepIndex] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (stepIndex >= resolution.steps.length) {
      const timer = window.setTimeout(() => doneRef.current(), 700);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => setStepIndex((value) => value + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [stepIndex, resolution.steps.length]);

  const finished = stepIndex >= resolution.steps.length;
  const step = resolution.steps[Math.min(stepIndex, resolution.steps.length - 1)];
  const toCard = (item: FusionCurrent, key: string) =>
    item.source === 'MATERIAL' ? materials[item.materialIndex] : recordToInstance(item.card, key);
  const isSecond = (item: FusionCurrent) => item.source === 'MATERIAL' && item.materialIndex === step.secondIndex;
  // Left: the running card that meets the next material on the right.
  const firstItem: FusionCurrent = step.kind === 'FUSED'
    ? step.first
    : step.kind === 'EQUIPPED'
    ? (isSecond(step.target) ? { source: 'MATERIAL', materialIndex: step.equipIndex, card: step.target.card } : step.target)
    : (isSecond(step.discarded) ? step.kept : step.discarded);
  const firstCard = toCard(firstItem, `anim-r-${stepIndex}`);
  // The card that goes away in this step (equip used up, or failed card discarded).
  const leavingIsFirst = step.kind === 'EQUIPPED' ? step.equipIndex !== step.secondIndex : step.kind === 'FAILED' && !isSecond(step.discarded);
  const leavingCard = step.kind === 'FAILED' ? toCard(step.discarded, `anim-d-${stepIndex}`) : null;
  const secondCard = materials[step.secondIndex];
  const finalCard = resolution.final.source === 'MATERIAL'
    ? materials[resolution.final.materialIndex]
    : recordToInstance(resolution.final.card, 'anim-final');
  const queueLeft = materials.slice(step.secondIndex + 1);

  return (
    <div className="ygo-fusion-overlay pointer-events-auto absolute inset-0 z-[55] flex flex-col items-center justify-center bg-black/70 backdrop-blur-[2px] fm-fade">
      <p className="mb-4 text-[10px] font-black uppercase tracking-[0.4em] text-amber-400">{title}</p>
      {!finished ? (
        <div key={stepIndex} className="relative flex items-center gap-6">
          <div className={step.kind === 'FUSED' ? 'fm-merge-left' : leavingIsFirst ? 'fm-sink' : ''} style={{ animationDelay: '420ms' }}>
            <FMCardFace card={firstCard} width={150} />
          </div>
          <span className="font-serif text-3xl font-black text-amber-300">+</span>
          <div className={step.kind === 'FUSED' ? 'fm-merge-right' : leavingIsFirst ? '' : 'fm-sink'} style={{ animationDelay: '420ms' }}>
            <FMCardFace card={secondCard} width={150} />
          </div>
          {step.kind !== 'FAILED' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="fm-flash h-40 w-40 rounded-full bg-amber-200/80 blur-xl" style={{ animationDelay: '820ms' }} />
            </div>
          )}
          <p className="absolute -bottom-10 left-0 right-0 text-center text-sm font-bold text-amber-100">
            {step.kind === 'FUSED'
              ? 'Combinando...'
              : step.kind === 'EQUIPPED'
              ? `Equipamento: +${step.bonus} ATK/DEF`
              : `Sem combinação: ${leavingCard?.data.name} vai para o cemitério`}
          </p>
        </div>
      ) : (
        <div className="ygo-fusion-result flex flex-col items-center gap-3">
          <div className="fm-pop"><FMCardFace card={finalCard} width={190} stars={resolution.final.card.guardianStars} /></div>
          <p className="text-sm font-bold text-amber-100">{resolution.fused ? `Resultado: ${finalCard.data.name}` : `${finalCard.data.name} permanece`}
            {resolution.equipBonus > 0 && ` (+${resolution.equipBonus})`}</p>
        </div>
      )}
      {!finished && queueLeft.length > 0 && (
        <div className="mt-14 flex items-center gap-2 opacity-70">
          <span className="text-[9px] uppercase tracking-widest text-stone-400">Na fila</span>
          {queueLeft.map((card) => <FMCardFace key={card.uid} card={card} width={60} />)}
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Rival card reveal (CPU plays a card face-up)                        */
/* ------------------------------------------------------------------ */

export const FMCardReveal: React.FC<{ card: CardInstance; caption: string; stars?: GuardianStar[]; activeStar?: GuardianStar }> = ({ card, caption, stars, activeStar }) => (
  <div className="pointer-events-none absolute inset-0 z-[52] flex flex-col items-center justify-center bg-black/45 fm-fade">
    <p className="mb-3 text-[11px] font-black uppercase tracking-[0.35em] text-rose-300">{caption}</p>
    <div className="fm-pop"><FMCardFace card={card} width={180} stars={stars} activeStar={activeStar} /></div>
    <p className="mt-3 font-serif text-lg font-black text-amber-100">{card.data.name}</p>
  </div>
);

/* ------------------------------------------------------------------ */
/* Battle comparison with Guardian Star bonus                          */
/* ------------------------------------------------------------------ */

export interface BattleOverlayData {
  attacker: CardInstance;
  attackerStar?: GuardianStar;
  defender: CardInstance | null;
  defenderStar?: GuardianStar;
  attackerPower: number;
  defenderPower: number;
  attackerStarBonus: number;
  defenderStarBonus: number;
  defenderPosition: 'ATTACK' | 'DEFENSE' | null;
  attackerIsPlayer: boolean;
}

export const FMBattleOverlay: React.FC<{ data: BattleOverlayData }> = ({ data }) => {
  const { attacker, defender } = data;
  const attackerWins = defender ? data.attackerPower > data.defenderPower : true;
  const tie = defender ? data.attackerPower === data.defenderPower : false;
  const verdict = !defender
    ? `Ataque direto: ${data.attackerPower}`
    : tie
      ? (data.defenderPosition === 'ATTACK' ? 'Empate: os dois são destruídos' : 'A defesa resiste')
      : attackerWins
        ? `${attacker.data.name} vence`
        : `${defender.data.name} vence`;

  const side = (card: CardInstance, star: GuardianStar | undefined, power: number, bonus: number, label: string, alignRight: boolean) => (
    <div className={`flex flex-col items-center gap-2 ${alignRight ? 'fm-rise' : 'fm-rise'}`}>
      <span className="text-[9px] font-black uppercase tracking-[0.3em] text-stone-400">{label}</span>
      <div className="relative">
        <FMCardFace card={card} width={132} stars={star ? [star] : []} activeStar={star} />
        {bonus > 0 && (
          <span className="fm-bonus absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-900/90 px-2 py-0.5 font-mono text-sm font-black text-emerald-100" style={{ animationDelay: '250ms' }}>
            +{bonus}
          </span>
        )}
      </div>
      <span className="font-mono text-2xl font-black text-amber-50">{power}</span>
    </div>
  );

  return (
    <div className="pointer-events-none absolute inset-x-0 top-[18%] z-[50] flex justify-center fm-fade">
      <div className="ygo-battle-panel flex flex-col items-center gap-3 rounded-2xl border border-amber-800/70 bg-[#120d08]/90 px-6 py-4 shadow-2xl backdrop-blur">
        <div className="flex items-end gap-6">
          {side(attacker, data.attackerStar, data.attackerPower, data.attackerStarBonus, data.attackerIsPlayer ? 'Seu ataque' : 'Ataque rival', false)}
          <span className="ygo-battle-vs mb-10 font-serif text-2xl font-black text-rose-300">VS</span>
          {defender
            ? side(defender, data.defenderStar, data.defenderPower, data.defenderStarBonus, data.defenderPosition === 'DEFENSE' ? 'Defesa' : 'Ataque', true)
            : <div className="mb-10 w-32 text-center font-serif text-lg font-black text-rose-200">{data.attackerIsPlayer ? 'LP rival' : 'Seu LP'}</div>}
        </div>
        <p className="font-serif text-base font-black text-amber-200">{verdict}</p>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Animated life points                                                */
/* ------------------------------------------------------------------ */

export const FMLifePoints: React.FC<{ value: number; label: string; tone: 'player' | 'rival' }> = ({ value, label, tone }) => {
  const [shown, setShown] = useState(value);
  const [delta, setDelta] = useState<{ amount: number; key: number } | null>(null);
  const previous = useRef(value);

  useEffect(() => {
    const from = previous.current;
    previous.current = value;
    if (from === value) return;
    setDelta({ amount: value - from, key: Date.now() });
    const started = performance.now();
    const duration = 700;
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      setShown(Math.round(from + (value - from) * progress));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  const ratio = Math.max(0, Math.min(1, shown / 8000));
  const color = tone === 'player' ? 'from-emerald-500 to-emerald-300' : 'from-rose-600 to-rose-400';
  return (
    <div className={`relative w-28 sm:w-36 ${delta && delta.amount < 0 ? 'fm-shake' : ''}`} key={delta?.key}>
      <div className="flex items-baseline justify-between">
        <span className="text-[8px] uppercase tracking-widest text-stone-500">{label}</span>
        <span className={`font-mono text-base font-black sm:text-xl ${tone === 'player' ? 'text-emerald-200' : 'text-rose-200'}`}>{shown.toLocaleString('pt-BR')}</span>
      </div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-black/60">
        <div className={`h-full rounded-full bg-gradient-to-r ${color} transition-[width] duration-700`} style={{ width: `${ratio * 100}%` }} />
      </div>
      {delta && (
        <span className={`fm-lp-delta pointer-events-none absolute -bottom-5 right-0 font-mono text-sm font-black ${delta.amount < 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
          {delta.amount > 0 ? '+' : ''}{delta.amount}
        </span>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Card detail panel                                                   */
/* ------------------------------------------------------------------ */

export interface CardDetailData {
  card: CardInstance;
  hidden: boolean;
  stars: GuardianStar[];
  activeStar?: GuardianStar;
  attack?: number;
  defense?: number;
  owner: 'Mão' | 'Seu campo' | 'Campo rival';
  battleHint?: string;
}

export const FMCardDetail: React.FC<{ data: CardDetailData | null }> = ({ data }) => {
  if (!data) {
    return (
      <div className="rounded-xl border border-amber-900/40 bg-black/55 p-3 text-[10px] leading-relaxed text-stone-500 backdrop-blur">
        Passe o mouse sobre uma carta para ver os detalhes.
      </div>
    );
  }
  const { card } = data;
  return (
    <div className="fm-fade rounded-xl border border-amber-900/60 bg-[#110c08]/90 p-3 shadow-xl backdrop-blur">
      <p className="mb-2 text-[8px] font-black uppercase tracking-[0.3em] text-amber-500">{data.owner}</p>
      <FMCardFace card={card} width={176} faceDown={data.hidden} stars={data.hidden ? [] : data.stars} activeStar={data.activeStar} attack={data.attack} defense={data.defense} className="mx-auto" />
      {!data.hidden && (
        <div className="mt-2 space-y-1 text-[10px] text-stone-400">
          <p>{cardKindLabelPt(card)}{card.data.race ? ` · ${card.data.race}` : ''}{card.data.level ? ` · Nível ${card.data.level}` : ''}</p>
          {data.activeStar && (
            <p>
              Estrela ativa: <span className="font-bold text-amber-200">{STAR_LABELS_PT[data.activeStar]}</span>
              {' '}(vence {STAR_LABELS_PT[getGuardianStarRelations(data.activeStar).beats]}, perde p/ {STAR_LABELS_PT[getGuardianStarRelations(data.activeStar).losesTo]})
            </p>
          )}
          {data.battleHint && <p className="rounded-md border border-amber-800/50 bg-amber-950/40 px-2 py-1 font-bold text-amber-100">{data.battleHint}</p>}
          {card.data.description && <p className="line-clamp-3 italic text-stone-500">{card.data.description}</p>}
        </div>
      )}
    </div>
  );
};
