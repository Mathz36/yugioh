/**
 * Summoner Icons Synchronizer to Supabase Storage & Database
 *
 * Mirrors the card synchronization workflow (scripts/sync-cards.ts):
 * - Scans a local folder for icon images (.png, .webp, .jpg, .jpeg, .svg)
 * - Uploads images to Supabase Storage bucket 'summoner-icons'
 * - Upserts icon metadata into 'public.summoner_icons'
 *
 * Usage:
 *   npm run sync:icons
 *   npx tsx scripts/sync-summoner-icons.ts assets/summoner-icons
 */

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

dotenv.config();

interface IconManifestEntry {
  id: string;
  file: string;
  name: string;
  name_pt?: string;
  description?: string;
  category?: string;
  is_default?: boolean;
  sort_order?: number;
}

const SUPPORTED_EXTENSIONS: Record<string, string> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function slugifyIconId(filename: string): string {
  return path
    .basename(filename, path.extname(filename))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function titleCaseFromSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

async function run(): Promise<void> {
  const supabaseUrl =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.VITE_SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env to sync summoner icons.'
    );
    process.exit(1);
  }

  const targetDir = path.resolve(process.cwd(), process.argv[2] || 'assets/summoner-icons');
  if (!fs.existsSync(targetDir)) {
    console.error(`Directory not found: ${targetDir}`);
    console.error('Create the directory with your icon files or pass a custom directory path.');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, supabaseKey);
  const bucketName = 'summoner-icons';

  // Optional manifest.json for custom titles, PT-BR translations, categories, and ordering
  const manifestPath = path.join(targetDir, 'manifest.json');
  const manifestByFile = new Map<string, IconManifestEntry>();
  if (fs.existsSync(manifestPath)) {
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as IconManifestEntry[];
    for (const entry of raw) {
      if (entry?.file) {
        manifestByFile.set(entry.file, entry);
      }
    }
  }

  const files = fs
    .readdirSync(targetDir)
    .filter((file) => Boolean(SUPPORTED_EXTENSIONS[path.extname(file).toLowerCase()]))
    .sort();

  if (files.length === 0) {
    console.warn(`No supported icon images found in ${targetDir}.`);
    return;
  }

  console.log(`Found ${files.length} summoner icon(s) in ${targetDir}. Starting sync...`);

  const syncedIds: string[] = [];
  let defaultIconId: string | null = null;

  for (let index = 0; index < files.length; index++) {
    const file = files[index];
    const ext = path.extname(file).toLowerCase();
    const contentType = SUPPORTED_EXTENSIONS[ext];
    const manifest = manifestByFile.get(file);

    const iconId = manifest?.id || slugifyIconId(file);
    const storagePath = `icons/${iconId}${ext}`;
    const fullFilePath = path.join(targetDir, file);
    const buffer = fs.readFileSync(fullFilePath);

    const { error: uploadError } = await supabase.storage
      .from(bucketName)
      .upload(storagePath, buffer, {
        contentType,
        upsert: true,
        cacheControl: '31536000',
      });

    if (uploadError) {
      console.error(`[ERROR] Failed uploading ${file}:`, uploadError.message);
      continue;
    }

    const { data: publicUrlData } = supabase.storage
      .from(bucketName)
      .getPublicUrl(storagePath);

    const readableName = manifest?.name || titleCaseFromSlug(iconId);
    const isDefault = Boolean(manifest?.is_default);
    if (isDefault) defaultIconId = iconId;

    const row = {
      id: iconId,
      name: readableName,
      name_pt: manifest?.name_pt || readableName,
      description: manifest?.description || `Ícone de Invocador ${manifest?.name_pt || readableName}`,
      category: (manifest?.category || 'CLASSIC').toUpperCase(),
      image_url: publicUrlData.publicUrl,
      storage_image_path: storagePath,
      is_default: isDefault,
      is_active: true,
      sort_order: typeof manifest?.sort_order === 'number' ? manifest.sort_order : index + 10,
      updated_at: new Date().toISOString(),
    };

    const { error: upsertError } = await supabase
      .from('summoner_icons')
      .upsert(row, { onConflict: 'id' });

    if (upsertError) {
      console.error(`[ERROR] Failed upserting metadata for ${iconId}:`, upsertError.message);
      continue;
    }

    syncedIds.push(iconId);
    console.log(`[OK] Synced icon "${iconId}" -> ${publicUrlData.publicUrl}`);
  }

  // Deactivate legacy image-less placeholder icons once real artwork is synced
  if (syncedIds.length > 0) {
    const { error: deactivateError } = await supabase
      .from('summoner_icons')
      .update({ is_active: false, is_default: false, updated_at: new Date().toISOString() })
      .eq('image_url', '');

    if (deactivateError) {
      console.warn('[WARN] Could not deactivate legacy placeholders:', deactivateError.message);
    } else {
      console.log('[OK] Deactivated legacy image-less placeholder icons.');
    }

    // Migrate profiles still referencing old placeholder 'millennium-eye' to the new default icon
    if (defaultIconId) {
      const { error: migrateErr } = await supabase
        .from('profiles')
        .update({ summoner_icon_id: defaultIconId, updated_at: new Date().toISOString() })
        .in('summoner_icon_id', [
          'millennium-eye',
          'duelist-blades',
          'sacred-shield',
          'crimson-flame',
          'arcane-spark',
          'champion-crown',
        ]);

      if (migrateErr) {
        console.warn('[WARN] Could not migrate legacy profile icons:', migrateErr.message);
      } else {
        console.log(`[OK] Migrated legacy placeholder profiles to default icon "${defaultIconId}".`);
      }
    }
  }

  console.log(`Summoner icons synchronization complete (${syncedIds.length}/${files.length} synced).`);
}

run().catch((err) => {
  console.error('Fatal error during summoner icons sync:', err);
  process.exit(1);
});
