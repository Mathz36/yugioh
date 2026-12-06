import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_RECOVERY_PATH,
  PASSWORD_RECOVERY_TTL_MS,
  type ParsedRecoveryUrl,
  type RecoveryUrlLocationLike,
  type RecoveryWindowEvaluation,
} from './password-recovery.types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

  if (
    issuedAtMs === null &&
    typeof fallbackIssuedAtMs === 'number' &&
    Number.isFinite(fallbackIssuedAtMs) &&
    fallbackIssuedAtMs > 0
  ) {
    issuedAtMs = fallbackIssuedAtMs;
  }

  if (issuedAtMs === null) {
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

export function formatRemainingCountdown(remainingMs: number): string {
  const clampedSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(clampedSeconds / 60);
  const seconds = clampedSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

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
  if (
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('for security purposes')
  ) {
    return 'Muitas solicitações em sequência. Aguarde alguns instantes antes de enviar outro e-mail.';
  }
  if (lower.includes('same_password') || lower.includes('different from the old password')) {
    return 'A nova senha deve ser diferente da sua senha atual.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return `A nova senha deve conter no mínimo ${PASSWORD_MIN_LENGTH} caracteres.`;
  }
  if (
    lower.includes('auth session missing') ||
    lower.includes('invalid session') ||
    lower.includes('not authenticated')
  ) {
    return 'Sessão de recuperação inválida ou expirada. Solicite um novo link de alteração de senha.';
  }

  return message || 'Não foi possível concluir a recuperação de senha. Tente novamente.';
}
