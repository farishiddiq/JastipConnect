import { useQuery } from '@tanstack/react-query';
import { catalogFn } from '@/backend/trips/functions';

/** Categories and editable texts from settings (backlog 2.2, 2.4, 2.5, 4.1, 4.12): never fixed in screens. */
export function useCatalog() {
  return useQuery({ queryKey: ['catalog'], queryFn: () => catalogFn(), staleTime: 5 * 60_000 });
}
export type Catalog = NonNullable<ReturnType<typeof useCatalog>['data']>;
