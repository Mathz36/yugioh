/**
 * Strangler Fig facade preserving backward compatibility for @duel/card-catalog-service.
 * Implementation now lives in src/modules/catalog/.
 */
export type {
  DuelistKingdomFilter,
  SupabaseCardRow,
} from '../modules/catalog/index.js';
export { CardCatalogService } from '../modules/catalog/index.js';
