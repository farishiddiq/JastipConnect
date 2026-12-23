import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { ticketStatusFn, uploadTicketFn } from '@/backend/profile/functions';
import { Badge } from '@/components/ui/misc';
import { errorMessage, unwrap } from '@/lib/errors';
import { fileToWebpDataUrl } from '@/lib/image';

const STATUS: Record<string, { label: string; tone: 'muted' | 'amber' | 'teal' | 'red' }> = {
  none: { label: 'Belum ada bukti tiket', tone: 'muted' },
  pending: { label: 'Menunggu verifikasi admin', tone: 'amber' },
  approved: { label: 'Tiket terverifikasi', tone: 'teal' },
  rejected: { label: 'Bukti tiket ditolak', tone: 'red' },
};

/**
 * The provider uploads a ticket or boarding pass for one of their trips; the admin approves it for the
 * "Tiket terverifikasi" badge (kept feature). Only the provider and the admin can see the picture.
 */
export function TicketUpload({ tripId }: { tripId: string }) {
  const qc = useQueryClient();
  const key = ['ticket', tripId];
  const q = useQuery({ queryKey: key, queryFn: () => ticketStatusFn({ data: { tripId } }) });
  const input = React.useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: async (file: File) => unwrap(await uploadTicketFn({ data: { tripId, image: await fileToWebpDataUrl(file, 1600) } })),
    onSuccess: () => {
      toast.success('Bukti tiket terkirim untuk diverifikasi.');
      void qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const s = STATUS[q.data?.status ?? 'none'];
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Badge tone={s.tone}>
        <Ticket /> {s.label}
      </Badge>
      {q.data?.note && <span className="text-[13px] text-slate-500">{q.data.note}</span>}
      {q.data?.status !== 'approved' && (
        <>
          <button
            type="button"
            className="min-h-9 font-semibold text-teal-700 underline-offset-2 hover:underline disabled:opacity-60"
            onClick={() => input.current?.click()}
            disabled={upload.isPending}
          >
            {upload.isPending ? <Loader2 className="inline h-4 w-4 animate-spin" /> : q.data?.status === 'none' ? 'Unggah tiket' : 'Unggah ulang'}
          </button>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            aria-label="Pilih foto tiket"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload.mutate(f);
              e.target.value = '';
            }}
          />
        </>
      )}
    </div>
  );
}
