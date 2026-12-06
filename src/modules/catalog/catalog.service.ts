import type { CardData } from '../../shared/types/card.types.js';
import type { DuelistKingdomFilter } from './catalog.types.js';
import {
  CatalogRepository,
  mapSupabaseCardRowToCardData,
} from './catalog.repository.js';

/**
 * Service to query Duelist Kingdom cards and catalog in TypeScript.
 */
export class CardCatalogService {
  private readonly repository: CatalogRepository;

  constructor(supabaseUrl: string, apiKey: string, fetchFn: typeof fetch = fetch) {
    this.repository = new CatalogRepository(supabaseUrl, apiKey, fetchFn);
  }

  /**
   * Fetches cards marked specifically as Duelist Kingdom era.
   */
  public async getDuelistKingdomCards(filter: DuelistKingdomFilter = {}): Promise<CardData[]> {
    const rows = await this.repository.fetchDuelistKingdomRows(filter);
    return rows.map(mapSupabaseCardRowToCardData);
  }
}
