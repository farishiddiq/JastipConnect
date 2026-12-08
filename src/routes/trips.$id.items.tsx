import { createFileRoute } from '@tanstack/react-router';
import { ItemsPage } from '@/components/barang/ItemsPage';

/** Barang item posting for one trip (backlog 2.2, 4.4): Way A bulk, Way B quick camera post, edit and remove. */
export const Route = createFileRoute('/trips/$id/items')({
  head: () => ({ meta: [{ title: 'Barang trip · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => <ItemsPage tripId={Route.useParams().id} />,
});
