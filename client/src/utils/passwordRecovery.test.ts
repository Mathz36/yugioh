import { describe, it, expect, vi } from 'vitest';
import {
  PASSWORD_RECOVERY_TTL_MS,
  PASSWORD_RECOVERY_PATH,
  buildPasswordRecoveryRedirectUrl,
  completePasswordReset,
  evaluateRecoveryWindow,
  extractJwtIssuedAtMs,
  formatRemainingCountdown,
  parseRecoveryUrl,
  requestPasswordRecovery,
  translateRecoveryError,
  validateNewPassword,
  validateRecoveryEmail,
  validateRecoverySession,
  verifyRecoveryTokenHash,
} from './passwordRecovery';
import { PasswordRecoveryModal } from '../components/PasswordRecoveryModal';
import { KeyIcon, MailIcon, EyeIcon } from '../components/icons/HudIcons';

function createMockJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature`;
}

describe('Password Recovery Security & 10-Minute Expiration Flow (AAA Standard)', () => {
  it('should enforce a strict 10-minute (600,000 ms) token expiration constant and export UI components', () => {
    // Arrange & Act
    const ttlMs = PASSWORD_RECOVERY_TTL_MS;

    // Assert
    expect(ttlMs).toBe(600_000);
    expect(PASSWORD_RECOVERY_PATH).toBe('/reset-password');
    expect(typeof PasswordRecoveryModal).toBe('function');
    expect(typeof KeyIcon).toBe('function');
    expect(typeof MailIcon).toBe('function');
    expect(typeof EyeIcon).toBe('function');
  });

  describe('URL Callback Detection (parseRecoveryUrl & buildPasswordRecoveryRedirectUrl)', () => {
    it('should detect Supabase implicit recovery hash callback', () => {
      // Arrange
      const loc = {
        pathname: '/reset-password',
        search: '',
        hash: '#access_token=jwt_abc&refresh_token=ref_123&type=recovery',
      };

      // Act
      const parsed = parseRecoveryUrl(loc);

      // Assert
      expect(parsed.isRecoveryFlow).toBe(true);
      expect(parsed.hasImplicitTokens).toBe(true);
      expect(parsed.tokenHash).toBeNull();
      expect(parsed.isExpiredError).toBe(false);
    });

    it('should detect Supabase token_hash recovery query callback', () => {
      // Arrange
      const loc = {
        pathname: '/reset-password',
        search: '?token_hash=pkce_hash_xyz&type=recovery',
        hash: '',
      };

      // Act
      const parsed = parseRecoveryUrl(loc);

      // Assert
      expect(parsed.isRecoveryFlow).toBe(true);
      expect(parsed.tokenHash).toBe('pkce_hash_xyz');
      expect(parsed.hasImplicitTokens).toBe(false);
    });

    it('should detect expired OTP error callback from Supabase hash', () => {
      // Arrange
      const loc = {
        pathname: '/reset-password',
        search: '',
        hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
      };

      // Act
      const parsed = parseRecoveryUrl(loc);

      // Assert
      expect(parsed.isRecoveryFlow).toBe(true);
      expect(parsed.errorCode).toBe('otp_expired');
      expect(parsed.isExpiredError).toBe(true);
    });

    it('should not trigger recovery flow on standard root URL', () => {
      // Arrange
      const loc = {
        pathname: '/',
        search: '',
        hash: '',
      };

      // Act
      const parsed = parseRecoveryUrl(loc);

      // Assert
      expect(parsed.isRecoveryFlow).toBe(false);
      expect(parsed.tokenHash).toBeNull();
      expect(parsed.code).toBeNull();
    });

    it('should build safe same-origin redirect URL and reject malicious protocols', () => {
      // Arrange & Act
      const validRedirect = buildPasswordRecoveryRedirectUrl('https://reino-duelistas.vercel.app/');

      // Assert
      expect(validRedirect).toBe('https://reino-duelistas.vercel.app/reset-password');
      expect(() => buildPasswordRecoveryRedirectUrl('javascript:alert(1)')).toThrow();
      expect(() => buildPasswordRecoveryRedirectUrl('')).toThrow();
    });
  });

  describe('Input Validation', () => {
    it('should validate and normalize recovery emails', () => {
      // Arrange & Act
      const valid = validateRecoveryEmail('  Yugi.Muto@Duel.com  ');
      const invalid = validateRecoveryEmail('invalid-email');
      const empty = validateRecoveryEmail('   ');

      // Assert
      expect(valid).toEqual({ valid: true, email: 'yugi.muto@duel.com' });
      expect(invalid.valid).toBe(false);
      expect(empty.valid).toBe(false);
    });

    it('should enforce minimum password length and confirmation match', () => {
      // Arrange & Act
      const tooShort = validateNewPassword('12345', '12345');
      const whitespaceOnly = validateNewPassword('      ', '      ');
      const mismatch = validateNewPassword('darkmagician1', 'darkmagician2');
      const valid = validateNewPassword('darkmagician2500', 'darkmagician2500');

      // Assert
      expect(tooShort.valid).toBe(false);
      expect(whitespaceOnly.valid).toBe(false);
      expect(mismatch.valid).toBe(false);
      expect(valid.valid).toBe(true);
    });
  });

  describe('Strict 10-Minute Expiration Window (evaluateRecoveryWindow)', () => {
    it('should allow token within 9 minutes and 59 seconds of recovery_sent_at', () => {
      // Arrange
      const sentAtMs = Date.UTC(2026, 11, 5, 12, 0, 0);
      const sentAtIso = new Date(sentAtMs).toISOString();
      const nowAt9m59s = sentAtMs + 9 * 60 * 1000 + 59 * 1000;

      // Act
      const result = evaluateRecoveryWindow(sentAtIso, null, nowAt9m59s);

      // Assert
      expect(result.isExpired).toBe(false);
      expect(result.remainingMs).toBe(1000);
      expect(formatRemainingCountdown(result.remainingMs)).toBe('00:01');
    });

    it('should mark token as EXPIRED at exactly 10 minutes (600,000 ms)', () => {
      // Arrange
      const sentAtMs = Date.UTC(2026, 11, 5, 12, 0, 0);
      const sentAtIso = new Date(sentAtMs).toISOString();
      const nowAt10mExact = sentAtMs + 10 * 60 * 1000;

      // Act
      const result = evaluateRecoveryWindow(sentAtIso, null, nowAt10mExact);

      // Assert
      expect(result.isExpired).toBe(true);
      expect(result.remainingMs).toBe(0);
      expect(formatRemainingCountdown(result.remainingMs)).toBe('00:00');
    });

    it('should fall back to JWT iat timestamp when recovery_sent_at is absent', () => {
      // Arrange
      const issuedAtSec = Math.floor(Date.UTC(2026, 11, 5, 12, 0, 0) / 1000);
      const jwt = createMockJwt({ iat: issuedAtSec, sub: 'user-123' });
      const nowAfter5m = issuedAtSec * 1000 + 5 * 60 * 1000;

      // Act
      const extractedIat = extractJwtIssuedAtMs(jwt);
      const result = evaluateRecoveryWindow(null, extractedIat, nowAfter5m);

      // Assert
      expect(extractedIat).toBe(issuedAtSec * 1000);
      expect(result.isExpired).toBe(false);
      expect(formatRemainingCountdown(result.remainingMs)).toBe('05:00');
    });

    it('should fail closed (expired) when neither recovery_sent_at nor fallback timestamp exists', () => {
      // Arrange & Act
      const result = evaluateRecoveryWindow(null, null, Date.now());

      // Assert
      expect(result.isExpired).toBe(true);
      expect(result.remainingMs).toBe(0);
    });
  });

  describe('Supabase Auth Orchestration (request, verify, validate, complete)', () => {
    it('should request password reset with safe redirectTo and anti-enumeration message', async () => {
      // Arrange
      const resetPasswordForEmail = vi.fn().mockResolvedValue({ data: {}, error: null });
      const mockClient = { auth: { resetPasswordForEmail } } as any;

      // Act
      const res = await requestPasswordRecovery(
        mockClient,
        'Kaiba@Corp.com',
        'https://reino-dos-duelistas.vercel.app'
      );

      // Assert
      expect(resetPasswordForEmail).toHaveBeenCalledWith('kaiba@corp.com', {
        redirectTo: 'https://reino-dos-duelistas.vercel.app/reset-password',
      });
      expect(res.success).toBe(true);
      expect(res.message).toContain('10 minutos');
    });

    it('should revoke session via signOut() when recovery session exceeds 10 minutes', async () => {
      // Arrange
      const signOut = vi.fn().mockResolvedValue({ error: null });
      const mockClient = { auth: { signOut } } as any;
      const sentAtMs = Date.UTC(2026, 11, 5, 12, 0, 0);
      const nowAfter11m = sentAtMs + 11 * 60 * 1000;
      const expiredSession = {
        access_token: createMockJwt({ iat: Math.floor(sentAtMs / 1000) }),
        user: {
          id: 'u-1',
          email: 'yugi@duel.com',
          recovery_sent_at: new Date(sentAtMs).toISOString(),
        },
      } as any;

      // Act
      const validation = await validateRecoverySession(mockClient, expiredSession, nowAfter11m);

      // Assert
      expect(validation.valid).toBe(false);
      expect(validation.expired).toBe(true);
      expect(signOut).toHaveBeenCalledTimes(1);
    });

    it('should verify token_hash via verifyOtp and revoke immediately if recovery_sent_at expired', async () => {
      // Arrange
      const sentAtMs = Date.UTC(2026, 11, 5, 12, 0, 0);
      const nowAfter15m = sentAtMs + 15 * 60 * 1000;
      const signOut = vi.fn().mockResolvedValue({ error: null });
      const verifyOtp = vi.fn().mockResolvedValue({
        data: {
          session: {
            access_token: createMockJwt({ iat: Math.floor(sentAtMs / 1000) }),
            user: {
              id: 'u-2',
              email: 'joey@duel.com',
              recovery_sent_at: new Date(sentAtMs).toISOString(),
            },
          },
        },
        error: null,
      });
      const mockClient = { auth: { verifyOtp, signOut } } as any;

      // Act
      const res = await verifyRecoveryTokenHash(mockClient, 'hash_token_123', nowAfter15m);

      // Assert
      expect(verifyOtp).toHaveBeenCalledWith({
        token_hash: 'hash_token_123',
        type: 'recovery',
      });
      expect(res.valid).toBe(false);
      expect(res.expired).toBe(true);
      expect(signOut).toHaveBeenCalledTimes(1);
    });

    it('should block password reset and signOut() if 10-minute window expired before form submission', async () => {
      // Arrange
      const updateUser = vi.fn();
      const signOut = vi.fn().mockResolvedValue({ error: null });
      const mockClient = { auth: { updateUser, signOut } } as any;
      const expiresAtMs = Date.UTC(2026, 11, 5, 12, 10, 0);
      const nowPastDeadline = expiresAtMs + 500;

      // Act
      const res = await completePasswordReset(
        mockClient,
        'NewStrongPass123',
        'NewStrongPass123',
        expiresAtMs,
        nowPastDeadline
      );

      // Assert
      expect(res.success).toBe(false);
      expect(res.expired).toBe(true);
      expect(updateUser).not.toHaveBeenCalled();
      expect(signOut).toHaveBeenCalledTimes(1);
    });

    it('should update password via Supabase Auth and signOut() temporary recovery session on success', async () => {
      // Arrange
      const updateUser = vi.fn().mockResolvedValue({ data: { user: { id: 'u-1' } }, error: null });
      const signOut = vi.fn().mockResolvedValue({ error: null });
      const mockClient = { auth: { updateUser, signOut } } as any;
      const nowMs = Date.UTC(2026, 11, 5, 12, 5, 0);
      const expiresAtMs = nowMs + 5 * 60 * 1000;

      // Act
      const res = await completePasswordReset(
        mockClient,
        'BlueEyes3000!',
        'BlueEyes3000!',
        expiresAtMs,
        nowMs
      );

      // Assert
      expect(res.success).toBe(true);
      expect(res.expired).toBe(false);
      expect(updateUser).toHaveBeenCalledWith({ password: 'BlueEyes3000!' });
      expect(signOut).toHaveBeenCalledTimes(1);
    });

    it('should translate same_password and otp_expired Supabase errors cleanly to PT-BR', () => {
      // Arrange & Act
      const samePass = translateRecoveryError('New password should be different from the old password.');
      const expired = translateRecoveryError('Email link is invalid or has expired');

      // Assert
      expect(samePass).toContain('diferente da sua senha atual');
      expect(expired).toContain('10 minutos');
    });
  });
});
