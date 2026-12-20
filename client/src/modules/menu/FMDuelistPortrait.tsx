import React, { useEffect, useState } from 'react';
import { getFMCardByName } from '../../../../src/modules/free-duel/index.js';

/**
 * Free Duel opponent portrait: serves the optimized local WebP portrait in
 * client/public/fm-portraits/<id>.webp (320x320, ~10-27 KB each, same-origin)
 * for instant mobile loading, falling back to YGOPRODeck cropped card art or initials.
 */
export const FM_SIGNATURE_CARDS: Readonly<Record<string, string>> = {
  simon: 'Exodia the Forbidden',
  teana: 'Mystical Elf',
  jono: 'Red-eyes B. Dragon',
  seto: 'Blue-eyes White Dragon',
  rex: 'Two-headed King Rex',
  weevil: 'Great Moth',
  mai: 'Harpie Lady',
  pegasus: 'Illusionist Faceless Mage',
};

const CROPPED_ART_HOST = 'https://images.ygoprodeck.com/images/cards_cropped';

export const getLocalDuelistPortraitUrl = (duelistId: string): string =>
  `/fm-portraits/${duelistId}.webp`;

export const getFreeDuelSignatureArtUrl = (duelistId: string): string | null => {
  const password = getFMCardByName(FM_SIGNATURE_CARDS[duelistId] ?? '')?.password;
  return password ? `${CROPPED_ART_HOST}/${String(Number(password))}.jpg` : null;
};

const preloadedPortraitIds = new Set<string>();

/**
 * Warms the browser image cache for the given duelist WebP portraits so mobile
 * switches and modal opening render with zero perceptible latency.
 */
export const preloadFreeDuelPortraits = (duelistIds: readonly string[]): void => {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  for (const id of duelistIds) {
    if (!id || preloadedPortraitIds.has(id)) continue;
    preloadedPortraitIds.add(id);
    const img = new Image();
    img.decoding = 'async';
    img.src = getLocalDuelistPortraitUrl(id);
  }
};

export interface FMDuelistPortraitProps {
  duelistId: string;
  className?: string;
  title?: string;
  priority?: boolean;
}

export const FMDuelistPortrait: React.FC<FMDuelistPortraitProps> = ({
  duelistId,
  className = '',
  title,
  priority = false,
}) => {
  // 0: optimized local WebP (/fm-portraits/<id>.webp), 1: cropped signature card art, 2: initials fallback
  const [source, setSource] = useState(0);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  useEffect(() => {
    setSource(0);
  }, [duelistId]);

  const art = getFreeDuelSignatureArtUrl(duelistId);
  const url = source === 0 ? getLocalDuelistPortraitUrl(duelistId) : source === 1 ? art : null;
  const initials = (title ?? duelistId)
    .split(' ')
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className={`relative overflow-hidden bg-[#14100b] ${className}`}
      role="img"
      aria-label={title ?? duelistId}
    >
      {url ? (
        <img
          src={url}
          alt=""
          width={320}
          height={320}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onLoad={() => setLoadedUrl(url)}
          className={`absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-200 group-hover:scale-105 ${
            loadedUrl === url ? 'opacity-100' : 'opacity-90'
          }`}
          onError={() => setSource((value) => (value === 0 && art ? 1 : 2))}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center font-serif text-3xl font-black text-amber-700/70">
          {initials}
        </div>
      )}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ boxShadow: 'inset 0 0 36px rgba(0,0,0,0.72)' }}
      />
    </div>
  );
};
