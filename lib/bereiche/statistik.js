'use strict';
/* Statistik: Verbrauch je Tag und Modell. Neue Anfragen zählt die App selbst mit, ältere stehen noch in den Chats. */
KI_B.statistik = (() => {
  let tage = 30, mass = 'tok', nach = 'm';
  const zahl = n => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' Mio.' : n >= 1e4 ? Math.round(n / 1e3).toLocaleString('de-DE') + ' Tsd.' : Math.round(n).toLocaleString('de-DE'));
  const datum = t => new Date(t + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  /** Zeilen: [Tag, Anbieter, Modell, Anfragen, rein, raus, Cache] */
  async function daten() {
    const n = (await DB.get('kv', 'nutzung')) || { ab: Infinity, tage: {} }, z = new Map(Object.entries(n.tage).map(([k, v]) => [k, [...v]]));
    const nimm = m => { if (m.role !== 'assistant' || !m.model || m.ts >= n.ab || m.error) return; const k = [tagVon(m.ts), m.model.p, m.model.m].join('|'), t = z.get(k) || z.set(k, [0, 0, 0, 0]).get(k), u = m.usage || {}; t[0]++; t[1] += u.in || 0; t[2] += u.out || 0; t[3] += u.cache || 0; };
    for (const c of S.chats) for (const m of c.messages) { nimm(m); for (const f of m.fass || []) f?.forEach(nimm); }
    return [...z].map(([k, v]) => { const [t, p, ...m] = k.split('|'); return [t, p, m.join('|'), ...v]; });
  }
  const wert = z => (mass === 'tok' ? z[4] + z[5] : z[3]), einheit = () => (mass === 'tok' ? ' Tokens' : ' Anfragen');
  function balken(l) {
    const heute = new Date(), r = []; for (let i = tage - 1; i >= 0; i--) { const d = new Date(heute); d.setDate(d.getDate() - i); r.push(tagVon(d.getTime())); }
    const je = Object.fromEntries(r.map(t => [t, 0])); for (const z of l) je[z[0]] += wert(z);
    // Lange Zeiträume wochenweise, sonst werden die Balken zu schmal
    const breite = tage > 90 ? 7 : tage > 31 ? 3 : 1, g = []; for (let i = 0; i < r.length; i += breite) { const s = r.slice(i, i + breite); g.push([s[0], s.at(-1), s.reduce((a, t) => a + je[t], 0)]); }
    const max = Math.max(1, ...g.map(x => x[2])), info = h('div', { class: 'dim sm sinfo' }), name = x => (x[0] === x[1] ? datum(x[0]) : datum(x[0]) + ' bis ' + datum(x[1]));
    const zeig = i => { info.textContent = `${name(g[i])}: ${Math.round(g[i][2]).toLocaleString('de-DE')}${einheit()}`; [...feld.children].forEach((b, k) => b.classList.toggle('an', k === i)); };
    const feld = h('div', { class: 'sbalken' }, g.map((x, i) => h('button', { 'aria-label': `${name(x)}: ${Math.round(x[2])}${einheit()}`, onclick: () => zeig(i), onmouseenter: () => zeig(i) }, h('i', { style: { height: x[2] ? Math.max(2, x[2] / max * 100) + '%' : '1px' } }))));
    const top = g.reduce((a, x, i) => (x[2] > g[a][2] ? i : a), 0); if (g[top][2]) zeig(top); else info.textContent = 'In diesem Zeitraum gab es keine Anfragen.';
    return h('div', null, info, h('div', { class: 'sfeld' }, h('span', { class: 'dim sm' }, zahl(max)), feld), h('div', { class: 'row dim sm sachse' }, h('span', null, datum(r[0])), h('span', { class: 'sp' }), h('span', null, 'Heute')));
  }
  function rangliste(l) {
    const m = new Map(); for (const z of l) { const k = nach === 'm' ? kurzName(z[2]) : provName(z[1]) || z[1]; m.set(k, (m.get(k) || 0) + wert(z)); }
    const r = [...m].sort((a, b) => b[1] - a[1]), max = r[0]?.[1] || 1, vorn = r.slice(0, 8), rest = r.slice(8).reduce((s, x) => s + x[1], 0); if (rest) vorn.push([`${r.length - 8} weitere`, rest]);
    return h('div', { class: 'srang' }, vorn.map(([k, v]) => h('div', null, h('div', { class: 'row' }, h('span', { class: 'cname', style: { flex: 1 } }, k), h('span', { class: 'dim sm' }, zahl(v))), h('div', { class: 'sspur' }, h('i', { style: { width: Math.max(1, v / max * 100) + '%' } })))));
  }
  function seite() {
    const inhalt = h('div'), malen = async () => {
      const alle = await daten(), ab = new Date(); ab.setDate(ab.getDate() - tage + 1); const von = tagVon(ab.getTime()), l = alle.filter(z => z[0] >= von), s = i => l.reduce((a, z) => a + z[i], 0), rein = s(4), raus = s(5), cache = s(6), aktiv = new Set(l.map(z => z[0]));
      const alleTage = [...new Set(alle.map(z => z[0]))].sort(); let serie = 0, best = 0, vor = 0; for (const t of alleTage) { const n = Math.round(new Date(t + 'T12:00').getTime() / 864e5); serie = n === vor + 1 ? serie + 1 : 1; best = Math.max(best, serie); vor = n; }
      const kachel = (t, w, u) => h('div', { class: 'swert' }, h('span', { class: 'dim sm' }, t), h('b', null, w), h('span', { class: 'dim sm' }, u || '\u00a0')), wahl = (o, v, fn) => h('div', { class: 'afilter' }, o.map(([k, t]) => h('button', { class: 'chip' + (k === v ? ' an' : ''), 'aria-pressed': String(k === v), onclick: () => { fn(k); malen(); } }, t)));
      inhalt.replaceChildren(h('div', null, wahl([[7, '7 Tage'], [30, '30 Tage'], [90, '90 Tage'], [365, '1 Jahr']], tage, v => { tage = v; }),
        h('div', { class: 'swerte' }, kachel('Tokens', zahl(rein + raus), `${zahl(rein)} rein, ${zahl(raus)} raus`), kachel('Anfragen', zahl(s(3)), aktiv.size ? `${zahl(s(3) / aktiv.size)} je aktivem Tag` : ''), kachel('Aus dem Cache', rein ? Math.min(100, Math.round(cache / rein * 100)) + ' %' : '–', 'spart Kosten'), kachel('Aktive Tage', aktiv.size, best > 1 ? `längste Serie ${best}` : '')),
        h('div', { class: 'row' }, h('h3', { style: { flex: 1 } }, 'Verlauf'), wahl([['tok', 'Tokens'], ['anf', 'Anfragen']], mass, v => { mass = v; })), balken(l),
        l.length ? [h('div', { class: 'row', style: { marginTop: '1.2rem' } }, h('h3', { style: { flex: 1 } }, 'Verteilung'), wahl([['m', 'Modelle'], ['p', 'Anbieter']], nach, v => { nach = v; })), rangliste(l),
          h('details', { class: 'tool', style: { marginTop: '1.2rem' } }, h('summary', null, h('b', null, 'Als Tabelle'), h('span', { class: 'sp' }), ic('chev', 14)), h('div', { class: 'tbody txt' }, h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, ['Tag', 'Modell', 'Anfragen', 'Rein', 'Raus'].map(x => h('th', null, x)))), h('tbody', null, [...l].sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0)).slice(0, 200).map(z => h('tr', null, [datum(z[0]), kurzName(z[2]), z[3], z[4].toLocaleString('de-DE'), z[5].toLocaleString('de-DE')].map(x => h('td', null, x)))))))))] : ''));
    };
    malen(); return h('div', { class: 'page' }, h('div', { class: 'page-in' }, bkopf('statistik'), inhalt, h('p', { class: 'dim sm', style: { marginTop: '1.2rem' } }, 'Gezählt wird nur auf diesem Gerät, mit den Angaben der Anbieter. Manche Anbieter melden keine Tokens, dann zählt nur die Anfrage.')));
  }
  return { seite, daten };
})();
