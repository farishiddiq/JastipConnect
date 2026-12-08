/**
 * The admin's category list editor (backlog 2.2: "the lists come from settings, not from fixed text in the
 * screens"). Keys are stable ids stored on items and orders, so the editor keeps existing keys and makes new ones
 * from labels; every category keeps its "Lainnya" subcategory, where unknown or old items go until edited.
 */
import { z } from 'zod';
import { SETTINGS } from '@/lib/domain/settings';
import type { Ctx } from '../action';
import { HttpError, UserError } from '../errors';
import { setSetting } from '../settings';

export const categoriesInput = SETTINGS.categories.schema;
export type CategoriesInput = z.input<typeof categoriesInput>;

const KEY = /^[a-z0-9_]+$/;

/** Checks what the setting's schema cannot: key shapes, duplicates, and the "Lainnya" option. */
export function categoryListProblem(list: z.output<typeof categoriesInput>): string | null {
  const keys = new Set<string>();
  for (const c of list) {
    if (!KEY.test(c.key)) return `Kunci kategori "${c.key}" hanya boleh huruf kecil, angka dan _.`;
    if (keys.has(c.key)) return `Kategori "${c.label}" ganda.`;
    keys.add(c.key);
    const subs = new Set<string>();
    for (const s of c.subcategories) {
      const [prefix, rest, extra] = s.key.split('.');
      if (prefix !== c.key || !rest || extra !== undefined || !KEY.test(rest)) return `Kunci subkategori "${s.key}" harus "${c.key}.<nama>".`;
      if (subs.has(s.key)) return `Subkategori "${s.label}" ganda di ${c.label}.`;
      subs.add(s.key);
    }
    if (!subs.has(`${c.key}.lainnya`)) return `Kategori "${c.label}" harus punya subkategori Lainnya.`;
  }
  return null;
}

export async function saveCategories(ctx: Ctx, list: z.output<typeof categoriesInput>) {
  // The server function gates on admin too (userAction); checked here as well so the rule lives with the write.
  if (ctx.user.role !== 'admin') throw new HttpError(403, 'Hanya admin.');
  const problem = categoryListProblem(list);
  if (problem) throw new UserError(problem);
  await setSetting(ctx.db, 'categories', list, ctx.user.id);
  await ctx.audit('settings.categories', { type: 'setting', id: 'categories' }, { count: list.length });
}
