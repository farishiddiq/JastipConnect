import { cn } from '@/lib/utils';

/**
 * Renders an editable text (src/lib/domain/texts.ts) as plain text: blank lines separate paragraphs, lines starting
 * with "- " become list items, other lines in a block are kept as line breaks. Never HTML: React escapes every string.
 */
export function TextBlock({ body, className }: { body: string; className?: string }) {
  const blocks = body.replace(/\r\n/g, '\n').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className={cn('space-y-3 text-[15px] leading-relaxed text-slate-700', className)}>
      {blocks.map((block, i) => {
        const lines = block.split('\n');
        const items = lines.filter((l) => l.startsWith('- '));
        const lead = lines.filter((l) => !l.startsWith('- '));
        if (!items.length)
          return (
            <p key={i} className="whitespace-pre-line">
              {block}
            </p>
          );
        return (
          <div key={i}>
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

type Section = { title: string; n?: string; blocks: string[] };

/** The pages /syarat, /privasi and /safety: the same text with every titled part ("1. Judul" or a line right before a list) as a numbered card. */
export function TextCards({ body, className }: { body: string; className?: string }) {
  const parts: (string | Section)[] = [];
  let numbered: Section | null = null;
  for (const block of body.replace(/\r\n/g, '\n').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)) {
    const heading = /^(\d+)[.)]\s+(.+)$/.exec(block);
    const lines = block.split('\n');
    const items = lines.filter((l) => l.startsWith('- '));
    const lead = lines.filter((l) => !l.startsWith('- '));
    if (heading && lines.length === 1) parts.push((numbered = { n: heading[1], title: heading[2]!, blocks: [] }));
    else if (numbered) numbered.blocks.push(block);
    else if (items.length && lead.length) parts.push({ title: lead.join('\n').replace(/:$/, ''), blocks: [items.join('\n')] });
    else parts.push(block);
  }
  let n = 0;
  return (
    <div className={cn('space-y-3 text-[15px] leading-relaxed text-slate-700', className)}>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          <TextPart key={i} text={p} className={p.startsWith('DRAFT') ? 'rounded-lg bg-[#FEF3E0] px-3 py-2.5' : undefined} />
        ) : (
          <section key={i} className="rounded-2xl border border-border bg-white p-4 md:p-5">
            <h2 className="flex items-center gap-3 font-bold text-navy">
              <span className="num flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-800">{p.n ?? ++n}</span>
              <span className="whitespace-pre-line">{p.title}</span>
            </h2>
            {p.blocks.map((b, j) => (
              <TextPart key={j} text={b} className="mt-3" />
            ))}
          </section>
        ),
      )}
    </div>
  );
}

function TextPart({ text, className }: { text: string; className?: string }) {
  const lines = text.split('\n');
  if (!lines.some((l) => l.startsWith('- '))) return <p className={cn('whitespace-pre-line', className)}>{text}</p>;
  return (
    <ul className={cn('space-y-2.5', className)}>
      {lines.map((l, i) =>
        l.startsWith('- ') ? (
          <li key={i} className="flex gap-3">
            <span className="ml-0.5 mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" aria-hidden />
            <span>{l.slice(2)}</span>
          </li>
        ) : (
          <li key={i} className="font-semibold text-navy">
            {l}
          </li>
        ),
      )}
    </ul>
  );
}
