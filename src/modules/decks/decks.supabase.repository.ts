import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DeckCardEntry,
  MAX_CUSTOM_DECKS,
  StoredCustomDeckRecord,
  UUID_REGEX,
} from './decks.types.js';
import { resolveCardData } from './decks.mapper.js';
import { isStarterDeckId } from './decks.validator.js';

/**
 * Supabase persistence repository for `public.decks` and `public.deck_cards`.
 */
export class SupabaseDeckRepository {
  private client: SupabaseClient | null;

  constructor(client: SupabaseClient | null) {
    this.client = client;
  }

  public setClient(client: SupabaseClient | null): void {
    this.client = client;
  }

  public hasClient(): boolean {
    return this.client !== null;
  }

  public async fetchCustomDecks(userId: string): Promise<StoredCustomDeckRecord[] | null> {
    if (!this.client) return null;

    try {
      const { data: deckRows, error: decksError } = await this.client
        .from('decks')
        .select('id, user_id, name, description, is_active, created_at, updated_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .limit(MAX_CUSTOM_DECKS);

      if (decksError || !Array.isArray(deckRows)) {
        return null;
      }

      if (deckRows.length === 0) {
        return [];
      }

      const deckIds = deckRows.map((d: any) => String(d.id));
      const { data: cardRows, error: cardsError } = await this.client
        .from('deck_cards')
        .select('deck_id, card_id, quantity, cards(*)')
        .in('deck_id', deckIds);

      if (cardsError) {
        return null;
      }

      const entriesByDeckId = new Map<string, DeckCardEntry[]>();
      for (const row of cardRows || []) {
        const dId = String((row as any).deck_id);
        const cId = String((row as any).card_id);
        const qty = Number((row as any).quantity) || 1;
        const joinedCard = (row as any).cards;
        const resolvedCard = resolveCardData(cId, joinedCard);

        const list = entriesByDeckId.get(dId) || [];
        list.push({
          cardId: cId,
          quantity: qty,
          card: resolvedCard,
        });
        entriesByDeckId.set(dId, list);
      }

      return deckRows.map((row: any) => ({
        id: String(row.id),
        userId: String(row.user_id),
        name: String(row.name),
        description: row.description ? String(row.description) : undefined,
        isActive: Boolean(row.is_active),
        cards: entriesByDeckId.get(String(row.id)) || [],
        createdAt: String(row.created_at || new Date().toISOString()),
        updatedAt: String(row.updated_at || new Date().toISOString()),
      }));
    } catch {
      return null;
    }
  }

  public async persistCustomDeck(
    userId: string,
    record: StoredCustomDeckRecord,
    isUpdate: boolean
  ): Promise<{ id: string; createdAt: string; updatedAt: string } | null> {
    if (!this.client) return null;

    try {
      if (record.isActive) {
        await this.client
          .from('decks')
          .update({ is_active: false, updated_at: record.updatedAt })
          .eq('user_id', userId);
      }

      let persistedDeckId = record.id;
      let createdAt = record.createdAt;
      let updatedAt = record.updatedAt;

      if (isUpdate) {
        const { data, error } = await this.client
          .from('decks')
          .update({
            name: record.name,
            description: record.description ?? null,
            is_active: record.isActive,
            updated_at: record.updatedAt,
          })
          .eq('id', record.id)
          .eq('user_id', userId)
          .select('id, created_at, updated_at')
          .single();

        if (error) return null;
        if (data) {
          persistedDeckId = String((data as any).id);
          createdAt = String((data as any).created_at || createdAt);
          updatedAt = String((data as any).updated_at || updatedAt);
        }

        await this.client.from('deck_cards').delete().eq('deck_id', persistedDeckId);
      } else {
        const { data, error } = await this.client
          .from('decks')
          .insert({
            id: UUID_REGEX.test(record.id) ? record.id : undefined,
            user_id: userId,
            name: record.name,
            description: record.description ?? null,
            is_active: record.isActive,
          })
          .select('id, created_at, updated_at')
          .single();

        if (error) return null;
        if (data) {
          persistedDeckId = String((data as any).id);
          createdAt = String((data as any).created_at || createdAt);
          updatedAt = String((data as any).updated_at || updatedAt);
        }
      }

      const deckCardPayloads = record.cards.map((entry) => {
        const cId = String(entry.cardId || entry.card.id);
        return {
          deck_id: persistedDeckId,
          card_id: Number.isNaN(Number(cId)) ? cId : Number(cId),
          quantity: entry.quantity,
        };
      });

      const { error: cardsInsertError } = await this.client
        .from('deck_cards')
        .insert(deckCardPayloads);

      if (cardsInsertError) {
        return null;
      }

      return { id: persistedDeckId, createdAt, updatedAt };
    } catch {
      return null;
    }
  }

  public async setMainDeck(userId: string, deckId: string): Promise<void> {
    if (!this.client) return;

    try {
      await this.client
        .from('decks')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('user_id', userId);

      if (!isStarterDeckId(deckId)) {
        await this.client
          .from('decks')
          .update({ is_active: true, updated_at: new Date().toISOString() })
          .eq('id', deckId)
          .eq('user_id', userId);
      }
    } catch {
      // Transparent fallback: local state is already updated
    }
  }

  public async deleteCustomDeck(userId: string, deckId: string): Promise<void> {
    if (!this.client) return;

    try {
      await this.client
        .from('decks')
        .delete()
        .eq('id', deckId)
        .eq('user_id', userId);
    } catch {
      // Transparent fallback to localStorage removal
    }
  }
}
