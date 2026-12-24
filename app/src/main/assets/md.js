'use strict';
/* Kleiner Markdown-Umsetzer, übernommen aus KI-Studio */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function codeBlock(lang, code) {
  return `<div class="code"><div class="code-h"><span>${esc(lang || 'text')}</span><span><button data-act="copycode">Kopieren</button></span></div><pre><code>${esc(code)}</code></pre></div>`;
}
function inline(s) {
  const codes = [];
  s = s.replace(/`([^`\n]+)`/g, (m, c) => { codes.push('<code>' + esc(c) + '</code>'); return '\u0001' + (codes.length - 1) + '\u0001'; });
  s = esc(s);
  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, (m, t, u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`);
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?])/g, (m, p, u) => `${p}<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  s = s.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>').replace(/__([^_\n]+?)__/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>').replace(/(^|[^_\w])_([^_\n]+?)_(?![_\w])/g, '$1<em>$2</em>');
  s = s.replace(/~~([^~\n]+?)~~/g, '<del>$1</del>');
  return s.replace(/\u0001(\d+)\u0001/g, (m, i) => codes[i]);
}
const isSep = l => l.includes('-') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(l);
const splitRow = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim());
function parseList(L, i) {
  const items = [];
  while (i < L.length) {
    const m = L[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (m) { items.push({ ind: m[1].replace(/\t/g, '    ').length, ord: /\d/.test(m[2]), text: m[3] }); i++; }
    else if (L[i].trim() && /^\s{2,}\S/.test(L[i]) && items.length && !/^\u0000/.test(L[i].trim())) { items[items.length - 1].text += ' ' + L[i].trim(); i++; }
    else if (!L[i].trim() && i + 1 < L.length && /^\s*([-*+]|\d+[.)])\s+/.test(L[i + 1])) { i++; }
    else break;
  }
  let pos = 0;
  const build = indent => {
    const ord = items[pos].ord; let out = ord ? '<ol>' : '<ul>';
    while (pos < items.length && items[pos].ind >= indent) {
      if (items[pos].ind > indent) { out = out.replace(/<\/li>$/, '') + build(items[pos].ind) + '</li>'; continue; }
      const it = items[pos++]; let li = '<li>' + inline(it.text);
      if (pos < items.length && items[pos].ind > indent) li += build(items[pos].ind);
      out += li + '</li>';
    }
    return out + (ord ? '</ol>' : '</ul>');
  };
  return [build(items[0].ind), i];
}
function mdBlocks(text, blocks) {
  const L = text.split('\n'); let i = 0, out = '';
  const ph = /^\u0000(\d+)\u0000$/;
  const listRe = /^\s*([-*+]|\d+[.)])\s+\S/;
  const hrRe = /^\s*([-*_])(\s*\1){2,}\s*$/;
  const tableAt = j => j + 1 < L.length && L[j].includes('|') && isSep(L[j + 1]);
  const blockStart = j => /^#{1,6}\s/.test(L[j]) || ph.test(L[j].trim()) || listRe.test(L[j]) || /^\s*>/.test(L[j]) || hrRe.test(L[j]) || tableAt(j);
  while (i < L.length) {
    const line = L[i], t = line.trim();
    if (!t) { i++; continue; }
    let m;
    if ((m = ph.exec(t))) { out += blocks[+m[1]]; i++; continue; }
    if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) { const n = m[1].length; out += `<h${n}>${inline(m[2])}</h${n}>`; i++; continue; }
    if (hrRe.test(line)) { out += '<hr>'; i++; continue; }
    if (tableAt(i)) {
      const head = splitRow(L[i]);
      const al = splitRow(L[i + 1]).map(c => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : ''));
      i += 2; let rows = '';
      while (i < L.length && L[i].trim() && L[i].includes('|')) {
        const cells = splitRow(L[i]);
        rows += '<tr>' + head.map((_, k) => `<td${al[k] ? ` style="text-align:${al[k]}"` : ''}>${inline(cells[k] || '')}</td>`).join('') + '</tr>'; i++;
      }
      out += '<div class="tbl"><table><thead><tr>' + head.map((c, k) => `<th${al[k] ? ` style="text-align:${al[k]}"` : ''}>${inline(c)}</th>`).join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
      continue;
    }
    if (/^\s*>/.test(line)) {
      const q = []; while (i < L.length && /^\s*>/.test(L[i])) { q.push(L[i].replace(/^\s*>\s?/, '')); i++; }
      out += '<blockquote>' + md(q.join('\n')) + '</blockquote>'; continue;
    }
    if (listRe.test(line)) { const r = parseList(L, i); out += r[0]; i = r[1]; continue; }
    const p = [line]; i++;
    while (i < L.length && L[i].trim() && !blockStart(i)) { p.push(L[i]); i++; }
    out += '<p>' + p.map(inline).join('<br>') + '</p>';
  }
  return out;
}
function md(src) {
  const blocks = [];
  let text = String(src || '').replace(/\r\n?/g, '\n');
  text = text.replace(/(^|\n)(```|~~~)[ \t]*([^\n]*)\n([\s\S]*?)(?:\n\2[ \t]*(?=\n|$)|$)/g, (m, pre, fence, lang, code) => {
    blocks.push(codeBlock(lang.trim().split(/\s/)[0], code)); return pre + '\u0000' + (blocks.length - 1) + '\u0000';
  });
  return mdBlocks(text, blocks);
}

