import { createFileRoute } from '@tanstack/react-router';
import { pageTextFn } from '@/backend/admin/functions';
import { TextPage } from '@/components/legal/TextPage';

/** The latest version of the editable text 'privacy', with its version and date (src/lib/domain/texts.ts). */
export const Route = createFileRoute('/privasi')({
  loader: () => pageTextFn({ data: { key: 'privacy' } }),
  head: () => ({ meta: [{ title: 'Kebijakan Privasi · JastipConnect' }] }),
  component: () => <TextPage title="Kebijakan Privasi" text={Route.useLoaderData()} />,
});
