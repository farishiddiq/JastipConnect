import { cn } from '@/lib/utils';

/**
 * Renders an editable text (src/lib/domain/texts.ts) as plain text: blank lines separate paragraphs, lines starting
 * with "- " become list items, other lines in a block are kept as line breaks. Never HTML: React escapes every string.
 */
export function TextBlock({ body, className, cards }: { body: string; className?: string; cards?: boolean }) {
  const blocks = body.replace(/\r\n/g, '\n').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className={cn('space-y-3 text-[15px] leading-relaxed text-slate-700', className)}>
      {blocks.map((block, i) => {
        const lines = block.split('\n');
        const items = lines.filter((l) => l.startsWith('- '));
        const lead = lines.filter((l) => !l.startsWith('- '));
        if (!items.length)
          return (
            <p key={i} className={cn('whitespace-pre-line', cn(cards && 'max-md:rounded-3xl max-md:bg-white max-md:p-4 max-md:shadow-card'))}>
              {block}
            </p>
          );
        return (
          <div key={i} className={cn(cards && 'max-md:rounded-3xl max-md:bg-white max-md:p-4 max-md:shadow-card')}>
            {lead.length > 0 && <p className="whitespace-pre-line font-semibold text-navy">{lead.join('\n')}</p>}
            <ul className="mt-1.5 list-disc space-y-1.5 pl-5">
              {items.map((l, j) => (
                <li key={j}>{l.slice(2)}</li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
