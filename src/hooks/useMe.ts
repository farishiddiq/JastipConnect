import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getMeFn } from '@/backend/auth/functions';

export const ME_KEY = ['me'] as const;

/** The signed-in user (or null), what they still need before posting a trip, and whether this is the test site. */
export function useMe() {
  const q = useQuery({ queryKey: ME_KEY, queryFn: () => getMeFn() });
  return {
    user: q.data?.user ?? null,
    providerGaps: (q.data?.providerGaps ?? []) as ('phone' | 'terms' | 'payment')[],
    demoMode: q.data?.demoMode ?? false,
    loading: q.isLoading,
  };
}

/** Refreshes everything after sign-in, sign-out or an account switch. */
export function useRefreshAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}
