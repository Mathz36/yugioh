import React, { useMemo, useState } from 'react';
import { getFMCardById, getFMRecordKind, type FMCardRecord } from '../../../../src/modules/fm-dlc/fm-database';
import { soundFX } from '../../utils/soundFX';
import { FMCardFace, FMHudStyles } from './FMCardFace';
import { recordToInstance } from './FMOverlays';
import {
  copyLimit,
  createDlcDeck,
  deleteDlcDeck,
  FM_DLC_DECK_SIZE,
  FM_DLC_MAX_CUSTOM_DECKS,
  listDlcDecks,
  saveDlcDeck,
  setActiveDlcDeck,
  type FMDlcDeck,
} from './fmDlcDecks';
import type { FMProgress } from './fmProgress';
import { DUEL_HUD_ZOOM, uiZoom } from './uiScale';

const button = 'rounded-lg border border-amber-700/70 bg-[#2b2115] px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-amber-100 transition hover:border-amber-400 hover:bg-[#48331a] disabled:cursor-not-allowed disabled:opacity-40';

const KIND_ORDER: Record<string, number> = { MONSTER: 0, RITUAL: 1, MAGIC: 2, FIELD: 3, EQUIP: 4, TRAP: 5 };
const byKindThenAttack = (a: FMCardRecord, b: FMCardRecord) =>
  (KIND_ORDER[getFMRecordKind(a)] ?? 9) - (KIND_ORDER[getFMRecordKind(b)] ?? 9) || b.attack - a.attack || a.name.localeCompare(b.name);

/** Forbidden Memories DLC deck editor: 40-card decks built only from chest cards. */
export const FMDeckEditor: React.FC<{ nickname: string; progress: FMProgress; onBack: () => void }> = ({ nickname, progress, onBack }) => {
  const [version, setVersion] = useState(0);
  const { activeId, decks } = useMemo(() => listDlcDecks(nickname, progress), [nickname, progress, version]);
  const [selectedId, setSelectedId] = useState(activeId);
  const selected = decks.find((deck) => deck.id === selectedId) ?? decks[0];
  const [draft, setDraft] = useState<FMDlcDeck>(selected);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const refresh = () => setVersion((value) => value + 1);

  const select = (deck: FMDlcDeck) => {
    setSelectedId(deck.id);
    setDraft(deck);
    setMessage(deck.readOnly ? 'O deck inicial é fixo. Use "Copiar" para montar um seu a partir dele.' : '');
  };

  const counts = useMemo(() => {
    const map = new Map<number, number>();
    for (const id of draft.cards) map.set(id, (map.get(id) ?? 0) + 1);
    return map;
  }, [draft.cards]);

  const deckRows = useMemo(
    () => [...counts].flatMap(([id, quantity]) => {
      const card = getFMCardById(id);
      return card ? [{ card, quantity }] : [];
    }).sort((a, b) => byKindThenAttack(a.card, b.card)),
    [counts]
  );

  const chest = useMemo(() => {
    const text = query.trim().toLowerCase();
    return Object.entries(progress.chest)
      .flatMap(([id, owned]) => {
        const card = getFMCardById(Number(id));
        return card && owned > 0 ? [{ card, owned }] : [];
      })
      .filter(({ card }) => !text || card.name.toLowerCase().includes(text) || card.type.toLowerCase().includes(text))
      .sort((a, b) => byKindThenAttack(a.card, b.card));
  }, [progress.chest, query]);

  const add = (card: FMCardRecord) => {
    if (draft.readOnly) { setMessage('O deck inicial é fixo. Use "Copiar".'); return; }
    if (draft.cards.length >= FM_DLC_DECK_SIZE) { setMessage(`O deck já tem ${FM_DLC_DECK_SIZE} cartas.`); return; }
    if ((counts.get(card.id) ?? 0) >= copyLimit(progress, card.id)) { setMessage(`Limite de ${card.name}: ${copyLimit(progress, card.id)} (máx. 3, e só o que o baú tem).`); return; }
    soundFX.playPlaceCard();
    setDraft({ ...draft, cards: [...draft.cards, card.id] });
    setMessage('');
  };

  const remove = (card: FMCardRecord) => {
    if (draft.readOnly) return;
    const index = draft.cards.lastIndexOf(card.id);
    if (index < 0) return;
    setDraft({ ...draft, cards: draft.cards.filter((_, i) => i !== index) });
  };

  const save = () => {
    const error = saveDlcDeck(nickname, progress, draft);
    setMessage(error ?? `Deck "${draft.name}" salvo.`);
    if (!error) { soundFX.playHeal(); refresh(); }
  };

  const copy = () => {
    const created = createDlcDeck(nickname, progress, `${selected.name} (cópia)`, draft.cards);
    if ('error' in created) { setMessage(created.error); return; }
    refresh();
    select(created);
    setMessage('Cópia criada. Ajuste e salve com 40 cartas.');
  };

  const remove_deck = () => {
    if (draft.readOnly) return;
    deleteDlcDeck(nickname, draft.id);
    refresh();
    select(decks[0]);
  };

  const activate = () => {
    setActiveDlcDeck(nickname, selected.id);
    refresh();
    setMessage(`"${selected.name}" será usado nos duelos.`);
  };

  const dirty = !draft.readOnly && (draft.name !== selected.name || draft.cards.join() !== selected.cards.join());
  const full = draft.cards.length === FM_DLC_DECK_SIZE;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#07060a] text-stone-100">
      <FMHudStyles />
      <div className="flex h-full w-full flex-col gap-3 p-4" style={uiZoom(DUEL_HUD_ZOOM)}>
        <header className="flex items-center justify-between gap-3 border-b border-amber-800/50 pb-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.4em] text-amber-500">Forbidden Memories · DLC</p>
            <h1 className="font-serif text-2xl font-black uppercase tracking-[0.12em] text-amber-100">Decks</h1>
          </div>
          <p className="max-w-md text-right text-[11px] text-stone-400">Como no FM: exatamente 40 cartas, até 3 cópias e só cartas do baú (deck inicial, ganhas em duelo ou compradas).</p>
          <button className={button} onClick={onBack}>Voltar</button>
        </header>

        <div className="flex min-h-0 flex-1 gap-3">
          {/* Deck list */}
          <aside className="flex w-52 shrink-0 flex-col gap-2 overflow-y-auto">
            {decks.map((deck) => (
              <button
                key={deck.id}
                onClick={() => select(deck)}
                className={`rounded-xl border-2 p-2 text-left transition ${deck.id === selected.id ? 'border-amber-300 bg-[#3a2810]' : 'border-stone-800 bg-[#14100b] hover:border-amber-700'}`}
              >
                <p className="truncate font-serif text-sm font-black text-amber-100">{deck.name}</p>
                <p className="text-[10px] text-stone-400">{deck.cards.length}/{FM_DLC_DECK_SIZE} cartas{deck.readOnly ? ' · fixo' : ''}</p>
                {deck.id === activeId && <p className="text-[9px] font-black uppercase tracking-widest text-emerald-300">Em uso nos duelos</p>}
              </button>
            ))}
            <div className="mt-1 flex flex-col gap-1.5">
              <button className={button} onClick={copy} disabled={decks.length - 1 >= FM_DLC_MAX_CUSTOM_DECKS}>Copiar deck</button>
              <button className={button} onClick={activate} disabled={selected.id === activeId || (!selected.readOnly && selected.cards.length !== FM_DLC_DECK_SIZE)}>Usar nos duelos</button>
              {!draft.readOnly && <button className={`${button} border-rose-800 text-rose-200`} onClick={remove_deck}>Excluir</button>}
            </div>
          </aside>

          {/* Current deck */}
          <section className="flex min-w-0 flex-1 flex-col rounded-xl border border-amber-900/60 bg-black/40 p-3">
            <div className="mb-2 flex items-center gap-2">
              <input
                value={draft.name}
                disabled={draft.readOnly}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                maxLength={40}
                className="min-w-0 flex-1 rounded-lg border border-amber-900/60 bg-[#1c1917] px-2 py-1 font-serif text-sm text-amber-100 disabled:opacity-60"
              />
              <span className={`font-mono text-lg font-black ${full ? 'text-emerald-300' : 'text-amber-300'}`}>{draft.cards.length}/{FM_DLC_DECK_SIZE}</span>
              {!draft.readOnly && <button className={`${button} border-amber-400`} onClick={save} disabled={!dirty}>Salvar</button>}
            </div>
            {message && <p className="mb-2 rounded border border-amber-900/50 bg-black/50 px-2 py-1 text-[11px] text-amber-100">{message}</p>}
            <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2 overflow-y-auto">
              {deckRows.map(({ card, quantity }) => (
                <div key={card.id} className="relative" title={draft.readOnly ? card.name : `Clique para tirar ${card.name}`}>
                  <FMCardFace card={recordToInstance(card, `deck-${card.id}`)} width={84} stars={card.guardianStars} onClick={() => remove(card)} />
                  <span className="absolute right-1 top-1 rounded bg-black/80 px-1 font-mono text-[10px] font-black text-amber-200">x{quantity}</span>
                </div>
              ))}
              {deckRows.length === 0 && <p className="col-span-full text-sm text-stone-500">Deck vazio. Clique nas cartas do baú para adicionar.</p>}
            </div>
          </section>

          {/* Chest */}
          <section className="flex w-[38%] shrink-0 flex-col rounded-xl border border-amber-900/60 bg-black/40 p-3">
            <div className="mb-2 flex items-center gap-2">
              <p className="text-[11px] font-black uppercase tracking-widest text-amber-400">Baú</p>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar por nome ou tipo"
                className="min-w-0 flex-1 rounded-lg border border-amber-900/60 bg-[#1c1917] px-2 py-1 text-xs text-stone-100 placeholder-stone-600"
              />
            </div>
            <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2 overflow-y-auto">
              {chest.map(({ card, owned }) => {
                const used = counts.get(card.id) ?? 0;
                const limit = copyLimit(progress, card.id);
                return (
                  <div key={card.id} className="relative" title={`Adicionar ${card.name}`}>
                    <FMCardFace card={recordToInstance(card, `chest-${card.id}`)} width={84} stars={card.guardianStars} dimmed={used >= limit} onClick={() => add(card)} />
                    <span className="absolute right-1 top-1 rounded bg-black/80 px-1 font-mono text-[10px] font-black text-emerald-200">{used}/{Math.min(owned, 3)}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
