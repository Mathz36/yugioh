import React, { useState } from 'react';
import { findFMCardByName } from '../../../../src/modules/fm-dlc/fm-database';

/**
 * Free Duel opponent portrait: the art of the duelist's signature card
 * (ygoprodeck's cropped artwork, the same image host the cards already use).
 * A local file at client/public/fm-portraits/<id>.png, if present, takes its
 * place; that folder is for the user's own images and is not shipped.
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

export const FMDuelistPortrait: React.FC<{ duelistId: string; className?: string; title?: string }> = ({ duelistId, className = '', title }) => {
  // 0: local portrait, 1: signature card art, 2: nothing left (initials).
  const [source, setSource] = useState(0);
  const art = getDlcSignatureArtUrl(duelistId);
  const url = source === 0 ? `/fm-portraits/${duelistId}.png` : source === 1 ? art : null;
  const initials = (title ?? duelistId).split(' ').map((word) => word[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className={`relative overflow-hidden bg-[#0c0a08] ${className}`} role="img" aria-label={title ?? duelistId}>
      {url ? (
        <img
          key={url}
          src={url}
          alt=""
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
