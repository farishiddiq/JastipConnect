/**
 * Barang server functions beyond src/backend/trips/functions.ts (items there; the category list here).
 * Server modules are imported inside handlers.
 */
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { categoriesInput } from './categories';

/** Saves the category list (setting `categories`). Admin only; audited. */
export const saveCategoriesFn = createServerFn({ method: 'POST' })
  .validator(z.object({ categories: categoriesInput }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { saveCategories } = await import('./categories');
    return userAction({ admin: true }, (ctx) => saveCategories(ctx, data.categories));
  });
