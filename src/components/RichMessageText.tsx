import { Fragment, ReactNode } from 'react';

interface RichMessageTextProps {
  text: string;
}

/**
 * Safe React JSX formatter for Vira AI responses (no innerHTML / dangerouslySetInnerHTML).
 * Highlights headings in golden-yellow (#FFD600), key bold phrases in turquoise (#25F4EE),
 * and hook quotes in coral (#FF5E7E) with generous readable typography.
 */
function renderInline(line: string, keyPrefix: string): ReactNode[] {
  // Split on **bold**, *italic*, or «quoted hooks» / `code`
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  const parts = line.split(tokenRegex);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-[#25F4EE]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="px-1.5 py-0.5 rounded-md bg-white/[0.08] text-[#FFD600] font-mono text-[13px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={key} className="italic text-slate-200">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <Fragment key={key}>{part}</Fragment>;
  });
}

export function RichMessageText({ text }: RichMessageTextProps) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <h3
          key={`h-${i}`}
          className="font-display font-bold text-[16px] sm:text-[17px] text-[#FFD600] pt-2 first:pt-0 leading-snug"
        >
          {renderInline(headingMatch[1], `hi-${i}`)}
        </h3>
      );
      i++;
      continue;
    }

    // Blockquote / Hook highlight (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <div
          key={`q-${i}`}
          className="my-1 px-4 py-3 rounded-2xl bg-[#FF5E7E]/[0.1] border border-[#FF5E7E]/30 text-[15px] font-medium text-[#FFD9E1] leading-relaxed"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi} className={qi > 0 ? 'mt-1.5' : ''}>
              {renderInline(ql, `qi-${i}-${qi}`)}
            </p>
          ))}
        </div>
      );
      continue;
    }

    // Numbered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: Array<{ num: string; content: string }> = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        const m = lines[i].trim().match(/^(\d+)[.)]\s+(.+)$/);
        if (m) items.push({ num: m[1], content: m[2] });
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="space-y-2.5 pl-0.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-[15px] leading-[1.65] text-slate-100">
              <span className="min-w-[24px] h-[24px] rounded-full bg-[#FFD600]/15 text-[#FFD600] font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                {item.num}
              </span>
              <span className="flex-1 min-w-0">{renderInline(item.content, `oli-${i}-${idx}`)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Bullet list (- or * or •)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="space-y-2 pl-1">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-[15px] leading-[1.65] text-slate-100">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#FF5E7E] shrink-0 mt-2.5"
              />
              <span className="flex-1 min-w-0">{renderInline(item, `uli-${i}-${idx}`)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="border-white/[0.08] my-2" />);
      i++;
      continue;
    }

    // Paragraph
    blocks.push(
      <p key={`p-${i}`} className="text-[15px] sm:text-[15.5px] leading-[1.68] text-slate-100">
        {renderInline(trimmed, `pi-${i}`)}
      </p>
    );
    i++;
  }

  return <div className="space-y-3 break-words">{blocks}</div>;
}
