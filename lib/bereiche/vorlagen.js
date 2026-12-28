'use strict';
/* Vorlagen: Texte, die man oft braucht. {{Name}} fragt die App beim Einfügen ab. */
KI_B.vorlagen = (() => {
  const START = [
    ['Zusammenfassen', 'Fasse den folgenden Text in höchstens fünf Stichpunkten zusammen und nenne am Ende die wichtigste Aussage in einem Satz:\n\n{{Text}}'],
    ['Text verbessern', 'Verbessere den folgenden Text: Rechtschreibung, Grammatik und Stil. Behalte den Inhalt bei und liste danach kurz auf, was du geändert hast:\n\n{{Text}}'],
    ['E-Mail schreiben', 'Schreibe eine freundliche, klare E-Mail an {{Empfänger}}. Es geht um: {{Thema}}. Höchstens 120 Wörter, mit Betreff.'],
    ['Einfach erklären', 'Erkläre mir {{Thema}} so, dass ich es ohne Vorwissen verstehe. Nutze ein Beispiel aus dem Alltag.'],
    ['Checkliste erstellen', 'Erstelle eine Checkliste für {{Aufgabe}}. Kurze Punkte in sinnvoller Reihenfolge, zum Abhaken.'],
    ['Vor- und Nachteile', 'Vergleiche {{A}} und {{B}} in einer Tabelle: Vorteile, Nachteile, Kosten, für wen geeignet. Gib danach eine klare Empfehlung.'],
  ];
  const laden = async () => { let l = await DB.get('kv', 'vorlagen'); if (!l) { l = START.map(([title, text]) => ({ id: uid(), title, text })); await DB.put('kv', l, 'vorlagen'); } return l; };
  const sichern = l => DB.put('kv', l, 'vorlagen');
  const platz = t => [...new Set([...t.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map(m => m[1]))];
  function einsetzen(v) {
    const fertig = t => { if (S.view !== 'chat') { S.view = 'chat'; render(); } S.draft = (S.draft.trim() ? S.draft.trimEnd() + '\n' : '') + t; UI.ta.value = S.draft; autosize(UI.ta); focusInput(); };
    const p = platz(v.text); if (!p.length) return fertig(v.text); const f = p.map(n => h('textarea', { class: 'inp', rows: /text|inhalt/i.test(n) ? 5 : 1, 'aria-label': n }));
    openModal({ title: v.title, body: h('div', null, p.map((n, i) => h('div', { class: 'field' }, h('label', null, n), f[i]))), buttons: [{ label: 'Abbrechen' }, { label: 'Einfügen', primary: true, onClick: () => fertig(v.text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, n) => f[p.indexOf(n)].value.trim())) }] }); setTimeout(() => f[0].focus(), 60);
  }
  function bearbeiten(v, danach) {
    const t = h('input', { class: 'inp', value: v?.title || '', placeholder: 'z. B. Prüfbericht zusammenfassen' }), x = h('textarea', { class: 'inp', style: { minHeight: '11rem' }, value: v?.text || '', placeholder: 'Text der Vorlage' });
    openModal({ title: v ? 'Vorlage bearbeiten' : 'Neue Vorlage', wide: true, body: h('div', null, h('div', { class: 'field' }, h('label', null, 'Name'), t), h('div', { class: 'field' }, h('label', null, 'Text'), x), h('p', { class: 'dim sm' }, 'Mit {{Thema}} fragt die App beim Einfügen nach. Du kannst mehrere solche Felder benutzen.')),
      buttons: [v ? { label: 'Löschen', danger: true, onClick: async () => { if (!(await confirmDialog('Vorlage löschen?', '„' + v.title + '“ wird gelöscht.', 'Löschen'))) return false; await sichern((await laden()).filter(y => y.id !== v.id)); danach(); } } : null, { label: 'Abbrechen' }, { label: 'Speichern', primary: true, onClick: async () => {
        if (!t.value.trim() || !x.value.trim()) { toast('Bitte Name und Text eingeben.'); return false; } const l = await laden(), e = { id: v?.id || uid(), title: t.value.trim(), text: x.value }; const i = l.findIndex(y => y.id === e.id); if (i < 0) l.unshift(e); else l[i] = e; await sichern(l); danach();
      } }].filter(Boolean) });
  }
  const zeilen = (l, tippen, rechts) => l.map(v => h('div', { class: 'zeile', role: 'button', onclick: () => tippen(v) }, h('span', { class: 'zt' }, h('b', null, v.title), h('span', { class: 'dim sm vt' }, v.text.replace(/\s+/g, ' ').slice(0, 110))), rechts?.(v)));
  async function waehlen() {
    const l = await laden(), box = h('div', { class: 'mlist' }), q = h('input', { class: 'inp', placeholder: 'Vorlage suchen …', oninput: () => malen() });
    const malen = () => { const s = q.value.toLowerCase(); box.replaceChildren(...zeilen(l.filter(v => (v.title + v.text).toLowerCase().includes(s)), v => { m.close(); einsetzen(v); })); };
    const m = openModal({ title: 'Vorlage einfügen', body: h('div', null, q, box), buttons: [{ label: 'Vorlagen verwalten', onClick: () => geheZu('vorlagen') }, { label: 'Schließen' }] }); malen();
  }
  function seite() {
    const liste = h('div'), malen = async () => { const l = await laden(); liste.replaceChildren(...(l.length ? zeilen(l, einsetzen, v => h('button', { class: 'ib', 'aria-label': 'Bearbeiten', onclick: e => { e.stopPropagation(); bearbeiten(v, malen); } }, ic('edit', 17))) : [h('p', { class: 'dim pad' }, 'Noch keine Vorlagen.')])); }; malen();
    return h('div', { class: 'page' }, h('div', { class: 'page-in' }, bkopf('vorlagen', h('button', { class: 'btn primary', onclick: () => bearbeiten(null, malen) }, 'Neu')), h('p', { class: 'dim sm' }, 'Antippen fügt die Vorlage in den Chat ein. Dort findest du sie auch über das Plus im Eingabefeld.'), liste));
  }
  return { seite, waehlen, einsetzen, laden };
})();
