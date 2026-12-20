import { useCallback, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../../supabase';
import { clearCachedFMProgress, syncFMProgressFromSupabase } from '../../utils/fmProgress';
import type { AppView, UserSession } from '../menu/app.types';
import {
  DEFAULT_SUMMONER_ICON_ID,
  clearCachedProfile,
  getCachedProfile,
  loadOrEnsureUserProfile,
  type UserProfileModel,
} from '../profile';
import type { AuthModalMode } from './AuthModal';
import type { RecoveryModalStage } from './PasswordRecoveryModal';
import {
  clearSensitiveAuthUrlParams,
  validateRecoverySession,
  verifyRecoveryTokenHash,
} from './password-recovery.service';
import { PASSWORD_RECOVERY_PATH } from './password-recovery.types';
import { parseRecoveryUrl, translateRecoveryError } from './password-recovery.validator';

/**
 * Manages authenticated user session state, authoritative profile hydration,
 * active app view transitions, and the strict 10-minute password recovery state machine.
 */
export function useAuthSession() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [currentView, setCurrentView] = useState<AppView>('AUTH');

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
          } else if (!session && parsedRecovery.code && !recoveryValidatedRef.current) {
            const { data, error } = await supabaseClient.auth.exchangeCodeForSession(
              parsedRecovery.code
            );
            if (error || !data?.session) {
              recoveryValidatedRef.current = true;
              setRecoveryStage('EXPIRED');
              setRecoveryError(translateRecoveryError(error?.message || 'otp_expired'));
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
            cachedProfile?.avatarUrl ?? session.user.user_metadata?.avatar_url ?? null;

          setCurrentUser({
            id: session.user.id,
            email: session.user.email || '',
            nickname: fallbackNick,
            summonerIconId: initialIconId,
            avatarUrl: initialAvatarUrl,
            isGuest: false,
          });
          setCurrentView('MENU');

          // Ensure profile exists in DB and sync authoritative nickname, summoner icon, Star Chips & inventory
          void syncFMProgressFromSupabase(session.user.id, false);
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
                : cachedProfile?.avatarUrl ?? session.user.user_metadata?.avatar_url ?? null,
            isGuest: false,
          }));

          // Always refresh authoritative nickname, summoner icon, Star Chips & inventory on sign-in
          if (event === 'SIGNED_IN') {
            void syncFMProgressFromSupabase(session.user.id, false);
            loadOrEnsureUserProfile(supabaseClient, session.user.id, userNick).then((dbProfile) => {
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
            });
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

  const handleLoginSuccess = useCallback((user: UserSession) => {
    setAuthInitialNotice(null);
    setAuthInitialMode('login');
    const cached = !user.isGuest && user.id ? getCachedProfile(user.id) : null;
    const enrichedUser: UserSession = {
      ...user,
      nickname: cached?.nickname || user.nickname,
      summonerIconId: user.summonerIconId || cached?.summonerIconId || DEFAULT_SUMMONER_ICON_ID,
      avatarUrl: user.avatarUrl ?? cached?.avatarUrl ?? null,
    };
    setCurrentUser(enrichedUser);
    setCurrentView('MENU');

    if (!user.isGuest && user.id && isSupabaseConfigured && supabase) {
      void syncFMProgressFromSupabase(user.id, false);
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
  }, []);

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

  const handleLogout = useCallback(async () => {
    if (currentUser?.id) {
      clearCachedProfile(currentUser.id);
      clearCachedFMProgress(currentUser.id);
    }
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.auth.signOut();
      } catch {}
    }
    setCurrentUser(null);
    setCurrentView('AUTH');
  }, [currentUser?.id]);

  return {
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
  };
}
