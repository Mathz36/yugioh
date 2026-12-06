import { describe, expect, it, vi } from 'vitest';
import {
  buildDuelistKingdomQueryParams,
  CardCatalogService,
  createKaibaDeck,
  createYugiDeck,
  mapSupabaseCardRowToCardData,
} from './index.js';
import type { SupabaseCardRow } from './catalog.types.js';

describe('catalog module (Vertical Slice)', () => {
  it('buildDuelistKingdomQueryParams applies defaults and optional filters', () => {
    // Arrange
    const filter = {
      type: 'Normal Monster',
      level: 7,
      attribute: 'DARK',
      search: 'Magician',
      limit: 20,
      offset: 10,
    };

    // Act
    const params = buildDuelistKingdomQueryParams(filter);

    // Assert
    expect(params.get('is_duelist_kingdom')).toBe('eq.true');
    expect(params.get('order')).toBe('name.asc');
    expect(params.get('limit')).toBe('20');
    expect(params.get('offset')).toBe('10');
    expect(params.get('type')).toBe('eq.Normal Monster');
    expect(params.get('level')).toBe('eq.7');
    expect(params.get('attribute')).toBe('eq.DARK');
    expect(params.get('name')).toBe('ilike.*Magician*');
  });

  it('mapSupabaseCardRowToCardData maps nullable columns cleanly to CardData', () => {
    // Arrange
    const row: SupabaseCardRow = {
      id: 46986414,
      name: 'Dark Magician',
      namePt: 'Mago Negro',
      type: 'Normal Monster',
      level: 7,
      atk: 2500,
      def: 2100,
      attribute: 'DARK',
      race: 'Spellcaster',
      description: 'The ultimate wizard.',
      image_url: 'https://images.ygoprodeck.com/images/cards/46986414.jpg',
      storage_image_path: null,
      effect_type: null,
      effect_definition: null,
    };

    // Act
    const card = mapSupabaseCardRowToCardData(row);

    // Assert
    expect(card.id).toBe('46986414');
    expect(card.name).toBe('Dark Magician');
    expect(card.namePt).toBe('Mago Negro');
    expect(card.attack).toBe(2500);
    expect(card.defense).toBe(2100);
    expect(card.effectType).toBeUndefined();
    expect(card.effectDefinition).toBeUndefined();
  });

  it('CardCatalogService fetches and maps Duelist Kingdom cards via repository', async () => {
    // Arrange
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 89631139,
          name: 'Blue-Eyes White Dragon',
          type: 'Normal Monster',
          level: 8,
          atk: 3000,
          def: 2500,
          attribute: 'LIGHT',
          race: 'Dragon',
          description: 'Legendary dragon.',
          image_url: 'https://images.ygoprodeck.com/images/cards/89631139.jpg',
          storage_image_path: null,
        },
      ],
    }) as unknown as typeof fetch;
    const service = new CardCatalogService('https://example.supabase.co/', 'anon-key', mockFetch);

    // Act
    const cards = await service.getDuelistKingdomCards({ limit: 5 });

    // Assert
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(cards).toHaveLength(1);
    expect(cards[0].id).toBe('89631139');
    expect(cards[0].attack).toBe(3000);
  });

  it('CardCatalogService throws descriptive error on HTTP failure', async () => {
    // Arrange
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
    }) as unknown as typeof fetch;
    const service = new CardCatalogService('https://example.supabase.co', 'anon-key', mockFetch);

    // Act & Assert
    await expect(service.getDuelistKingdomCards()).rejects.toThrow(
      'Failed to fetch Duelist Kingdom cards: 500 Internal Server Error'
    );
  });

  it('starter deck factories build balanced 40-card classic decks', () => {
    // Arrange & Act
    const yugi = createYugiDeck();
    const kaiba = createKaibaDeck();

    // Assert
    expect(yugi).toHaveLength(40);
    expect(kaiba).toHaveLength(40);
  });
});
