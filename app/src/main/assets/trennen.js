'use strict';
/* Worttrennung nach Liang, nur für Geräte, auf denen die WebView deutsche Wörter nicht selbst trennt */
const Trenner = (() => {
  let M = null;
  const laden = () => { if (M) return; M = new Map(); for (const p of TRENNMUSTER.split(' ')) { const w = p.replace(/\d/g, ''), z = []; let k = 0; for (const c of p) if (/\d/.test(c)) z[k] = +c; else k++; M.set(w, z); } };
  /** Setzt weiche Trennzeichen: Verteilerschrank → Ver-tei-ler-schrank. Mindestens 3 Buchstaben vor und nach dem Strich. */
  const wort = w => {
    laden(); const s = '.' + w.toLowerCase() + '.', n = s.length, z = new Array(n + 1).fill(0);
    for (let i = 0; i < n; i++) for (let l = 1; l <= 14 && i + l <= n; l++) { const p = M.get(s.slice(i, i + l)); if (p) p.forEach((v, k) => { if (v > z[i + k]) z[i + k] = v; }); }
    let aus = ''; for (let k = 0; k < w.length; k++) { if (k >= 3 && w.length - k >= 3 && z[k + 1] % 2) aus += '\u00AD'; aus += w[k]; } return aus;
  };
  const text = t => t.replace(/\p{L}{7,}/gu, wort);
  /** Trennt in allen Textknoten außer in Programmcode, Formeln und Links */
  const element = el => { const g = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: k => (k.parentElement.closest('code,pre,.katex,a,button') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) }); while (g.nextNode()) { const a = g.currentNode.data, b = text(a); if (a !== b) g.currentNode.data = b; } };
  return { text, element };
})();
