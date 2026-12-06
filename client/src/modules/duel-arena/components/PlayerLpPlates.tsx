import React from 'react';
import { KAIBA_BOT_ICON_ID, SummonerAvatar } from '../../profile';
import { BotIcon, ShieldIcon } from '../../../shared/icons';
import type {
  FloatingDamageState,
  FloatingHealState,
  TargetHitZoneState,
} from '../playmat.types';

export interface PlayerLpPlatesProps {
  playerId: string;
  playerNickname: string;
  playerLifePoints: number;
  playerSummonerIconId: string | null;
  playerAvatarUrl: string | null;
  opponentNickname: string;
  opponentLifePoints: number;
  opponentSummonerIconId?: string | null;
  opponentAvatarUrl: string | null;
  wabokuActiveForPlayerId: string | null;
  targetHitZone: TargetHitZoneState | null;
  floatingHeal: FloatingHealState | null;
  floatingDamage: FloatingDamageState | null;
  playerLpRef: React.RefObject<HTMLDivElement>;
  opponentLpRef: React.RefObject<HTMLDivElement>;
  languagePt: boolean;
}

export const PlayerLpPlates: React.FC<PlayerLpPlatesProps> = ({
  playerId,
  playerNickname,
  playerLifePoints,
  playerSummonerIconId,
  playerAvatarUrl,
  opponentNickname,
  opponentLifePoints,
  opponentSummonerIconId = KAIBA_BOT_ICON_ID,
  opponentAvatarUrl,
  wabokuActiveForPlayerId,
  targetHitZone,
  floatingHeal,
  floatingDamage,
  playerLpRef,
  opponentLpRef,
  languagePt,
}) => (
  <>
    {/* Opponent LP Plate (Top-Right) */}
    <div
      ref={opponentLpRef}
      className={`fixed top-[2%] right-[1.2%] z-30 bg-[#161212]/95 border-2 border-red-900/75 rounded-bl-2xl rounded-tr-lg px-[clamp(8px,1.2vw,16px)] py-[clamp(3px,0.75vh,7px)] shadow-[0_4px_25px_rgba(0,0,0,0.9)] flex items-center gap-[clamp(6px,0.9vw,12px)] backdrop-blur-md max-w-[34%] ${
        targetHitZone && !targetHitZone.isPlayer && targetHitZone.zoneIndex === null
          ? 'anim-camera-shake border-red-500'
          : ''
      }`}
    >
      {targetHitZone && !targetHitZone.isPlayer && targetHitZone.zoneIndex === null && (
        <div className="pointer-events-none absolute inset-0 rounded-bl-2xl rounded-tr-lg border-2 border-red-400 anim-impact-ring" />
      )}

      {floatingHeal && floatingHeal.isPlayer === false && (
        <div className="absolute -bottom-[clamp(24px,5vh,36px)] left-1/2 z-50 pointer-events-none anim-damage-float whitespace-nowrap">
          <span className="text-[clamp(1rem,3.4vh,1.9rem)] font-mono font-black text-emerald-400 drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
            +{floatingHeal.amount} LP
          </span>
        </div>
      )}

      {floatingDamage && !floatingDamage.isPlayer && (
        <div className="absolute -bottom-[clamp(24px,5vh,36px)] left-1/2 z-50 pointer-events-none anim-damage-float whitespace-nowrap">
          <span className="text-[clamp(1.1rem,3.8vh,2.25rem)] font-mono font-black text-red-500 drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
            -{floatingDamage.amount}
          </span>
        </div>
      )}

      <div className="flex flex-col items-end text-right min-w-0">
        <div className="flex items-center gap-1 max-w-full">
          <span className="inline-flex items-center gap-0.5 text-[clamp(7px,1.2vh,9px)] font-mono font-black px-1 py-0.2 bg-[#291d1d] border border-red-800/80 text-red-200 rounded uppercase shrink-0">
            <BotIcon className="w-2.5 h-2.5" />
            <span>BOT</span>
          </span>
          <span className="text-[clamp(9px,1.55vh,12px)] font-bold text-stone-200 tracking-wide truncate max-w-[clamp(75px,12vw,145px)]">
            {opponentNickname}
          </span>
        </div>
        <div className="flex items-baseline mt-0.5 leading-none">
          <span className="text-[clamp(8.5px,1.45vh,12px)] font-black text-red-400/90 mr-1 font-mono">
            LP
          </span>
          <span className="text-[clamp(1.05rem,3.4vh,1.9rem)] font-black font-mono text-stone-100 tracking-tight tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,1)]">
            {opponentLifePoints}
          </span>
        </div>
      </div>

      {opponentSummonerIconId === null && !opponentAvatarUrl ? (
        <div
          title={opponentNickname}
          className="relative rounded-xl overflow-hidden flex items-center justify-center shrink-0 select-none shadow-inner border-2 border-red-800/85 bg-gradient-to-br from-red-950/90 via-[#261717] to-[#141210] w-[clamp(28px,5.4vh,46px)] h-[clamp(28px,5.4vh,46px)]"
        >
          <div className="pointer-events-none absolute inset-[1px] rounded-[9px] border border-amber-300/20 z-10" />
          <span className="font-serif font-black text-amber-300 text-[clamp(11px,2.1vh,16px)] tracking-wider uppercase">
            {opponentNickname.trim().slice(0, 2)}
          </span>
        </div>
      ) : (
        <SummonerAvatar
          iconId={opponentSummonerIconId}
          imageUrl={opponentAvatarUrl}
          nickname={opponentNickname}
          sizeClassName="w-[clamp(28px,5.4vh,46px)] h-[clamp(28px,5.4vh,46px)]"
          borderClassName="border-red-800/85"
        />
      )}
    </div>

    {/* Player LP Plate (Bottom-Left) */}
    <div
      ref={playerLpRef}
      className={`fixed bottom-[2%] left-[1.2%] z-30 bg-[#141210]/95 border-2 rounded-tr-2xl rounded-bl-lg px-[clamp(8px,1.2vw,16px)] py-[clamp(3px,0.75vh,7px)] shadow-[0_4px_25px_rgba(0,0,0,0.9)] flex items-center gap-[clamp(6px,0.9vw,12px)] backdrop-blur-md max-w-[34%] ${
        wabokuActiveForPlayerId === playerId
          ? 'border-amber-300 anim-sacred-pulse'
          : 'border-amber-800/80'
      } ${
        targetHitZone && targetHitZone.isPlayer && targetHitZone.zoneIndex === null
          ? 'anim-camera-shake border-red-500'
          : ''
      }`}
    >
      {targetHitZone && targetHitZone.isPlayer && targetHitZone.zoneIndex === null && (
        <div className="pointer-events-none absolute inset-0 rounded-tr-2xl rounded-bl-lg border-2 border-red-400 anim-impact-ring" />
      )}

      {floatingHeal && floatingHeal.isPlayer !== false && (
        <div className="absolute -top-[clamp(24px,5vh,36px)] left-1/2 z-50 pointer-events-none anim-damage-float whitespace-nowrap">
          <span className="text-[clamp(1rem,3.4vh,1.9rem)] font-mono font-black text-emerald-400 drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
            +{floatingHeal.amount} LP
          </span>
        </div>
      )}

      {floatingDamage && floatingDamage.isPlayer && (
        <div className="absolute -top-[clamp(24px,5vh,36px)] left-1/2 z-50 pointer-events-none anim-damage-float whitespace-nowrap">
          <span className="text-[clamp(1.1rem,3.8vh,2.25rem)] font-mono font-black text-red-500 drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
            -{floatingDamage.amount}
          </span>
        </div>
      )}

      <SummonerAvatar
        iconId={playerSummonerIconId}
        imageUrl={playerAvatarUrl}
        nickname={playerNickname}
        sizeClassName="w-[clamp(28px,5.4vh,46px)] h-[clamp(28px,5.4vh,46px)]"
      />

      <div className="flex flex-col items-start text-left min-w-0">
        <div className="flex items-center gap-1 max-w-full">
          <span className="text-[clamp(9px,1.55vh,12px)] font-bold text-stone-200 tracking-wide truncate max-w-[clamp(75px,12vw,145px)]">
            {playerNickname}
          </span>
          {wabokuActiveForPlayerId === playerId && (
            <span
              className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-amber-950/90 border border-amber-400/80 text-amber-200 text-[clamp(7px,1.15vh,8.5px)] font-mono font-black uppercase shrink-0"
              title={languagePt ? 'Waboku: Proteção Sagrada Ativa' : 'Waboku: Sacred Shield Active'}
            >
              <ShieldIcon className="w-2.5 h-2.5 text-amber-300" />
              <span>WABOKU</span>
            </span>
          )}
        </div>
        <div className="flex items-baseline mt-0.5 leading-none">
          <span className="text-[clamp(8.5px,1.45vh,12px)] font-black text-amber-400 mr-1 font-mono">
            LP
          </span>
          <span className="text-[clamp(1.05rem,3.4vh,1.9rem)] font-black font-mono text-stone-100 tracking-tight tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,1)]">
            {playerLifePoints}
          </span>
        </div>
      </div>
    </div>
  </>
);
