// Prüft im Browser, ob im sichtbaren Bereich (oberstes Fenster, Chatliste oder Seite) alles erreichbar ist. Liefert eine Liste der Mängel.
window.PASST = () => {
  const W = innerWidth, H = innerHeight, f = [], fenster = [...document.querySelectorAll('.mback')].pop(), modal = fenster?.querySelector('.modal'), bereich = modal || document.querySelector('.panel.open') || document.querySelector('.main');
  const name = e => (e.tagName.toLowerCase() + '.' + String(e.className?.baseVal ?? e.className).slice(0, 24) + ' „' + (e.getAttribute('aria-label') || e.title || e.textContent || e.value || '').trim().slice(0, 28) + '“');
  const frei = e => { for (let p = e.parentElement; p && p !== bereich.parentElement; p = p.parentElement) if (p.matches('.werkz,.tabs,.tbl,.afilter,.prov-list,pre')) return true; return false; }; // darf seitlich gewischt werden
  if (modal) { const r = modal.getBoundingClientRect(); if (r.left < -1 || r.right > W + 1) f.push(`Fenster seitlich draußen: ${Math.round(r.left)} bis ${Math.round(r.right)} von ${W}`); if (r.top < -1 || r.bottom > H + 1) f.push(`Fenster oben oder unten draußen: ${Math.round(r.top)} bis ${Math.round(r.bottom)} von ${H}`); }
  if (document.documentElement.scrollWidth > W + 1) f.push('Seite lässt sich seitlich schieben');
  const bed = [];
  for (const e of [bereich, ...bereich.querySelectorAll('*')]) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden' || frei(e)) continue;
    const st = getComputedStyle(e); if (/auto|scroll/.test(st.overflowY + st.overflowX) && !e.matches('.werkz,.tabs,.tbl,.afilter,.prov-list,pre,textarea,input') && e.scrollWidth > e.clientWidth + 1) f.push(`Inhalt breiter als sein Kasten (${e.scrollWidth} statt ${e.clientWidth}): ${name(e)}`);
    if (r.right > W + 1 || r.left < -1) { if (!e.closest('svg') || e.matches('svg')) f.push(`Ragt seitlich hinaus (${Math.round(r.left)} bis ${Math.round(r.right)}): ${name(e)}`); continue; }
    if (e.matches('button,a,input:not([type=file]),select,textarea')) {
      for (let p = e.parentElement; p && bereich.contains(p); p = p.parentElement) { const q = p.getBoundingClientRect(); if (getComputedStyle(p).overflowX !== 'visible' && (r.right > q.right + 1.5 || r.left < q.left - 1.5)) { f.push('Abgeschnitten: ' + name(e)); break; } }
      if (e.matches('button') && !e.closest('.sbalken') && (r.width < 14 || r.height < 14)) f.push(`Zu klein zum Tippen (${Math.round(r.width)}×${Math.round(r.height)}): ${name(e)}`);
      if (e.scrollWidth > e.clientWidth + 2 && e.matches('button') && st.overflowX === 'visible') f.push('Text läuft aus dem Knopf: ' + name(e));
      // Ein kurzes Wort auf einem Knopf darf nicht in Buchstabengruppen zerfallen
      const w = [...e.childNodes].find(x => x.nodeType === 3 && x.data.trim()); if (e.matches('button') && w && w.data.trim().length < 18 && !/[\s/-]/.test(w.data.trim())) { const g = document.createRange(); g.selectNodeContents(w); if (new Set([...g.getClientRects()].map(q => Math.round(q.top))).size > 1) f.push('Wort auf dem Knopf zerfällt: ' + name(e)); }
      // Nur der wirklich sichtbare Teil zählt, nicht was in einer Liste schon weggescrollt ist
      let o = r.top, u = r.bottom; for (let p = e.parentElement; p && bereich.contains(p); p = p.parentElement) if (getComputedStyle(p).overflowY !== 'visible') { const q = p.getBoundingClientRect(); o = Math.max(o, q.top); u = Math.min(u, q.bottom); }
      if (!e.closest('label.sw') && st.position !== 'absolute' && u - o > 3) bed.push([e, { left: r.left, right: r.right, top: o, bottom: u }]);
    }
  }
  if (modal) for (const e of modal.querySelectorAll('.mh .ib,.mf .btn')) { const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > H || r.right > W || r.left < 0) f.push('Knopf des Fensters nicht erreichbar: ' + name(e)); }
  for (let i = 0; i < bed.length; i++) for (let k = i + 1; k < bed.length; k++) { const [a, x] = bed[i], [b, y] = bed[k]; if (a.contains(b) || b.contains(a)) continue; const w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top); if (w > 3 && h > 3) f.push(`Liegen übereinander: ${name(a)} und ${name(b)}`); }
  return [...new Set(f)].slice(0, 6);
};
