import {
  pingSupabaseDatabase,
  validateCronAuthorization,
} from '../src/services/supabase-keep-alive.js';

export interface KeepAliveRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}

export interface KeepAliveResponse {
  status(code: number): KeepAliveResponse;
  setHeader(name: string, value: string): void;
  json(body: Record<string, unknown>): void;
  end(): void;
}

/**
 * Vercel Serverless Function invoked by Vercel Cron (`vercel.json`) to keep the
 * Supabase Free Tier PostgreSQL instance active with a lightweight read-only query.
 */
export default async function handler(
  req: KeepAliveRequest,
  res: KeepAliveResponse
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).json({
      ok: false,
      error: 'Method not allowed.',
    });
    return;
  }

  const authHeader = req.headers.authorization ?? req.headers.Authorization;
  if (!validateCronAuthorization(authHeader, process.env.CRON_SECRET)) {
    res.status(401).json({
      ok: false,
      error: 'Unauthorized cron invocation.',
    });
    return;
  }

  const result = await pingSupabaseDatabase({ env: process.env });
  const httpStatus = result.ok ? 200 : result.status >= 500 ? result.status : 502;

  if (method === 'HEAD') {
    res.status(httpStatus).end();
    return;
  }

  res.status(httpStatus).json({
    ok: result.ok,
    status: result.status,
    timestamp: result.timestamp,
    latencyMs: result.latencyMs,
    ...(result.error ? { error: result.error } : {}),
  });
}
