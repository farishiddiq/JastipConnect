import * as React from 'react';
import { Send } from 'lucide-react';
import { sendMessageFn } from '@/backend/orders/functions';
import type { OrderView } from '@/backend/views';
import { formatDateTime } from '@/components/listing/format';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/misc';
import { errorMessage, unwrap } from '@/lib/errors';
import { cn } from '@/lib/utils';

/** The request chat between buyer and provider (backlog 1.1). Messages are text, never HTML. */
export function ChatThread({ view, onChange }: { view: OrderView; onChange: () => void }) {
  const [body, setBody] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const other = view.party === 'buyer' ? (view.provider?.name ?? 'Penyedia') : view.buyer.name;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      unwrap(await sendMessageFn({ data: { orderId: view.order.id, body } }));
      setBody('');
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-lg font-bold text-navy">Pesan dengan {other}</h2>
      <ol className="mt-3 max-h-80 space-y-2 overflow-y-auto" aria-live="polite">
        {view.messages.length === 0 && <li className="text-sm text-slate-500">Belum ada pesan.</li>}
        {view.messages.map((m) => (
          <li key={m.id} className={cn('flex', m.mine ? 'justify-end' : 'justify-start')}>
            <div className={cn('max-w-[85%] rounded-2xl px-3 py-2 text-sm', m.mine ? 'bg-navy text-white' : 'bg-slate-100 text-navy')}>
              <p className="whitespace-pre-line break-words">{m.body}</p>
              <p className={cn('mt-0.5 text-[11px]', m.mine ? 'text-white/70' : 'text-slate-500')}>{formatDateTime(m.createdAt)}</p>
            </div>
          </li>
        ))}
      </ol>
      <form onSubmit={send} className="mt-3 flex items-end gap-2">
        <label htmlFor="chat-body" className="sr-only">
          Tulis pesan
        </label>
        <Textarea id="chat-body" className="min-h-[44px] flex-1" rows={1} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Tulis pesan" />
        <Button type="submit" size="icon" aria-label="Kirim pesan" disabled={busy || !body.trim()}>
          <Send />
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-red-600">
          {error}
        </p>
      )}
    </Card>
  );
}
