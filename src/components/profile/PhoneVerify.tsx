import * as React from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { requestPhoneCodeFn, verifyPhoneCodeFn } from '@/backend/auth/functions';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { errorMessage, unwrap } from '@/lib/errors';

/** Confirms a WhatsApp number with a 6-digit code (backlog 1.6). Code requests are rate limited on the server. */
export function PhoneVerify({ initialPhone, onVerified }: { initialPhone?: string | null; onVerified: () => void }) {
  const [phone, setPhone] = React.useState(initialPhone ?? '');
  const [code, setCode] = React.useState('');
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string>();
  const request = useMutation({
    mutationFn: async () => unwrap(await requestPhoneCodeFn({ data: { phone } })),
    onSuccess: () => {
      setSentTo(phone);
      setError(undefined);
      toast.success('Kode dikirim lewat WhatsApp/SMS.');
    },
    onError: (e) => setError(errorMessage(e)),
  });
  const verify = useMutation({
    mutationFn: async () => unwrap(await verifyPhoneCodeFn({ data: { code } })),
    onSuccess: () => {
      toast.success('Nomor terverifikasi.');
      onVerified();
    },
    onError: (e) => setError(errorMessage(e)),
  });
  return (
    <div className="grid gap-3">
      {!sentTo ? (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            request.mutate();
          }}
        >
          <Field id="pv-phone" label="Nomor WhatsApp" hint="Contoh: +62 812 3456 7890 atau +966 55 123 4567" error={error} required>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" maxLength={32} />
          </Field>
          <Button type="submit" disabled={request.isPending || !phone.trim()} className="sm:w-fit">
            Kirim kode
          </Button>
        </form>
      ) : (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            verify.mutate();
          }}
        >
          <Field id="pv-code" label={`Kode 6 angka yang dikirim ke ${sentTo}`} error={error} required>
            <Input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={verify.isPending || code.length !== 6}>
              Verifikasi
            </Button>
            <Button variant="ghost" onClick={() => setSentTo(null)}>
              Ganti nomor / kirim ulang
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
