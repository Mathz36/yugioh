import type {
  PingSupabaseOptions,
  SupabaseKeepAliveResult,
} from './health.types.js';
import { resolveSupabaseKeepAliveConfig } from './health.validator.js';

const DEFAULT_TIMEOUT_MS = 10_000;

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
