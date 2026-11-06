/* A small, safe Markdown to HTML converter for content Plumb writes itself (sales/*.md copied into
   src/content). Handles headings, paragraphs, lists (incl. [ ] checkboxes), blockquotes, tables,
   rules, bold, italic, code and links. All text is escaped first; only http(s), mailto and
   site-relative links are kept. Deterministic, so prerendered and hydrated output match. */

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(raw: string): string {
  let s = esc(raw);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t: string, href: string) => {
    const ok = /^(https?:\/\/|mailto:|\/|#)/.test(href);
    if (!ok) return t;
    const ext = /^https?:\/\//.test(href) && !href.startsWith('https://plumbcompliance.com');
    return `<a href="${href}"${ext ? ' rel="noopener"' : ''}>${t}</a>`;
  });
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<]+?)([.,;)]?)(?=\s|$)/g, (_, pre: string, url: string, tail: string) => {
    const ext = !url.startsWith('https://plumbcompliance.com');
    return `${pre}<a href="${url}"${ext ? ' rel="noopener"' : ''}>${url.replace(/^https?:\/\//, '')}</a>${tail}`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  s = s.replace(/(^|[\s(])_([^_\s][^_]*)_/g, '$1<em>$2</em>');
  return s;
}

const slug = (t: string) =>
  t
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

export interface MdDoc {
  title: string | null;
  html: string;
}

export function markdown(src: string): MdDoc {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let title: string | null = null;
  let para: string[] = [];
  let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
  let quote: string[] = [];
  let table: string[][] = [];

  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`<${list.tag}${list.items.some((i) => i.startsWith('<span class="box"')) ? ' class="checklist"' : ''}>${list.items.map((i) => `<li>${i}</li>`).join('')}</${list.tag}>`);
    list = null;
  };
  const flushQuote = () => {
    if (quote.length) out.push(`<blockquote><p>${inline(quote.join(' '))}</p></blockquote>`);
    quote = [];
  };
  const flushTable = () => {
    if (table.length) {
      const [head, ...body] = table;
      out.push(
        `<div class="table-scroll"><table class="compare legal-table"><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
    }
    table = [];
  };
  const flushAll = () => {
    flushPara();
    flushList();
    flushQuote();
    flushTable();
  };

  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      flushAll();
      continue;
    }
    if (/^<!--.*-->$/.test(t)) continue;
    let m: RegExpExecArray | null;
    if ((m = /^(#{1,4})\s+(.*)$/.exec(t))) {
      flushAll();
      const level = m[1].length;
      if (level === 1 && title === null) {
        title = m[2].trim();
        continue;
      }
      const h = Math.max(2, Math.min(level, 4));
      const text = inline(m[2].trim());
      out.push(`<h${h} id="${slug(text)}">${text}</h${h}>`);
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) {
      flushAll();
      out.push('<hr>');
      continue;
    }
    if (t.startsWith('|')) {
      flushPara();
      flushList();
      flushQuote();
      const cells = t.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
      table.push(cells);
      continue;
    }
    if (t.startsWith('>')) {
      flushPara();
      flushList();
      flushTable();
      quote.push(t.replace(/^>\s?/, ''));
      continue;
    }
    if ((m = /^([-*+]|\d+[.)])\s+(.*)$/.exec(t))) {
      flushPara();
      flushQuote();
      flushTable();
      const tag = /\d/.test(m[1]) ? 'ol' : 'ul';
      if (!list || list.tag !== tag) {
        flushList();
        list = { tag, items: [] };
      }
      let body = m[2];
      const box = /^\[( |x|X)\]\s+(.*)$/.exec(body);
      if (box) body = `<span class="box" aria-hidden="true">${box[1].trim() ? '&#10003;' : ''}</span>${inline(box[2])}`;
      else body = inline(body);
      list.items.push(body);
      continue;
    }
    if (list && /^\s{2,}\S/.test(line)) {
      // continuation of the last list item
      const l = list as { tag: 'ul' | 'ol'; items: string[] };
      l.items[l.items.length - 1] += ' ' + inline(t);
      continue;
    }
    flushList();
    flushQuote();
    flushTable();
    para.push(t);
  }
  flushAll();
  return { title, html: out.join('\n') };
}
