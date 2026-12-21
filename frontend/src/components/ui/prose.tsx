import { cn } from '@/lib/utils';

const BULLET = /^\s*[-*•]\s+/;

/**
 * Plain text typed into a form, laid out for reading. Blank lines separate blocks; lines that
 * start with a dash or bullet become a list; a short line directly above a list, or standing
 * alone without a full stop, is treated as a heading. Nothing is interpreted as HTML.
 */
export function Prose({ text, className }: { text: string; className?: string }) {
  const blocks = text.replace(/\r\n/g, '\n').split(/\n\s*\n/).map((block) => block.split('\n').filter((line) => line.trim())).filter((lines) => lines.length > 0);

  return (
    <div className={cn('max-w-prose space-y-4 leading-7', className)}>
      {blocks.map((lines, index) => {
        const firstBullet = lines.findIndex((line) => BULLET.test(line));
        const isHeading = (line: string) => line.trim().length <= 48 && !/[.!?,;]$/.test(line.trim());

        // A lone short line is a heading for whatever follows.
        if (lines.length === 1 && firstBullet === -1 && isHeading(lines[0]) && blocks.length > 1) {
          return <h4 key={index} className="pt-1 text-sm font-semibold">{lines[0].trim()}</h4>;
        }
        if (firstBullet === -1) return <p key={index} className="whitespace-pre-line">{lines.join('\n')}</p>;

        const lead = lines.slice(0, firstBullet);
        const items = lines.slice(firstBullet);
        return (
          <div key={index} className="space-y-2">
            {lead.map((line, leadIndex) =>
              leadIndex === lead.length - 1 && isHeading(line) ? (
                <h4 key={leadIndex} className="text-sm font-semibold">{line.trim()}</h4>
              ) : (
                <p key={leadIndex}>{line}</p>
              ),
            )}
            <ul className="space-y-1.5">
              {items.map((line, itemIndex) => (
                <li key={itemIndex} className="flex gap-3">
                  <span className="mt-[0.7em] size-1 shrink-0 rounded-full bg-muted-foreground/70" aria-hidden />
                  <span>{line.replace(BULLET, '')}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
