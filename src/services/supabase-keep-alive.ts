import { createHash, timingSafeEqual } from 'node:crypto';

export interface SupabaseKeepAliveConfig {
  url: string;
  apiKey: string;
  keySource: 'anon' | 'publishable' | 'service_role';
}

export interface SupabaseKeepAliveResult {
  ok: boolean;
  status: number;
  timestamp: string;
  latencyMs: number;
  error?: string;
}

export interface PingSupabaseOptions {
  env?: Record<string, string | undefined>;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Resolves Supabase URL and least-privilege API key from environment variables.
 * Prefers anon/publishable keys since the `public.cards` table allows read-only SELECT via RLS.
 */
export function resolveSupabaseKeepAliveConfig(
  env: Record<string, string | undefined> = process.env
): SupabaseKeepAliveConfig | null {
  const rawUrl = (
    env.SUPABASE_URL ||
    env.NEXT_PUBLIC_SUPABASE_URL ||
    env.VITE_SUPABASE_URL ||
    ''
  ).trim();

  if (!rawUrl) {
    return null;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return null;
  }

  const isAllowedProtocol =
    parsedUrl.protocol === 'https:' ||
    (parsedUrl.protocol === 'http:' &&
      (parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1'));

  if (!isAllowedProtocol) {
    return null;
  }

  const anonKey = (
    env.SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (anonKey) {
    return {
      url: parsedUrl.origin,
      apiKey: anonKey,
      keySource: 'anon',
    };
  }

  const publishableKey = (
    env.SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();

  if (publishableKey) {
    return {
      url: parsedUrl.origin,
      apiKey: publishableKey,
      keySource: 'publishable',
    };
  }

  const serviceRoleKey = (
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.SUPABASE_SECRET_KEY ||
    env.VITE_SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();

  if (serviceRoleKey) {
    return {
      url: parsedUrl.origin,
      apiKey: serviceRoleKey,
      keySource: 'service_role',
    };
  }

  return null;
}

/**
 * Validates the Authorization header against CRON_SECRET using constant-time comparison.
 * When CRON_SECRET is not configured, authorization passes to allow frictionless Vercel Cron runs.
 */
export function validateCronAuthorization(
  authorizationHeader: string | string[] | undefined,
  cronSecret: string | undefined
): boolean {
  const normalizedSecret = (cronSecret || '').trim();
  if (!normalizedSecret) {
    return true;
  }

  const headerValue = Array.isArray(authorizationHeader)
    ? authorizationHeader[0]
    : authorizationHeader;

  if (!headerValue || !headerValue.startsWith('Bearer ')) {
    return false;
  }

  const providedToken = headerValue.slice('Bearer '.length).trim();
  if (!providedToken) {
    return false;
  }

  const expectedDigest = createHash('sha256').update(normalizedSecret).digest();
  const providedDigest = createHash('sha256').update(providedToken).digest();
  return timingSafeEqual(expectedDigest, providedDigest);
}

/**
 * Performs a lightweight read-only query against public.cards via Supabase PostgREST
 * (`SELECT id FROM public.cards LIMIT 1`) to register real database activity and prevent
 * Supabase Free Tier inactivity pausing.
 */
export async function pingSupabaseDatabase(
  options: PingSupabaseOptions = {}
): Promise<SupabaseKeepAliveResult> {
  const timestamp = new Date().toISOString();
  const config = resolveSupabaseKeepAliveConfig(options.env);

  if (!config) {
    return {
      ok: false,
      status: 500,
      timestamp,
      latencyMs: 0,
      error: 'Supabase credentials are not properly configured.',
    };
  }

  const fetchImpl = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const endpoint = `${config.url}/rest/v1/cards?select=id&limit=1`;
  const startedAt = Date.now();

  try {
    const response = await fetchImpl(endpoint, {
      method: 'GET',
      headers: {
        apikey: config.apiKey,
        Authorization: `Bearer ${config.apiKey}`,
        Accept: 'application/json',
        'X-Client-Info': 'yugioh-supabase-keep-alive',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    const latencyMs = Math.max(0, Date.now() - startedAt);

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        timestamp,
        latencyMs,
        error: `Supabase keep-alive query failed with HTTP ${response.status}.`,
      };
    }

    return {
      ok: true,
      status: response.status,
      timestamp,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Math.max(0, Date.now() - startedAt);
    const reason = err instanceof Error ? err.name : 'UnknownError';
    return {
      ok: false,
      status: 503,
      timestamp,
      latencyMs,
      error: `Supabase keep-alive request failed (${reason}).`,
    };
  }
}
