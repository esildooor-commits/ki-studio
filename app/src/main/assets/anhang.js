'use strict';
/* Bilder, Ton und Dokumente im Chat. Android liest die Dateien (Anhang.kt), PDF-Text holt pdf.js hier in der Seite.
   Passt ein Dokument nicht ins Kontextfenster, bekommt das Modell die Stellen, die am besten zur Frage passen. */

/* ===== Hinzufügen ===== */
async function anhangHolen(was) { zu(); S.ansicht = 'chat'; await DB.schreiben('offen', { ts: Date.now(), id: S.id, entwurf: S.entwurf, anhang: S.anhang }); N.senden({ t: 'anhang', was }); }
function plusBlatt() {
  if (S.lauf) return toast('Bitte zuerst stoppen.');
  const i = info() || {}, z = (b, t, text, was) => h('button', { class: 'zeile', onclick: () => (was === 'aufnahme' ? aufnehmen() : anhangHolen(was)) }, ic(b, 24), h('span', { class: 'dehn' }, h('b', null, t), text ? h('span', { class: 'kl dim' }, text) : null));
  blatt('Hinzufügen', h('div', null, z('kamera', 'Foto aufnehmen', '', 'kamera'), z('bild', 'Bild aus der Galerie', '', 'bild'), z('aufnahme', 'Aufnahme machen', 'Notiz oder Gespräch, wird gleich zu Text', 'aufnahme'), z('datei', 'Datei', 'PDF, Word, Excel, PowerPoint, Text' + (paketDa('hoeren') ? ', Audio, Video (Ton)' : i.ton ? ', Audio (bis 2 Minuten)' : ''), 'datei'),
    i.bilder === false ? h('div', { class: 'notiz' }, 'Dieses Modell kann keine Bilder ansehen, nur Text und Dokumente. Gemma 4 E2B und E4B können Bilder.') : i.bilder ? genauigkeit() : null));
}
const genauigkeit = () => wahl('bildBudget', 'Bildgenauigkeit', '„Genau“ schickt zusätzlich vier vergrößerte Ausschnitte mit. Das hilft bei kleiner Schrift, dauert aber etwa fünfmal so lange.', [[140, 'Schnell'], [280, 'Normal'], [1400, 'Genau']]);

/** Kommt von Android: start (wird gelesen), v (fertig), x (Fehler) */
async function anhangSagt(m) {
  if (m.start) { S.anhangLaedt++; S.ansicht = 'chat'; if (!chat()) neuerChat(); return zeichnen(); }
  try {
    if (m.x) throw new Error(m.x);
    if (m.v.art === 'pdf') await pdfLesen(m.v); else S.anhang.push(m.v);
    if (m.v.gekuerzt) toast('Von der Tondatei werden die ersten 2 Minuten benutzt. Mit der Spracherkennung geht jede Länge.');
  } catch (e) { S.anhangFehler = e.message + (e.cause ? ' | ' + e.cause : ''); toast(e.message || 'Die Datei lässt sich nicht lesen.'); }
  S.anhangLaedt = Math.max(0, S.anhangLaedt - 1); if (S.ansicht === 'chat') fussChat(); vorladen();
}
async function pdfLesen(v) {
  const lib = await import('./pdf.js'); lib.GlobalWorkerOptions.workerSrc = 'pdf.worker.js';
  let doc, auf; try { auf = lib.getDocument({ data: await (await fetch('/anhang/' + v.datei)).arrayBuffer(), useSystemFonts: false, verbosity: 0 }); doc = await auf.promise; } catch (e) { throw new Error(e?.name === 'PasswordException' ? 'Das PDF ist mit einem Passwort geschützt.' : 'Das PDF lässt sich nicht lesen.', { cause: e }); }
  const n = Math.min(doc.numPages, 500), s = [];
  for (let k = 1; k <= n; k++) { const p = await doc.getPage(k); let t = ''; for (const x of (await p.getTextContent()).items) if (x.str != null) t += x.str + (x.hasEOL ? '\n' : ''); s.push(t.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim()); p.cleanup(); }
  const text = s.map((t, k) => (t ? `[Seite ${k + 1}]\n${t}` : '')).filter(Boolean).join('\n\n'), seiten = doc.numPages; await auf.destroy();
  if (s.join('').length >= 25 * n) return void S.anhang.push({ art: 'text', name: v.name, text, seiten });
  if (info()?.bilder === false) throw new Error('Das PDF ist eingescannt und enthält keinen Text. Dafür brauchst du ein Modell, das Bilder kann.');
  const b = await N.ruf('pdfBilder', { datei: v.datei, max: 4 }); S.anhang.push(...b);
  toast(seiten > b.length ? `Das PDF ist eingescannt. Die ersten ${b.length} von ${seiten} Seiten kommen als Bild.` : 'Das PDF ist eingescannt und kommt als Bild.');
}

/* ===== Was das Modell davon bekommt ===== */
const medien = n => (n.a || []).flatMap(a => (a.art === 'bild' ? [{ art: 'bild', datei: a.datei, ...(a.genau ? { genau: true } : {}) }] : a.art === 'ton' ? a.teile.map(t => ({ art: 'ton', datei: t.datei, sek: t.sek })) : []));
const texte = l => (l || []).filter(a => a.art === 'text');
const medienTokens = l => medien({ a: l }).reduce((s, m) => s + (m.art === 'bild' ? (m.genau || S.st.bildBudget > 280 ? 1440 : S.st.bildBudget) : m.sek * 25) + 8, 0);
const fenster = () => { const i = info() || {}; return i.dynamisch === false && i.maxKontext ? i.maxKontext : S.st.kontext; };
/** So viele Zeichen Dokument passen neben Frage, Rolle und Antwort. Der Motor rechnet mit 3 Zeichen je Token, das ist vorsichtig. */
const platzZeichen = (frage, l) => { const k = fenster(); return Math.max(500, (k - Math.max(64, Math.min(S.st.laenge, k / 4)) - S.st.rolle.length / 3 - medienTokens(l) - 150) * 3 - frage.length); };

const STOPP = new Set('aber alle als also am an auch auf aus bei beim bis bitte da dann das dass dem den der des die dies diese dieser dieses doch du durch ein eine einem einen einer eines er es für gibt hat ich ihr im in ist ja kann kannst mein mich mir mit nach nicht noch nur ob oder sein sich sie sind so soll steht und uns unter vom von vor war was welche welcher welches wenn wer werden wie wir wird wo zu zum zur dokument datei text seite the and for what is are of to in'.split(' '));
const woerter = t => (t.toLowerCase().match(/[\p{L}\d]+(?:[.,-][\p{L}\d]+)*/gu) || []).filter(w => (w.length > 2 || /\d/.test(w)) && !STOPP.has(w)).map(w => (/\d/.test(w) ? w : w.slice(0, 6)));
function stuecke(t) {
  const a = []; let s = '', seite = '';
  const weiter = () => { if (s.trim()) a.push(s.trim()); s = ''; };
  for (let z of t.split('\n')) {
    const m = /^\[Seite \d+\]$/.exec(z); if (m) { weiter(); seite = z; s = z + '\n'; continue; }
    while (z.length > 900) { s += z.slice(0, 900); z = z.slice(900); weiter(); if (seite) s = seite + '\n'; }
    if (s.length + z.length > 900) { weiter(); if (seite) s = seite + '\n'; } s += z + '\n';
  }
  weiter(); return a;
}
/** Bewertet Textstücke nach der Frage (BM25): seltene Wörter zählen mehr, lange Stücke weniger */
function bewerten(st, frage) {
  const f = [...new Set(woerter(frage))], w = st.map(woerter), mittel = w.reduce((s, x) => s + x.length, 0) / (w.length || 1) || 1;
  const df = f.map(q => w.filter(x => x.includes(q)).length);
  return w.map(x => f.reduce((s, q, k) => { const tf = x.filter(y => y === q).length; return tf ? s + Math.log(1 + (st.length - df[k] + 0.5) / (df[k] + 0.5)) * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * x.length / mittel)) : s; }, 0));
}
/** Nimmt die besten Stücke in der Reihenfolge des Dokuments. schon: Nummern, die das Modell bereits kennt. */
function auszug(text, frage, grenze, schon = []) {
  if (!schon.length && text.length <= grenze) return { text, teil: 1, nr: [] };
  const st = stuecke(text), p = bewerten(st, frage), nr = new Set(); let frei = grenze;
  const nimm = k => { if (nr.has(k) || schon.includes(k) || st[k].length + 7 > frei) return; nr.add(k); frei -= st[k].length + 7; };
  const treffer = st.map((_, k) => k).filter(k => p[k] > 0).sort((a, b) => p[b] - p[a]), alles = /zusammenfass|fasse?\b.*zusammen|überblick|worum geht|wovon handelt/i.test(frage);
  if (schon.length) treffer.slice(0, 6).forEach(nimm);
  else if (treffer.length && !alles) { nimm(0); treffer.forEach(nimm); for (let k = 1; k < st.length && frei > 400; k++) nimm(k); }
  else { const n = Math.max(1, Math.floor(grenze / (text.length / st.length + 7))); for (let k = 0; k < n; k++) nimm(Math.floor(k * st.length / n)); } // gleichmäßig über das ganze Dokument
  const l = [...nr].sort((a, b) => a - b); let t = '';
  l.forEach((k, n) => { t += (n ? (l[n - 1] === k - 1 ? '\n' : '\n[…]\n') : '') + st[k]; });
  return { text: t, teil: t.length / text.length, nr: l };
}
/** Setzt den Text für das Modell zusammen: Dokumente zuerst, dann die Frage */
function modellText(c, n) {
  const neu = texte(n.a), frei = platzZeichen(n.t, n.a); let aus = '';
  if (neu.length) {
    const kurzZuerst = [...neu].sort((a, b) => a.text.length - b.text.length); let rest = frei - neu.length * 130;
    kurzZuerst.forEach((a, k) => { const x = auszug(a.text, n.t, Math.max(200, rest / (kurzZuerst.length - k))); a.teil = x.teil; a.nr = x.nr; a.x = x.text; rest -= x.text.length; });
    for (const a of neu) { aus += `${a.ton ? 'Abschrift der Tonaufnahme' : 'Dokument'} „${a.name}“${a.ton ? ' (automatisch erkannt, einzelne Wörter können falsch sein)' : ''}${a.teil < 1 ? ' (nur die passendsten Stellen)' : ''}:\n"""\n${a.x}\n"""\n\n`; delete a.x; }
  } else for (const a of c.n.flatMap(x => texte(x.a)).filter(a => a.teil < 1).slice(-2)) { // Nachfrage zu einem langen Dokument: passende neue Stellen nachreichen
    const x = auszug(a.text, n.t, Math.min(4500, frei * 0.3), a.nr); if (!x.nr.length) continue;
    a.nr = [...a.nr, ...x.nr]; aus += `Weitere Stellen aus „${a.name}“:\n"""\n${x.text}\n"""\n\n`;
  }
  return aus + n.t;
}
const STANDARD = { bild: 'Beschreibe, was auf dem Bild zu sehen ist.', ton: 'Schreibe die folgende Sprachaufnahme Wort für Wort auf.', text: 'Fasse das Dokument kurz zusammen.', abschrift: 'Fasse die Aufnahme kurz zusammen.' };

/* ===== Anzeige ===== */
const gross2 = a => (a.art === 'text' ? (a.ton ? dauer(a.sek) + ' min, als Text' : a.seiten ? a.seiten + (a.seiten === 1 ? ' Seite' : ' Seiten') : zahl(a.text.length / 1000, a.text.length < 1e4 ? 1 : 0) + 'k Zeichen') + (a.teil < 1 ? ` · Auszug ${Math.max(1, Math.round(a.teil * 100))} %` : '') : a.art === 'ton' ? Math.floor(a.sek / 60) + ':' + String(a.sek % 60).padStart(2, '0') + ' min' : '');
const chip = (a, weg) => h('div', { class: 'chip' + (a.art === 'bild' ? ' foto' : '') }, a.art === 'bild' ? h('button', { class: 'bildkn', 'aria-label': 'Bild ansehen', onclick: () => bildAnsehen(a) }, h('img', { src: a.vorschau, alt: a.name })) : h('button', { class: 'chipkn', disabled: a.art === 'ton', 'aria-label': 'Ansehen: ' + a.name, onclick: () => textAnsehen(a, !!weg) }, ic(a.art === 'ton' || a.ton ? 'ton' : 'datei', 22), h('span', { class: 'dehn' }, h('b', null, a.name), h('span', { class: 'kl dim' }, gross2(a)))), weg ? h('button', { class: 'chipweg', 'aria-label': 'Entfernen: ' + a.name, onclick: weg }, ic('zu', 15)) : null);
const bildAnsehen = a => blatt(a.name || 'Bild', h('img', { class: 'vollbild', src: '/anhang/' + a.datei, alt: a.name, onerror: e => { e.target.src = a.vorschau; } }));
/** Leiste über dem Eingabefeld, mit Hinweisen, bevor etwas schiefgeht */
function anhangLeiste() {
  if (!S.anhang.length && !S.anhangLaedt && !S.tonLaeuft.length) return null;
  const i = info() || {}, k = [], lang = texte(S.anhang).reduce((s, a) => s + a.text.length, 0);
  if (i.bilder === false && S.anhang.some(a => a.art === 'bild')) k.push('Dieses Modell kann keine Bilder ansehen. Wähle oben Gemma 4.');
  if (i.ton === false && S.anhang.some(a => a.art === 'ton')) k.push(paketDa('hoeren') ? 'Dieses Modell kann keinen Ton hören. Stelle in den Einstellungen „Audiodateien“ auf „In Text umwandeln“.' : 'Dieses Modell kann keinen Ton hören. Mit der Spracherkennung (unter „Modelle“) geht es mit jedem Modell.');
  const zuLang = lang > platzZeichen(S.entwurf, S.anhang), ziel = [8192, 16384, 32768].find(x => x > fenster() && (x * 0.75 - 700) * 3 >= lang) || 32768;
  return [h('div', { class: 'leiste' }, S.anhang.map(a => chip(a, () => { S.anhang = S.anhang.filter(x => x !== a); fussChat(); anhangPutzen(); })), tonChips(), S.anhangLaedt ? h('div', { class: 'chip dim' }, 'Wird gelesen …') : null),
    k.map(t => h('div', { class: 'notiz' }, t)),
    zuLang ? h('div', { class: 'notiz' }, 'Das passt nicht ganz ins Kontextfenster. Das Modell bekommt die Stellen, die am besten zu deiner Frage passen.', i.dynamisch !== false && ziel > fenster() ? h('div', { style: { marginTop: '.4rem' } }, kn(`Fenster auf ${zahl(ziel)} stellen`, () => { S.st.kontext = ziel; merken(); fussChat(); toast('Kontextfenster: ' + zahl(ziel) + '. Lesen dauert jetzt länger.'); }, 'klein')) : null) : null];
}
/** Android löscht alle Dateien, die in keinem Chat mehr vorkommen */
const anhangPutzen = () => N.ruf('anhangPutzen', { behalten: [...S.chats.flatMap(c => c.n), { a: S.anhang }].flatMap(n => [...medien(n).map(m => m.datei), ...(n.a || []).map(a => a.wav).filter(Boolean)]) }).catch(() => {});
