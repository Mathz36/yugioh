import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { CardData } from '../../shared/types/card.types.js';
import { generateUuid } from '../../shared/utils/crypto-random.js';
import {
  CustomDeckInput,
  DeckModel,
  DeckServiceOptions,
  MAX_CARD_COPIES,
  MAX_CUSTOM_DECKS,
  STARTER_YUGI_DECK_ID,
  StoredCustomDeckRecord,
  UserDeck,
} from './decks.types.js';
import {
  buildStarterDecks,
  expandDeckCards,
  hydrateCustomDeck,
} from './decks.mapper.js';
import {
  canonicalizeStarterDeckId,
  isStarterDeckId,
  isSupabaseEligibleUserId,
  normalizeUserId,
  validateAndNormalizeCards,
  validateAndSanitizeDeckName,
} from './decks.validator.js';
import { LocalDeckRepository } from './decks.local.repository.js';
import { SupabaseDeckRepository } from './decks.supabase.repository.js';

/**
 * Service responsible for CRUD operations of user decks (pre-built starter decks
 * + up to 3 custom decks per user), connecting to Supabase (`decks` and `deck_cards`)
 * with automatic, transparent fallback to `localStorage` for quick matches and guest mode.
 */
export class DeckService {
  public static readonly MAX_USER_DECKS = MAX_CUSTOM_DECKS;
  public static readonly MAX_CUSTOM_DECKS = MAX_CUSTOM_DECKS;
  public static readonly MAX_COPIES_PER_CARD = MAX_CARD_COPIES;
  public static readonly MAX_CARD_COPIES = MAX_CARD_COPIES;

  private supabase: SupabaseClient | null = null;
  private readonly localRepo: LocalDeckRepository;
  private readonly supabaseRepo: SupabaseDeckRepository;

  constructor(options: DeckServiceOptions = {}) {
    this.localRepo = new LocalDeckRepository(options.storage);

    if (options.supabaseClient !== undefined) {
      this.supabase = options.supabaseClient;
      this.supabaseRepo = new SupabaseDeckRepository(options.supabaseClient);
      return;
    }

    let client: SupabaseClient | null = null;
    const url =
      options.supabaseUrl ||
      this.readEnv('VITE_SUPABASE_URL') ||
      this.readEnv('SUPABASE_URL') ||
      this.readEnv('NEXT_PUBLIC_SUPABASE_URL');
    const key =
      options.supabaseKey ||
      this.readEnv('VITE_SUPABASE_ANON_KEY') ||
      this.readEnv('SUPABASE_ANON_KEY') ||
      this.readEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY') ||
      this.readEnv('VITE_SUPABASE_PUBLISHABLE_KEY') ||
      this.readEnv('SUPABASE_PUBLISHABLE_KEY') ||
      this.readEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');

    if (url && key) {
      try {
        client = createClient(url, key, {
          auth: { persistSession: false },
        });
      } catch {
        client = null;
      }
    }

    this.supabase = client;
    this.supabaseRepo = new SupabaseDeckRepository(client);
  }

  public setSupabaseClient(client: SupabaseClient | null): void {
    this.supabase = client;
    this.supabaseRepo.setClient(client);
  }

  /**
   * Returns the pre-built starter decks plus up to 3 custom decks for the given user.
   * Ensures exactly one deck is marked as the active/main deck.
   */
  public async getUserDecks(userId: string): Promise<UserDeck[]> {
    const normalizedUserId = normalizeUserId(userId);
    const starterDecks = buildStarterDecks(normalizedUserId);
    const localStore = this.localRepo.load(normalizedUserId);

    let customRecords: StoredCustomDeckRecord[] | null = null;

    if (this.shouldUseSupabase(normalizedUserId)) {
      customRecords = await this.supabaseRepo.fetchCustomDecks(normalizedUserId);
      if (customRecords !== null) {
        const activeRemote = customRecords.find((r) => r.isActive);
        this.localRepo.save(normalizedUserId, {
          activeDeckId: activeRemote ? activeRemote.id : localStore.activeDeckId,
          customDecks: customRecords,
        });
      }
    }

    if (customRecords === null) {
      customRecords = localStore.customDecks;
    }

    const limitedRecords = customRecords.slice(0, MAX_CUSTOM_DECKS);
    const customDecks = limitedRecords.map((rec) => hydrateCustomDeck(rec));

    const allDecks = [...starterDecks, ...customDecks];
    this.reconcileMainDeckFlag(normalizedUserId, allDecks);

    return allDecks;
  }

  /**
   * Validates and saves a custom deck for the user.
   * Enforces:
   * - Non-empty deck nickname (`name`)
   * - Max 3 custom decks per user
   * - Max 3 copies per unique card
   */
  public async saveCustomDeck(userId: string, deckData: CustomDeckInput): Promise<UserDeck> {
    const normalizedUserId = normalizeUserId(userId);
    const sanitizedName = validateAndSanitizeDeckName(deckData?.name);
    const sanitizedDescription = deckData?.description?.trim() || undefined;

    if (deckData.id && isStarterDeckId(deckData.id)) {
      throw new Error('Não é permitido sobrescrever um deck inicial pré-montado.');
    }

    const normalizedEntries = validateAndNormalizeCards(deckData);
    const localStore = this.localRepo.load(normalizedUserId);

    let existingRecords: StoredCustomDeckRecord[] | null = null;
    if (this.shouldUseSupabase(normalizedUserId)) {
      existingRecords = await this.supabaseRepo.fetchCustomDecks(normalizedUserId);
    }
    if (existingRecords === null) {
      existingRecords = localStore.customDecks;
    }

    const existingIndex = deckData.id
      ? existingRecords.findIndex((d) => d.id === deckData.id)
      : -1;

    if (existingIndex === -1 && existingRecords.length >= MAX_CUSTOM_DECKS) {
      throw new Error(
        `Limite máximo de ${MAX_CUSTOM_DECKS} decks personalizados atingido (maximum of ${MAX_CUSTOM_DECKS} custom decks).`
      );
    }

    const nowIso = new Date().toISOString();
    const deckId =
      existingIndex !== -1
        ? existingRecords[existingIndex].id
        : deckData.id || generateUuid();

    const wantsActive = Boolean(
      deckData.isActive ??
        deckData.isMain ??
        (existingIndex !== -1 ? existingRecords[existingIndex].isActive : false)
    );

    const recordToSave: StoredCustomDeckRecord = {
      id: deckId,
      userId: normalizedUserId,
      name: sanitizedName,
      description: sanitizedDescription,
      isActive: wantsActive,
      cards: normalizedEntries,
      createdAt: existingIndex !== -1 ? existingRecords[existingIndex].createdAt : nowIso,
      updatedAt: nowIso,
    };

    if (this.shouldUseSupabase(normalizedUserId)) {
      const savedRemote = await this.supabaseRepo.persistCustomDeck(
        normalizedUserId,
        recordToSave,
        existingIndex !== -1
      );
      if (savedRemote) {
        recordToSave.id = savedRemote.id;
        recordToSave.createdAt = savedRemote.createdAt;
        recordToSave.updatedAt = savedRemote.updatedAt;
      }
    }

    const updatedRecords = [...existingRecords];
    let nextActiveDeckId = localStore.activeDeckId;
    if (wantsActive) {
      for (const rec of updatedRecords) {
        rec.isActive = false;
      }
      nextActiveDeckId = recordToSave.id;
    }

    if (existingIndex !== -1) {
      updatedRecords[existingIndex] = recordToSave;
    } else {
      updatedRecords.push(recordToSave);
    }

    this.localRepo.save(normalizedUserId, {
      activeDeckId: nextActiveDeckId,
      customDecks: updatedRecords,
    });

    const savedDeck = hydrateCustomDeck(recordToSave);
    if (nextActiveDeckId === savedDeck.id || wantsActive) {
      savedDeck.isActive = true;
      savedDeck.isMain = true;
    }

    return savedDeck;
  }

  /**
   * Sets the specified deck (starter or custom) as the user's main/active deck
   * and deactivates all other decks.
   */
  public async setMainDeck(userId: string, deckId: string): Promise<void> {
    const normalizedUserId = normalizeUserId(userId);
    const trimmedDeckId = canonicalizeStarterDeckId((deckId || '').trim());
    if (!trimmedDeckId) {
      throw new Error('ID do deck inválido.');
    }

    const allDecks = await this.getUserDecks(normalizedUserId);
    const targetDeck = allDecks.find((d) => d.id === trimmedDeckId);
    if (!targetDeck) {
      throw new Error(`Deck "${trimmedDeckId}" não encontrado para o usuário.`);
    }

    const localStore = this.localRepo.load(normalizedUserId);
    const updatedRecords = localStore.customDecks.map((rec) => ({
      ...rec,
      isActive: rec.id === trimmedDeckId,
      updatedAt: rec.id === trimmedDeckId ? new Date().toISOString() : rec.updatedAt,
    }));

    this.localRepo.save(normalizedUserId, {
      activeDeckId: trimmedDeckId,
      customDecks: updatedRecords,
    });

    if (this.shouldUseSupabase(normalizedUserId)) {
      await this.supabaseRepo.setMainDeck(normalizedUserId, trimmedDeckId);
    }
  }

  /**
   * Deletes a custom deck owned by the user.
   * Pre-built starter decks cannot be deleted.
   */
  public async deleteCustomDeck(userId: string, deckId: string): Promise<void> {
    const normalizedUserId = normalizeUserId(userId);
    const trimmedDeckId = canonicalizeStarterDeckId((deckId || '').trim());

    if (!trimmedDeckId) {
      throw new Error('ID do deck inválido.');
    }

    if (isStarterDeckId(trimmedDeckId)) {
      throw new Error('Decks iniciais pré-montados não podem ser excluídos.');
    }

    if (this.shouldUseSupabase(normalizedUserId)) {
      await this.supabaseRepo.deleteCustomDeck(normalizedUserId, trimmedDeckId);
    }

    const localStore = this.localRepo.load(normalizedUserId);
    const filteredRecords = localStore.customDecks.filter((rec) => rec.id !== trimmedDeckId);
    const nextActiveDeckId =
      localStore.activeDeckId === trimmedDeckId ? STARTER_YUGI_DECK_ID : localStore.activeDeckId;

    this.localRepo.save(normalizedUserId, {
      activeDeckId: nextActiveDeckId,
      customDecks: filteredRecords,
    });
  }

  /**
   * Convenience helper that returns the currently active main deck for a user.
   */
  public async getMainDeck(userId: string): Promise<UserDeck> {
    const decks = await this.getUserDecks(userId);
    return decks.find((d) => d.isMain) || decks[0];
  }

  /**
   * Expands a `DeckModel` or `UserDeck` into a flat `CardData[]` array ready for `DuelMatchSession`.
   */
  public static expandDeckCards(deck: DeckModel): CardData[] {
    return expandDeckCards(deck);
  }

  private readEnv(key: string): string | undefined {
    try {
      const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
      if (metaEnv && metaEnv[key]) {
        return String(metaEnv[key]);
      }
    } catch {
      // import.meta unavailable in non-ESM runtimes
    }
    if (typeof process !== 'undefined' && process.env?.[key]) {
      return String(process.env[key]);
    }
    return undefined;
  }

  private shouldUseSupabase(userId: string): boolean {
    return this.supabaseRepo.hasClient() && isSupabaseEligibleUserId(userId);
  }

  private reconcileMainDeckFlag(userId: string, decks: UserDeck[]): void {
    const localStore = this.localRepo.load(userId);
    const storedMainId = canonicalizeStarterDeckId(localStore.activeDeckId);
    const activeCustomDeck = decks.find((d) => d.isCustom && d.isActive);

    let resolvedMainId: string = STARTER_YUGI_DECK_ID;
    if (activeCustomDeck && storedMainId === STARTER_YUGI_DECK_ID) {
      resolvedMainId = activeCustomDeck.id;
    } else if (storedMainId && decks.some((d) => d.id === storedMainId)) {
      resolvedMainId = storedMainId;
    } else if (activeCustomDeck) {
      resolvedMainId = activeCustomDeck.id;
    }

    for (const deck of decks) {
      const isMain = deck.id === resolvedMainId;
      deck.isActive = isMain;
      deck.isMain = isMain;
    }
  }
}

export const deckService = new DeckService();
