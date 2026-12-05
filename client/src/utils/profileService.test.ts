import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  DEFAULT_SUMMONER_ICONS,
  DEFAULT_SUMMONER_ICON_ID,
  KAIBA_BOT_ICON_ID,
  checkNicknameAvailability,
  escapeLikePattern,
  loadOrEnsureUserProfile,
  loadSummonerIcons,
  migrateLocalNicknameKeys,
  normalizeNickname,
  resolveSummonerIconImageUrl,
  updateUserProfile,
  validateNickname,
} from './profileService';
import { ProfileModal } from '../components/ProfileModal';
import { SummonerAvatar } from '../components/SummonerAvatar';

class LocalStorageMock {
  private store: Record<string, string> = {};
  clear() {
    this.store = {};
  }
  getItem(key: string) {
    return this.store[key] ?? null;
  }
  setItem(key: string, value: string) {
    this.store[key] = String(value);
  }
  removeItem(key: string) {
    delete this.store[key];
  }
}

describe('Duelist Profile, Unique Nickname & Summoner Icons Service (AAA Standard)', () => {
  beforeEach(() => {
    const mockStorage = new LocalStorageMock();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: mockStorage },
      writable: true,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it('should export ProfileModal and SummonerAvatar React components and all 7 official summoner icons', () => {
    // Arrange & Act
    const kaibaUrl = resolveSummonerIconImageUrl(KAIBA_BOT_ICON_ID);

    // Assert
    expect(typeof ProfileModal).toBe('function');
    expect(typeof SummonerAvatar).toBe('function');
    expect(DEFAULT_SUMMONER_ICON_ID).toBe('yami-yugi');
    expect(KAIBA_BOT_ICON_ID).toBe('seto-kaiba');
    expect(DEFAULT_SUMMONER_ICONS).toHaveLength(7);
    expect(kaibaUrl).toBe('/icons/summoner/seto-kaiba.png');
  });

  describe('Nickname Validation & Sanitization', () => {
    it('should normalize whitespace and accept valid PT-BR nicknames', () => {
      // Arrange
      const raw = '   Faraó   Atem_01  ';

      // Act
      const normalized = normalizeNickname(raw);
      const result = validateNickname(raw);

      // Assert
      expect(normalized).toBe('Faraó Atem_01');
      expect(result.valid).toBe(true);
      expect(result.normalized).toBe('Faraó Atem_01');
    });

    it('should reject nicknames shorter than 3 chars, longer than 24 chars, or containing XSS/symbols', () => {
      // Arrange & Act
      const tooShort = validateNickname('Yu');
      const tooLong = validateNickname('A'.repeat(25));
      const xssAttempt = validateNickname('<script>alert(1)</script>');

      // Assert
      expect(tooShort.valid).toBe(false);
      expect(tooLong.valid).toBe(false);
      expect(xssAttempt.valid).toBe(false);
    });

    it('should escape LIKE wildcard characters safely', () => {
      // Arrange & Act
      const escaped = escapeLikePattern('Dark_Magician%100');

      // Assert
      expect(escaped).toBe('Dark\\_Magician\\%100');
    });
  });

  describe('Nickname Uniqueness Check (checkNicknameAvailability)', () => {
    it('should allow keeping the same nickname regardless of casing without hitting database', async () => {
      // Arrange
      const rpc = vi.fn();
      const mockClient = { rpc, from: vi.fn() } as any;

      // Act
      const result = await checkNicknameAvailability(
        mockClient,
        'yugi muto',
        'user-1',
        'Yugi Muto'
      );

      // Assert
      expect(result.available).toBe(true);
      expect(result.isCurrentNickname).toBe(true);
      expect(rpc).not.toHaveBeenCalled();
    });

    it('should reject nickname when Supabase RPC reports it is already taken', async () => {
      // Arrange
      const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
      const mockClient = { rpc, from: vi.fn() } as any;

      // Act
      const result = await checkNicknameAvailability(
        mockClient,
        'Seto Kaiba',
        'user-1',
        'Yugi Muto'
      );

      // Assert
      expect(rpc).toHaveBeenCalledWith('is_nickname_available', {
        candidate_nickname: 'Seto Kaiba',
      });
      expect(result.available).toBe(false);
      expect(result.error).toContain('já está em uso');
    });

    it('should fallback to case-insensitive table query when RPC is unavailable', async () => {
      // Arrange
      const rpc = vi.fn().mockResolvedValue({
        data: null,
        error: { code: 'PGRST202', message: 'Function not found' },
      });
      const neq = vi.fn().mockResolvedValue({ data: [{ id: 'other-user' }], error: null });
      const limit = vi.fn().mockReturnValue({ neq });
      const ilike = vi.fn().mockReturnValue({ limit });
      const select = vi.fn().mockReturnValue({ ilike });
      const from = vi.fn().mockReturnValue({ select });
      const mockClient = { rpc, from } as any;

      // Act
      const result = await checkNicknameAvailability(
        mockClient,
        'Joey_Wheeler',
        'user-1',
        'Yugi Muto'
      );

      // Assert
      expect(from).toHaveBeenCalledWith('profiles');
      expect(ilike).toHaveBeenCalledWith('nickname', 'Joey\\_Wheeler');
      expect(neq).toHaveBeenCalledWith('id', 'user-1');
      expect(result.available).toBe(false);
    });
  });

  describe('Summoner Icons Catalog (loadSummonerIcons)', () => {
    it('should load active summoner icons from Supabase public.summoner_icons table', async () => {
      // Arrange
      const dbRows = [
        {
          id: 'blue-eyes-icon',
          name: 'Blue-Eyes Icon',
          name_pt: 'Ícone Dragão Branco',
          description: 'Dragão Lendário',
          category: 'LEGENDARY',
          image_url: 'https://proj.supabase.co/storage/v1/object/public/summoner-icons/icons/blue-eyes.png',
          storage_image_path: 'icons/blue-eyes.png',
          is_default: false,
          sort_order: 1,
        },
      ];
      const orderByName = vi.fn().mockResolvedValue({ data: dbRows, error: null });
      const orderBySort = vi.fn().mockReturnValue({ order: orderByName });
      const eq = vi.fn().mockReturnValue({ order: orderBySort });
      const select = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ select });
      const mockClient = { from } as any;

      // Act
      const result = await loadSummonerIcons(mockClient);

      // Assert
      expect(result.source).toBe('cloud');
      expect(result.icons).toHaveLength(1);
      expect(result.icons[0].id).toBe('blue-eyes-icon');
      expect(result.icons[0].imageUrl).toContain('/summoner-icons/icons/blue-eyes.png');
    });

    it('should gracefully fallback to baseline icons when offline', async () => {
      // Arrange & Act
      const result = await loadSummonerIcons(null);

      // Assert
      expect(result.source).toBe('fallback');
      expect(result.icons).toHaveLength(DEFAULT_SUMMONER_ICONS.length);
    });
  });

  describe('Ensure Profile Persistence & Atomic Profile Update', () => {
    it('should automatically persist a profile in the database when the user has none yet', async () => {
      // Arrange
      const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
      const eq = vi.fn().mockReturnValue({ maybeSingle });
      const select = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ select });
      const rpc = vi
        .fn()
        .mockResolvedValueOnce({ data: true, error: null }) // is_nickname_available
        .mockResolvedValueOnce({
          data: [
            {
              id: 'user-new',
              nickname: 'Pegasus',
              summoner_icon_id: 'yami-yugi',
              avatar_url: 'https://cdn.example/yami-yugi.png',
            },
          ],
          error: null,
        }); // upsert_my_profile
      const mockClient = { from, rpc } as any;

      // Act
      const profile = await loadOrEnsureUserProfile(mockClient, 'user-new', 'Pegasus');

      // Assert
      expect(rpc).toHaveBeenCalledWith('upsert_my_profile', {
        new_nickname: 'Pegasus',
        new_icon_id: 'yami-yugi',
      });
      expect(profile.nickname).toBe('Pegasus');
      expect(profile.summonerIconId).toBe('yami-yugi');
    });

    it('should block profile update if the desired nickname already exists in the database', async () => {
      // Arrange
      const rpc = vi.fn().mockResolvedValueOnce({ data: false, error: null });
      const auth = { updateUser: vi.fn() };
      const mockClient = { rpc, from: vi.fn(), auth } as any;

      // Act
      const res = await updateUserProfile(mockClient, {
        userId: 'user-1',
        currentNickname: 'Yugi Muto',
        nextNickname: 'Seto Kaiba',
        nextIconId: 'crimson-flame',
      });

      // Assert
      expect(res.success).toBe(false);
      expect(res.nicknameTaken).toBe(true);
      expect(auth.updateUser).not.toHaveBeenCalled();
    });

    it('should update nickname + summoner icon atomically and migrate localStorage deck/settings keys', async () => {
      // Arrange
      window.localStorage.setItem('ygo_decks_yugi muto', JSON.stringify({ activeDeckId: 'custom-1', customDecks: [] }));
      window.localStorage.setItem('ygo_settings_yugi muto', JSON.stringify({ soundMuted: true, language: 'pt' }));

      const rpc = vi
        .fn()
        .mockResolvedValueOnce({ data: true, error: null }) // is_nickname_available
        .mockResolvedValueOnce({
          data: [
            {
              id: 'user-1',
              nickname: 'Faraó Atem',
              summoner_icon_id: 'winged-dragon-of-ra',
              avatar_url: 'https://cdn.example/winged-dragon-of-ra.png',
            },
          ],
          error: null,
        }); // upsert_my_profile
      const updateUser = vi.fn().mockResolvedValue({ data: {}, error: null });
      const mockClient = { rpc, from: vi.fn(), auth: { updateUser } } as any;

      // Act
      const res = await updateUserProfile(mockClient, {
        userId: 'user-1',
        currentNickname: 'Yugi Muto',
        nextNickname: 'Faraó Atem',
        nextIconId: 'winged-dragon-of-ra',
      });

      // Assert
      expect(res.success).toBe(true);
      expect(res.profile?.nickname).toBe('Faraó Atem');
      expect(res.profile?.summonerIconId).toBe('winged-dragon-of-ra');
      expect(updateUser).toHaveBeenCalledWith({
        data: {
          nickname: 'Faraó Atem',
          summoner_icon_id: 'winged-dragon-of-ra',
          avatar_url: 'https://cdn.example/winged-dragon-of-ra.png',
        },
      });
      expect(window.localStorage.getItem('ygo_decks_faraó atem')).toContain('custom-1');
      expect(window.localStorage.getItem('ygo_decks_yugi muto')).toBeNull();
      expect(window.localStorage.getItem('ygo_settings_faraó atem')).toContain('soundMuted');
    });

    it('should not erase destination keys when migrating nicknames if identical', () => {
      // Arrange
      window.localStorage.setItem('ygo_decks_yugi', 'deck-data');

      // Act
      migrateLocalNicknameKeys('Yugi', 'yugi');

      // Assert
      expect(window.localStorage.getItem('ygo_decks_yugi')).toBe('deck-data');
    });

    it('REGRESSION: should persist summoner_icon_id in database even when upsert_my_profile RPC fails with 42702 ambiguous id, and restore it on relogin with empty localStorage', async () => {
      // Arrange: Simulate PostgreSQL 42702 error on RPC and inspect direct fallback upsert payload
      const rpc = vi.fn().mockResolvedValueOnce({
        data: null,
        error: { code: '42702', message: 'column reference "id" is ambiguous' },
      }); // upsert_my_profile fails (same nickname skips availability RPC)

      let persistedRow: Record<string, any> = {
        id: 'user-mathz',
        nickname: 'Mathz36',
        summoner_icon_id: 'yami-yugi',
        avatar_url: 'https://cdn.example/yami-yugi.png',
      };

      const single = vi.fn().mockImplementation(async () => ({
        data: persistedRow,
        error: null,
      }));
      const selectAfterUpsert = vi.fn().mockReturnValue({ single });
      const upsert = vi.fn().mockImplementation((payload: Record<string, any>) => {
        persistedRow = { ...persistedRow, ...payload };
        return { select: selectAfterUpsert };
      });
      const maybeSingle = vi.fn().mockImplementation(async () => ({
        data: persistedRow,
        error: null,
      }));
      const eq = vi.fn().mockReturnValue({ maybeSingle });
      const selectProfile = vi.fn().mockReturnValue({ eq });

      const from = vi.fn().mockReturnValue({
        upsert,
        select: selectProfile,
      });
      const updateUser = vi.fn().mockResolvedValue({ data: {}, error: null });
      const mockClient = { rpc, from, auth: { updateUser } } as any;

      // Act 1: Save profile selecting Slifer icon
      const saveResult = await updateUserProfile(mockClient, {
        userId: 'user-mathz',
        currentNickname: 'Mathz36',
        nextNickname: 'Mathz36',
        nextIconId: 'slifer-the-sky-dragon',
      });

      // Act 2: Simulate logout / fresh browser (clear localStorage) and relogin
      window.localStorage.clear();
      const reloadedProfile = await loadOrEnsureUserProfile(mockClient, 'user-mathz', 'Mathz36');

      // Assert: summoner_icon_id must have been saved in DB and restored on relogin!
      expect(saveResult.success).toBe(true);
      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'user-mathz',
          nickname: 'Mathz36',
          summoner_icon_id: 'slifer-the-sky-dragon',
        }),
        { onConflict: 'id' }
      );
      expect(persistedRow.summoner_icon_id).toBe('slifer-the-sky-dragon');
      expect(reloadedProfile.summonerIconId).toBe('slifer-the-sky-dragon');
    });
  });
});
