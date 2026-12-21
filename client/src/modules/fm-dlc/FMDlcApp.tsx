import React, { useMemo, useState } from 'react';
import { FMDeckEditor } from './FMDeckEditor';
import { FMDlcDuel } from './FMDlcDuel';
import { getActiveDlcDeck } from './fmDlcDecks';
import { loadFMProgress } from './fmProgress';

/**
 * Entry point of the Forbidden Memories DLC: a separate mode with its own
 * engine (src/modules/fm-dlc), saves, chest and 40-card decks. It shares only
 * the 3D arena and sounds with the main game.
 */
export const FMDlcApp: React.FC<{
  userId?: string;
  isGuest?: boolean;
  playerNickname: string;
  onExitToMenu: () => void;
  onHardwareError?: (reason: string) => void;
}> = ({ userId, isGuest = false, playerNickname, onExitToMenu, onHardwareError }) => {
  const [screen, setScreen] = useState<'duel' | 'decks'>('duel');
  // Re-read the saves whenever the screen changes (duels and the shop write them).
  const progress = useMemo(() => loadFMProgress(playerNickname), [playerNickname, screen]);
  const deck = useMemo(() => getActiveDlcDeck(playerNickname, progress), [playerNickname, progress]);

  if (screen === 'decks') {
    return <FMDeckEditor nickname={playerNickname} progress={progress} onBack={() => setScreen('duel')} />;
  }
  return (
    <FMDlcDuel
      userId={userId}
      isGuest={isGuest}
      playerNickname={playerNickname}
      playerDeck={deck.cards}
      playerDeckName={deck.name}
      playerDeckIsOwn
      onOpenDecks={() => setScreen('decks')}
      onExitToMenu={onExitToMenu}
      onHardwareError={onHardwareError}
    />
  );
};
