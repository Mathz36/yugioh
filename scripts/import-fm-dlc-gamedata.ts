/**
 * Imports Forbidden Memories card facts and the fusion table from the SQLite
 * database published by sg4e/YGOFM-gamedata (MIT License):
 *   https://github.com/sg4e/YGOFM-gamedata/blob/master/sqlite/fm-sqlite3.db
 *
 * Only textual game facts are exported (ids, names, descriptions, types, stats,
 * Guardian Stars, passwords, Star Chip prices, fusion pairs, equip compatibility). No artwork, audio or other audiovisual asset is read or written.
 *
 * Usage: npx tsx scripts/import-fm-dlc-gamedata.ts <path-to-fm-sqlite3.db>
 * Requires Node.js >= 22.5 (built-in node:sqlite).
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';

interface SqliteStatement { all(): Record<string, unknown>[] }
interface SqliteDatabase { prepare(sql: string): SqliteStatement; close(): void }

const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: new (file: string, options?: { readOnly?: boolean }) => SqliteDatabase };

const GUARDIAN_STARS = new Set(['Sun', 'Moon', 'Venus', 'Mercury', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Pluto', 'Neptune']);

const dbPath = process.argv[2];
if (!dbPath) {
  console.error('Usage: npx tsx scripts/import-fm-dlc-gamedata.ts <path-to-fm-sqlite3.db>');
  process.exit(1);
}

const outDir = path.resolve(__dirname, '../src/modules/fm-dlc/data');
const db = new DatabaseSync(dbPath, { readOnly: true });

const toStar = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const star = String(value);
  if (!GUARDIAN_STARS.has(star)) throw new Error(`Unexpected Guardian Star: ${star}`);
  return star;
};
const toInt = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

const cards = db
  .prepare('SELECT CardId, CardName, Description, Type, Attack, Defense, Level, GuardianStar1, GuardianStar2, Password, StarchipCost FROM cardinfo ORDER BY CardId')
  .all()
  .map((row) => {
    const stars = [toStar(row.GuardianStar1), toStar(row.GuardianStar2)].filter((star): star is string => star !== null);
    return {
      id: Number(row.CardId),
      name: String(row.CardName),
      type: String(row.Type),
      attack: toInt(row.Attack) ?? 0,
      defense: toInt(row.Defense) ?? 0,
      level: toInt(row.Level),
      guardianStars: stars,
      // Card password (used only to reference the existing image host), null when the card has none.
      password: row.Password === null || row.Password === undefined ? null : String(row.Password),
      description: String(row.Description ?? '').replace(/\s+/g, ' ').trim(),
      // Password-shop price in Star Chips; null when the game does not sell it (999999).
      starchipCost: toInt(row.StarchipCost) === null || toInt(row.StarchipCost)! >= 999999 ? null : toInt(row.StarchipCost),
    };
  });

const cardIds = new Set(cards.map((card) => card.id));
const fusions = db
  .prepare('SELECT Material1, Material2, Result FROM fusions ORDER BY Material1, Material2')
  .all()
  .map((row) => [Number(row.Material1), Number(row.Material2), Number(row.Result)] as const);
const equips = db
  .prepare('SELECT EquipId, CardId FROM equipinfo ORDER BY EquipId, CardId')
  .all()
  .map((row) => [Number(row.EquipId), Number(row.CardId)] as const);
// Card won after a victory: per duelist, one pool per rank band (SAPow, BCD, SATec),
// weights out of 2048 as on the disc.
const drops: Record<string, Record<string, [number, number][]>> = {};
for (const row of db
  .prepare("SELECT Duelist, PoolType, CardId, CardProbability FROM droppool WHERE PoolType <> 'Deck' AND CardProbability > 0 ORDER BY Duelist, PoolType, CardId")
  .all()) {
  const duelist = (drops[String(row.Duelist)] ??= {});
  (duelist[String(row.PoolType)] ??= []).push([Number(row.CardId), Number(row.CardProbability)]);
}
db.close();

for (const [a, b, result] of fusions) {
  if (!cardIds.has(a) || !cardIds.has(b) || !cardIds.has(result)) {
    throw new Error(`Fusion references an unknown card id: ${a} + ${b} = ${result}`);
  }
}

writeFileSync(path.join(outDir, 'fm-cards.json'), `${JSON.stringify(cards)}\n`);
writeFileSync(path.join(outDir, 'fm-fusions.json'), `${JSON.stringify(fusions)}\n`);
writeFileSync(path.join(outDir, 'fm-equips.json'), `${JSON.stringify(equips)}\n`);
writeFileSync(path.join(outDir, 'fm-drops.json'), `${JSON.stringify(drops)}\n`);
console.log(`Exported ${cards.length} cards, ${fusions.length} fusion pairs, ${equips.length} equip pairs and drops for ${Object.keys(drops).length} duelists to ${outDir}`);
