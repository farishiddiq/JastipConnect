import * as React from 'react';
import { Copy, Download, Image as ImageIcon, MessageCircle, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { shareClickedFn } from '@/backend/trips/functions';
import type { PublicTrip } from '@/backend/views';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/form';
import { cityCode, formatDate, formatKg, formatMoney, KIND_LABEL } from '@/components/listing/format';

/** Text for WhatsApp groups: short, scannable, the link last so WhatsApp previews it (backlog 4.3). */
export function shareText(trip: PublicTrip, url: string): string {
  const lines = [
    `*${KIND_LABEL[trip.kind]} ${trip.origin.city} → ${trip.destination.city}*`,
    `Berangkat ${formatDate(trip.departureDate)}`,
    `${trip.kind === 'bagasi' ? 'Drop-off' : 'Order'} paling lambat ${formatDate(trip.deadline)}`,
    trip.kg ? `Sisa ${formatKg(trip.kg.left)} dari ${formatKg(trip.totalKg)}` : `${trip.items.length} barang`,
    trip.kind === 'bagasi' ? `Tarif ${formatMoney(trip.pricePerKg, trip.currency)}/kg` : '',
    '',
    `Request lewat JastipConnect: ${url}`,
  ];
  return lines.filter((x, i) => x || i === lines.length - 2).join('\n');
}

const tripUrl = (code: string) => `${window.location.origin}/t/${code}`;
const record = (tripId: string) => void shareClickedFn({ data: { tripId } }).catch(() => {});

/** Share: copy the clean link, open the WhatsApp share sheet, or make a PNG trip card (secondary). */
export function ShareTripButton({ trip, label = 'Bagikan', ...props }: ButtonProps & { trip: PublicTrip; label?: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} {...props}>
        <Share2 /> {label}
      </Button>
      {open && <ShareDialog trip={trip} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareDialog({ trip, onClose }: { trip: PublicTrip; onClose: () => void }) {
  const url = tripUrl(trip.code);
  const text = shareText(trip, url);
  const [card, setCard] = React.useState(false);

  async function copy() {
    record(trip.id);
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link disalin', { description: url });
    } catch {
      toast.error('Tidak bisa menyalin. Salin manual dari kotak di bawah.');
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Bagikan trip</DialogTitle>
          <DialogDescription>Kirim ke grup WhatsApp. Siapa pun bisa membuka link tanpa daftar.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3 pb-6">
          <Input readOnly value={url} aria-label="Link trip" onFocus={(e) => e.currentTarget.select()} />
          <Button asChild variant="accent" className="w-full">
            <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer noopener" onClick={() => record(trip.id)}>
              <MessageCircle /> Kirim ke WhatsApp
            </a>
          </Button>
          <Button variant="outline" className="w-full" onClick={copy}>
            <Copy /> Salin link
          </Button>
          {card ? (
            <TripCardImage trip={trip} text={text} />
          ) : (
            <Button variant="ghost" className="w-full" onClick={() => setCard(true)}>
              <ImageIcon /> Buat kartu gambar (PNG)
            </Button>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

const SIZE = 1080;

/** The PNG trip card, drawn on a canvas (kept from the demo). */
async function drawCard(trip: PublicTrip): Promise<HTMLCanvasElement> {
  await document.fonts?.ready;
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const g = c.getContext('2d')!;
  const font = (w: number, px: number) => `${w} ${px}px "Manrope Variable", Manrope, system-ui, sans-serif`;
  const bg = g.createLinearGradient(0, 0, SIZE, SIZE);
  bg.addColorStop(0, '#0f2742');
  bg.addColorStop(1, '#0b5d57');
  g.fillStyle = bg;
  g.fillRect(0, 0, SIZE, SIZE);

  const x = 72;
  const y = 200;
  const w = SIZE - 144;
  const h = 700;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(x, y, w, h, 48);
  g.fill();
  const stubY = y + 470;
  g.fillStyle = '#0d3f4f';
  for (const nx of [x, x + w]) {
    g.beginPath();
    g.arc(nx, stubY, 28, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#cbd5e1';
  g.setLineDash([14, 12]);
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(x + 48, stubY);
  g.lineTo(x + w - 48, stubY);
  g.stroke();
  g.setLineDash([]);

  g.fillStyle = '#ffffff';
  g.font = font(800, 44);
  g.fillText('JastipConnect', 72, 120);
  g.font = font(600, 28);
  g.fillStyle = '#7ee8dc';
  g.fillText(KIND_LABEL[trip.kind].toUpperCase(), 72, 160);

  g.fillStyle = '#0f2742';
  g.font = font(800, 150);
  g.fillText(cityCode(trip.origin.city), x + 56, y + 190);
  const toCode = cityCode(trip.destination.city);
  g.fillText(toCode, x + w - 56 - g.measureText(toCode).width, y + 190);
  g.strokeStyle = '#16b8a6';
  g.lineWidth = 6;
  g.setLineDash([18, 14]);
  g.beginPath();
  g.moveTo(x + 330, y + 140);
  g.lineTo(x + w - 330, y + 140);
  g.stroke();
  g.setLineDash([]);

  g.font = font(600, 32);
  g.fillStyle = '#64748b';
  g.fillText(trip.origin.city, x + 60, y + 245);
  g.fillText(trip.destination.city, x + w - 60 - g.measureText(trip.destination.city).width, y + 245);

  const facts: [string, string][] = [
    ['Berangkat', formatDate(trip.departureDate)],
    [trip.kind === 'bagasi' ? 'Drop-off s/d' : 'Order s/d', formatDate(trip.deadline)],
  ];
  facts.forEach(([k, v], i) => {
    const fx = x + 60 + i * ((w - 120) / 2);
    g.font = font(600, 26);
    g.fillStyle = '#94a3b8';
    g.fillText(k.toUpperCase(), fx, y + 330);
    g.font = font(700, 38);
    g.fillStyle = '#0f2742';
    g.fillText(v, fx, y + 380);
  });

  const cheapest = trip.items.length ? Math.min(...trip.items.map((i) => i.price)) : null;
  const price = trip.kind === 'bagasi' ? `${formatMoney(trip.pricePerKg, trip.currency)}/kg` : cheapest != null ? `mulai ${formatMoney(cheapest, trip.currency)}` : '';
  g.font = font(600, 26);
  g.fillStyle = '#94a3b8';
  g.fillText(trip.kg ? 'SISA BAGASI' : 'BARANG', x + 60, stubY + 70);
  g.font = font(800, 64);
  g.fillStyle = '#0f2742';
  g.fillText(trip.kg ? formatKg(trip.kg.left) : `${trip.items.length}`, x + 60, stubY + 140);
  if (trip.kg && trip.totalKg) {
    g.fillStyle = '#e2e8f0';
    g.beginPath();
    g.roundRect(x + 60, stubY + 168, 380, 14, 7);
    g.fill();
    g.fillStyle = '#16b8a6';
    g.beginPath();
    g.roundRect(x + 60, stubY + 168, Math.max(14, 380 * (trip.kg.left / trip.totalKg)), 14, 7);
    g.fill();
  }
  if (price) {
    g.font = font(600, 26);
    g.fillStyle = '#94a3b8';
    g.fillText('TARIF', x + w - 60 - g.measureText('TARIF').width, stubY + 70);
    g.font = font(800, 52);
    g.fillStyle = '#0b5d57';
    g.fillText(price, x + w - 60 - g.measureText(price).width, stubY + 136);
  }
  g.font = font(700, 30);
  g.fillStyle = '#ffffff';
  const title = trip.title.length > 48 ? `${trip.title.slice(0, 46)}…` : trip.title;
  g.fillText(title, 72, y + h + 80);
  g.font = font(600, 26);
  g.fillStyle = '#7ee8dc';
  g.fillText(`Request lewat JastipConnect · /t/${trip.code}`, 72, y + h + 124);
  return c;
}

function TripCardImage({ trip, text }: { trip: PublicTrip; text: string }) {
  const [preview, setPreview] = React.useState<string>();
  const canvas = React.useRef<HTMLCanvasElement | null>(null);
  const fileName = `jastip-${trip.code.toLowerCase()}.png`;
  React.useEffect(() => {
    let alive = true;
    void drawCard(trip).then((c) => {
      if (!alive) return;
      canvas.current = c;
      setPreview(c.toDataURL('image/png'));
    });
    return () => {
      alive = false;
    };
  }, [trip]);

  const download = () => {
    if (!preview) return;
    const a = document.createElement('a');
    a.href = preview;
    a.download = fileName;
    a.click();
  };
  const shareImage = async () => {
    const blob = canvas.current ? await new Promise<Blob | null>((r) => canvas.current!.toBlob(r, 'image/png')) : null;
    if (!blob) return;
    record(trip.id);
    const file = new File([blob], fileName, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
      }
    }
    download();
    toast.info('Kartu diunduh', { description: 'Lampirkan gambar ini di WhatsApp.' });
  };

  return (
    <div className="space-y-2">
      <div className="mx-auto aspect-square w-full max-w-[280px] overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-border">
        {preview && <img src={preview} alt="Pratinjau kartu trip" className="h-full w-full object-cover" />}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={shareImage} disabled={!preview}>
          <Share2 /> Bagikan kartu
        </Button>
        <Button variant="outline" onClick={download} disabled={!preview}>
          <Download /> Unduh PNG
        </Button>
      </div>
    </div>
  );
}
