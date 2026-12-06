import React, { useState } from 'react';
import { getFMCardByName } from '../../../../src/modules/free-duel/index.js';

/**
 * Free Duel opponent portrait: uses the cropped artwork of the duelist's signature card
 * from YGOPRODeck. A local file at client/public/fm-portraits/<id>.png, if present,
 * takes priority automatically.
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

export const getFreeDuelSignatureArtUrl = (duelistId: string): string | null => {
  const password = getFMCardByName(FM_SIGNATURE_CARDS[duelistId] ?? '')?.password;
  return password ? `${CROPPED_ART_HOST}/${String(Number(password))}.jpg` : null;
};

export interface FMDuelistPortraitProps {
  duelistId: string;
  className?: string;
  title?: string;
}

export const FMDuelistPortrait: React.FC<FMDuelistPortraitProps> = ({
  duelistId,
  className = '',
  title,
}) => {
  // 0: local override (/fm-portraits/<id>.png), 1: cropped signature card art, 2: initials fallback
  const [source, setSource] = useState(0);
  const art = getFreeDuelSignatureArtUrl(duelistId);
  const url = source === 0 ? `/fm-portraits/${duelistId}.png` : source === 1 ? art : null;
  const initials = (title ?? duelistId)
    .split(' ')
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className={`relative overflow-hidden bg-[#0c0a08] ${className}`}
      role="img"
      aria-label={title ?? duelistId}
    >
      {url ? (
        <img
          key={url}
          src={url}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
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
