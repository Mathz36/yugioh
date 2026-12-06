import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type {
  CompletePasswordResetResult,
  PasswordRecoveryRequestResult,
  RecoverySessionValidationResult,
} from './password-recovery.types';
import {
  buildPasswordRecoveryRedirectUrl,
  evaluateRecoveryWindow,
  extractJwtIssuedAtMs,
  translateRecoveryError,
  validateNewPassword,
  validateRecoveryEmail,
} from './password-recovery.validator';

export async function requestPasswordRecovery(
  client: Pick<SupabaseClient, 'auth'>,
  rawEmail: string,
  origin: string
): Promise<PasswordRecoveryRequestResult> {
  const emailCheck = validateRecoveryEmail(rawEmail);
  if (!emailCheck.valid) {
    return {
      success: false,
      message: emailCheck.error || 'E-mail inválido.',
    };
  }

  let redirectTo: string;
  try {
    redirectTo = buildPasswordRecoveryRedirectUrl(origin);
  } catch {
    return {
      success: false,
      message: 'Origem inválida para redirecionamento seguro de recuperação.',
    };
  }

  try {
    const { error } = await client.auth.resetPasswordForEmail(emailCheck.email, {
      redirectTo,
    });

    if (error) {
      const lower = (error.message || '').toLowerCase();
      const rateLimited =
        lower.includes('rate limit') ||
        lower.includes('too many requests') ||
        lower.includes('for security purposes');
      return {
        success: false,
        rateLimited,
        message: translateRecoveryError(error.message),
      };
    }

    return {
      success: true,
      message:
        'Se este e-mail estiver cadastrado no Reino dos Duelistas, enviaremos um link de recuperação válido por 10 minutos. Verifique sua caixa de entrada e spam.',
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Falha na conexão com o serviço de autenticação.',
    };
  }
}

export async function validateRecoverySession(
  client: Pick<SupabaseClient, 'auth'>,
  session: Session | null,
  nowMs: number = Date.now()
): Promise<RecoverySessionValidationResult> {
  if (!session || !session.user) {
    return {
      valid: false,
      expired: true,
      email: null,
      expiresAtMs: null,
      remainingMs: 0,
      errorMessage:
        'Token de recuperação ausente, inválido ou expirado. Solicite um novo link por e-mail.',
    };
  }

  const recoverySentAt = (session.user as { recovery_sent_at?: string | null }).recovery_sent_at;
  const jwtIssuedAtMs = extractJwtIssuedAtMs(session.access_token);
  const windowEval = evaluateRecoveryWindow(recoverySentAt, jwtIssuedAtMs, nowMs);

  if (windowEval.isExpired) {
    try {
      await client.auth.signOut();
    } catch {
      // Ignore signOut transport errors while enforcing client-side lock
    }
    return {
      valid: false,
      expired: true,
      email: session.user.email || null,
      expiresAtMs: windowEval.expiresAtMs,
      remainingMs: 0,
      errorMessage:
        'O token de recuperação expirou (limite de 10 minutos). Por segurança, solicite um novo link por e-mail.',
    };
  }

  return {
    valid: true,
    expired: false,
    email: session.user.email || null,
    expiresAtMs: windowEval.expiresAtMs,
    remainingMs: windowEval.remainingMs,
  };
}

export async function verifyRecoveryTokenHash(
  client: Pick<SupabaseClient, 'auth'>,
  tokenHash: string,
  nowMs: number = Date.now()
): Promise<RecoverySessionValidationResult> {
  const cleanHash = String(tokenHash || '').trim();
  if (!cleanHash) {
    return {
      valid: false,
      expired: true,
      email: null,
      expiresAtMs: null,
      remainingMs: 0,
      errorMessage: 'Token de recuperação inválido. Solicite um novo link por e-mail.',
    };
  }

  try {
    const { data, error } = await client.auth.verifyOtp({
      token_hash: cleanHash,
      type: 'recovery',
    });

    if (error || !data?.session) {
      return {
        valid: false,
        expired: true,
        email: null,
        expiresAtMs: null,
        remainingMs: 0,
        errorMessage: translateRecoveryError(
          error?.message || 'Email link is invalid or has expired'
        ),
      };
    }

    return validateRecoverySession(client, data.session, nowMs);
  } catch (err: any) {
    return {
      valid: false,
      expired: true,
      email: null,
      expiresAtMs: null,
      remainingMs: 0,
      errorMessage: translateRecoveryError(err?.message || 'otp_expired'),
    };
  }
}

export async function completePasswordReset(
  client: Pick<SupabaseClient, 'auth'>,
  newPassword: string,
  confirmPassword: string,
  expiresAtMs: number | null,
  nowMs: number = Date.now()
): Promise<CompletePasswordResetResult> {
  if (!expiresAtMs || nowMs >= expiresAtMs) {
    try {
      await client.auth.signOut();
    } catch {
      // Best-effort revocation
    }
    return {
      success: false,
      expired: true,
      message:
        'O tempo limite de 10 minutos para alteração de senha expirou. Solicite um novo e-mail de recuperação.',
    };
  }

  const passwordCheck = validateNewPassword(newPassword, confirmPassword);
  if (!passwordCheck.valid) {
    return {
      success: false,
      expired: false,
      message: passwordCheck.error || 'Senha inválida.',
    };
  }

  try {
    const { error } = await client.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      const lower = (error.message || '').toLowerCase();
      const isExpired =
        lower.includes('expired') ||
        lower.includes('auth session missing') ||
        lower.includes('invalid session');
      return {
        success: false,
        expired: isExpired,
        message: translateRecoveryError(error.message),
      };
    }

    try {
      await client.auth.signOut();
    } catch {
      // Ignore post-update signOut errors
    }

    return {
      success: true,
      expired: false,
      message: 'Senha redefinida com sucesso! Faça login usando sua nova senha.',
    };
  } catch (err: any) {
    return {
      success: false,
      expired: false,
      message: err?.message || 'Erro ao atualizar a senha. Tente novamente.',
    };
  }
}

export function clearSensitiveAuthUrlParams(targetPath: string = '/'): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    window.history.replaceState({}, document.title || '', targetPath);
  } catch {
    // Ignore history restrictions in sandboxed iframes
  }
}
