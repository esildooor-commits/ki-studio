'use strict';
/* Wissen: Sammlungen eigener Dokumente. Gesucht wird auf dem Gerät nach Stichwörtern (BM25), nur die passenden Auszüge gehen an das Modell.
   Speicher „wissen“: b:… Sammlung, d:… Dokument (nur Angaben), t:… die Textteile des Dokuments. */
KI_B.wissen = (() => {
  const TEIL = 900, MAX_ZEICHEN = 3e6, TREFFER = 6;
  let offen = null; const index = new Map();
  const basen = async () => (await DB.mit('wissen', 'b:')).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const doks = async b => (await DB.mit('wissen', 'd:')).filter(d => d.basis === b).sort((a, b) => b.ts - a.ts);

  /* --- Text zerlegen --- */
  function teilen(text) {
    const l = []; let seite, puffer = '';
    const ab = () => { const t = puffer.trim(); if (t) l.push(seite ? { t, s: seite } : { t }); puffer = ''; };
    for (const roh of text.replace(/\r/g, '').split(/\n(?=--- Seite \d+ ---)|\n\s*\n/)) {
      let a = roh.trim(); const m = /^--- Seite (\d+) ---\s*/.exec(a); if (m) { ab(); seite = +m[1]; a = a.slice(m[0].length); }
      for (const s of a.length > TEIL ? a.match(new RegExp(`[\\s\\S]{1,${TEIL}}(?:[.!?…;]\\s|\\n|$)|[\\s\\S]{1,${TEIL}}(?:\\s|$)|[\\s\\S]{1,${TEIL}}`, 'g')) : [a]) {
        if (puffer && puffer.length + s.length > TEIL) { const rest = puffer.slice(-140).replace(/^\S*\s/, ''); ab(); puffer = rest.length > 30 ? '… ' + rest + '\n' : ''; }
        puffer += (puffer ? '\n' : '') + s.trim();
      }
    }
    ab(); return l;
  }

  /* --- Wörter vereinheitlichen: Umlaute, ё, häufige Endungen --- */
  const LEER = new Set('der die das und ist nicht ein eine einen einem einer mit für auf von zu den dem des im in es sie er ich du wir sind auch wird werden kann bei nach aus oder aber wie als dass wenn zum zur hier was wer wo wann warum welche welcher welches gibt mir mein meine man muss soll the and is of to in for with that are this it as on be by an or from at what how which when where does do и в не на что с по как к у из за от о для это то а но же бы ли все так его только или если'.split(' ').map(x => glatt(x)));
  function glatt(w) { return w.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/ё/g, 'е'); }
  function stamm(w) {
    if (/^\d/.test(w)) return w.replace(',', '.'); w = glatt(w);
    if (/[а-я]/.test(w)) return w.length > 5 ? w.replace(/(ами|ями|ого|его|ому|ему|ыми|ими|ой|ый|ий|ая|яя|ые|ие|ов|ев|ам|ям|ом|ем|ах|ях|ую|а|я|ы|и|у|ю|о|е|ь)$/, '') : w;
    return w.length > 5 ? w.replace(/(ungen|ung|ingen|ing|ern|en|er|es|em|e|n|s)$/, '') : w.length > 4 ? w.replace(/(en|e|s)$/, '') : w;
  }
  const woerter = t => (t.match(/\d+(?:[.,]\d+)*|\p{L}+/gu) || []).filter(w => (w.length > 1 || /\d/.test(w)) && !LEER.has(glatt(w))).map(stamm);

  async function indexVon(b) {
    if (index.has(b)) return index.get(b); const teile = [], wo = new Map(); let summe = 0;
    for (const d of await doks(b)) for (const x of (await DB.get('wissen', 't:' + d.id))?.teile || []) {
      const w = [...woerter(x.t), ...woerter(d.name.replace(/\.\w+$/, ''))], n = new Map(), nr = teile.length; for (const y of w) n.set(y, (n.get(y) || 0) + 1);
      for (const [y, k] of n) { let e = wo.get(y); if (!e) wo.set(y, (e = [])); e.push([nr, k]); } teile.push({ t: x.t, s: x.s, name: d.name, dok: d.id, l: w.length }); summe += w.length;
    }
    const e = { teile, wo, mittel: summe / (teile.length || 1) }; index.set(b, e); return e;
  }
  /** Gewichtete Suche. Zusammengesetzte Wörter zählen mit: „Widerstand“ findet auch „Schutzleiterwiderstand“. */
  async function suchen(ids, frage, anzahl = TREFFER, zusatz = '') {
    const q = new Map(); for (const w of woerter(zusatz)) q.set(w, 0.35); for (const w of woerter(frage)) q.set(w, 1); const treffer = []; if (!q.size) return treffer;
    for (const b of ids) {
      const ix = await indexVon(b), N = ix.teile.length, punkte = new Map(); if (!N) continue;
      const zaehle = (liste, g) => { const idf = Math.log(1 + (N - liste.length + 0.5) / (liste.length + 0.5)); for (const [nr, k] of liste) punkte.set(nr, (punkte.get(nr) || 0) + g * idf * (k * 2.4) / (k + 1.4 * (0.25 + 0.75 * ix.teile[nr].l / ix.mittel))); };
      for (const [w, g] of q) {
        if (ix.wo.has(w)) zaehle(ix.wo.get(w), g);
        if (w.length >= 4 && !/^\d/.test(w)) for (const [v, liste] of ix.wo) if (v !== w && ((v.length > w.length && v.includes(w)) || (v.length >= 5 && w.includes(v)))) zaehle(liste, g * 0.55 * Math.min(v.length, w.length) / Math.max(v.length, w.length) + g * 0.1);
      }
      for (const [nr, p] of punkte) treffer.push({ p, ...ix.teile[nr] });
    }
    treffer.sort((a, b) => b.p - a.p); const grenze = (treffer[0]?.p || 0) * 0.22;
    return treffer.filter(t => t.p >= grenze).slice(0, anzahl);
  }
  const alsQuelle = t => ({ name: t.name, ...(t.s ? { seite: t.s } : {}), text: t.t, dok: t.dok });
  async function sucheFuer(chat, frage, ids) {
    const text = [frage.content || '', ...(frage.attachments || []).filter(a => a.text).map(a => a.text.slice(0, 400))].join(' '), vor = chat.messages.slice(0, chat.messages.indexOf(frage)).findLast(m => m.role === 'user')?.content || '';
    if (/^[\s\p{P}\p{S}]*(danke|vielen dank|hallo|hi|ok|okay|super|gut|ja|nein|спасибо|привет|thanks|hello)?[\s\p{P}\p{S}]*$/iu.test(text)) return [];
    return (await suchen(ids, text, TREFFER, woerter(text).length < 5 ? vor.slice(0, 300) : '')).map(alsQuelle);
  }
  async function werkzeug(chat, query) {
    const f = chat.messages.findLast(m => m.role === 'user'), l = (await suchen(wissenVon(chat), query)).map(alsQuelle); if (!l.length) return 'Nichts gefunden. Versuche andere Stichwörter.'; f.wissen ||= [];
    return l.map(w => { let i = f.wissen.findIndex(x => x.text === w.text); if (i < 0) i = f.wissen.push(w) - 1; return `[${i + 1}] ${quelle(w)}:\n${w.text}`; }).join('\n\n');
  }

  /* --- Dokumente lesen und ablegen --- */
  async function lesen(f) {
    const n = f.name; let t;
    if (/\.pdf$/i.test(n) || f.type === 'application/pdf') { t = await pdfToText(await f.arrayBuffer(), MAX_ZEICHEN); if (!t) throw new Error(n + ' ist ein Scan ohne lesbaren Text.'); }
    else if (/\.(docx|xlsx|pptx)$/i.test(n)) { if (!NATIVE) throw new Error('Office-Dateien gehen nur in der Android-App.'); t = await NATIVE.X.toText(n, await f.arrayBuffer()); }
    else if (/\.(doc|xls|ppt)$/i.test(n)) throw new Error('Altes Format. Bitte als .docx, .xlsx oder .pptx speichern.');
    else if (/^(image|audio|video)\//.test(f.type)) throw new Error('Nur Dokumente mit Text gehen: ' + n);
    else { t = await f.text(); if (/\.html?$/i.test(n)) t = htmlToText(t); if (/\u0000/.test(t.slice(0, 2000))) throw new Error('Kein Textformat: ' + n); }
    if (!t.trim()) throw new Error('Kein Text gefunden: ' + n); return t;
  }
  async function ablegen(basis, name, text, mehr = {}) {
    const alt = (await doks(basis)).find(d => d.name === name), id = alt?.id || 'd:' + uid(), teile = teilen(text.slice(0, MAX_ZEICHEN)); if (!teile.length) throw new Error('Kein Text gefunden: ' + name);
    await DB.put('wissen', { id: 't:' + id, teile }); await DB.put('wissen', { id, basis, name, zeichen: text.length, teile: teile.length, ts: Date.now(), ...mehr }); index.delete(basis); return { teile: teile.length, ersetzt: !!alt };
  }
  const dokWeg = async d => { await DB.del('wissen', 't:' + d.id); await DB.del('wissen', d.id); index.delete(d.basis); };
  async function neueBasis(name, emoji = '📚') { const b = { id: 'b:' + uid(), name, emoji, ts: Date.now() }; await DB.put('wissen', b); return b; }
  async function textMerken(name, text) {
    const l = await basen(), in1 = async b => { await ablegen(b.id, name.replace(/\s+/g, ' ').trim() || 'Text', text); toast(`Gespeichert in „${b.name}“`); }; if (!l.length) return in1(await neueBasis('Allgemein'));
    actionSheet('In welche Sammlung?', [...l.map(b => ({ label: b.emoji + ' ' + b.name, fn: () => in1(b) })), { icon: 'plus', label: 'Neue Sammlung', fn: async () => { const n = await promptDialog('Neue Sammlung'); if (n) in1(await neueBasis(n)); } }]);
  }

  /* --- Auswahl im Chat --- */
  async function waehlen(chat) {
    const l = await basen(), an = new Set(wissenVon(chat)); if (!l.length) { toast('Lege zuerst eine Sammlung an und füge Dokumente hinzu.'); return geheZu('wissen'); }
    const zahlen = {}; for (const d of await DB.mit('wissen', 'd:')) zahlen[d.basis] = (zahlen[d.basis] || 0) + 1;
    openModal({ title: 'Wissen für diesen Chat', body: h('div', null, h('p', { class: 'dim sm' }, 'Vor jeder Antwort sucht die App hier nach passenden Stellen und schickt nur diese an das Modell.'), h('div', { class: 'mlist' }, l.map(b => h('label', { class: 'mrow' }, h('input', { type: 'checkbox', checked: an.has(b.id), onchange: e => (e.target.checked ? an.add(b.id) : an.delete(b.id)) }), h('span', { style: { flex: 1 } }, b.emoji + ' ' + b.name), h('span', { class: 'dim sm' }, anzahl(zahlen[b.id] || 0)))))),
      buttons: [{ label: 'Verwalten', onClick: () => geheZu('wissen') }, { label: 'Fertig', primary: true, onClick: async () => { chat.wissen = [...an].filter(x => l.some(b => b.id === x)); if (chat.messages.length) await saveChat(chat); renderPending(); } }] });
  }
  const anzahl = n => n + (n === 1 ? ' Dokument' : ' Dokumente');

  /* --- Seiten --- */
  function suchtest(b) {
    const q = h('input', { class: 'inp', placeholder: 'Frage eingeben, deren Antwort du kennst …', onkeydown: e => { if (e.key === 'Enter') los(); } }), aus = h('div');
    const los = async () => { if (!q.value.trim()) return; const t0 = performance.now(), l = await suchen([b.id], q.value), ms = Math.round(performance.now() - t0); aus.replaceChildren(h('p', { class: 'dim sm' }, l.length ? `${l.length} Treffer in ${ms} ms, bester zuerst` : 'Nichts gefunden. Versuche andere Wörter.'), ...l.map(t => h('div', { class: 'fund' }, h('b', null, quelle({ name: t.name, seite: t.s })), h('div', { class: 'auszug sm' }, t.t)))); };
    openModal({ title: 'Suchtest', wide: true, body: h('div', null, h('p', { class: 'dim sm' }, 'So siehst du, welche Stellen das Modell bei einer Frage bekommen würde.'), h('div', { class: 'row' }, q, h('button', { class: 'btn primary', onclick: los }, 'Suchen')), aus) }); setTimeout(() => q.focus(), 60);
  }
  function sammlung(b) {
    const liste = h('div'), stand = h('p', { class: 'dim sm' }), malen = async () => {
      const l = await doks(b.id); stand.textContent = l.length ? `${anzahl(l.length)}, ${l.reduce((s, d) => s + d.teile, 0).toLocaleString('de-DE')} Abschnitte` : 'Noch leer. Füge Dokumente hinzu, dann kannst du im Chat danach fragen.';
      liste.replaceChildren(...l.map(d => h('div', { class: 'zeile' }, h('span', null, d.url ? '🌐' : d.notiz ? '📝' : /\.pdf$/i.test(d.name) ? '📕' : '📄'), h('span', { class: 'zt' }, h('b', { class: 'vt' }, d.name), h('span', { class: 'dim sm' }, `${d.teile === 1 ? '1 Abschnitt' : d.teile + ' Abschnitte'} · ${fmtDate(d.ts)}`)), h('button', { class: 'ib', 'aria-label': 'Mehr', onclick: () => actionSheet(d.name, [
        { icon: 'eye', label: 'Text ansehen', fn: async () => { const t = (await DB.get('wissen', 't:' + d.id)).teile; openModal({ title: d.name, wide: true, body: h('div', null, t.slice(0, 60).map((x, i) => h('div', { class: 'fund' }, h('span', { class: 'dim sm' }, 'Abschnitt ' + (i + 1) + (x.s ? ', Seite ' + x.s : '')), h('div', { class: 'auszug sm' }, x.t))), t.length > 60 ? h('p', { class: 'dim sm' }, `und ${t.length - 60} weitere`) : null) }); } },
        d.url ? { icon: 'refresh', label: 'Webseite neu laden', fn: () => webseite(d.url) } : null, { icon: 'trash', label: 'Entfernen', danger: true, fn: async () => { await dokWeg(d); malen(); } }]) }, ic('dots')))));
    };
    const datei = h('input', { type: 'file', multiple: true, hidden: true, accept: 'application/pdf,.pdf,.docx,.xlsx,.pptx,' + DOKU, onchange: async e => {
      const fs = [...e.target.files]; e.target.value = ''; let gut = 0; const m = h('p', { class: 'row' }); stand.replaceWith(m);
      for (const [i, f] of fs.entries()) { m.replaceChildren(h('span', { class: 'spin' }), `${i + 1} von ${fs.length}: ${f.name}`); try { if (f.size > 60e6) throw new Error('Zu groß (max. 60 MB): ' + f.name); await ablegen(b.id, f.name, await lesen(f)); gut++; } catch (x) { toast(x.message); } }
      m.replaceWith(stand); if (gut) toast(gut === 1 ? '1 Dokument ist bereit' : gut + ' Dokumente sind bereit'); malen();
    } });
    const webseite = async url => { toast('Webseite wird gelesen …'); try { const t = await TOOLS.web_fetch.run({ url }, {}); await ablegen(b.id, url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 80), t, { url }); toast('Webseite ist bereit'); malen(); } catch (e) { toast(errText(e)); } };
    const dazu = () => actionSheet('Hinzufügen', [
      { icon: 'seite', label: 'Dateien (PDF, Word, Excel, PowerPoint, Text)', fn: () => datei.click() },
      { icon: 'notiz', label: 'Notizen', fn: async () => { const n = (await DB.all('notes')).sort((x, y) => y.ts - x.ts), an = new Set(); if (!n.length) return toast('Noch keine Notizen.'); openModal({ title: 'Notizen hinzufügen', body: h('div', { class: 'mlist' }, n.map(x => h('label', { class: 'mrow' }, h('input', { type: 'checkbox', onchange: e => (e.target.checked ? an.add(x) : an.delete(x)) }), x.title))), buttons: [{ label: 'Abbrechen' }, { label: 'Hinzufügen', primary: true, onClick: async () => { for (const x of an) try { await ablegen(b.id, x.title, x.text, { notiz: x.id }); } catch (e) { toast(e.message); } malen(); } }] }); } },
      { icon: 'globe', label: 'Webseite', fn: async () => { let u = await promptDialog('Webseite hinzufügen', '', 'Adresse der Seite'); if (!u) return; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; webseite(u); } },
      { icon: 'edit', label: 'Text eingeben', fn: () => { const t = h('input', { class: 'inp', placeholder: 'Name' }), x = h('textarea', { class: 'inp', style: { minHeight: '12rem', marginTop: '.6rem' }, placeholder: 'Text' }); openModal({ title: 'Text hinzufügen', wide: true, body: h('div', null, t, x), buttons: [{ label: 'Abbrechen' }, { label: 'Speichern', primary: true, onClick: async () => { if (!x.value.trim()) return false; await ablegen(b.id, t.value.trim() || 'Text vom ' + new Date().toLocaleDateString('de-DE'), x.value); malen(); } }] }); } },
    ]);
    malen();
    return h('div', { class: 'page' }, h('div', { class: 'page-in' }, h('div', { class: 'bkopf' }, h('button', { class: 'ib', title: 'Zurück', 'aria-label': 'Zurück zu den Sammlungen', onclick: () => { offen = null; render(); } }, ic('links', 20)), h('h2', { class: 'cname' }, b.emoji + ' ' + b.name), h('span', { class: 'sp' }), h('button', { class: 'ib', title: 'Mehr', 'aria-label': 'Mehr', onclick: () => actionSheet(b.name, [
      { icon: 'edit', label: 'Umbenennen', fn: async () => { const n = await promptDialog('Sammlung umbenennen', b.name); if (n) { b.name = n; await DB.put('wissen', b); render(); } } },
      { icon: 'trash', label: 'Sammlung löschen', danger: true, fn: async () => { if (!(await confirmDialog('Sammlung löschen?', `„${b.name}“ und alle Dokumente darin werden aus der App entfernt. Die Dateien auf dem Handy bleiben.`, 'Löschen'))) return; for (const d of await doks(b.id)) await dokWeg(d); await DB.del('wissen', b.id); offen = null; render(); } }]) }, ic('dots'))),
      h('div', { class: 'row knoepfe' }, h('button', { class: 'btn primary', onclick: dazu }, '＋ Hinzufügen'), h('button', { class: 'btn', onclick: () => suchtest(b) }, 'Suchtest'), h('button', { class: 'btn', onclick: async () => { const c = newChat(); c.wissen = [b.id]; renderPending(); } }, 'Fragen')), datei, stand, liste));
  }
  function seite() {
    if (offen) return sammlung(offen); const liste = h('div');
    (async () => { const l = await basen(), z = {}; for (const d of await DB.mit('wissen', 'd:')) z[d.basis] = (z[d.basis] || 0) + 1; liste.replaceChildren(...(l.length ? l.map(b => h('button', { class: 'zeile', onclick: () => { offen = b; render(); } }, h('span', { class: 'gross' }, b.emoji), h('span', { class: 'zt' }, h('b', null, b.name), h('span', { class: 'dim sm' }, anzahl(z[b.id] || 0))), ic('rechts', 16))) : [h('p', { class: 'dim pad' }, 'Noch keine Sammlung. Lege eine an, zum Beispiel „Normen“ oder „Anleitungen“.')])); })();
    return h('div', { class: 'page' }, h('div', { class: 'page-in' }, bkopf('wissen', h('button', { class: 'btn primary', onclick: async () => { const n = await promptDialog('Neue Sammlung', '', 'Ein klares Thema je Sammlung findet am besten.'); if (n) { offen = await neueBasis(n); render(); } } }, 'Neu')), h('p', { class: 'dim sm' }, 'Frage im Chat nach deinen eigenen Dokumenten. Die Suche läuft auf dem Handy, an das Modell gehen nur die passenden Auszüge. Die Antwort nennt ihre Quellen.'), liste));
  }
  return { seite, basen, waehlen, textMerken, sucheFuer, werkzeug, lesen, teilen, suchen, ablegen, neueBasis, woerter, zurueck: () => { if (!offen) return false; offen = null; render(); return true; } };
})();
