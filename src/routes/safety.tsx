import { createFileRoute } from '@tanstack/react-router';
import { pageTextFn } from '@/backend/admin/functions';
import { TextPage } from '@/components/legal/TextPage';

/** The latest version of the editable text 'safety_guide', with its version and date (src/lib/domain/texts.ts). */
export const Route = createFileRoute('/safety')({
  loader: () => pageTextFn({ data: { key: 'safety_guide' } }),
  head: () => ({ meta: [{ title: 'Panduan aman · JastipConnect' }] }),
  component: () => <TextPage title="Panduan aman" text={Route.useLoaderData()} />,
});
