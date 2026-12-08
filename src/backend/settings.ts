/** Reads and writes the product owner's settings and texts (src/lib/domain/settings.ts, texts.ts). Server-only. */
import { desc, eq, sql } from 'drizzle-orm';
import { SETTINGS, type SettingKey, type SettingValue } from '@/lib/domain/settings';
import { DEFAULT_TEXTS, type TextKey } from '@/lib/domain/texts';
import type { DbOrTx } from './db/client';
import { settings, texts } from './db/schema';

export async function getSetting<K extends SettingKey>(db: DbOrTx, key: K): Promise<SettingValue<K>> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, key));
  const parsed = row ? SETTINGS[key].schema.safeParse(row.value) : null;
  // A stored value that no longer parses (schema changed) falls back to the default rather than breaking pages.
  return (parsed?.success ? parsed.data : SETTINGS[key].default) as SettingValue<K>;
}

export async function setSetting<K extends SettingKey>(db: DbOrTx, key: K, value: unknown, by: string) {
  const parsed = SETTINGS[key].schema.parse(value);
  await db
    .insert(settings)
    .values({ key, value: parsed, updatedBy: by })
    .onConflictDoUpdate({ target: settings.key, set: { value: parsed, updatedBy: by, updatedAt: sql`now()` } });
}

/** The latest version of a text, or the starting text (version 0) when none was saved yet. */
export async function getText(db: DbOrTx, key: TextKey): Promise<{ body: string; version: number }> {
  const [row] = await db
    .select({ body: texts.body, version: texts.version })
    .from(texts)
    .where(eq(texts.key, key))
    .orderBy(desc(texts.version))
    .limit(1);
  return row ?? { body: DEFAULT_TEXTS[key], version: 0 };
}

export async function getTexts<K extends TextKey>(db: DbOrTx, keys: readonly K[]): Promise<Record<K, string>> {
  const out = {} as Record<K, string>;
  for (const k of keys) out[k] = (await getText(db, k)).body;
  return out;
}

/** Saves a new version; older versions stay, so an accepted terms version can always be shown again. */
export async function saveText(db: DbOrTx, key: TextKey, body: string, by: string) {
  const { version } = await getText(db, key);
  await db.insert(texts).values({ key, version: version + 1, body, createdBy: by });
  return version + 1;
}
