import * as dotenv from 'dotenv';
import { pingSupabaseDatabase } from '../src/services/supabase-keep-alive.js';

dotenv.config();

async function runKeepAlive(): Promise<void> {
  const result = await pingSupabaseDatabase({ env: process.env });

  if (!result.ok) {
    console.error(
      `[Supabase Keep-Alive] Failed (status=${result.status}, latencyMs=${result.latencyMs}): ${result.error}`
    );
    process.exit(1);
  }

  console.log(
    `[Supabase Keep-Alive] Active (status=${result.status}, latencyMs=${result.latencyMs}, timestamp=${result.timestamp})`
  );
}

runKeepAlive().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unexpected error';
  console.error(`[Supabase Keep-Alive] Fatal error: ${message}`);
  process.exit(1);
});
