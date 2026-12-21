import React, { useEffect, useState } from 'react';
import {
  generateDuelistDeck,
  type FMDuelistDefinition,
} from '../../src/modules/free-duel/index.js';
import { AuthModal, PasswordRecoveryModal, useAuthSession } from './modules/auth';
import {
  DeckBuilder,
  getActiveDeckForDuel,
  getCatalogWithChestCards,
} from './modules/deck-builder';
import { CardShop } from './modules/shop';
import { FMDlcApp } from './modules/fm-dlc';
import { Playmat } from './modules/duel-arena';
import {
  ErrorBoundary,
  GameMenu,
  HardwareAccelGuardModal,
  type AppView,
  type UserSession,
} from './modules/menu';
import { OrientationGuard } from './shared/layout';
import {
  verifyHardwareAcceleration,
  type HardwareAccelerationStatus,
} from './shared/webgpu';

export type { UserSession, AppView };

export const App: React.FC = () => {
  const [hwStatus, setHwStatus] = useState<HardwareAccelerationStatus | null>(null);
  const [freeDuelConfig, setFreeDuelConfig] = useState<{
    duelist: FMDuelistDefinition;
    deck: ReturnType<typeof generateDuelistDeck>;
  } | null>(null);
  const {
    currentUser,
    currentView,
    setCurrentView,
    authInitialMode,
    authInitialNotice,
    recoveryStage,
    recoveryEmail,
    recoveryExpiresAtMs,
    recoveryError,
    handleTokenExpired,
    handleRequestNewRecoveryLink,
    handleBackToLoginFromRecovery,
    handleRecoverySuccess,
    handleLoginSuccess,
    handleProfileUpdated,
    handleLogout,
  } = useAuthSession();

  useEffect(() => {
    verifyHardwareAcceleration().then(setHwStatus);
  }, []);

  const activeDeckData = currentUser ? getActiveDeckForDuel(currentUser.nickname) : null;

  if (hwStatus && !hwStatus.supported) {
    return (
      <ErrorBoundary>
        <HardwareAccelGuardModal
          reason={hwStatus.reason}
          onRetry={() => verifyHardwareAcceleration().then(setHwStatus)}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <OrientationGuard />
      <main className="w-full h-[100dvh] bg-[#0c0a09] overflow-hidden relative">
        {currentView === 'AUTH' && (
          <AuthModal
            onLoginSuccess={handleLoginSuccess}
            initialMode={authInitialMode}
            initialNotice={authInitialNotice}
          />
        )}

        {currentView === 'PASSWORD_RECOVERY' && (
          <PasswordRecoveryModal
            stage={recoveryStage}
            email={recoveryEmail}
            expiresAtMs={recoveryExpiresAtMs}
            errorMessage={recoveryError}
            onTokenExpired={handleTokenExpired}
            onRequestNewLink={handleRequestNewRecoveryLink}
            onBackToLogin={handleBackToLoginFromRecovery}
            onResetSuccess={handleRecoverySuccess}
          />
        )}

        {currentView === 'MENU' && currentUser && (
          <GameMenu
            userId={currentUser.id}
            userEmail={currentUser.email}
            userNickname={currentUser.nickname}
            summonerIconId={currentUser.summonerIconId}
            avatarUrl={currentUser.avatarUrl}
            isGuest={currentUser.isGuest}
            onProfileUpdated={handleProfileUpdated}
            onPlayVsBot={() => {
              setFreeDuelConfig(null);
              setCurrentView('DUEL_BOT');
            }}
            onPlayFreeDuel={(duelist) => {
              const progressScope = !currentUser.isGuest ? currentUser.id : undefined;
              const catalog = getCatalogWithChestCards(progressScope, currentUser.isGuest);
              const deck = generateDuelistDeck(duelist, Date.now(), 40, catalog);
              setFreeDuelConfig({ duelist, deck });
              setCurrentView('DUEL_BOT');
            }}
            onOpenShop={() => setCurrentView('SHOP')}
            onOpenFMDlc={() => setCurrentView('FM_DLC')}
            onOpenDeckBuilder={() => setCurrentView('DECK_BUILDER')}
            onLogout={handleLogout}
          />
        )}

        {currentView === 'SHOP' && currentUser && (
          <CardShop
            userId={currentUser.id}
            userNickname={currentUser.nickname}
            isGuest={currentUser.isGuest}
            onBackToMenu={() => setCurrentView('MENU')}
            onOpenDeckBuilder={() => setCurrentView('DECK_BUILDER')}
          />
        )}

        {currentView === 'DECK_BUILDER' && currentUser && (
          <DeckBuilder
            userNickname={currentUser.nickname}
            userId={currentUser.id}
            isGuest={currentUser.isGuest}
            onBackToMenu={() => setCurrentView('MENU')}
            onOpenShop={() => setCurrentView('SHOP')}
          />
        )}

        {currentView === 'DUEL_BOT' && currentUser && (
          <Playmat
            playerUserId={currentUser.id}
            playerNickname={currentUser.nickname}
            isGuest={currentUser.isGuest}
            playerSummonerIconId={currentUser.summonerIconId}
            playerAvatarUrl={currentUser.avatarUrl}
            playerDeck={activeDeckData?.cards}
            playerDeckName={activeDeckData?.deckName}
            opponentName={freeDuelConfig?.duelist.name}
            opponentDeck={freeDuelConfig?.deck}
            freeDuelOpponentId={freeDuelConfig?.duelist.id}
            onExitToMenu={() => {
              setFreeDuelConfig(null);
              setCurrentView('MENU');
            }}
            onHardwareError={(reason) =>
              setHwStatus({ supported: false, backend: 'NONE', reason })
            }
          />
        )}

        {currentView === 'FM_DLC' && currentUser && (
          <FMDlcApp
            userId={currentUser.id}
            isGuest={currentUser.isGuest}
            playerNickname={currentUser.nickname}
            onExitToMenu={() => setCurrentView('MENU')}
            onHardwareError={(reason) =>
              setHwStatus({ supported: false, backend: 'NONE', reason })
            }
          />
        )}
      </main>
    </ErrorBoundary>
  );
};
