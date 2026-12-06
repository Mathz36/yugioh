import React, { useEffect, useState } from 'react';
import { WebGPUBackdrop } from '../../components/duel3d/WebGPUBackdrop';
import { supabase } from '../../supabase';
import { PASSWORD_MIN_LENGTH } from './password-recovery.types';
import { formatRemainingCountdown } from './password-recovery.validator';
import { completePasswordReset } from './password-recovery.service';
import {
  MillenniumEyeIcon,
  AlertTriangleIcon,
  CheckIcon,
  ClockIcon,
  KeyIcon,
  MailIcon,
  LoaderIcon,
  ArrowLeftIcon,
  EyeIcon,
  EyeOffIcon,
  ShieldIcon,
} from '../../shared/icons';

export type RecoveryModalStage = 'VALIDATING' | 'READY' | 'EXPIRED' | 'SUCCESS';

export interface PasswordRecoveryModalProps {
  stage: RecoveryModalStage;
  email: string | null;
  expiresAtMs: number | null;
  errorMessage: string | null;
  onTokenExpired: () => void;
  onRequestNewLink: () => void;
  onBackToLogin: (notice?: string) => void;
  onResetSuccess: (notice: string) => void;
}

export const PasswordRecoveryModal: React.FC<PasswordRecoveryModalProps> = ({
  stage,
  email,
  expiresAtMs,
  errorMessage,
  onTokenExpired,
  onRequestNewLink,
  onBackToLogin,
  onResetSuccess,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    expiresAtMs ? Math.max(0, expiresAtMs - Date.now()) : 0
  );

  // Real-time 10-minute expiration countdown that auto-locks and revokes session on timeout
  useEffect(() => {
    if (stage !== 'READY' || !expiresAtMs) {
      setRemainingMs(0);
      return;
    }

    const updateRemaining = () => {
      const next = Math.max(0, expiresAtMs - Date.now());
      setRemainingMs(next);
      if (next <= 0) {
        onTokenExpired();
      }
    };

    updateRemaining();
    const intervalId = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(intervalId);
  }, [stage, expiresAtMs, onTokenExpired]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!supabase) {
      setFormError('Serviço de autenticação não configurado neste ambiente.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await completePasswordReset(
        supabase,
        newPassword,
        confirmPassword,
        expiresAtMs
      );

      if (result.expired) {
        onTokenExpired();
        return;
      }

      if (!result.success) {
        setFormError(result.message);
        return;
      }

      setNewPassword('');
      setConfirmPassword('');
      onResetSuccess(result.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isWarningCountdown = remainingMs > 0 && remainingMs <= 2 * 60 * 1000;

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center z-50 p-[2.5%] select-none animate-fadeIn overflow-y-auto">
      <WebGPUBackdrop variant="auth" className="z-0" />
      <div className="w-[min(92%,460px)] max-h-[94dvh] overflow-y-auto overflow-x-hidden bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(14px,3.2vh,28px)] shadow-[0_8px_35px_rgba(0,0,0,0.92)] flex flex-col items-center relative z-10 backdrop-blur-md">
        <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
          <div className="absolute -top-24 -left-24 w-48 h-48 bg-amber-600/10 rounded-full blur-3xl" />
          <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-amber-700/10 rounded-full blur-3xl" />
        </div>

        <div className="text-amber-400 drop-shadow-[0_2px_12px_rgba(245,158,11,0.5)] mb-1">
          <MillenniumEyeIcon className="w-[clamp(30px,5.8vh,46px)] h-[clamp(24px,4.5vh,36px)]" />
        </div>
        <h1 className="text-[clamp(1rem,3.4vh,1.5rem)] font-black font-serif tracking-widest text-amber-300 text-center">
          REINO DOS DUELISTAS
        </h1>
        <p className="text-[clamp(8.5px,1.45vh,10px)] text-amber-200/70 font-mono tracking-widest uppercase mt-0.5 mb-3">
          REDEFINIÇÃO SEGURA DE SENHA
        </p>

        {/* Stage 1: Validating Recovery Token */}
        {stage === 'VALIDATING' && (
          <div className="w-full py-6 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-amber-950/60 border border-amber-700/60 flex items-center justify-center text-amber-400">
              <LoaderIcon className="w-6 h-6 animate-spin" />
            </div>
            <p className="text-xs font-mono text-amber-200 uppercase tracking-wider">
              Validando token de segurança...
            </p>
            <p className="text-[11px] font-mono text-stone-400 leading-relaxed">
              Verificando autenticidade e validade da janela de 10 minutos com o Supabase Auth.
            </p>
          </div>
        )}

        {/* Stage 2: Valid Token — Reset Password Form */}
        {stage === 'READY' && (
          <>
            <div
              className={`w-full mb-3 px-3 py-2 rounded-lg border flex items-center justify-between gap-2 font-mono text-[11px] ${
                isWarningCountdown
                  ? 'bg-red-950/80 border-red-700/80 text-red-200'
                  : 'bg-[#1c1917] border-amber-700/60 text-amber-300'
              }`}
              role="status"
              aria-live="polite"
            >
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider">
                <ClockIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Validade do token</span>
              </span>
              <span className="font-black text-xs tracking-widest tabular-nums">
                {formatRemainingCountdown(remainingMs)}
              </span>
            </div>

            {email && (
              <div className="w-full mb-3 px-3 py-1.5 rounded-lg bg-black/50 border border-amber-900/50 text-[11px] font-mono text-stone-300 flex items-center gap-2">
                <ShieldIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">
                  Conta verificada: <strong className="text-amber-200">{email}</strong>
                </span>
              </div>
            )}

            {formError && (
              <div className="w-full mb-3 px-3 py-1.5 bg-red-950/90 border border-red-700/80 rounded text-red-200 text-xs text-center font-mono font-medium leading-relaxed">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="w-full space-y-[clamp(8px,1.8vh,14px)]">
              <div>
                <label
                  htmlFor="recovery-new-password"
                  className="block text-[10px] font-mono font-bold text-amber-400 uppercase tracking-wider mb-0.5"
                >
                  Nova Senha (Mínimo {PASSWORD_MIN_LENGTH} caracteres)
                </label>
                <div className="relative">
                  <input
                    id="recovery-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    minLength={PASSWORD_MIN_LENGTH}
                    maxLength={128}
                    autoComplete="new-password"
                    disabled={isSubmitting}
                    className="w-full bg-[#1c1917] border border-amber-900/60 rounded-lg pl-3 pr-10 py-[clamp(6px,1.2vh,9px)] text-xs sm:text-sm text-stone-100 placeholder-stone-600 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/50 transition-all font-mono disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Ocultar nova senha' : 'Mostrar nova senha'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-amber-400/70 hover:text-amber-300 cursor-pointer p-1"
                  >
                    {showNewPassword ? (
                      <EyeOffIcon className="w-4 h-4" />
                    ) : (
                      <EyeIcon className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="recovery-confirm-password"
                  className="block text-[10px] font-mono font-bold text-amber-400 uppercase tracking-wider mb-0.5"
                >
                  Confirmar Nova Senha
                </label>
                <div className="relative">
                  <input
                    id="recovery-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    minLength={PASSWORD_MIN_LENGTH}
                    maxLength={128}
                    autoComplete="new-password"
                    disabled={isSubmitting}
                    className="w-full bg-[#1c1917] border border-amber-900/60 rounded-lg pl-3 pr-10 py-[clamp(6px,1.2vh,9px)] text-xs sm:text-sm text-stone-100 placeholder-stone-600 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/50 transition-all font-mono disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? 'Ocultar confirmação de senha'
                        : 'Mostrar confirmação de senha'
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-amber-400/70 hover:text-amber-300 cursor-pointer p-1"
                  >
                    {showConfirmPassword ? (
                      <EyeOffIcon className="w-4 h-4" />
                    ) : (
                      <EyeIcon className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || remainingMs <= 0}
                className="w-full py-[clamp(7px,1.4vh,10px)] mt-1 bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-xs uppercase tracking-wider rounded-lg shadow-lg border border-amber-300 transition-all cursor-pointer active:scale-95 font-mono disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <LoaderIcon className="w-4 h-4 animate-spin text-stone-950" />
                    <span>SALVANDO NOVA SENHA...</span>
                  </>
                ) : (
                  <>
                    <KeyIcon className="w-4 h-4 text-stone-950" />
                    <span>REDEFINIR SENHA</span>
                  </>
                )}
              </button>
            </form>

            <button
              type="button"
              onClick={() => onBackToLogin()}
              disabled={isSubmitting}
              className="mt-4 inline-flex items-center gap-1.5 text-xs text-amber-400/80 hover:text-amber-300 font-mono underline underline-offset-4 transition-colors cursor-pointer disabled:opacity-50"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              <span>Cancelar e voltar ao login</span>
            </button>
          </>
        )}

        {/* Stage 3: Expired or Invalid Token */}
        {stage === 'EXPIRED' && (
          <div className="w-full flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-red-950/80 border border-red-700/80 flex items-center justify-center text-red-400">
              <AlertTriangleIcon className="w-6 h-6" />
            </div>

            <h2 className="text-sm font-black font-mono uppercase tracking-wider text-red-300">
              Link Expirado ou Inválido
            </h2>

            <p className="w-full px-3 py-2.5 bg-red-950/60 border border-red-800/70 rounded-lg text-red-200 text-xs font-mono leading-relaxed">
              {errorMessage ||
                'O link de recuperação de senha expirou após o limite de 10 minutos ou já foi utilizado. Por segurança, solicite um novo e-mail.'}
            </p>

            <button
              type="button"
              onClick={onRequestNewLink}
              className="w-full py-2.5 mt-1 bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-xs uppercase tracking-wider rounded-lg shadow-lg border border-amber-300 transition-all cursor-pointer active:scale-95 font-mono flex items-center justify-center gap-2"
            >
              <MailIcon className="w-4 h-4 text-stone-950" />
              <span>SOLICITAR NOVO E-MAIL DE RECUPERAÇÃO</span>
            </button>

            <button
              type="button"
              onClick={() => onBackToLogin()}
              className="mt-1 inline-flex items-center gap-1.5 text-xs text-amber-400/80 hover:text-amber-300 font-mono underline underline-offset-4 transition-colors cursor-pointer"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              <span>Voltar para o login</span>
            </button>
          </div>
        )}

        {/* Stage 4: Password Updated Successfully */}
        {stage === 'SUCCESS' && (
          <div className="w-full flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-950/80 border border-emerald-700/80 flex items-center justify-center text-emerald-400">
              <CheckIcon className="w-6 h-6" />
            </div>

            <h2 className="text-sm font-black font-mono uppercase tracking-wider text-emerald-300">
              Senha Alterada com Sucesso
            </h2>

            <p className="w-full px-3 py-2.5 bg-emerald-950/60 border border-emerald-800/70 rounded-lg text-emerald-200 text-xs font-mono leading-relaxed">
              Sua nova senha foi registrada no Reino dos Duelistas e o token temporário foi
              encerrado com segurança.
            </p>

            <button
              type="button"
              onClick={() =>
                onBackToLogin('Senha alterada com sucesso! Faça login usando sua nova senha.')
              }
              className="w-full py-2.5 mt-1 bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-xs uppercase tracking-wider rounded-lg shadow-lg border border-amber-300 transition-all cursor-pointer active:scale-95 font-mono flex items-center justify-center gap-2"
            >
              <KeyIcon className="w-4 h-4 text-stone-950" />
              <span>FAZER LOGIN COM NOVA SENHA</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
