/**
 * Seed Free Duel metadata (cards, fusion pairs, equip pairs) into Supabase.
 * Links FM records to public.cards by password/name and upserts missing cards.
 *
 * Usage: npx tsx scripts/seed-free-duel.ts
 */

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import rawCards from '../src/modules/free-duel/data/fm-cards.json';
import rawFusions from '../src/modules/free-duel/data/fm-fusions.json';
import rawEquips from '../src/modules/free-duel/data/fm-equips.json';
import { OFFICIAL_RITUAL_MONSTERS } from '../src/modules/free-duel/fm-database.js';

dotenv.config();

interface RawFMCard {
  id: number;
  name: string;
  type: string;
  attack: number;
  defense: number;
  level: number | null;
  password: string | null;
  description: string;
  starchipCost: number | null;
}

const BATCH_SIZE = 500;
const NON_MONSTER_TYPES = new Set(['Magic', 'Equip', 'Trap', 'Ritual']);

function toPublicCardType(fmType: string): string {
  if (fmType === 'Magic' || fmType === 'Equip') return 'Spell Card';
  if (fmType === 'Trap') return 'Trap Card';
  if (fmType === 'Ritual') return 'Ritual Monster';
  return 'Normal Monster';
}

function parsePasswordId(password: string | null): number | null {
  if (!password) return null;
  const parsed = Number.parseInt(password.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function resolvePublicCardId(card: RawFMCard): number | null {
  return parsePasswordId(card.password) ?? OFFICIAL_RITUAL_MONSTERS[card.id]?.cardId ?? null;
}

async function main(): Promise<void> {
  const ritualsOnly = process.argv.includes('--rituals-only');
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    throw new Error('SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY must be set in .env');
  }

  const supabase = createClient(supabaseUrl, serviceKey);
  const allCards = rawCards as RawFMCard[];
  const cards = ritualsOnly
    ? allCards.filter((card) => OFFICIAL_RITUAL_MONSTERS[card.id] !== undefined)
    : allCards;

  // 1. Fetch existing public.cards IDs matching FM passwords & official Ritual IDs (avoids PostgREST 1000-row cap)
  const candidatePasswordIds = Array.from(
    new Set(
      cards
        .map((c) => resolvePublicCardId(c))
        .filter((id): id is number => id !== null)
    )
  );
  const existingIds = new Set<number>();
  const existingByName = new Map<string, number>();

  for (let i = 0; i < candidatePasswordIds.length; i += 200) {
    const chunk = candidatePasswordIds.slice(i, i + 200);
    const { data: existingRows, error: existingErr } = await supabase
      .from('cards')
      .select('id, name')
      .in('id', chunk);
    if (existingErr) throw existingErr;
    for (const row of existingRows ?? []) {
      const idNum = Number(row.id);
      existingIds.add(idNum);
      existingByName.set(String(row.name).toLowerCase(), idNum);
    }
  }

  // 2. Insert only FM/Ritual cards that have a valid numeric card ID and are missing from public.cards
  const missingPublicCards = cards
    .map((card) => {
      const cardId = resolvePublicCardId(card);
      if (!cardId || existingIds.has(cardId)) return null;
      const ritualMeta = OFFICIAL_RITUAL_MONSTERS[card.id];
      const isNonMonster = !ritualMeta && NON_MONSTER_TYPES.has(card.type);
      return {
        id: cardId,
        name: card.name,
        type: ritualMeta ? 'Ritual Monster' : toPublicCardType(card.type),
        frame_type: ritualMeta
          ? 'ritual'
          : card.type === 'Magic' || card.type === 'Equip'
            ? 'spell'
            : card.type === 'Trap'
              ? 'trap'
              : 'normal',
        description: card.description,
        atk: isNonMonster ? null : card.attack,
        def: isNonMonster ? null : card.defense,
        level: card.level,
        race: card.type,
        attribute: ritualMeta?.attribute ?? null,
        image_url: `https://images.ygoprodeck.com/images/cards/${cardId}.jpg`,
        storage_image_path: null,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  for (let i = 0; i < missingPublicCards.length; i += BATCH_SIZE) {
    const batch = missingPublicCards.slice(i, i + BATCH_SIZE);
    const { error } = await supabase
      .from('cards')
      .upsert(batch, { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw error;
    for (const row of batch) existingIds.add(row.id);
  }
  console.log(`Synced ${missingPublicCards.length} missing cards into public.cards.`);

  // 3. Upsert fm_cards
  const fmCardRows = cards.map((card) => {
    const ritualMeta = OFFICIAL_RITUAL_MONSTERS[card.id];
    const pwId = resolvePublicCardId(card);
    const linkedCardId =
      pwId && existingIds.has(pwId)
        ? pwId
        : existingByName.get(card.name.toLowerCase()) ?? null;

    return {
      fm_id: card.id,
      card_id: linkedCardId,
      name: card.name,
      card_type: card.type,
      atk: card.attack,
      def: card.defense,
      level: card.level,
      password: card.password ?? (ritualMeta ? String(ritualMeta.cardId).padStart(8, '0') : null),
      description: card.description,
      starchip_cost: card.starchipCost ?? ritualMeta?.starchipCost ?? null,
    };
  });

  for (let i = 0; i < fmCardRows.length; i += BATCH_SIZE) {
    const batch = fmCardRows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase.from('fm_cards').upsert(batch, { onConflict: 'fm_id' });
    if (error) throw error;
  }
  console.log(`Upserted ${fmCardRows.length} rows into public.fm_cards.`);

  if (ritualsOnly) {
    console.log('Rituals-only sync completed.');
    return;
  }

  // 4. Upsert fm_fusions
  const fusionRows = (rawFusions as [number, number, number][]).map(([a, b, res]) => ({
    material_a_id: a,
    material_b_id: b,
    result_id: res,
  }));
  for (let i = 0; i < fusionRows.length; i += BATCH_SIZE) {
    const batch = fusionRows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase
      .from('fm_fusions')
      .upsert(batch, { onConflict: 'material_a_id,material_b_id' });
    if (error) throw error;
  }
  console.log(`Upserted ${fusionRows.length} rows into public.fm_fusions.`);

  // 5. Upsert fm_equips
  const equipRows = (rawEquips as [number, number][]).map(([equipId, monsterId]) => ({
    equip_id: equipId,
    monster_id: monsterId,
  }));
  for (let i = 0; i < equipRows.length; i += BATCH_SIZE) {
    const batch = equipRows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase
      .from('fm_equips')
      .upsert(batch, { onConflict: 'equip_id,monster_id' });
    if (error) throw error;
  }
  console.log(`Upserted ${equipRows.length} rows into public.fm_equips.`);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
