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
