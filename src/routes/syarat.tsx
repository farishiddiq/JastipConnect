import { createFileRoute } from '@tanstack/react-router';
import { pageTextFn } from '@/backend/admin/functions';
import { TextPage } from '@/components/legal/TextPage';

/** The latest version of the editable text 'terms', with its version and date (src/lib/domain/texts.ts). */
export const Route = createFileRoute('/syarat')({
  loader: () => pageTextFn({ data: { key: 'terms' } }),
  head: () => ({ meta: [{ title: 'Syarat dan Ketentuan · JastipConnect' }] }),
  component: () => <TextPage title="Syarat dan Ketentuan" text={Route.useLoaderData()} />,
});
