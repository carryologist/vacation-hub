import { Fragment, type ReactNode } from 'react';

// A deliberately small Markdown subset. React escapes all text; no HTML is rendered.
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^\s)]+\)|https?:\/\/[^\s<>]+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,})/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    const url = link?.[2] ?? (/^https?:\/\//.test(part) ? part : /^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(part) ? `mailto:${part}` : '');
    if (/^(https?:\/\/|mailto:)/i.test(url)) return <a key={index} href={url} target={url.startsWith('mailto:') ? undefined : '_blank'} rel="noopener noreferrer" className="underline break-words" style={{ color: 'var(--brand)' }}>{link?.[1] ?? part}</a>;
    return <Fragment key={index}>{part}</Fragment>;
  });
}

export default function FormattedText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const heading = line.match(/^#{1,3}\s+(.*)$/);
    if (heading) { blocks.push(<h4 key={i} className="font-semibold text-base">{inline(heading[1])}</h4>); i++; continue; }
    const list = line.match(/^\s*(?:[-*]\s+|\d+\.\s+)/);
    if (list) {
      const ordered = /^\s*\d+\./.test(line);
      const items: ReactNode[] = [];
      const key = i;
      const pattern = ordered ? /^\s*\d+\.\s+(.*)$/ : /^\s*[-*]\s+(.*)$/;
      while (i < lines.length) {
        const match = lines[i].match(pattern);
        if (!match) break;
        items.push(<li key={i}>{inline(match[1])}</li>); i++;
      }
      blocks.push(ordered ? <ol key={key} className="list-decimal pl-5 space-y-1">{items}</ol> : <ul key={key} className="list-disc pl-5 space-y-1">{items}</ul>);
      continue;
    }
    const paragraph: string[] = [];
    const key = i;
    while (i < lines.length && lines[i].trim() && !/^#{1,3}\s|^\s*(?:[-*]\s+|\d+\.\s+)/.test(lines[i])) paragraph.push(lines[i++]);
    blocks.push(<p key={key} className="whitespace-pre-wrap">{paragraph.map((value, j) => <Fragment key={j}>{j > 0 && <br />}{inline(value)}</Fragment>)}</p>);
  }
  return <div className="space-y-3 text-sm leading-relaxed break-words min-w-0" style={{ color: 'var(--text-secondary)' }}>{blocks}</div>;
}
