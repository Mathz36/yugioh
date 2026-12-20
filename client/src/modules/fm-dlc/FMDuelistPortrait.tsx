import React, { useEffect, useState } from 'react';
import { findFMCardByName } from '../../../../src/modules/fm-dlc/fm-database';

/**
 * Free Duel opponent portrait: serves the optimized local WebP asset in
 * client/public/fm-portraits/<id>.webp (320x320, same-origin) for instant mobile
 * loading, falling back to YGOPRODeck cropped card art or initials.
 */

export const FM_SIGNATURE_CARDS: Record<string, string> = {
  simon: 'Exodia the Forbidden',
  teana: 'Mystical Elf',
  jono: 'Red-eyes B. Dragon',
  seto: 'Blue-eyes White Dragon',
  rex: 'Two-headed King Rex',
  weevil: 'Great Moth',
  mai: 'Harpie Lady',
  pegasus: 'Illusionist Faceless Mage',
  heishin: 'B. Skull Dragon',
  keith: 'Zoa',
  shadi: 'Fairy of the Fountain',
  bakura: 'Dark Elf',
  isis: 'Aqua Dragon',
  kaiba: 'Thousand Dragon',
  magesoldier: 'Jirai Gumo',
  oceanmage: 'Sea King Dragon',
};

const CROPPED_ART_HOST = 'https://images.ygoprodeck.com/images/cards_cropped';

export const getDlcSignatureArtUrl = (duelistId: string): string | null => {
  const password = findFMCardByName(FM_SIGNATURE_CARDS[duelistId] ?? '')?.password;
  return password ? `${CROPPED_ART_HOST}/${String(Number(password))}.jpg` : null;
};

const preloadedDlcPortraits = new Set<string>();

export const preloadDlcPortraits = (duelistIds: readonly string[]): void => {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  for (const id of duelistIds) {
    if (!id || preloadedDlcPortraits.has(id)) continue;
    preloadedDlcPortraits.add(id);
    const img = new Image();
    img.decoding = 'async';
    img.src = `/fm-portraits/${id}.webp`;
  }
};

export const FMDuelistPortrait: React.FC<{
  duelistId: string;
  className?: string;
  title?: string;
  priority?: boolean;
}> = ({ duelistId, className = '', title, priority = false }) => {
  // 0: local WebP portrait, 1: signature card art, 2: nothing left (initials).
  const [source, setSource] = useState(0);

  useEffect(() => {
    setSource(0);
  }, [duelistId]);

  const art = getDlcSignatureArtUrl(duelistId);
  const url = source === 0 ? `/fm-portraits/${duelistId}.webp` : source === 1 ? art : null;
  const initials = (title ?? duelistId).split(' ').map((word) => word[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className={`relative overflow-hidden bg-[#14100b] ${className}`} role="img" aria-label={title ?? duelistId}>
      {url ? (
        <img
          src={url}
          alt=""
          width={320}
          height={320}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setSource((value) => (value === 0 && art ? 1 : 2))}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center font-serif text-4xl font-black text-amber-700/70">{initials}</div>
      )}
      {/* Vignette keeps names readable over any art. */}
      <div className="pointer-events-none absolute inset-0" style={{ boxShadow: 'inset 0 0 40px rgba(0,0,0,0.75)' }} />
    </div>
  );
};
