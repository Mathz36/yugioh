import React, { useEffect, useState } from 'react';
import { AuthModal, PasswordRecoveryModal, useAuthSession } from './modules/auth';
import { DeckBuilder, getActiveDeckForDuel } from './modules/deck-builder';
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
            onPlayVsBot={() => setCurrentView('DUEL_BOT')}
            onOpenDeckBuilder={() => setCurrentView('DECK_BUILDER')}
            onLogout={handleLogout}
          />
        )}

        {currentView === 'DECK_BUILDER' && currentUser && (
          <DeckBuilder
            userNickname={currentUser.nickname}
            userId={currentUser.id}
            onBackToMenu={() => setCurrentView('MENU')}
          />
        )}

        {currentView === 'DUEL_BOT' && currentUser && (
          <Playmat
            playerNickname={currentUser.nickname}
            playerSummonerIconId={currentUser.summonerIconId}
            playerAvatarUrl={currentUser.avatarUrl}
            playerDeck={activeDeckData?.cards}
            playerDeckName={activeDeckData?.deckName}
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
