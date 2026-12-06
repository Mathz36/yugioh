import React, { useEffect, useState } from 'react';
import { DEFAULT_SUMMONER_ICON_ID } from './profile.types';
import { resolveSummonerIconImageUrl } from './profile.validator';
import {
  MillenniumEyeIcon,
  SwordsIcon,
  ShieldIcon,
  FlameIcon,
  SparklesIcon,
  TrophyIcon,
  UserIcon,
} from '../../shared/icons';

export interface SummonerAvatarProps {
  iconId?: string | null;
  imageUrl?: string | null;
  nickname?: string;
  sizeClassName?: string;
  borderClassName?: string;
  className?: string;
  selected?: boolean;
  title?: string;
}

interface PresetVisualStyle {
  bgClass: string;
  iconColorClass: string;
  renderIcon: (className: string) => React.ReactNode;
}

const PRESET_ICON_STYLES: Record<string, PresetVisualStyle> = {
  'yami-yugi': {
    bgClass: 'bg-gradient-to-br from-amber-900/70 via-[#292218] to-[#141210]',
    iconColorClass: 'text-amber-300',
    renderIcon: (cls) => <MillenniumEyeIcon className={cls} />,
  },
  'seto-kaiba': {
    bgClass: 'bg-gradient-to-br from-stone-700/70 via-[#262320] to-[#141210]',
    iconColorClass: 'text-amber-200',
    renderIcon: (cls) => <SwordsIcon className={cls} />,
  },
  'dark-magician': {
    bgClass: 'bg-gradient-to-br from-amber-800/55 via-[#1f2428] to-[#141210]',
    iconColorClass: 'text-amber-300',
    renderIcon: (cls) => <SparklesIcon className={cls} />,
  },
  'blue-eyes-white-dragon': {
    bgClass: 'bg-gradient-to-br from-stone-700/75 via-[#1c2329] to-[#141210]',
    iconColorClass: 'text-amber-200',
    renderIcon: (cls) => <ShieldIcon className={cls} />,
  },
  'slifer-the-sky-dragon': {
    bgClass: 'bg-gradient-to-br from-red-900/75 via-[#2a1715] to-[#141210]',
    iconColorClass: 'text-amber-400',
    renderIcon: (cls) => <FlameIcon className={cls} />,
  },
  'obelisk-the-tormentor': {
    bgClass: 'bg-gradient-to-br from-stone-800/80 via-[#1a222b] to-[#141210]',
    iconColorClass: 'text-amber-300',
    renderIcon: (cls) => <ShieldIcon className={cls} />,
  },
  'winged-dragon-of-ra': {
    bgClass: 'bg-gradient-to-br from-yellow-700/70 via-[#2b2214] to-[#141210]',
    iconColorClass: 'text-amber-200',
    renderIcon: (cls) => <TrophyIcon className={cls} />,
  },
};

/**
 * League-of-Legends inspired Summoner Icon avatar frame.
 * Renders the crisp pixel-art icon from Supabase Storage (or bundled fallback),
 * falling back seamlessly to a vector emblem if an image fails to load.
 */
export const SummonerAvatar: React.FC<SummonerAvatarProps> = ({
  iconId = DEFAULT_SUMMONER_ICON_ID,
  imageUrl = null,
  nickname = 'Duelista',
  sizeClassName = 'w-11 h-11',
  borderClassName,
  className = '',
  selected = false,
  title,
}) => {
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  const resolvedImageUrl = resolveSummonerIconImageUrl(iconId, imageUrl);

  useEffect(() => {
    setImageLoadFailed(false);
  }, [resolvedImageUrl, iconId]);

  const shouldRenderImage = Boolean(resolvedImageUrl && !imageLoadFailed);
  const preset = PRESET_ICON_STYLES[iconId || DEFAULT_SUMMONER_ICON_ID];

  const resolvedBorder = selected
    ? 'border-amber-400 ring-2 ring-amber-400/50 shadow-[0_0_18px_rgba(245,158,11,0.45)]'
    : borderClassName || 'border-amber-700/80';

  return (
    <div
      title={title || nickname}
      className={`relative rounded-xl overflow-hidden flex items-center justify-center shrink-0 select-none shadow-inner border-2 transition-all ${sizeClassName} ${resolvedBorder} ${
        shouldRenderImage ? 'bg-[#1c1917]' : preset?.bgClass || 'bg-[#292524]'
      } ${className}`}
    >
      {/* Subtle inner metallic ring */}
      <div className="pointer-events-none absolute inset-[1px] rounded-[9px] border border-amber-300/20 z-10" />

      {shouldRenderImage && resolvedImageUrl ? (
        <img
          src={resolvedImageUrl}
          alt={title || nickname}
          loading="lazy"
          decoding="async"
          style={{ imageRendering: 'pixelated' }}
          onError={() => setImageLoadFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : preset ? (
        <span className={`${preset.iconColorClass} drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]`}>
          {preset.renderIcon('w-[58%] h-[58%] mx-auto')}
        </span>
      ) : (
        <UserIcon className="w-[55%] h-[55%] text-amber-300" />
      )}
    </div>
  );
};
