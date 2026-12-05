import type { Session, SupabaseClient } from '@supabase/supabase-js';

/**
 * Strict 10-minute expiration window (600,000 ms) for password recovery links/tokens.
 * Enforced both server-side (Supabase Auth Email OTP Expiration = 600s) and client-side.
 */
export const PASSWORD_RECOVERY_TTL_MS = 10 * 60 * 1000;

/**
 * Minimum cooldown in seconds before allowing another password reset email request.
 */
export const PASSWORD_RECOVERY_RESEND_COOLDOWN_SECONDS = 60;

/**
 * Dedicated SPA callback path for Supabase Auth password recovery links.
 */
export const PASSWORD_RECOVERY_PATH = '/reset-password';

/**
 * Minimum allowed password length across sign-up and password reset.
 */
export const PASSWORD_MIN_LENGTH = 6;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface RecoveryUrlLocationLike {
  pathname: string;
  search: string;
  hash: string;
}

export interface ParsedRecoveryUrl {
  isRecoveryFlow: boolean;
  tokenHash: string | null;
  code: string | null;
  hasImplicitTokens: boolean;
  errorCode: string | null;
  errorDescription: string | null;
  isExpiredError: boolean;
}

export interface RecoveryWindowEvaluation {
  issuedAtMs: number;
  expiresAtMs: number;
  remainingMs: number;
  isExpired: boolean;
}

export interface PasswordRecoveryRequestResult {
  success: boolean;
  message: string;
  rateLimited?: boolean;
}

export interface RecoverySessionValidationResult {
  valid: boolean;
  expired: boolean;
  email: string | null;
  expiresAtMs: number | null;
  remainingMs: number;
  errorMessage?: string;
}

export interface CompletePasswordResetResult {
  success: boolean;
  expired?: boolean;
  message: string;
}

/**
 * Validates and normalizes an email address before calling Supabase Auth.
 */
export function validateRecoveryEmail(rawEmail: string): {
  valid: boolean;
  email: string;
  error?: string;
} {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email) {
    return {
      valid: false,
      email,
      error: 'Por favor, informe o e-mail da sua conta de duelista.',
    };
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return {
      valid: false,
      email,
      error: 'Informe um endereço de e-mail válido.',
    };
  }
  return { valid: true, email };
}

/**
 * Validates the new password and confirmation fields strictly.
 */
export function validateNewPassword(
  newPassword: string,
  confirmPassword: string
): { valid: boolean; error?: string } {
  if (!newPassword || newPassword.trim().length === 0) {
    return {
      valid: false,
      error: 'Informe a nova senha.',
    };
  }
  if (newPassword.length < PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      error: `A nova senha deve conter no mínimo ${PASSWORD_MIN_LENGTH} caracteres.`,
    };
  }
  if (newPassword.length > 128) {
    return {
      valid: false,
      error: 'A senha excede o limite máximo permitido de 128 caracteres.',
    };
  }
  if (newPassword !== confirmPassword) {
    return {
      valid: false,
      error: 'A confirmação de senha não coincide com a nova senha.',
    };
  }
  return { valid: true };
}

/**
 * Builds a strict same-origin redirect URL to prevent open-redirect vulnerabilities.
 */
export function buildPasswordRecoveryRedirectUrl(origin: string): string {
  const trimmed = String(origin || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('Invalid application origin for password recovery redirect.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid application origin for password recovery redirect.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Unsupported protocol for password recovery redirect.');
  }

  return `${parsed.origin}${PASSWORD_RECOVERY_PATH}`;
}

/**
 * Parses both query parameters and hash fragments from the current location
 * to detect Supabase Auth recovery callbacks (implicit, PKCE, token_hash, or expired errors).
 */
export function parseRecoveryUrl(locationLike: RecoveryUrlLocationLike): ParsedRecoveryUrl {
  const pathname = (locationLike.pathname || '/').replace(/\/+$/, '') || '/';
  const searchParams = new URLSearchParams(
    locationLike.search?.startsWith('?') ? locationLike.search.slice(1) : locationLike.search || ''
  );
  const hashRaw = locationLike.hash?.startsWith('#')
    ? locationLike.hash.slice(1)
    : locationLike.hash || '';
  const hashParams = new URLSearchParams(hashRaw);

  const type = (searchParams.get('type') || hashParams.get('type') || '').toLowerCase();
  const tokenHash = searchParams.get('token_hash') || hashParams.get('token_hash') || null;
  const code = searchParams.get('code') || null;
  const accessToken = hashParams.get('access_token') || null;
  const error = searchParams.get('error') || hashParams.get('error') || null;
  const errorCode = searchParams.get('error_code') || hashParams.get('error_code') || null;
  const errorDescription =
    searchParams.get('error_description') || hashParams.get('error_description') || null;

  const isResetPath = pathname === PASSWORD_RECOVERY_PATH;
  const isRecoveryType = type === 'recovery';
  const hasImplicitTokens = Boolean(accessToken && isRecoveryType);
  const hasTokenHash = Boolean(tokenHash && (isRecoveryType || isResetPath));
  const hasPkceCode = Boolean(code && isResetPath);
  const hasErrorOnReset = Boolean((error || errorCode) && (isResetPath || isRecoveryType));
  const normalizedErr = `${error || ''} ${errorCode || ''} ${errorDescription || ''}`.toLowerCase();
  const isExpiredError =
    Boolean(error || errorCode || errorDescription) &&
    (normalizedErr.includes('otp_expired') ||
      normalizedErr.includes('expired') ||
      normalizedErr.includes('invalid') ||
      normalizedErr.includes('access_denied'));

  const isRecoveryFlow =
    isResetPath ||
    hasImplicitTokens ||
    hasTokenHash ||
    hasPkceCode ||
    hasErrorOnReset ||
    (isRecoveryType && Boolean(error || errorCode));

  return {
    isRecoveryFlow,
    tokenHash: hasTokenHash ? tokenHash : null,
    code: hasPkceCode ? code : null,
    hasImplicitTokens,
    errorCode: errorCode || error,
    errorDescription,
    isExpiredError,
  };
}

/**
 * Decodes the JWT `iat` (issued at) timestamp in milliseconds without external dependencies.
 * Used strictly as a fallback when `user.recovery_sent_at` is unavailable.
 */
export function extractJwtIssuedAtMs(accessToken?: string | null): number | null {
  if (!accessToken || typeof accessToken !== 'string') return null;
  const parts = accessToken.split('.');
  if (parts.length !== 3) return null;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded =
      typeof atob === 'function'
        ? atob(padded)
        : Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(decoded) as { iat?: unknown };
    if (typeof payload.iat === 'number' && Number.isFinite(payload.iat) && payload.iat > 0) {
      return payload.iat * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Evaluates whether a password recovery token is still within the strict 10-minute window.
 * Prioritizes Supabase server timestamp (`recovery_sent_at`), falling back to JWT `iat` or reference timestamp.
 */
export function evaluateRecoveryWindow(
  recoverySentAtIso?: string | null,
  fallbackIssuedAtMs?: number | null,
  nowMs: number = Date.now(),
  ttlMs: number = PASSWORD_RECOVERY_TTL_MS
): RecoveryWindowEvaluation {
  let issuedAtMs: number | null = null;

  if (recoverySentAtIso) {
    const parsed = Date.parse(recoverySentAtIso);
    if (Number.isFinite(parsed) && parsed > 0) {
      issuedAtMs = parsed;
    }
  }

  if (issuedAtMs === null && typeof fallbackIssuedAtMs === 'number' && Number.isFinite(fallbackIssuedAtMs) && fallbackIssuedAtMs > 0) {
    issuedAtMs = fallbackIssuedAtMs;
  }

  if (issuedAtMs === null) {
    // Defensive fallback: fail closed (expired) if no trustworthy timestamp exists
    return {
      issuedAtMs: 0,
      expiresAtMs: 0,
      remainingMs: 0,
      isExpired: true,
    };
  }

  const expiresAtMs = issuedAtMs + ttlMs;
  const remainingMs = Math.max(0, expiresAtMs - nowMs);
  return {
    issuedAtMs,
    expiresAtMs,
    remainingMs,
    isExpired: remainingMs <= 0,
  };
}

/**
 * Formats remaining milliseconds into MM:SS for the live countdown badge.
 */
export function formatRemainingCountdown(remainingMs: number): string {
  const clampedSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(clampedSeconds / 60);
  const seconds = clampedSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Translates Supabase Auth password recovery errors into clear Portuguese (BR) messages.
 */
export function translateRecoveryError(message: string): string {
  const lower = String(message || '').toLowerCase();

  if (
    lower.includes('otp_expired') ||
    lower.includes('token has expired') ||
    lower.includes('link is invalid or has expired') ||
    lower.includes('expired')
  ) {
    return 'O link de recuperação expirou (limite de 10 minutos) ou já foi utilizado. Solicite um novo e-mail.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('for security purposes')) {
    return 'Muitas solicitações em sequência. Aguarde alguns instantes antes de enviar outro e-mail.';
  }
  if (lower.includes('same_password') || lower.includes('different from the old password')) {
    return 'A nova senha deve ser diferente da sua senha atual.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return `A nova senha deve conter no mínimo ${PASSWORD_MIN_LENGTH} caracteres.`;
  }
  if (lower.includes('auth session missing') || lower.includes('invalid session') || lower.includes('not authenticated')) {
    return 'Sessão de recuperação inválida ou expirada. Solicite um novo link de alteração de senha.';
  }

  return message || 'Não foi possível concluir a recuperação de senha. Tente novamente.';
}

/**
 * Sends a password recovery email using Supabase Auth native resetPasswordForEmail.
 * Uses a neutral anti-enumeration response message upon success.
 */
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

/**
 * Validates a recovery session against the strict 10-minute expiration policy.
 * If expired, immediately revokes the temporary recovery session via signOut().
 */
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

/**
 * Verifies a Supabase `token_hash` recovery link via `verifyOtp` and enforces the 10-minute window.
 */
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

/**
 * Completes the password update after re-checking the 10-minute expiration window
 * and signs out the temporary recovery session so the user signs in cleanly with the new password.
 */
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

    // Revoke the temporary recovery session to force a clean authentication with the new password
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

/**
 * Strips sensitive tokens and query/hash params from the browser URL bar
 * without triggering a page reload (prevents token leakage via Referer/history).
 */
export function clearSensitiveAuthUrlParams(targetPath: string = '/'): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    window.history.replaceState({}, document.title || '', targetPath);
  } catch {
    // Ignore history restrictions in sandboxed iframes
  }
}
