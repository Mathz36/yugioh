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
