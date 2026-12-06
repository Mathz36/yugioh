import React, { useState, useEffect, useRef, useCallback, Component, ErrorInfo, ReactNode } from 'react';
import { AuthModal, AuthModalMode, AuthSuccessPayload } from './components/AuthModal';
import {
  PasswordRecoveryModal,
  RecoveryModalStage,
} from './components/PasswordRecoveryModal';
import { GameMenu } from './components/GameMenu';
import { Playmat } from './components/Playmat';
import { ForbiddenMemoriesFreeDuel } from './components/ForbiddenMemoriesFreeDuel';
import { DeckBuilder } from './components/DeckBuilder';
import { getActiveDeckForDuel } from './utils/deckStorage';
import {
  verifyHardwareAcceleration,
  HardwareAccelerationStatus,
} from './components/duel3d/webgpuCore';
import { supabase, isSupabaseConfigured } from './supabase';
import {
  PASSWORD_RECOVERY_PATH,
  clearSensitiveAuthUrlParams,
  parseRecoveryUrl,
  translateRecoveryError,
  validateRecoverySession,
  verifyRecoveryTokenHash,
} from './utils/passwordRecovery';
import {
  DEFAULT_SUMMONER_ICON_ID,
  UserProfileModel,
  clearCachedProfile,
  getCachedProfile,
  loadOrEnsureUserProfile,
} from './utils/profileService';
import { OrientationGuard } from './components/OrientationGuard';
import {
  AlertTriangleIcon,
  RotateCwIcon,
  SettingsIcon,
} from './components/icons/HudIcons';

export interface UserSession {
  id?: string;
  email: string;
  nickname: string;
  summonerIconId?: string | null;
  avatarUrl?: string | null;
  isGuest?: boolean;
}

export type AppView = 'AUTH' | 'PASSWORD_RECOVERY' | 'MENU' | 'DECK_BUILDER' | 'DUEL_BOT' | 'FM_FREE_DUEL';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center w-full h-[100dvh] bg-[#0c0a09] text-red-400 p-[4%] text-center font-mono overflow-y-auto">
          <div className="w-14 h-14 mb-3 rounded-2xl bg-red-950/80 border border-red-700/70 flex items-center justify-center text-red-400">
            <AlertTriangleIcon className="w-8 h-8" />
          </div>
          <h1 className="text-lg sm:text-xl font-bold mb-2 text-red-500">Erro na Interface de Duelo</h1>
          <p className="text-xs text-stone-300 mb-4 max-w-xl w-[90%] bg-black/60 p-4 rounded border border-red-900/60 break-words">
            {this.state.error?.message || 'Erro inesperado'}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-red-700 hover:bg-red-600 text-white rounded-xl font-bold text-xs uppercase flex items-center gap-2 cursor-pointer"
          >
            <RotateCwIcon className="w-3.5 h-3.5" />
            <span>Reiniciar Duelo</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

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

  const handlePlayFreeDuel = () => {
    setCurrentView('FM_FREE_DUEL');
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
        <div
          data-testid="hardware-acceleration-guard"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0a09]/95 backdrop-blur-md p-[3%] text-stone-100 select-none font-sans overflow-y-auto"
        >
          <div className="w-[min(92%,520px)] max-h-[94dvh] overflow-y-auto rounded-2xl border-2 border-amber-800/80 bg-[#141210]/95 p-[clamp(14px,3.2vh,28px)] shadow-[0_8px_35px_rgba(0,0,0,0.92)] flex flex-col items-center text-center relative backdrop-blur-md">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 mb-2.5 rounded bg-[#1c1917] border border-amber-700/60 text-[10px] font-mono font-black tracking-widest text-amber-300 uppercase">
              <AlertTriangleIcon className="w-3.5 h-3.5 text-amber-400" />
              <span>REQUISITO GRÁFICO • ACELERAÇÃO 3D</span>
            </span>

            <h1 className="text-lg sm:text-2xl font-black font-serif tracking-wider text-amber-300 uppercase mb-2">
              Aceleração de Hardware Necessária
            </h1>

            <p className="text-xs sm:text-sm text-stone-300 leading-relaxed mb-3.5">
              O Reino dos Duelistas opera exclusivamente em 3D imersivo e exige que a{' '}
              <strong className="text-amber-400">Aceleração de Hardware (GPU)</strong> esteja ativa no seu navegador antes de prosseguir.
            </p>

            {hwStatus.reason && (
              <div className="w-full mb-3.5 px-3.5 py-2 rounded-xl bg-red-950/90 border border-red-700/80 text-red-200 text-xs font-mono flex items-center justify-center gap-1.5">
                <AlertTriangleIcon className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span>{hwStatus.reason}</span>
              </div>
            )}

            <div className="w-full text-left bg-[#1c1917] border border-amber-900/60 rounded-xl p-3.5 mb-4 space-y-2 text-xs text-stone-300">
              <div className="text-[11px] font-mono font-black text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <SettingsIcon className="w-3.5 h-3.5" />
                <span>COMO ATIVAR A GPU NO NAVEGADOR</span>
              </div>
              <div>
                <span className="font-bold text-amber-300">Chrome / Edge / Brave:</span> Acesse{' '}
                <code className="px-1.5 py-0.5 rounded bg-black/80 text-amber-400 font-mono text-[11px] border border-amber-900/40">
                  chrome://settings/system
                </code>{' '}
                e ative <em>&ldquo;Usar aceleração gráfica quando disponível&rdquo;</em>, depois reinicie o navegador.
              </div>
              <div>
                <span className="font-bold text-amber-300">Firefox:</span> Acesse{' '}
                <code className="px-1.5 py-0.5 rounded bg-black/80 text-amber-400 font-mono text-[11px] border border-amber-900/40">
                  about:preferences#general
                </code>{' '}
                em Desempenho e marque <em>&ldquo;Usar aceleração de hardware quando disponível&rdquo;</em>.
              </div>
            </div>

            <button
              type="button"
              onClick={() => verifyHardwareAcceleration().then(setHwStatus)}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black font-mono text-xs sm:text-sm uppercase tracking-wider border border-amber-300 shadow-lg transition-transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
            >
              <RotateCwIcon className="w-4 h-4" />
              <span>Verificar Aceleração de Hardware Novamente</span>
            </button>
          </div>
        </div>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <OrientationGuard />
      <main className="w-full h-[100dvh] bg-[#0c0a09] overflow-hidden relative">
        <div key={currentView} className={`ygo-view-scene ygo-view-${currentView.toLowerCase()}`}>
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
            onPlayFreeDuel={handlePlayFreeDuel}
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

        {/* 5. Forbidden Memories Free Duel (modo separado, usando a arena 3D existente) */}
        {currentView === 'FM_FREE_DUEL' && currentUser && (
          <ForbiddenMemoriesFreeDuel
            playerNickname={currentUser.nickname}
            playerDeck={activeDeckData?.cards}
            playerDeckName={activeDeckData?.deckName}
            onExitToMenu={handleExitToMenu}
            onHardwareError={(reason) =>
              setHwStatus({ supported: false, backend: 'NONE', reason })
            }
          />
        )}
        </div>
      </main>
    </ErrorBoundary>
  );
};

