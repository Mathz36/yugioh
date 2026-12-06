import React, { useMemo, useState } from 'react';
import { getAllFMCardRecords, getFMRecordKind, type FMCardRecord } from '@duel/forbidden-memories/fm-database';
import { formatPassword, getChestCount, isForSale, lookupShopCard } from '@duel/forbidden-memories/shop';
import { DUEL_HUD_ZOOM, uiZoom } from '../../utils/uiScale';
import { buyFMCard, type FMProgress } from '../../utils/fmProgress';
import { soundFX } from '../../utils/soundFX';
import { FMCardFace, cardKindLabelPt } from './FMCardFace';
import { recordToInstance } from './FMOverlays';

const panel = 'rounded-2xl border border-amber-800/60 bg-[#120e09]/95 shadow-xl';
const button = 'rounded-lg border border-amber-700/70 bg-[#2b2115] px-3 py-2 text-[11px] font-black uppercase tracking-wider text-amber-100 transition hover:border-amber-400 hover:bg-[#48331a] disabled:cursor-not-allowed disabled:opacity-40';

type SortKey = 'PRICE' | 'NAME' | 'ATTACK';

const ChipIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#7a5a12" stroke="#f3d27a" strokeWidth="1.6" />
    <path d="M12 5.5 L13.9 10 L18.6 10.3 L15 13.4 L16.1 18 L12 15.5 L7.9 18 L9 13.4 L5.4 10.3 L10.1 10Z" fill="#f8e7a6" />
  </svg>
);

/**
 * Star Chip password shop. Like the original, a card is found by its 8-digit
 * password; the catalog beside it lists every card the shop sells, with price.
 */
export const FMShop: React.FC<{
  nickname: string;
  progress: FMProgress;
  onProgress: (progress: FMProgress) => void;
  onBack: () => void;
}> = ({ nickname, progress, onProgress, onBack }) => {
  const [password, setPassword] = useState('');
  const [selected, setSelected] = useState<FMCardRecord | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [onlyAffordable, setOnlyAffordable] = useState(false);
  const [sort, setSort] = useState<SortKey>('PRICE');

  const forSale = useMemo(() => getAllFMCardRecords().filter(isForSale), []);
  const listed = useMemo(() => {
    const query = search.trim().toLowerCase();
    const rows = forSale.filter((card) => {
      if (onlyAffordable && (card.starchipCost ?? Infinity) > progress.starchips) return false;
      if (!query) return true;
      return card.name.toLowerCase().includes(query) || (card.password ?? '').includes(query) || card.type.toLowerCase().includes(query);
    });
    const by: Record<SortKey, (a: FMCardRecord, b: FMCardRecord) => number> = {
      PRICE: (a, b) => (a.starchipCost ?? 0) - (b.starchipCost ?? 0) || a.name.localeCompare(b.name),
      NAME: (a, b) => a.name.localeCompare(b.name),
      ATTACK: (a, b) => b.attack - a.attack || a.name.localeCompare(b.name),
    };
    return [...rows].sort(by[sort]);
  }, [forSale, search, onlyAffordable, sort, progress.starchips]);

  const select = (card: FMCardRecord) => {
    setSelected(card);
    setPassword(formatPassword(card) ?? '');
    setFeedback(null);
  };

  const searchPassword = () => {
    const card = lookupShopCard(password);
    if (!card) {
      setSelected(null);
      setFeedback({ tone: 'error', text: 'Nenhuma carta com essa senha.' });
      soundFX.playCollisionImpact();
      return;
    }
    select(card);
  };

  const buy = () => {
    if (!selected) return;
    const { result, progress: next } = buyFMCard(nickname, selected);
    if (result.ok) {
      onProgress(next);
      setFeedback({ tone: 'ok', text: `${selected.name} foi para o baú. Adicione no deck pelo construtor de decks.` });
      soundFX.playHeal();
    } else {
      setFeedback({ tone: 'error', text: result.message });
    }
  };

  const price = selected?.starchipCost ?? null;
  const owned = selected ? getChestCount(progress.chest, selected) : 0;
  const canBuy = selected !== null && price !== null && progress.starchips >= price;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#07060a] text-stone-100">
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 20% 10%, #3b2a10 0%, transparent 55%), radial-gradient(circle at 90% 90%, #10233b 0%, transparent 50%)' }} />
      <div className="relative z-10 flex h-full w-full flex-col p-5" style={uiZoom(DUEL_HUD_ZOOM)}>
        <header className="mx-auto mb-4 flex w-full max-w-6xl items-center justify-between gap-4 border-b border-amber-800/50 pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.4em] text-amber-500">Forbidden Memories</p>
            <h1 className="font-serif text-3xl font-black uppercase tracking-[0.12em] text-amber-100">Loja de Star Chips</h1>
          </div>
          <div className="flex items-center gap-3">
            <p className="flex items-center gap-1.5 font-mono text-lg font-black text-amber-200"><ChipIcon className="h-5 w-5" />{progress.starchips}<span className="text-[10px] font-bold uppercase tracking-widest text-amber-500/80">Star Chips</span></p>
            <button className={button} onClick={onBack}>Voltar</button>
          </div>
        </header>

        <div className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 gap-4 lg:grid-cols-[minmax(300px,380px)_1fr]">
          {/* Password panel */}
          <section className={`${panel} flex min-h-0 flex-col gap-3 overflow-y-auto p-4`}>
            <label className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500" htmlFor="fm-shop-password">Senha</label>
            <div className="flex gap-2">
              <input
                id="fm-shop-password"
                value={password}
                inputMode="numeric"
                maxLength={8}
                placeholder="00000000"
                onChange={(event) => setPassword(event.target.value.replace(/\D/g, '').slice(0, 8))}
                onKeyDown={(event) => { if (event.key === 'Enter') searchPassword(); }}
                className="min-w-0 flex-1 rounded-lg border border-amber-700/70 bg-black/60 px-3 py-2 text-center font-mono text-2xl font-black tracking-[0.35em] text-amber-100 outline-none focus:border-amber-300"
              />
              <button className={button} onClick={searchPassword} disabled={!password}>Buscar</button>
            </div>

            {selected ? (
              <div key={selected.id} className="fm-fade flex flex-col items-center gap-3">
                <FMCardFace card={recordToInstance(selected, `shop-${selected.id}`)} stars={selected.guardianStars} width={176} />
                <div className="w-full text-center">
                  <h2 className="font-serif text-xl font-black text-amber-100">{selected.name}</h2>
                  <p className="text-[11px] text-stone-400">
                    {cardKindLabelPt(recordToInstance(selected, 'kind'))}
                    {getFMRecordKind(selected) === 'MONSTER' ? ` · ${selected.type} · ${selected.attack}/${selected.defense}` : ''}
                  </p>
                </div>
                <dl className="grid w-full grid-cols-3 gap-px overflow-hidden rounded-xl bg-amber-900/40 text-center">
                  <div className="bg-[#120e09] p-2"><dt className="text-[9px] font-bold uppercase tracking-widest text-stone-500">Preço</dt><dd className="flex items-center justify-center gap-1 font-mono text-sm font-black text-amber-200">{price === null ? '—' : <><ChipIcon className="h-3.5 w-3.5" />{price}</>}</dd></div>
                  <div className="bg-[#120e09] p-2"><dt className="text-[9px] font-bold uppercase tracking-widest text-stone-500">No baú</dt><dd className="font-mono text-sm font-black text-stone-100">{owned}</dd></div>
                  <div className="bg-[#120e09] p-2"><dt className="text-[9px] font-bold uppercase tracking-widest text-stone-500">Senha</dt><dd className="font-mono text-[11px] font-black text-stone-300">{formatPassword(selected) ?? '—'}</dd></div>
                </dl>
                <button
                  className={`${button} w-full border-amber-400 bg-gradient-to-b from-[#7a5216] to-[#4a3010] py-3 text-sm`}
                  disabled={!canBuy}
                  onClick={buy}
                >
                  {price === null ? 'Não está à venda' : canBuy ? `Comprar por ${price}` : `Faltam ${price - progress.starchips} Star Chips`}
                </button>
              </div>
            ) : (
              <p className="rounded-xl border border-stone-800 bg-black/40 p-3 text-xs leading-relaxed text-stone-400">
                Digite a senha de 8 dígitos impressa na carta, como no Forbidden Memories, ou escolha uma carta na lista. A carta comprada vai para o baú; depois é só colocá-la no deck pelo construtor de decks.
              </p>
            )}
            {feedback && (
              <p className={`rounded-lg border px-3 py-2 text-xs font-semibold ${feedback.tone === 'ok' ? 'border-emerald-700/70 bg-emerald-950/60 text-emerald-200' : 'border-rose-800/70 bg-rose-950/60 text-rose-200'}`}>{feedback.text}</p>
            )}
          </section>

          {/* Catalog */}
          <section className={`${panel} flex min-h-0 flex-col overflow-hidden`}>
            <div className="flex flex-wrap items-center gap-2 border-b border-amber-900/50 p-3">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por nome, tipo ou senha"
                className="min-w-[180px] flex-1 rounded-lg border border-amber-800/70 bg-black/50 px-3 py-1.5 text-sm text-stone-100 outline-none focus:border-amber-400"
              />
              {(['PRICE', 'NAME', 'ATTACK'] as SortKey[]).map((key) => (
                <button key={key} className={`${button} px-2 py-1 ${sort === key ? 'border-amber-300 bg-[#5a3d17]' : ''}`} onClick={() => setSort(key)}>
                  {key === 'PRICE' ? 'Preço' : key === 'NAME' ? 'Nome' : 'ATK'}
                </button>
              ))}
              <button className={`${button} px-2 py-1 ${onlyAffordable ? 'border-emerald-400 bg-emerald-950 text-emerald-200' : ''}`} onClick={() => setOnlyAffordable((value) => !value)}>
                Posso comprar
              </button>
              <span className="ml-auto text-[10px] text-stone-500">{listed.length} cartas</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#1a140d] text-[9px] uppercase tracking-widest text-stone-500">
                  <tr><th className="px-3 py-2">Carta</th><th className="px-2 py-2">Tipo</th><th className="px-2 py-2 text-right">ATK/DEF</th><th className="px-2 py-2">Senha</th><th className="px-2 py-2 text-right">Baú</th><th className="px-3 py-2 text-right">Preço</th></tr>
                </thead>
                <tbody>
                  {listed.map((card) => {
                    const active = selected?.id === card.id;
                    const affordable = (card.starchipCost ?? Infinity) <= progress.starchips;
                    const monster = getFMRecordKind(card) === 'MONSTER';
                    return (
                      <tr
                        key={card.id}
                        onClick={() => select(card)}
                        className={`cursor-pointer border-t border-white/5 transition ${active ? 'bg-amber-900/40' : 'hover:bg-white/5'}`}
                      >
                        <td className="px-3 py-1.5 font-semibold text-amber-50">{card.name}</td>
                        <td className="px-2 py-1.5 text-stone-400">{monster ? card.type : cardKindLabelPt(recordToInstance(card, 'k'))}</td>
                        <td className="px-2 py-1.5 text-right font-mono text-stone-300">{monster ? `${card.attack}/${card.defense}` : '—'}</td>
                        <td className="px-2 py-1.5 font-mono text-stone-500">{formatPassword(card)}</td>
                        <td className="px-2 py-1.5 text-right font-mono text-stone-300">{getChestCount(progress.chest, card) || ''}</td>
                        <td className={`px-3 py-1.5 text-right font-mono font-black ${affordable ? 'text-amber-200' : 'text-stone-600'}`}>{card.starchipCost}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
