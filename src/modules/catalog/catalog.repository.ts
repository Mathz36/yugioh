import type { CardData, CardEffectType } from '../../shared/types/card.types.js';
import type { DuelistKingdomFilter, SupabaseCardRow } from './catalog.types.js';

/**
 * Pure helper that builds PostgREST query parameters for Duelist Kingdom catalog queries.
 */
export function buildDuelistKingdomQueryParams(filter: DuelistKingdomFilter = {}): URLSearchParams {
  const params = new URLSearchParams();
  params.set('is_duelist_kingdom', 'eq.true');
  params.set('order', 'name.asc');
  params.set('limit', String(filter.limit || 50));
  params.set('offset', String(filter.offset || 0));

  if (filter.type) {
    params.set('type', `eq.${filter.type}`);
  }
  if (filter.level !== undefined) {
    params.set('level', `eq.${filter.level}`);
  }
  if (filter.attribute) {
    params.set('attribute', `eq.${filter.attribute}`);
  }
  if (filter.search) {
    params.set('name', `ilike.*${filter.search}*`);
  }

  return params;
}

/**
 * Pure mapper converting a Supabase `public.cards` row into domain `CardData`.
 */
export function mapSupabaseCardRowToCardData(row: SupabaseCardRow): CardData {
  return {
    id: String(row.id),
    name: row.name,
    namePt: row.namePt,
    type: row.type,
    level: row.level || 0,
    attack: row.atk || 0,
    defense: row.def || 0,
    description: row.description,
    descriptionPt: row.descriptionPt,
    imageUrl: row.image_url,
    effectType: (row.effect_type as CardEffectType) || undefined,
    effectDefinition: row.effect_definition || undefined,
  };
}

/**
 * Data access repository for Supabase `public.cards` PostgREST queries.
 */
export class CatalogRepository {
  private readonly supabaseUrl: string;
  private readonly apiKey: string;
  private readonly fetchFn: typeof fetch;

  constructor(supabaseUrl: string, apiKey: string, fetchFn: typeof fetch = fetch) {
    this.supabaseUrl = supabaseUrl.replace(/\/$/, '');
    this.apiKey = apiKey;
    this.fetchFn = fetchFn;
  }

  public async fetchDuelistKingdomRows(filter: DuelistKingdomFilter = {}): Promise<SupabaseCardRow[]> {
    const params = buildDuelistKingdomQueryParams(filter);
    const url = `${this.supabaseUrl}/rest/v1/cards?${params.toString()}`;

    const response = await this.fetchFn(url, {
      headers: {
        apikey: this.apiKey,
        Authorization: `Bearer ${this.apiKey}`,
      },
    });

    if (!response.ok) {
      throw new Error(
        `Failed to fetch Duelist Kingdom cards: ${response.status} ${response.statusText}`
      );
    }

    return (await response.json()) as SupabaseCardRow[];
  }
}
