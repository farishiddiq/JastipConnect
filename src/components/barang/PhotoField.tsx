import * as React from 'react';
import { Camera, ImagePlus, Video, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { fileToVideoDataUrl, fileToWebpDataUrl } from '@/lib/image';
import { cn } from '@/lib/utils';

/**
 * A photo input for items and proofs. "Kamera" opens the phone camera directly (capture="environment", backlog
 * 4.4); "Galeri" picks an existing picture. Every picture is shrunk to WebP by src/lib/image.ts before it is kept.
 * `value` is a data URL just taken, or the URL of the saved picture (/media/<id>); `onChange(null)` removes it.
 * With `video`, an optional MP4/WebM clip can be added (kept feature: item videos).
 */
export function PhotoField({
  value,
  onChange,
  label,
  hint,
  error,
  removable = true,
  size = 'md',
  video,
  className,
}: {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  label: string;
  hint?: string;
  error?: string;
  removable?: boolean;
  size?: 'md' | 'lg';
  video?: { value: string | null; onChange: (dataUrl: string | null) => void };
  className?: string;
}) {
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const id = React.useId();

  async function take(file: File | undefined, kind: 'photo' | 'video') {
    if (!file) return;
    setBusy(true);
    setProblem(null);
    try {
      if (kind === 'photo') onChange(await fileToWebpDataUrl(file));
      else video?.onChange(await fileToVideoDataUrl(file));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'File tidak bisa dibaca.');
    } finally {
      setBusy(false);
    }
  }

  const picker = (opts: { camera: boolean; kind: 'photo' | 'video'; children: React.ReactNode; variant?: 'outline' | 'accent'; big?: boolean }) => (
    <Button asChild variant={opts.variant ?? 'outline'} size={opts.big ? 'lg' : 'sm'} className={cn(busy && 'pointer-events-none opacity-60', opts.big ? 'h-14 flex-1 text-base' : 'max-md:flex-1')}>
      <label className="cursor-pointer">
        {opts.children}
        <input
          type="file"
          className="sr-only"
          accept={opts.kind === 'photo' ? 'image/*' : 'video/mp4,video/webm'}
          {...(opts.camera ? { capture: 'environment' as const } : {})}
          aria-label={`${label}: ${opts.kind === 'video' ? 'pilih video' : opts.camera ? 'ambil dengan kamera' : 'pilih dari galeri'}`}
          disabled={busy}
          onChange={(e) => {
            void take(e.target.files?.[0], opts.kind);
            e.target.value = '';
          }}
        />
      </label>
    </Button>
  );

  const shown = error ?? problem;
  const big = size === 'lg';
  return (
    <div className={className}>
      <p id={`${id}-label`} className="mb-1.5 text-sm font-semibold text-navy">
        {label}
      </p>
      <div className={cn('flex flex-wrap items-center gap-3', big && 'flex-col items-stretch')}>
        {value && (
          <span className={cn('relative self-start', big && 'self-center')}>
            <img src={value} alt={label} className={cn('rounded-xl object-cover ring-1 ring-border', big ? 'h-56 w-56' : 'h-20 w-20')} />
            {removable && (
              <button
                type="button"
                onClick={() => onChange(null)}
                aria-label="Hapus foto"
                className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-navy text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </span>
        )}
        {video?.value && (
          <span className="relative">
            <video src={video.value} muted playsInline controls className="h-20 w-28 rounded-xl bg-slate-100 object-cover" />
            <button
              type="button"
              onClick={() => video.onChange(null)}
              aria-label="Hapus video"
              className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-navy text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </span>
        )}
        <div className={cn('flex flex-wrap gap-2 max-md:w-full', big && 'w-full')}>
          {picker({
            camera: true,
            kind: 'photo',
            variant: big && !value ? 'accent' : 'outline',
            big: big && !value,
            children: (
              <>
                <Camera className={cn(big && !value && '!size-6')} />
                {busy ? 'Memproses…' : value ? 'Foto ulang' : big ? 'Ambil foto' : 'Kamera'}
              </>
            ),
          })}
          {picker({
            camera: false,
            kind: 'photo',
            children: (
              <>
                <ImagePlus /> Galeri
              </>
            ),
          })}
          {video &&
            !video.value &&
            picker({
              camera: false,
              kind: 'video',
              children: (
                <>
                  <Video /> Video
                </>
              ),
            })}
        </div>
      </div>
      {hint && !shown && <p className="mt-1.5 text-[13px] text-slate-500">{hint}</p>}
      {shown && (
        <p role="alert" className="mt-1.5 text-[13px] font-medium text-red-600">
          {shown}
        </p>
      )}
    </div>
  );
}
