import * as React from 'react';
import { LogIn } from 'lucide-react';
import { useSignIn } from '@/components/auth/SignIn';
import { EmptyState } from '@/components/listing/display';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { useMe } from '@/hooks/useMe';

/** Renders its children for a signed-in user; otherwise asks to sign in. The server checks again on every call. */
export function SignedIn({ children, reason }: { children: React.ReactNode; reason: string }) {
  const { user, loading } = useMe();
  const signIn = useSignIn();
  if (loading)
    return (
      <div className="container max-w-3xl py-8">
        <Skeleton className="h-40" />
      </div>
    );
  if (!user)
    return (
      <div className="container max-w-lg py-16">
        <EmptyState
          icon={<LogIn />}
          page
          title="Masuk dulu"
          description={reason}
          action={<Button onClick={() => signIn({ reason })}>Masuk atau daftar</Button>}
        />
      </div>
    );
  return <>{children}</>;
}
