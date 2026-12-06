import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  AuthModal,
  PASSWORD_RECOVERY_PATH,
  PasswordRecoveryModal,
  clearSensitiveAuthUrlParams,
  parseRecoveryUrl,
  translateRecoveryError,
  validateRecoverySession,
  verifyRecoveryTokenHash,
  type AuthModalMode,
  type RecoveryModalStage,
} from './modules/auth';
import {
  DEFAULT_SUMMONER_ICON_ID,
  clearCachedProfile,
  getCachedProfile,
  loadOrEnsureUserProfile,
  type UserProfileModel,
} from './modules/profile';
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
} from './components/duel3d/webgpuCore';
import { supabase, isSupabaseConfigured } from './supabase';

export type { UserSession, AppView };

export const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [currentView, setCurrentView] = useState<AppView>('AUTH');
  const [hwStatus, setHwStatus] = useState<HardwareAccelerationStatus | null>(null);

  // Password Recovery state machine (strict 10-minute token validation)
  const [authInitialMode, setAuthInitialMode] = useState<AuthModalMode>('login');
  const [authInitialNotice, setAuthInitialNotice] = useState<string | null>(null);
  const [recoveryStage, setRecoveryStage] = useState<RecoveryModalStage>('VALIDATING');
  const [recoveryEmail, setRecoveryEmail] = useState<string | null>(null);
  const [recoveryExpiresAtMs, setRecoveryExpiresAtMs] = useState<number | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  const isRecoveryFlowRef = useRef<boolean>(false);
  const recoveryValidatedRef = useRef<boolean>(false);

  const handleRecoverySession = useCallback(async (session: any) => {
    if (!supabase) return;
    recoveryValidatedRef.current = true;
    const validation = await validateRecoverySession(supabase, session);

    if (!validation.valid) {
      setRecoveryStage('EXPIRED');
      setRecoveryExpiresAtMs(null);
      setRecoveryEmail(validation.email);
      setRecoveryError(
        validation.errorMessage ||
          'O token de recuperação expirou (limite de 10 minutos). Solicite um novo link por e-mail.'
      );
      clearSensitiveAuthUrlParams('/');
      return;
    }

    setRecoveryEmail(validation.email);
    setRecoveryExpiresAtMs(validation.expiresAtMs);
    setRecoveryError(null);
    setRecoveryStage('READY');
    clearSensitiveAuthUrlParams(PASSWORD_RECOVERY_PATH);
  }, []);

  useEffect(() => {
    verifyHardwareAcceleration().then(setHwStatus);

    const parsedRecovery =
      typeof window !== 'undefined'
        ? parseRecoveryUrl(window.location)
        : {
            isRecoveryFlow: false,
            tokenHash: null,
            code: null,
            hasImplicitTokens: false,
            errorCode: null,
            errorDescription: null,
            isExpiredError: false,
          };

    let validationFallbackTimer: number | null = null;

    if (parsedRecovery.isRecoveryFlow) {
      isRecoveryFlowRef.current = true;
      recoveryValidatedRef.current = false;
      setCurrentView('PASSWORD_RECOVERY');
      setRecoveryStage('VALIDATING');

      if (!isSupabaseConfigured || !supabase) {
        setRecoveryStage('EXPIRED');
        setRecoveryError(
          'O serviço de recuperação de senha não está configurado neste ambiente.'
        );
        clearSensitiveAuthUrlParams('/');
        return;
      }

      if (parsedRecovery.errorCode || parsedRecovery.errorDescription) {
        setRecoveryStage('EXPIRED');
        setRecoveryError(
          translateRecoveryError(
            parsedRecovery.errorDescription || parsedRecovery.errorCode || 'otp_expired'
          )
        );
        clearSensitiveAuthUrlParams('/');
      } else if (parsedRecovery.tokenHash) {
        verifyRecoveryTokenHash(supabase, parsedRecovery.tokenHash).then((validation) => {
          recoveryValidatedRef.current = true;
          if (!validation.valid) {
            setRecoveryStage('EXPIRED');
            setRecoveryExpiresAtMs(null);
            setRecoveryError(
              validation.errorMessage ||
                'O link de recuperação expirou (limite de 10 minutos). Solicite um novo e-mail.'
            );
            clearSensitiveAuthUrlParams('/');
            return;
          }
          setRecoveryEmail(validation.email);
          setRecoveryExpiresAtMs(validation.expiresAtMs);
          setRecoveryError(null);
          setRecoveryStage('READY');
          clearSensitiveAuthUrlParams(PASSWORD_RECOVERY_PATH);
        });
      } else {
        // Fallback timeout when visiting /reset-password directly without valid tokens
        validationFallbackTimer = window.setTimeout(() => {
          if (isRecoveryFlowRef.current && !recoveryValidatedRef.current) {
            setRecoveryStage('EXPIRED');
            setRecoveryError(
              'Link de recuperação ausente, inválido ou expirado (limite de 10 minutos). Solicite um novo e-mail.'
            );
            clearSensitiveAuthUrlParams('/');
          }
        }, 4000);
      }
    }

    if (isSupabaseConfigured && supabase) {
      const supabaseClient = supabase;
      const hasUrlRecoveryCredential = Boolean(
        parsedRecovery.hasImplicitTokens || parsedRecovery.code
      );

      supabaseClient.auth.getSession().then(async ({ data: { session } }) => {
        if (isRecoveryFlowRef.current) {
          if (
            session?.user &&
            hasUrlRecoveryCredential &&
            !recoveryValidatedRef.current &&
            !parsedRecovery.tokenHash &&
            !parsedRecovery.errorCode &&
            !parsedRecovery.errorDescription
          ) {
            await handleRecoverySession(session);
          } else if (
            !session &&
            parsedRecovery.code &&
            !recoveryValidatedRef.current
          ) {
            const { data, error } = await supabaseClient.auth.exchangeCodeForSession(
              parsedRecovery.code
            );
            if (error || !data?.session) {
              recoveryValidatedRef.current = true;
              setRecoveryStage('EXPIRED');
              setRecoveryError(
                translateRecoveryError(error?.message || 'otp_expired')
              );
              clearSensitiveAuthUrlParams('/');
            } else {
              await handleRecoverySession(data.session);
            }
          }
          return;
        }

        if (session?.user) {
          const cachedProfile = getCachedProfile(session.user.id);
          const fallbackNick =
            cachedProfile?.nickname ||
            session.user.user_metadata?.nickname ||
            session.user.email?.split('@')[0] ||
            'Duelista';
          const initialIconId =
            cachedProfile?.summonerIconId ||
            session.user.user_metadata?.summoner_icon_id ||
            DEFAULT_SUMMONER_ICON_ID;
          const initialAvatarUrl =
            cachedProfile?.avatarUrl ??
            session.user.user_metadata?.avatar_url ??
            null;

          setCurrentUser({
            id: session.user.id,
            email: session.user.email || '',
            nickname: fallbackNick,
            summonerIconId: initialIconId,
            avatarUrl: initialAvatarUrl,
            isGuest: false,
          });
          setCurrentView('MENU');

          // Ensure profile exists in DB and sync authoritative nickname & summoner icon
          loadOrEnsureUserProfile(supabaseClient, session.user.id, fallbackNick).then(
            (dbProfile) => {
              setCurrentUser((prev) =>
                prev && prev.id === session.user.id
                  ? {
                      ...prev,
                      nickname: dbProfile.nickname,
                      summonerIconId: dbProfile.summonerIconId,
                      avatarUrl: dbProfile.avatarUrl,
                    }
                  : prev
              );
            }
          );
        }
      });

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          isRecoveryFlowRef.current = true;
          setCurrentView('PASSWORD_RECOVERY');
          void handleRecoverySession(session);
          return;
        }

        if (isRecoveryFlowRef.current) {
          if (
            session?.user &&
            hasUrlRecoveryCredential &&
            !recoveryValidatedRef.current &&
            !parsedRecovery.tokenHash &&
            !parsedRecovery.errorCode &&
            !parsedRecovery.errorDescription
          ) {
            void handleRecoverySession(session);
          }
          return;
        }

        if (session?.user) {
          const cachedProfile = getCachedProfile(session.user.id);
          const userNick =
            cachedProfile?.nickname ||
            session.user.user_metadata?.nickname ||
            session.user.email?.split('@')[0] ||
            'Duelista';
          setCurrentUser((prev) => ({
            id: session.user.id,
            email: session.user.email || '',
            nickname: prev?.id === session.user.id ? prev.nickname : userNick,
            summonerIconId:
              prev?.id === session.user.id
                ? prev.summonerIconId
                : cachedProfile?.summonerIconId ||
                  session.user.user_metadata?.summoner_icon_id ||
                  DEFAULT_SUMMONER_ICON_ID,
            avatarUrl:
              prev?.id === session.user.id
                ? prev.avatarUrl
                : cachedProfile?.avatarUrl ??
                  session.user.user_metadata?.avatar_url ??
                  null,
            isGuest: false,
          }));

          // Always refresh authoritative nickname & summoner icon from public.profiles on sign-in
          if (event === 'SIGNED_IN') {
            loadOrEnsureUserProfile(supabaseClient, session.user.id, userNick).then(
              (dbProfile) => {
                setCurrentUser((prev) =>
                  prev && prev.id === session.user.id
                    ? {
                        ...prev,
                        nickname: dbProfile.nickname,
                        summonerIconId: dbProfile.summonerIconId,
                        avatarUrl: dbProfile.avatarUrl,
                      }
                    : prev
                );
              }
            );
          }
        } else {
          setCurrentUser((prev) => (prev?.isGuest ? prev : null));
        }
      });

      return () => {
        if (validationFallbackTimer !== null) {
          window.clearTimeout(validationFallbackTimer);
        }
        subscription.unsubscribe();
      };
    }

    return () => {
      if (validationFallbackTimer !== null) {
        window.clearTimeout(validationFallbackTimer);
      }
    };
  }, [handleRecoverySession]);

  const handleTokenExpired = useCallback(() => {
    if (isSupabaseConfigured && supabase) {
      supabase.auth.signOut().catch(() => {});
    }
    setRecoveryStage('EXPIRED');
    setRecoveryExpiresAtMs(null);
    setRecoveryError(
      'O limite de 10 minutos para alterar a senha expirou. Por segurança, solicite um novo link por e-mail.'
    );
    clearSensitiveAuthUrlParams('/');
  }, []);

  const handleRequestNewRecoveryLink = useCallback(() => {
    if (isSupabaseConfigured && supabase) {
      supabase.auth.signOut().catch(() => {});
    }
    isRecoveryFlowRef.current = false;
    recoveryValidatedRef.current = false;
    clearSensitiveAuthUrlParams('/');
    setRecoveryExpiresAtMs(null);
    setRecoveryError(null);
    setCurrentUser(null);
    setAuthInitialMode('forgot_password');
    setAuthInitialNotice(null);
    setCurrentView('AUTH');
  }, []);

  const handleBackToLoginFromRecovery = useCallback((notice?: string) => {
    if (isSupabaseConfigured && supabase) {
      supabase.auth.signOut().catch(() => {});
    }
    isRecoveryFlowRef.current = false;
    recoveryValidatedRef.current = false;
    clearSensitiveAuthUrlParams('/');
    setRecoveryExpiresAtMs(null);
    setRecoveryError(null);
    setCurrentUser(null);
    setAuthInitialMode('login');
    setAuthInitialNotice(notice || null);
    setCurrentView('AUTH');
  }, []);

  const handleRecoverySuccess = useCallback((_notice: string) => {
    setRecoveryStage('SUCCESS');
    setRecoveryExpiresAtMs(null);
    setRecoveryError(null);
    clearSensitiveAuthUrlParams('/');
  }, []);

  const handleLoginSuccess = (user: UserSession) => {
    setAuthInitialNotice(null);
    setAuthInitialMode('login');
    const cached = !user.isGuest && user.id ? getCachedProfile(user.id) : null;
    const enrichedUser: UserSession = {
      ...user,
      nickname: cached?.nickname || user.nickname,
      summonerIconId:
        user.summonerIconId || cached?.summonerIconId || DEFAULT_SUMMONER_ICON_ID,
      avatarUrl: user.avatarUrl ?? cached?.avatarUrl ?? null,
    };
    setCurrentUser(enrichedUser);
    setCurrentView('MENU');

    if (!user.isGuest && user.id && isSupabaseConfigured && supabase) {
      loadOrEnsureUserProfile(supabase, user.id, enrichedUser.nickname).then((dbProfile) => {
        setCurrentUser((prev) =>
          prev && prev.id === user.id
            ? {
                ...prev,
                nickname: dbProfile.nickname,
                summonerIconId: dbProfile.summonerIconId,
                avatarUrl: dbProfile.avatarUrl,
              }
            : prev
        );
      });
    }
  };

  const handleProfileUpdated = useCallback((updatedProfile: UserProfileModel) => {
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            nickname: updatedProfile.nickname,
            summonerIconId: updatedProfile.summonerIconId,
            avatarUrl: updatedProfile.avatarUrl,
          }
        : prev
    );
  }, []);

  const handlePlayVsBot = () => {
    setCurrentView('DUEL_BOT');
  };

  const handleOpenDeckBuilder = () => {
    setCurrentView('DECK_BUILDER');
  };

  const handleExitToMenu = () => {
    setCurrentView('MENU');
  };

  const handleLogout = async () => {
    if (currentUser?.id) {
      clearCachedProfile(currentUser.id);
    }
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.auth.signOut();
      } catch {}
    }
    setCurrentUser(null);
    setCurrentView('AUTH');
  };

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
        {/* 1. Tela de Login / Cadastro / Esqueci minha senha */}
        {currentView === 'AUTH' && (
          <AuthModal
            onLoginSuccess={handleLoginSuccess}
            initialMode={authInitialMode}
            initialNotice={authInitialNotice}
          />
        )}

        {/* 1.5. Tela Segura de Redefinição de Senha (Validação de Token de 10 minutos) */}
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

        {/* 2. Menu Principal de Jogo (Online, Deck Builder, Perfil e Solo vs Bot) */}
        {currentView === 'MENU' && currentUser && (
          <GameMenu
            userId={currentUser.id}
            userEmail={currentUser.email}
            userNickname={currentUser.nickname}
            summonerIconId={currentUser.summonerIconId}
            avatarUrl={currentUser.avatarUrl}
            isGuest={currentUser.isGuest}
            onProfileUpdated={handleProfileUpdated}
            onPlayVsBot={handlePlayVsBot}
            onOpenDeckBuilder={handleOpenDeckBuilder}
            onLogout={handleLogout}
          />
        )}

        {/* 3. Construtor Visual de Decks */}
        {currentView === 'DECK_BUILDER' && currentUser && (
          <DeckBuilder
            userNickname={currentUser.nickname}
            userId={currentUser.id}
            onBackToMenu={handleExitToMenu}
          />
        )}

        {/* 4. Arena de Duelo (Playmat) com o Deck Principal Ativo do Jogador */}
        {currentView === 'DUEL_BOT' && currentUser && (
          <Playmat
            playerNickname={currentUser.nickname}
            playerSummonerIconId={currentUser.summonerIconId}
            playerAvatarUrl={currentUser.avatarUrl}
            playerDeck={activeDeckData?.cards}
            playerDeckName={activeDeckData?.deckName}
            onExitToMenu={handleExitToMenu}
            onHardwareError={(reason) =>
              setHwStatus({ supported: false, backend: 'NONE', reason })
            }
          />
        )}
      </main>
    </ErrorBoundary>
  );
};

