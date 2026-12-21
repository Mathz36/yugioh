import React, { useEffect, useMemo, useState } from 'react';
import {
  isEquipCard,
  isMonsterType,
  isSpellType,
  isTrapType,
  localizeCardRace,
  localizeCardType,
  matchesLevelFilter,
  type CardFilterType,
  type CardLevelFilter,
} from '../deck-builder/catalog.utils';
import {
  buyUnifiedShopCardAndSync,
  loadFMProgress,
  syncFMProgressFromSupabase,
  type FMProgressData,
} from '../../utils/fmProgress';
import { supabase } from '../../supabase';
import { getCardBackDataUrl } from '../../shared/card-3d';
import { soundFX } from '../../shared/audio';
import { getUserSettings } from '../../shared/settings';
import { WebGPUBackdrop } from '../../shared/webgpu';
import {
  ArrowLeftIcon,
  CloseIcon,
  MillenniumEyeIcon,
  SearchIcon,
  SparklesIcon,
  StarIcon,
} from '../../shared/icons';
import { CardInspectorPanel } from '../deck-builder/components/CardInspectorPanel';
import {
  buildUnifiedShopEntries,
  filterAvailableShopEntries,
  isShopEntryOwnedInChest,
  isStarterDeckCardEntry,
  type UnifiedShopEntry,
} from './shop-catalog.utils';

export interface CardShopProps {
  userId?: string;
  userNickname: string;
  isGuest?: boolean;
  onBackToMenu: () => void;
  onOpenDeckBuilder?: () => void;
}

type ShopSortOption =
  | 'PRICE_ASC'
  | 'PRICE_DESC'
  | 'ATK_DESC'
  | 'DEF_DESC'
  | 'LEVEL_DESC'
  | 'NAME_ASC';

const LEVEL_OPTIONS: CardLevelFilter[] = ['ALL', '1', '2', '3', '4', '5', '6', '7', '8', '9+'];

export const CardShop: React.FC<CardShopProps> = ({
  userId,
  userNickname,
  isGuest = false,
  onBackToMenu,
  onOpenDeckBuilder,
}) => {
  const settings = getUserSettings(userNickname);
  const isPt = settings.language === 'pt';
  const progressScope = !isGuest ? userId || userNickname : undefined;

  const [progress, setProgress] = useState<FMProgressData>(() =>
    loadFMProgress(progressScope, isGuest)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<CardFilterType>('ALL');
  const [levelFilter, setLevelFilter] = useState<CardLevelFilter>('ALL');
  const [raceFilter, setRaceFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<ShopSortOption>('PRICE_ASC');
  const [onlyAffordable, setOnlyAffordable] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [purchasingKey, setPurchasingKey] = useState<string | null>(null);
  const [supabaseImageMap, setSupabaseImageMap] = useState<Record<string, string>>({});
  const [brokenKeys, setBrokenKeys] = useState<Record<string, true>>({});

  // Sync authoritative Star Chips & Chest from Supabase for logged-in accounts
  useEffect(() => {
    setProgress(loadFMProgress(progressScope, isGuest));
    if (isGuest || !progressScope) return;
    let cancelled = false;
    syncFMProgressFromSupabase(progressScope, false).then((synced) => {
      if (!cancelled) setProgress(synced);
    });
    return () => {
      cancelled = true;
    };
  }, [progressScope, isGuest]);

  // Hydrate verified card images from Supabase public.cards when configured
  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('cards')
          .select('id, image_url')
          .limit(2000);
        if (cancelled || error || !Array.isArray(data)) return;
        const map: Record<string, string> = {};
        for (const row of data) {
          if (row?.id && row?.image_url) {
            map[String(row.id).replace(/^0+/, '')] = String(row.image_url);
          }
        }
        setSupabaseImageMap(map);
      } catch {
        // Fallback silently to local catalog / YGOPRODeck URLs
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const allShopEntries = useMemo(
    () => buildUnifiedShopEntries(supabaseImageMap),
    [supabaseImageMap]
  );

  const visibleBaseEntries = useMemo(
    () =>
      filterAvailableShopEntries(allShopEntries, progress.chest).filter(
        (entry) => !brokenKeys[entry.chestKey]
      ),
    [allShopEntries, progress.chest, brokenKeys]
  );

  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const selectedEntry = useMemo(() => {
    if (selectedKey !== null) {
      const match = visibleBaseEntries.find((e) => e.chestKey === selectedKey);
      if (match) return match;
    }
    return visibleBaseEntries[0] || null;
  }, [visibleBaseEntries, selectedKey]);

  const availableRaces = useMemo(() => {
    const set = new Set<string>();
    for (const item of visibleBaseEntries) {
      if (isMonsterType(item.cardData.type) && item.raceLabel) {
        set.add(item.raceLabel);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [visibleBaseEntries]);

  const categoryCounts = useMemo(() => {
    let monsters = 0;
    let fusions = 0;
    let rituals = 0;
    let spells = 0;
    let equips = 0;
    let traps = 0;
    for (const { cardData, isFusion, isRitual } of visibleBaseEntries) {
      if (isMonsterType(cardData.type)) monsters += 1;
      if (isFusion) fusions += 1;
      if (isRitual) rituals += 1;
      if (isSpellType(cardData.type)) spells += 1;
      if (isEquipCard(cardData)) equips += 1;
      if (isTrapType(cardData.type)) traps += 1;
    }
    return {
      all: visibleBaseEntries.length,
      monsters,
      fusions,
      rituals,
      spells,
      equips,
      traps,
    };
  }, [visibleBaseEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim();
    const cleanNumeric = q.replace(/^0+/, '');
    if (/^\d{1,8}$/.test(q)) {
      const exact = visibleBaseEntries.find(
        (e) =>
          (e.password && e.password.replace(/^0+/, '') === cleanNumeric) ||
          String(e.cardData.id).replace(/^0+/, '') === cleanNumeric
      );
      return exact ? [exact] : [];
    }

    const lower = q.toLowerCase();
    const filtered = visibleBaseEntries.filter((entry) => {
      const { cardData, isFusion, isRitual, raceLabel, starchipCost, password } = entry;
      if (filterType === 'MONSTER' && !isMonsterType(cardData.type)) return false;
      if (filterType === 'FUSION' && !isFusion) return false;
      if (filterType === 'RITUAL' && !isRitual) return false;
      if (filterType === 'SPELL' && !isSpellType(cardData.type)) return false;
      if (filterType === 'EQUIP' && !isEquipCard(cardData)) return false;
      if (filterType === 'TRAP' && !isTrapType(cardData.type)) return false;

      if (!matchesLevelFilter(cardData.level, levelFilter)) return false;
      if (raceFilter !== 'ALL' && raceLabel !== raceFilter) return false;
      if (onlyAffordable && starchipCost > progress.starChips) return false;

      if (!lower) return true;
      return (
        cardData.name.toLowerCase().includes(lower) ||
        (cardData.namePt || '').toLowerCase().includes(lower) ||
        raceLabel.toLowerCase().includes(lower) ||
        localizeCardRace(raceLabel, true).toLowerCase().includes(lower) ||
        (password || '').includes(lower) ||
        String(cardData.id).includes(lower)
      );
    });

    const sorted = [...filtered];
    switch (sortBy) {
      case 'PRICE_ASC':
        sorted.sort(
          (a, b) =>
            a.starchipCost - b.starchipCost || a.cardData.name.localeCompare(b.cardData.name)
        );
        break;
      case 'PRICE_DESC':
        sorted.sort(
          (a, b) =>
            b.starchipCost - a.starchipCost || a.cardData.name.localeCompare(b.cardData.name)
        );
        break;
      case 'ATK_DESC':
        sorted.sort((a, b) => (b.cardData.attack ?? -1) - (a.cardData.attack ?? -1));
        break;
      case 'DEF_DESC':
        sorted.sort((a, b) => (b.cardData.defense ?? -1) - (a.cardData.defense ?? -1));
        break;
      case 'LEVEL_DESC':
        sorted.sort(
          (a, b) =>
            (b.cardData.level ?? 0) - (a.cardData.level ?? 0) ||
            (b.cardData.attack ?? 0) - (a.cardData.attack ?? 0)
        );
        break;
      case 'NAME_ASC':
      default:
        sorted.sort((a, b) => a.cardData.name.localeCompare(b.cardData.name));
        break;
    }

    return sorted.slice(0, 120);
  }, [
    visibleBaseEntries,
    searchQuery,
    filterType,
    levelFilter,
    raceFilter,
    onlyAffordable,
    sortBy,
    progress.starChips,
  ]);

  const totalChestCopies = useMemo(
    () => Object.values(progress.chest).reduce((sum, qty) => sum + qty, 0),
    [progress.chest]
  );

  const showToast = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  };

  const handleBuy = async (entry: UnifiedShopEntry) => {
    if (purchasingKey !== null) return;
    if (isStarterDeckCardEntry(entry) || isShopEntryOwnedInChest(entry, progress.chest)) {
      return;
    }
    if (isGuest) {
      showToast(
        false,
        isPt
          ? 'Modo Convidado: faça login em uma conta para ganhar Star Chips e comprar cartas.'
          : 'Guest Mode: sign in to an account to earn Star Chips and buy cards.'
      );
      return;
    }
    const displayName = (isPt && entry.cardData.namePt) || entry.cardData.name;
    setPurchasingKey(entry.chestKey);
    try {
      const res = await buyUnifiedShopCardAndSync(
        progressScope,
        entry.chestKey,
        displayName,
        entry.starchipCost,
        { isGuest },
        { cardId: entry.cardData.id, password: entry.password }
      );
      setProgress(res.progress);
      if (res.ok) {
        soundFX.playPlaceCard();
        showToast(
          true,
          isPt
            ? `${displayName} adicionada ao seu Baú / Inventário!`
            : `${displayName} added to your Chest / Inventory!`
        );
      } else {
        showToast(false, res.message);
      }
    } finally {
      setPurchasingKey(null);
    }
  };

  const handleCardImageError = (chestKey: string) => {
    setBrokenKeys((prev) => (prev[chestKey] ? prev : { ...prev, [chestKey]: true }));
  };

  const inspected = selectedEntry;
  const inspectedOwned = inspected ? progress.chest[inspected.chestKey] ?? 0 : 0;
  const inspectedCanAfford =
    !isGuest &&
    purchasingKey === null &&
    inspected !== null &&
    inspected.starchipCost <= progress.starChips;

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#0c0a09] select-none text-stone-100 font-sans relative">
      <WebGPUBackdrop variant="deck" className="z-0 opacity-30" />

      {toast && (
        <div className="fixed top-[2%] left-1/2 -translate-x-1/2 z-50 animate-bounce pointer-events-none max-w-[90%]">
          <div
            className={`px-4 py-1.5 rounded-full shadow-[0_8px_35px_rgba(0,0,0,0.92)] backdrop-blur-md font-mono font-bold text-xs tracking-wide flex items-center gap-2 border-2 ${
              toast.ok
                ? 'bg-[#141210]/95 border-emerald-600 text-emerald-300'
                : 'bg-[#141210]/95 border-amber-700 text-amber-300'
            }`}
          >
            <SparklesIcon className="w-4 h-4 shrink-0" />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Left Sidebar: Navigation, Star Chips Balance & Enlarged Card Inspector */}
      <aside className="relative w-[32%] min-w-[250px] max-w-[420px] bg-[#141210]/95 border-r border-amber-900/60 flex flex-col p-[clamp(10px,1.8vh,16px)] shadow-[5px_0_30px_rgba(0,0,0,0.85)] z-20 shrink-0 overflow-y-auto backdrop-blur-md gap-3">
        <div className="space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBackToMenu}
              className="px-3 py-1.5 rounded-xl bg-[#1c1917] hover:bg-[#292524] border border-amber-800/70 text-amber-200 font-mono text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              <span>MENU</span>
            </button>

            {onOpenDeckBuilder && (
              <button
                type="button"
                onClick={onOpenDeckBuilder}
                className="px-3 py-1.5 rounded-xl bg-amber-950/70 hover:bg-amber-900/70 border border-amber-700/70 text-amber-300 font-mono text-[11px] font-bold transition-colors cursor-pointer"
              >
                {isPt ? 'Ir ao Baú' : 'Open Chest'}
              </button>
            )}
          </div>

          <div className="p-3 rounded-xl bg-gradient-to-br from-amber-950/60 via-[#1c1917] to-[#141210] border border-amber-700/70 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400/80">
                {isPt ? 'Saldo Disponível' : 'Available Balance'}
              </span>
              <StarIcon className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl font-mono font-black text-amber-300 tabular-nums leading-none">
              {progress.starChips} <span className="text-xs font-bold text-amber-400/80">★</span>
            </div>
            <div className="text-[10.5px] font-mono text-stone-400 border-t border-amber-900/40 pt-1.5 flex items-center justify-between">
              <span>{isPt ? 'Cartas compradas no Baú' : 'Cards bought in Chest'}</span>
              <span className="text-amber-200 font-bold">{totalChestCopies}</span>
            </div>
            {isGuest && (
              <div className="text-[10px] font-mono text-amber-300/90 bg-amber-950/70 border border-amber-700/60 rounded-lg px-2 py-1.5 leading-snug">
                {isPt
                  ? 'Modo Convidado: faça login para ganhar Star Chips e salvar cartas compradas na sua conta.'
                  : 'Guest Mode: sign in to earn Star Chips and save purchased cards to your account.'}
              </div>
            )}
          </div>
        </div>

        {/* Same CardInspectorPanel component used in DeckBuilder (enlarged for Shop) */}
        {inspected && (
          <CardInspectorPanel
            card={inspected.cardData}
            isPt={isPt}
            badgeText={isPt ? `Baú: ${inspectedOwned}` : `Chest: ${inspectedOwned}`}
            previewSizeClassName="w-[78%] max-w-[235px]"
            descriptionMaxHeightClassName="max-h-36"
            actionLabel={
              isPt
                ? `Comprar (${inspected.starchipCost} ★)`
                : `Buy (${inspected.starchipCost} ★)`
            }
            actionDisabled={!inspectedCanAfford}
            onAction={() => handleBuy(inspected)}
          />
        )}
      </aside>

      {/* Main Right Panel: Search, Filters & Card Grid */}
      <section className="relative z-10 w-[68%] flex-1 flex flex-col h-full overflow-hidden p-[clamp(8px,1.8vh,20px)] gap-3">
        <div className="flex-1 min-h-0 bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(10px,1.8vh,16px)] shadow-xl flex flex-col gap-3 overflow-hidden backdrop-blur-md">
          {/* Top Title & Search */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-900/50 shrink-0">
            <div className="flex items-center gap-2">
              <MillenniumEyeIcon className="w-5 h-4 text-amber-400 shrink-0" />
              <h1 className="text-[clamp(13px,2.2vh,18px)] font-black font-serif text-amber-300 uppercase tracking-wider">
                {isPt ? 'Loja de Cartas (Star Chips)' : 'Card Shop (Star Chips)'}
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-[#1c1917] border border-amber-800/60 text-[10px] font-mono font-bold text-amber-200">
                {filteredEntries.length} / {categoryCounts.all}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-1 max-w-md min-w-[200px]">
              <div className="relative w-full">
                <SearchIcon className="w-3.5 h-3.5 text-amber-500/70 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isPt
                      ? 'Buscar por nome, raça ou senha de 8 dígitos...'
                      : 'Search by name, race or 8-digit password...'
                  }
                  className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-[#1c1917] border border-amber-900/60 focus:border-amber-400 text-xs text-stone-100 placeholder-stone-500 focus:outline-none font-mono"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-white cursor-pointer"
                  >
                    <CloseIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Category Pills + Star Level, Race, Sort & Affordable Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    key: 'ALL',
                    label: isPt
                      ? `Todas (${categoryCounts.all})`
                      : `All (${categoryCounts.all})`,
                  },
                  {
                    key: 'MONSTER',
                    label: isPt
                      ? `Monstros (${categoryCounts.monsters})`
                      : `Monsters (${categoryCounts.monsters})`,
                  },
                  {
                    key: 'FUSION',
                    label: isPt
                      ? `Fusão (${categoryCounts.fusions})`
                      : `Fusion (${categoryCounts.fusions})`,
                  },
                  {
                    key: 'RITUAL',
                    label: `Ritual (${categoryCounts.rituals})`,
                  },
                  {
                    key: 'SPELL',
                    label: isPt
                      ? `Magias (${categoryCounts.spells})`
                      : `Spells (${categoryCounts.spells})`,
                  },
                  {
                    key: 'EQUIP',
                    label: isPt
                      ? `Equipamentos (${categoryCounts.equips})`
                      : `Equips (${categoryCounts.equips})`,
                  },
                  {
                    key: 'TRAP',
                    label: isPt
                      ? `Armadilhas (${categoryCounts.traps})`
                      : `Traps (${categoryCounts.traps})`,
                  },
                ] as { key: CardFilterType; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterType(tab.key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                    filterType === tab.key
                      ? 'bg-amber-500 text-stone-950 border-amber-300'
                      : 'bg-[#1c1917] text-stone-300 border-stone-700 hover:border-amber-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <select
                aria-label={isPt ? 'Filtrar por estrelas' : 'Filter by stars'}
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value as CardLevelFilter)}
                className="px-2 py-1 rounded-lg bg-[#1c1917] border border-stone-700 text-amber-200 focus:border-amber-400 outline-none"
              >
                {LEVEL_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 'ALL' ? (isPt ? 'Estrelas: Todas' : 'Stars: All') : `${opt} ★`}
                  </option>
                ))}
              </select>

              <select
                aria-label={isPt ? 'Filtrar por raça' : 'Filter by race'}
                value={raceFilter}
                onChange={(e) => setRaceFilter(e.target.value)}
                className="px-2 py-1 rounded-lg bg-[#1c1917] border border-stone-700 text-stone-200 focus:border-amber-400 outline-none"
              >
                <option value="ALL">{isPt ? 'Raça: Todas' : 'Race: All'}</option>
                {availableRaces.map((race) => (
                  <option key={race} value={race}>
                    {localizeCardRace(race, isPt)}
                  </option>
                ))}
              </select>

              <select
                aria-label={isPt ? 'Ordenar cartas' : 'Sort cards'}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ShopSortOption)}
                className="px-2 py-1 rounded-lg bg-[#1c1917] border border-stone-700 text-stone-200 focus:border-amber-400 outline-none"
              >
                <option value="PRICE_ASC">{isPt ? 'Menor Preço ★' : 'Price: Low-High'}</option>
                <option value="PRICE_DESC">{isPt ? 'Maior Preço ★' : 'Price: High-Low'}</option>
                <option value="ATK_DESC">{isPt ? 'Maior ATK' : 'Highest ATK'}</option>
                <option value="DEF_DESC">{isPt ? 'Maior DEF' : 'Highest DEF'}</option>
                <option value="LEVEL_DESC">{isPt ? 'Mais Estrelas ★' : 'Highest Stars'}</option>
                <option value="NAME_ASC">{isPt ? 'Nome (A-Z)' : 'Name (A-Z)'}</option>
              </select>

              <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyAffordable}
                  onChange={(e) => setOnlyAffordable(e.target.checked)}
                  className="accent-amber-500"
                />
                <span>{isPt ? 'Posso comprar' : 'Affordable'}</span>
              </label>
            </div>
          </div>

          {/* Card Artwork Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            {filteredEntries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-stone-500 font-mono text-xs text-center px-4">
                {visibleBaseEntries.length === 0
                  ? isPt
                    ? 'Você já desbloqueou todas as cartas disponíveis na Loja!'
                    : 'You have already unlocked every card available in the Shop!'
                  : isPt
                  ? 'Nenhuma carta encontrada com os filtros atuais.'
                  : 'No cards match the current filters.'}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
                {filteredEntries.map((entry) => {
                  const {
                    chestKey,
                    cardData,
                    isFusion,
                    isRitual,
                    hasFmFusionPairs,
                    raceLabel,
                    starchipCost,
                    password,
                  } = entry;
                  const displayName = (isPt && cardData.namePt) || cardData.name;
                  const owned = progress.chest[chestKey] ?? 0;
                  const canAfford =
                    !isGuest && purchasingKey === null && starchipCost <= progress.starChips;
                  const isSelected = inspected?.chestKey === chestKey;

                  return (
                    <div
                      key={chestKey}
                      onMouseEnter={() => setSelectedKey(chestKey)}
                      onClick={() => setSelectedKey(chestKey)}
                      className={`group rounded-xl overflow-hidden bg-[#1c1917] border-2 flex flex-col justify-between transition-all cursor-pointer hover:-translate-y-0.5 shadow-md ${
                        isSelected
                          ? 'border-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.45)]'
                          : 'border-stone-800 hover:border-amber-700/70'
                      }`}
                    >
                      <div className="relative">
                        <img
                          src={cardData.imageUrl || getCardBackDataUrl()}
                          alt={displayName}
                          loading="lazy"
                          decoding="async"
                          onError={() => handleCardImageError(chestKey)}
                          className="w-full aspect-[2/2.8] object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />
                        <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full font-mono font-black text-[9px] bg-[#141210]/90 text-amber-300 border border-amber-700/70 leading-none">
                          {isPt ? `Baú: ${owned}` : `Chest: ${owned}`}
                        </div>
                        {cardData.level > 0 && (
                          <div className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#141210]/90 border border-amber-800/70 text-amber-300 font-mono text-[9px] font-bold leading-none">
                            {cardData.level}★
                          </div>
                        )}
                        {isFusion && (
                          <div className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-purple-950/90 border border-purple-500/80 text-purple-200 font-mono text-[8px] font-bold uppercase leading-none">
                            {isPt ? 'Fusão' : 'Fusion'}
                          </div>
                        )}
                        {!isFusion && isRitual && (
                          <div className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-sky-950/95 border border-sky-400/85 text-sky-200 font-mono text-[8px] font-bold uppercase leading-none">
                            Ritual
                          </div>
                        )}
                        {!isFusion && !isRitual && hasFmFusionPairs && (
                          <div className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-amber-950/90 border border-amber-500/75 text-amber-200 font-mono text-[7.5px] font-bold uppercase leading-none">
                            {isPt ? 'Fusão FM' : 'FM Fuse'}
                          </div>
                        )}
                        {password && (
                          <div className="absolute top-1 left-1 px-1 py-0.5 rounded bg-[#141210]/85 border border-stone-700/80 text-stone-300 font-mono text-[8px] leading-none">
                            #{password}
                          </div>
                        )}
                      </div>

                      <div className="p-2 flex flex-col gap-1.5 bg-[#141210] border-t border-stone-800">
                        <div
                          className="text-[11px] font-serif font-bold text-amber-100 truncate"
                          title={displayName}
                        >
                          {displayName}
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-stone-400">
                          <span className="truncate">
                            {isMonsterType(cardData.type)
                              ? `${cardData.attack}/${cardData.defense}`
                              : localizeCardRace(raceLabel, isPt) ||
                                localizeCardType(cardData.type, isPt)}
                          </span>
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBuy(entry);
                            }}
                            className={`px-2 py-1 rounded-md text-[10px] font-mono font-black shrink-0 transition-colors ${
                              canAfford
                                ? 'bg-amber-600 hover:bg-amber-500 text-stone-950 cursor-pointer'
                                : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                            }`}
                          >
                            {starchipCost} ★
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
