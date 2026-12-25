'use strict';
/* Setzt die Antworten der Modelle: Markdown, Tabellen, Listen und Formeln (KaTeX, liegt in der App).
   Reihenfolge: Programmcode, Formeln, Links und \-Zeichen werden zuerst herausgenommen, damit sie danach niemand mehr verändert. */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function codeBlock(lang, code) {
  return `<div class="code"><div class="code-h"><span>${esc(lang || 'text')}</span><span><button data-act="copycode">Kopieren</button></span></div><pre><code>${esc(code)}</code></pre></div>`;
}

/* ===== Formeln ===== */
const ZEICHEN = { Omega: 'Ω', omega: 'ω', Delta: 'Δ', delta: 'δ', alpha: 'α', beta: 'β', gamma: 'γ', lambda: 'λ', mu: 'µ', eta: 'η', rho: 'ρ', pi: 'π', phi: 'φ', varphi: 'φ', theta: 'θ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', epsilon: 'ε', varepsilon: 'ε', cdot: '·', times: '×', div: '÷', pm: '±', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', sim: '~', equiv: '≡', infty: '∞', to: '→', rightarrow: '→', Rightarrow: '⇒', leftarrow: '←', Leftarrow: '⇐', leftrightarrow: '↔', Leftrightarrow: '⇔', implies: '⇒', uparrow: '↑', downarrow: '↓', circ: '°', degree: '°', sum: '∑', int: '∫', partial: '∂', nabla: '∇', in: '∈', forall: '∀', exists: '∃', checkmark: '✓', bullet: '•', dots: '…', ldots: '…', cdots: '⋯', quad: ' ', qquad: ' ', euro: '€' };
const BEFEHL = new RegExp('\\\\(' + Object.keys(ZEICHEN).sort((a, b) => b.length - a.length).join('|') + ')(?![A-Za-z])', 'g');
const MAKROS = { '\\SI': '{#1}\\,\\mathrm{#2}', '\\si': '\\mathrm{#1}', '\\qty': '{#1}\\,\\mathrm{#2}', '\\unit': '\\mathrm{#1}', '\\num': '{#1}', '\\ohm': '\\Omega', '\\volt': 'V', '\\ampere': 'A', '\\watt': 'W', '\\hertz': 'Hz', '\\second': 's', '\\metre': 'm', '\\meter': 'm', '\\milli': 'm', '\\micro': '\\mu ', '\\kilo': 'k', '\\mega': 'M', '\\per': '/', '\\celsius': '{}^{\\circ}C', '\\degreeCelsius': '{}^{\\circ}C', '\\degree': '^{\\circ}', '\\euro': '\\text{€}' };
const FORMELN = new Map();
/** Deutsche Schreibweise: Ohne die Klammern setzt KaTeX hinter jedes Komma eine Lücke („0, 18“) */
const texZahl = t => t.replace(/(?<![\d,])(\d+),(\d+)(?![\d,])/g, '$1{,}$2').replace(/(?:°|\^\{?\\circ\}?)\s*(?:\\text\{C\}|\\mathrm\{C\}|C(?![A-Za-z]))/g, '\\,^{\\circ}\\mathrm{C}').replace(/°/g, '^{\\circ}').replace(/[µμ]/g, '\\mu ').replace(/(?<!\\)€/g, '\\text{€}').replace(/(?<!\\)%/g, '\\%');
function formel(tex, gross) {
  tex = tex.trim(); const k = (gross ? 'D' : 'I') + tex; let r = FORMELN.get(k); if (r) return r;
  try { r = katex.renderToString(texZahl(tex), { displayMode: gross, output: 'html', throwOnError: true, strict: 'ignore', trust: false, maxExpand: 300, macros: { ...MAKROS } }); const l = texText(tex), an = `role="img" aria-label="${esc(l)}"`; r = gross ? `<div class="formel" ${an}>${r}</div>` : `<span${l.length < 26 ? ' class="fest"' : ''} ${an}>${r}</span>`; }
  catch { const t = texText(tex); r = `<code class="tex">${esc(t.includes('\\') ? tex : t)}</code>`; }
  if (FORMELN.size > 400) FORMELN.clear(); FORMELN.set(k, r); return r;
}
/** Modelle packen Formeln gern in einen Block „latex“. Ganze LaTeX-Dokumente bleiben Programmcode. */
function formelBlock(sprache, code) {
  if (!/^(math|katex|latex|tex)$/i.test(sprache) && (sprache || !code.trim() || !code.trim().split('\n').every(l => !l.trim() || nackt(l)))) return null;
  if (/\\(documentclass|usepackage|section|item|begin\{(document|itemize|enumerate|table|tabular|figure))/.test(code)) return null;
  const rein = code.replace(/^\s*%.*$/gm, '').replace(/\$\$?|\\[[\]()]/g, '\n').trim(), l = rein.split(/\n+/).map(x => x.trim()).filter(Boolean); if (!l.length) return null;
  const teile = /\\begin\{|\\\\/.test(rein) ? [rein.replace(/\n+/g, '\n')] : l, h = teile.map(x => formel(x, true)); return h.some(x => x.includes('class="tex"')) ? null : h.join('');
}
/** Formel als lesbarer Text, zum Beispiel R = U/I. Für Vorlesen und als Ersatz, wenn die Formel fehlerhaft ist. */
function texText(t) {
  t = t.replace(/\\(?:left|right|big|Big|bigg|Bigg|displaystyle|limits|,|;|:|!)(?![A-Za-z])/g, ' ').replace(/\\(?:begin|end)\{[^}]*\}|\\\\|&/g, ' ').replace(/\{,\}/g, ',');
  for (let i = 0; i < 6 && /\\/.test(t); i++) t = t.replace(/\\(?:text|mathrm|mathbf|mathit|textbf|operatorname|boxed|overline|vec|hat|bar|unit|si)\{([^{}]*)\}/g, '$1').replace(/\\(?:SI|qty)\{([^{}]*)\}\{([^{}]*)\}/g, '$1 $2').replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (m, a, b) => (/[+\-]/.test(a) ? `(${a})` : a) + '/' + (/[+\-*·\s]/.test(b.trim()) ? `(${b})` : b)).replace(/\\sqrt\{([^{}]*)\}/g, '√($1)').replace(/([_^])\{([^{}\\]*)\}/g, '$1$2').replace(BEFEHL, (m, z) => ZEICHEN[z]);
  return t.replace(/\^°/g, '°').replace(/_([A-Za-zΔ0-9]{1,8})/g, '_$1').replace(/\\(?=[%$#&_{} ])/g, '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}
/** „5 $ und 10 $“ ist Geld, „$U = R \cdot I$“ ist eine Formel */
function istFormel(t) { const r = t.replace(/\\(?:text|mathrm|textbf|operatorname)\{[^}]*\}/g, ' ').replace(/\\[A-Za-z]+/g, ' x '); return !/\p{L}{4,}|\s(?:und|bis|or|and|to|oder)\s/u.test(r) || /[=_^]|\\(?:d|t)?frac|\\sqrt/.test(t); }

/* ===== Innerhalb einer Zeile ===== */
const INNEN = /\u0001(\d+)\u0001/g;
const HOCH = /(?<=[\p{L}\d)])\^(?:\{([^{}\n]{1,20})\}|([-+−]?\d+|[a-zA-Zn](?![\p{L}\d])))/gu, TIEF = /(?<![\p{L}\d_])([A-Za-zΔΩα-ω]{1,2})_(?:\{([^{}\n]{1,16})\}|(\d{1,2}(?![a-zäöüß\d_])|[A-Za-zΔ][A-Za-zΔ0-9]{0,4}(?![\p{L}\d_])))/gu;
let EINHEITEN; // Zahl und Einheit bleiben zusammen in einer Zeile
const einheiten = () => (EINHEITEN ??= new RegExp(`(\\d) (?=(?:${EH})(?![\\p{L}\\d]))`, 'gu'));
function inline(s, il) {
  const weg = x => '\u0001' + (il.push(x) - 1) + '\u0001', adresse = u => esc(u.replace(INNEN, (m, i) => il[i].replace(/<[^>]+>/g, '')).replace(/&amp;/g, '&'));
  s = s.replace(/!?\[([^\]\n]*)\]\((https?:\/\/[^\s)]+(?:\([^\s)]*\)[^\s)]*)*|mailto:[^\s)]+)(?:\s+"[^"]*")?\)/g, (m, t, u) => weg(`<a href="${adresse(u)}" target="_blank" rel="noopener noreferrer">${innen(t || u)}</a>`));
  s = s.replace(/(^|[\s(<])(https?:\/\/[^\s<>)]+[^\s<>).,;:!?])>?/g, (m, p, u) => (p === '<' ? '' : p) + weg(`<a href="${adresse(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>`));
  s = innen(s); for (let i = 0; i < 4 && s.includes('\u0001'); i++) s = s.replace(INNEN, (m, i) => il[i] ?? ''); return s;
}
function innen(s) {
  s = s.replace(BEFEHL, (m, z) => ZEICHEN[z]).replace(einheiten(), '$1\u00A0').replace(/([≤≥≈±<>~]) (?=\d)/g, '$1\u00A0').replace(/\b(z|d|u|o|i)\. ?(B|h|a|Ä|d)\./g, '$1.\u00A0$2.');
  s = esc(s).replace(/&amp;(#\d{1,6}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,30});/gi, '&$1;');
  s = s.replace(/&lt;br\s*\/?&gt;/gi, '<br>'); for (let i = 0; i < 2; i++) s = s.replace(/&lt;(sub|sup|b|strong|i|em|u|s|small|mark|kbd)&gt;(.*?)&lt;\/\1&gt;/gi, (m, t, x) => `<${t.toLowerCase()}>${x}</${t.toLowerCase()}>`);
  s = s.replace(/(?<![\p{L}\d-])([A-ZÄÖÜ]{1,4}-\d{1,4})(?![\p{L}\d-])/gu, '<span class="fest">$1</span>');
  s = s.replace(HOCH, (m, a, b) => `<sup>${(a ?? b).replace(/^-/, '−')}</sup>`).replace(TIEF, (m, a, b, c) => `${a}<sub>${b ?? c}</sub>`);
  s = s.replace(/\*\*\*(?=\S)([^\n]*?\S)\*\*\*(?!\*)/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*(?=[^\s*])([^\n]*?[^\s])\*\*(?!\*)/g, (m, x, o, g) => (/\d/.test(g[o - 1] || '') && /^\d/.test(x) ? m : `<strong>${x}</strong>`)).replace(/(?<![\p{L}\d_])__(?=\S)([^\n]*?\S)__(?![\p{L}\d_])/gu, '<strong>$1</strong>');
  s = s.replace(/(?<![\p{L}\d*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\p{L}\d*])/gu, '<em>$1</em>').replace(/(?<![\p{L}\d_])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\p{L}\d_])/gu, '<em>$1</em>');
  return s.replace(/~~(?=\S)([^~\n]+?)~~/g, '<del>$1</del>');
}

/* ===== Blöcke ===== */
const MONAT = 'Januar|Jänner|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jan\\.|Feb\\.|Apr\\.|Aug\\.|Sept?\\.|Okt\\.|Nov\\.|Dez\\.|January|February|March|May|June|July|October|December';
const PUNKT = new RegExp(`^(\\s*)([-*+•]|\\d{1,3}[.)](?!\\s+(?:${MONAT})(?![\\p{L}])))(?:(\\s+)(\\S.*)|\\s*)$`, 'u'); // „24. Dezember“ ist kein Listenpunkt
const isSep = l => /[-–—]/.test(l) && /^\s*\|?\s*:?[-–—]+:?\s*(\|\s*:?[-–—]+:?\s*)*\|?\s*$/.test(l);
const splitRow = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim());
const einzug = l => l.match(/^\s*/)[0].replace(/\t/g, '    ').length;
const kuerzen = (l, n) => { l = l.replace(/^\s*/, m => m.replace(/\t/g, '    ')); return l.slice(Math.min(n, einzug(l))); };

function liste(L, i, x) {
  const erst = PUNKT.exec(L[i]), ord = /\d/.test(erst[2]), tief = einzug(L[i]), punkte = [];
  const art = m => m && /\d/.test(m[2]) === ord;
  while (i < L.length) {
    const m = PUNKT.exec(L[i]); if (!m || !art(m) || einzug(L[i]) > tief + 1 || einzug(L[i]) < tief - 1) break;
    const p = { n: ord ? parseInt(m[2], 10) : 0, text: m[4] || '', rest: [] }; punkte.push(p); i++;
    while (i < L.length) {
      if (!L[i].trim()) { let j = i; while (j < L.length && !L[j].trim()) j++; if (j < L.length && einzug(L[j]) >= tief + 2) { p.rest.push(...L.slice(i, j)); i = j; continue; } if (j < L.length && art(PUNKT.exec(L[j])) && Math.abs(einzug(L[j]) - tief) < 2) i = j; break; }
      if (einzug(L[i]) >= tief + 2) { p.rest.push(L[i++]); continue; }
      if (PUNKT.test(L[i]) || blockBeginn(L, i)) break;
      p.rest.push(L[i++]); // Fortsetzung ohne Einrückung
    }
  }
  const gleich = punkte.length > 1 && punkte.every(p => p.n === punkte[0].n); let soll = punkte[0].n;
  const aus = punkte.map(p => {
    const e = p.rest.filter(l => l.trim()).map(einzug).filter(n => n > tief), ab = e.length ? Math.min(...e) : 0;
    const k = /^\[([ xX])\]\s+/.exec(p.text), text = k ? p.text.slice(k[0].length) : p.text;
    let s = bloecke([text, ...p.rest.map(l => kuerzen(l, ab))].join('\n'), x).replace(/^<p>([\s\S]*?)<\/p>/, '$1');
    if (k) s = `<span class="kasten">${k[1] === ' ' ? '☐' : '☑'}</span> ` + s;
    const wert = ord && !gleich && p.n !== soll ? ` value="${p.n}"` : ''; soll = (ord && !gleich ? p.n : soll) + 1; return `<li${wert}${k ? ' class="aufgabe"' : ''}>${s}</li>`;
  }).join('');
  return [ord ? `<ol${punkte[0].n !== 1 ? ` start="${punkte[0].n}"` : ''}>${aus}</ol>` : `<ul>${aus}</ul>`, i];
}
const tabelleHier = (L, j) => j + 1 < L.length && L[j].includes('|') && isSep(L[j + 1]);
const BLOCK = /^\s*\u0000(\d+)\u0000\s*$/, LINIE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const blockBeginn = (L, j) => /^\s{0,3}#{1,6}\s/.test(L[j]) || BLOCK.test(L[j]) || PUNKT.test(L[j]) || /^\s*>/.test(L[j]) || LINIE.test(L[j]) || tabelleHier(L, j);
const REINE_ZAHL = /^[-−–+±<>≤≥≈~]?\s*\d[\d.,\s]*\s*[%€]?$/;

function tabelle(L, i, x) {
  const kopf = splitRow(L[i]), al = splitRow(L[i + 1]).map(c => (/^:.*:$/.test(c) ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : '')), Z = []; i += 2;
  while (i < L.length && L[i].trim() && L[i].includes('|')) { if (!isSep(L[i])) Z.push(splitRow(L[i])); i++; }
  const n = Math.max(kopf.length, ...Z.map(z => z.length));
  for (let k = 0; k < n; k++) if (!al[k]) { const w = Z.map(z => (z[k] || '').replace(/\*\*/g, '')).filter(Boolean); if (w.length && w.every(v => REINE_ZAHL.test(v))) al[k] = 'right'; }
  // Kurze Spalten bleiben einzeilig, lange bekommen genug Platz. Was nicht auf den Bildschirm passt, lässt sich zur Seite schieben.
  const lang = k => Math.max(...[kopf, ...Z].flatMap(z => (z[k] || '').split(/<br\s*\/?>/i)).map(w => w.replace(INNEN, (m, i) => x.il[i].replace(/<[^>]+>/g, '')).replace(/[*`]/g, '').length), 0);
  const stil = Array.from({ length: n }, (_, k) => { const l = lang(k); return [al[k] ? 'text-align:' + al[k] : '', l <= 14 ? 'white-space:nowrap' : `min-width:${Math.min(9.5, l * 0.5).toFixed(1)}em`].filter(Boolean).join(';'); });
  const reihe = (z, t) => { let a = ''; for (let k = 0; k < n; k++) a += `<${t} style="${stil[k]}">${inline(z[k] || '', x.il)}</${t}>`; return `<tr>${a}</tr>`; };
  return [`<div class="tbl"><table>${kopf.some(Boolean) ? `<thead>${reihe(kopf, 'th')}</thead>` : ''}<tbody>${Z.map(z => reihe(z, 'td')).join('')}</tbody></table></div>`, i];
}
/** Manche Modelle vergessen die Dollarzeichen: Zeilen, die nur aus einer Formel bestehen, werden trotzdem gesetzt */
const nackt = t => /\\(?:[dt]?frac|sqrt|cdot|times|text|sum|int)\b/.test(t) && !/\p{L}{3,}/u.test(t.replace(/\\(?:text|mathrm)\{[^}]*\}/g, '').replace(/\\[A-Za-z]+/g, '')) && !t.includes('\u0001');

function bloecke(text, x) {
  const L = text.split('\n'); let i = 0, aus = '', m;
  while (i < L.length) {
    const z = L[i]; if (!z.trim()) { i++; continue; }
    if ((m = BLOCK.exec(z))) { aus += x.bl[+m[1]]; i++; }
    else if ((m = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(z))) { const n = m[1].length; aus += `<h${n}>${inline(m[2], x.il)}</h${n}>`; i++; }
    else if (LINIE.test(z)) { aus += '<hr>'; i++; }
    else if (tabelleHier(L, i)) { const r = tabelle(L, i, x); aus += r[0]; i = r[1]; }
    else if (/^\s*>/.test(z)) { const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*>\s?/, '')); aus += `<blockquote>${bloecke(q.join('\n'), x)}</blockquote>`; }
    else if (PUNKT.test(z)) { const r = liste(L, i, x); aus += r[0]; i = r[1]; }
    else { const p = [z]; i++; while (i < L.length && L[i].trim() && !blockBeginn(L, i)) p.push(L[i++]); aus += '<p>' + p.map(l => (nackt(l) ? formel(l, true) : inline(l.trim(), x.il))).join('<br>') + '</p>'; }
  }
  return aus;
}
const EMOJI = /(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|[\u{1F1E6}-\u{1F1FF}])[\u{1F3FB}-\u{1F3FF}\u200D\uFE0F]*/gu;

/** ohneEmojis: Smileys und bunte Bildchen ausblenden, Zeichen wie ✓ oder → bleiben */
function md(src, ohneEmojis) {
  const x = { bl: [], il: [] }, b = h => '\u0000' + (x.bl.push(h) - 1) + '\u0000', w = h => '\u0001' + (x.il.push(h) - 1) + '\u0001';
  let t = String(src || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0002]/g, ''); if (ohneEmojis) t = t.replace(EMOJI, '').replace(/([^\s|]) {2,}(?=\S)/g, '$1 ');
  t = t.replace(/(^|\n)([ \t]*)(```+|~~~+)[ \t]*([^\n`]*)\n([\s\S]*?)(?:\n[ \t]*\3[ \t]*(?=\n|$)|$)/g, (m, vor, ein, zaun, sprache, code) => { const s = sprache.trim().split(/\s/)[0]; if (ein) code = code.split('\n').map(l => kuerzen(l, ein.length)).join('\n'); return vor + ein + b(formelBlock(s, code) ?? codeBlock(s, code)); });
  t = t.replace(/(?<!`)(`+)(?!`)([^\n]*?[^`\n])\1(?!`)/g, (m, z, c) => w('<code>' + esc(z.length > 1 ? c.trim() : c) + '</code>'));
  const gross = (m, tex, o) => { const vor = t.slice(t.lastIndexOf('\n', o - 1) + 1, o), nl = t.indexOf('\n', o + m.length), nach = t.slice(o + m.length, nl < 0 ? undefined : nl); return !vor.trim() && !nach.trim().replace(/^[.,;]$/, '') ? b(formel(tex, true)) : w(formel(tex, !vor.includes('|') && !nach.includes('|') && !vor.trim())); };
  t = t.replace(/\$\$([\s\S]{1,4000}?)\$\$/g, (m, tex, o) => gross(m, tex, o)); t = t.replace(/\\\[([\s\S]{1,4000}?)\\\]/g, (m, tex, o) => gross(m, tex, o));
  t = t.replace(/\\begin\{(equation|align|aligned|gather|gathered|cases|p?b?v?matrix|array)(\*?)\}[\s\S]{1,4000}?\\end\{\1\2\}/g, (m, a, s, o) => gross(m, m, o));
  t = t.replace(/\\\(([^\n]{1,600}?)\\\)/g, (m, tex) => w(formel(tex, false)));
  t = t.replace(/(?<![\\$\p{L}\d])\$(?![\s$])((?:\\.|[^$\\\n]){1,600}?)(?<!\s)\$(?![\d$])/gu, (m, tex) => (istFormel(tex) ? w(formel(tex, false)) : m));
  t = t.replace(/\\([\\`*_{}\[\]()#+\-.!|~>$%&])/g, (m, z) => w(esc(z)));
  return bloecke(t, x);
}
/** Damit die Worttrennung zur Sprache passt */
const textSprache = t => { const z = r => (t.slice(0, 3000).match(r) || []).length; const de = z(/\b(der|die|das|und|ist|nicht|ein|eine|mit|für|auf|von|zu|den)\b/gi), en = z(/\b(the|and|is|of|to|in|for|with|that|are|this)\b/gi); return en > de * 1.5 ? 'en' : 'de'; };
