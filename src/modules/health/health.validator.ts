import { createHash, timingSafeEqual } from 'node:crypto';
import type { SupabaseKeepAliveConfig } from './health.types.js';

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
