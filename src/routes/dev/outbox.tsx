import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { devOutboxFn } from '@/backend/demo/functions';
import { Card } from '@/components/ui/misc';

/** Test site only: the emails and WhatsApp messages that would have been sent. Linkified for magic links. */
export const Route = createFileRoute('/dev/outbox')({
  head: () => ({ meta: [{ title: 'Kotak keluar · situs uji' }, { name: 'robots', content: 'noindex' }] }),
  component: Outbox,
});

function Outbox() {
  const q = useQuery({ queryKey: ['outbox'], queryFn: () => devOutboxFn(), refetchInterval: 3000 });
  return (
    <div className="container max-w-2xl space-y-3 py-8">
      <h1 className="text-2xl font-extrabold">Kotak keluar (situs uji)</h1>
      {q.error && <p>Tidak tersedia di situs ini.</p>}
      {q.data?.map((m) => (
        <Card key={m.id} className="p-4">
          <p className="text-xs text-slate-500">
            {m.channel === 'email' ? 'Email' : 'WhatsApp/SMS'} ke {m.to} · {new Date(m.createdAt).toLocaleString('id-ID')}
          </p>
          <p className="font-bold">{m.subject}</p>
          <p className="whitespace-pre-wrap break-words text-sm">
            {m.body.split(/(https?:\/\/\S+)/g).map((part, i) =>
              /^https?:\/\//.test(part) && typeof window !== 'undefined' && part.startsWith(window.location.origin) ? (
                <a key={i} href={part} className="font-semibold text-teal-700 underline">
                  {part}
                </a>
              ) : (
                part
              ),
            )}
          </p>
        </Card>
      ))}
    </div>
  );
}
