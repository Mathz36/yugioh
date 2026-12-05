import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  pingSupabaseDatabase,
  resolveSupabaseKeepAliveConfig,
  validateCronAuthorization,
} from './supabase-keep-alive.js';
import handler, { KeepAliveResponse } from '../../api/supabase-keep-alive.js';

function createMockResponse(): {
  res: KeepAliveResponse;
  statusCode: number;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
  ended: boolean;
} {
  const state = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: null as Record<string, unknown> | null,
    ended: false,
    res: {} as KeepAliveResponse,
  };

  state.res = {
    status(code: number) {
      state.statusCode = code;
      return state.res;
    },
    setHeader(name: string, value: string) {
      state.headers[name.toLowerCase()] = value;
    },
    json(payload: Record<string, unknown>) {
      state.body = payload;
    },
    end() {
      state.ended = true;
    },
  };

  return state;
}

describe('Supabase Keep-Alive Service', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe('resolveSupabaseKeepAliveConfig', () => {
    it('prefers least-privilege anon key over service role key across Vercel prefixes', () => {
      // Arrange
      const env = {
        NEXT_PUBLIC_SUPABASE_URL: 'https://example-project.supabase.co/rest/v1',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-public-key',
        SUPABASE_SERVICE_ROLE_KEY: 'super-secret-service-role',
      };

      // Act
      const config = resolveSupabaseKeepAliveConfig(env);

      // Assert
      expect(config).toEqual({
        url: 'https://example-project.supabase.co',
        apiKey: 'anon-public-key',
        keySource: 'anon',
      });
    });

    it('falls back to publishable key and then service role key when anon key is absent', () => {
      // Arrange
      const publishableEnv = {
        SUPABASE_URL: 'https://proj.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_123',
        SUPABASE_SERVICE_ROLE_KEY: 'sb_service_role_999',
      };
      const serviceRoleEnv = {
        VITE_SUPABASE_URL: 'https://proj.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'sb_service_role_999',
      };

      // Act
      const publishableConfig = resolveSupabaseKeepAliveConfig(publishableEnv);
      const serviceRoleConfig = resolveSupabaseKeepAliveConfig(serviceRoleEnv);

      // Assert
      expect(publishableConfig?.keySource).toBe('publishable');
      expect(publishableConfig?.apiKey).toBe('sb_publishable_123');
      expect(serviceRoleConfig?.keySource).toBe('service_role');
      expect(serviceRoleConfig?.apiKey).toBe('sb_service_role_999');
    });

    it('rejects non-HTTPS external URLs and malformed URLs', () => {
      // Arrange
      const insecureEnv = {
        SUPABASE_URL: 'http://remote.supabase.co',
        SUPABASE_ANON_KEY: 'anon-key',
      };
      const malformedEnv = {
        SUPABASE_URL: 'not-a-valid-url',
        SUPABASE_ANON_KEY: 'anon-key',
      };

      // Act
      const insecureResult = resolveSupabaseKeepAliveConfig(insecureEnv);
      const malformedResult = resolveSupabaseKeepAliveConfig(malformedEnv);

      // Assert
      expect(insecureResult).toBeNull();
      expect(malformedResult).toBeNull();
    });
  });

  describe('validateCronAuthorization', () => {
    it('allows requests when CRON_SECRET is not configured', () => {
      // Arrange
      const authHeader = undefined;

      // Act
      const isAuthorized = validateCronAuthorization(authHeader, undefined);

      // Assert
      expect(isAuthorized).toBe(true);
    });

    it('accepts exact Bearer token and rejects wrong or missing tokens when CRON_SECRET is set', () => {
      // Arrange
      const secret = 'super-strong-cron-secret-value';

      // Act
      const valid = validateCronAuthorization(`Bearer ${secret}`, secret);
      const invalidToken = validateCronAuthorization('Bearer wrong-secret', secret);
      const missingPrefix = validateCronAuthorization(secret, secret);
      const missingHeader = validateCronAuthorization(undefined, secret);

      // Assert
      expect(valid).toBe(true);
      expect(invalidToken).toBe(false);
      expect(missingPrefix).toBe(false);
      expect(missingHeader).toBe(false);
    });
  });

  describe('pingSupabaseDatabase', () => {
    it('executes lightweight read-only cards query and returns ok on HTTP 200', async () => {
      // Arrange
      const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify([{ id: 89631139 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
      const env = {
        SUPABASE_URL: 'https://demo.supabase.co',
        SUPABASE_ANON_KEY: 'anon-test-key',
      };

      // Act
      const result = await pingSupabaseDatabase({ env, fetchFn: mockFetch });

      // Assert
      expect(result.ok).toBe(true);
      expect(result.status).toBe(200);
      expect(result.error).toBeUndefined();
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://demo.supabase.co/rest/v1/cards?select=id&limit=1',
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            apikey: 'anon-test-key',
            Authorization: 'Bearer anon-test-key',
          }),
        })
      );
    });

    it('returns sanitized error without leaking credentials on upstream HTTP failure or network error', async () => {
      // Arrange
      const secretKey = 'very-secret-key-should-never-leak';
      const env = {
        SUPABASE_URL: 'https://demo.supabase.co',
        SUPABASE_ANON_KEY: secretKey,
      };
      const httpErrorFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response('Service Unavailable', { status: 503 })
      );
      const networkErrorFetch = vi.fn<typeof fetch>().mockRejectedValue(
        new TypeError('fetch failed')
      );

      // Act
      const httpResult = await pingSupabaseDatabase({ env, fetchFn: httpErrorFetch });
      const networkResult = await pingSupabaseDatabase({ env, fetchFn: networkErrorFetch });

      // Assert
      expect(httpResult.ok).toBe(false);
      expect(httpResult.status).toBe(503);
      expect(httpResult.error).not.toContain(secretKey);

      expect(networkResult.ok).toBe(false);
      expect(networkResult.status).toBe(503);
      expect(networkResult.error).toContain('TypeError');
      expect(networkResult.error).not.toContain(secretKey);
    });
  });

  describe('Vercel API handler (/api/supabase-keep-alive)', () => {
    it('rejects non-GET/HEAD methods with 405', async () => {
      // Arrange
      const mockRes = createMockResponse();

      // Act
      await handler({ method: 'POST', headers: {} }, mockRes.res);

      // Assert
      expect(mockRes.statusCode).toBe(405);
      expect(mockRes.headers.allow).toBe('GET, HEAD');
      expect(mockRes.body).toEqual({ ok: false, error: 'Method not allowed.' });
    });

    it('rejects unauthorized requests with 401 when CRON_SECRET is configured', async () => {
      // Arrange
      vi.stubEnv('CRON_SECRET', 'expected-cron-secret-1234');
      const mockRes = createMockResponse();

      // Act
      await handler(
        { method: 'GET', headers: { authorization: 'Bearer wrong-token' } },
        mockRes.res
      );

      // Assert
      expect(mockRes.statusCode).toBe(401);
      expect(mockRes.body).toEqual({ ok: false, error: 'Unauthorized cron invocation.' });
    });

    it('returns 200 with ok payload when authorized and Supabase responds', async () => {
      // Arrange
      vi.stubEnv('CRON_SECRET', 'expected-cron-secret-1234');
      vi.stubEnv('SUPABASE_URL', 'https://demo.supabase.co');
      vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key-123');
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(JSON.stringify([{ id: 1 }]), { status: 200 })
      );
      const mockRes = createMockResponse();

      // Act
      await handler(
        { method: 'GET', headers: { authorization: 'Bearer expected-cron-secret-1234' } },
        mockRes.res
      );

      // Assert
      expect(mockRes.statusCode).toBe(200);
      expect(mockRes.headers['cache-control']).toBe('no-store, max-age=0');
      expect(mockRes.body?.ok).toBe(true);
      expect(mockRes.body?.status).toBe(200);
      expect(JSON.stringify(mockRes.body)).not.toContain('anon-key-123');
    });
  });
});
