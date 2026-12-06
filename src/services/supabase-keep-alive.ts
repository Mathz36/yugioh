/**
 * Strangler Fig facade preserving backward compatibility for api/ and scripts/.
 * Implementation now lives in src/modules/health/.
 */
export type {
  SupabaseKeepAliveConfig,
  SupabaseKeepAliveResult,
  PingSupabaseOptions,
} from '../modules/health/index.js';

export {
  resolveSupabaseKeepAliveConfig,
  validateCronAuthorization,
  pingSupabaseDatabase,
} from '../modules/health/index.js';
