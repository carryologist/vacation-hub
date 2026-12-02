'use client';

export default function NotesFormattingToolbar({ target }: { target: string }) {
  function insert(before: string, after = '') {
    const field = document.getElementById(target) as HTMLTextAreaElement | null;
    if (!field) return;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const selection = field.value.slice(start, end) || 'text';
    const prefix = before.startsWith('\n') && (start === 0 || field.value[start - 1] === '\n') ? before.slice(1) : before;
    field.setRangeText(prefix + selection + after, start, end, 'select');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.focus();
  }
  return <>
    <div className="flex flex-wrap gap-2 mb-2" role="group" aria-label="Notes formatting">
      <button type="button" className="btn btn-secondary text-sm" onClick={() => insert('**', '**')}>Bold</button>
      <button type="button" className="btn btn-secondary text-sm" onClick={() => insert('\n## ')}>Heading</button>
      <button type="button" className="btn btn-secondary text-sm" onClick={() => insert('\n- ')}>Bullet</button>
      <button type="button" className="btn btn-secondary text-sm" onClick={() => insert('[', '](https://example.com)')}>Link</button>
    </div>
    <p id={`${target}-help`} className="text-xs mb-2" style={{ color: 'var(--text-muted)' }}>Use **bold**, ## headings, - bullet lists, or [label](https://…). Line breaks are preserved.</p>
  </>;
}
