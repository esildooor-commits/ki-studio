'use strict';
/* Diktieren, Aufnahmen, Sprachbefehle und Vorlesen. Gerechnet wird in einem eigenen Android-Prozess (Sprache.kt),
   der sich nach dem Gebrauch beendet. Das Chat-Modell bleibt davon unberührt. */
const PAKETE = {
  hoeren: { name: 'Spracherkennung', groesse: 671607441, modell: 'Parakeet Ultra', text: 'Zum Diktieren und für Audiodateien (MP3, M4A, WAV, FLAC, OGG, WhatsApp-Sprachnachrichten). Versteht Deutsch und 24 weitere Sprachen, auch lange Aufnahmen.' },
  sprechen: { name: 'Vorlesestimme', groesse: 145295768, modell: 'Supertonic 3', text: 'Liest Antworten vor. Danach steht unter jeder Antwort ein Lautsprecher.' },
};
const STIMMEN = [[2, 'Frau 1 (am deutlichsten)'], [1, 'Frau 2'], [0, 'Frau 3'], [4, 'Frau 4'], [7, 'Mann 1'], [5, 'Mann 2']];
const paketDa = id => !!S.pakete[id]?.da, spracheAn = o => N.senden({ ...o, t: 'sprache' });
const tonMelden = () => N.senden({ t: 'ton', v: S.st.tonWeg, ruhe: S.st.sprachRuhe });

/* ===== Herunterladen ===== */
async function paketHolen(id) {
  const p = PAKETE[id]; if (S.lader) return toast('Es wird gerade schon etwas heruntergeladen.');
  if (await N.ruf('mobil') && !(await fragen('Über Mobilfunk herunterladen?', `Du bist nicht im WLAN. Der Download hat ${gross(p.groesse)} und kann dein Datenvolumen aufbrauchen.`, 'Trotzdem herunterladen'))) return;
  S.laderFehler = ''; S.lader = { name: p.name, paket: id, v: 'start' }; S.ansicht = 'modelle'; zu(); zeichnen(); $('.seite')?.scrollTo(0, 0);
  if (!(await N.ruf('paket', { id }))) toast('Es wird gerade schon etwas heruntergeladen.');
}
function paketFragen(id, wozu) { const p = PAKETE[id]; blatt(p.name + ' herunterladen?', h('div', null, h('p', null, wozu), h('p', { class: 'dim' }, `Einmal ${gross(p.groesse)}, am besten im WLAN. Danach läuft es ohne Internet und nur auf deinem Handy.`), h('div', { class: 'reihe', style: { justifyContent: 'flex-end', marginTop: '1rem' } }, kn('Abbrechen', zu), kn('Herunterladen', () => paketHolen(id), 'haupt')))); }
const paketKarten = () => Object.entries(PAKETE).filter(([id]) => S.lader?.paket !== id).map(([id, p]) => {
  const s = S.pakete[id] || {}, teil = !s.da && s.geladen > 1e6;
  return h('div', { class: 'karte' }, h('div', { class: 'reihe' }, h('b', { class: 'dehn' }, p.name), s.da ? h('span', { class: 'marke b' }, 'Bereit') : null), h('p', { class: 'kl dim' }, s.da ? `${p.modell}, ${gross(p.groesse)}. Lädt nur bei Gebrauch und gibt den Arbeitsspeicher danach frei.` : p.text),
    h('div', { class: 'reihe' }, s.da ? null : kn((teil ? 'Weiter herunterladen' : 'Herunterladen') + ' (' + gross(p.groesse - (teil ? s.geladen : 0)) + ')', () => paketHolen(id), 'klein'),
      s.da || teil ? kn(s.da ? 'Löschen' : 'Angefangenes löschen', async () => { if (S.hoert || S.tonLaeuft.length || S.liest) return toast('Die Sprachfunktion arbeitet gerade.'); if (s.da && !(await fragen(p.name + ' löschen?', `${gross(p.groesse)} werden vom Handy gelöscht. Du kannst sie später neu herunterladen.`, 'Löschen'))) return; spracheAn({ op: 'ende', i: 0 }); await new Promise(r => setTimeout(r, 500)); await N.ruf('paketWeg', { id }); await auffrischen(); zeichnen(); }, 'klein' + (s.da ? ' rot' : '')) : null));
});

/* ===== Text vom Mikrofon ===== */
const anfuegen = (a, b) => (!a || !b || /\s$/.test(a) ? a + b : a + ' ' + b);
/** Wendet die eigene Wortliste an („falsch = richtig“) und schreibt Leitungsquerschnitte richtig */
function korrigieren(t) {
  for (const z of S.st.worte.split('\n')) { const [a, b] = z.split('=').map(x => x.trim()); if (a && b) t = t.replace(new RegExp(`(?<![\\p{L}\\d])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\d])`, 'giu'), () => b); }
  return t.replace(/(\d)\s?x\s?(0,75|1,5|2,5)(?:2| Quadrat(?:millimeter)?)(?![\d\p{L}])/gu, '$1x$2 mm²');
}
const BEFEHLE = [
  ['Abschicken', /^(abschicken|senden|absenden|(nachricht|frage) (senden|abschicken|absenden))$/, 'schickt deine Nachricht ab'],
  ['Stopp', /^(stopp?|diktat (beenden|stoppen)|mikrofon aus)$/, 'beendet das Diktat'],
  ['Neue Zeile', /^neue zeile$/, 'beginnt eine neue Zeile'], ['Neuer Absatz', /^neuer absatz$/, 'lässt eine Zeile frei'],
  ['Satz löschen', /^(letzten )?satz löschen$/, 'entfernt den letzten Satz'], ['Alles löschen', /^alles löschen$/, 'leert das Textfeld'],
  ['Neuer Chat', /^(neuer|neuen) chat( öffnen| starten)?$/, 'beginnt einen neuen Chat, du kannst gleich weitersprechen'],
  ['Lies vor', /^((lies|lese)( das| die antwort| es)? vor|(antwort )?vorlesen)$/, 'liest die letzte Antwort vor'],
  ['Foto aufnehmen', /^(foto|bild) (aufnehmen|machen)$/, 'öffnet die Kamera'], ['Datei öffnen', /^datei (öffnen|auswählen|hinzufügen)$/, 'öffnet die Dateiauswahl'],
];
/** Trennt einen Befehl am Ende ab: „Prüfe Halle 3. Abschicken.“ */
function befehlSuchen(t) {
  if (!S.st.befehle) return null; const m = /^([\s\S]*?[.!?…]\s+)?([^.!?…]+)[.!?…]*$/.exec(t.trim()); if (!m) return null;
  const w = m[2].trim().toLowerCase().replace(/,/g, ''), b = BEFEHLE.find(x => x[1].test(w)); return b ? { was: b[0], davor: (m[1] || '').trim() } : null;
}
function diktieren() {
  if (S.hoert) return; if (!paketDa('hoeren')) return paketFragen('hoeren', 'Zum Diktieren braucht die App eine Spracherkennung.');
  if (S.tonLaeuft.length) return toast('Eine Aufnahme wird gerade umgewandelt. Bitte kurz warten.');
  still(); document.activeElement?.blur(); const i = N.nr(); S.ansicht = 'chat'; S.hoert = { i, art: 'diktat', fest: S.entwurf, vor: '', phase: 'Mikrofon startet …' }; spracheAn({ op: 'diktat', i, probe: S.probe }); zeichnen();
}
function aufnehmen() {
  if (S.hoert) return; if (!paketDa('hoeren')) return paketFragen('hoeren', 'Für Aufnahmen braucht die App eine Spracherkennung.');
  if (S.tonLaeuft.length) return toast('Eine Aufnahme wird gerade umgewandelt. Bitte kurz warten.');
  still(); zu(); const i = N.nr(); S.ansicht = 'chat'; S.hoert = { i, art: 'aufnahme', phase: 'Mikrofon startet …' }; spracheAn({ op: 'aufnahme', i, probe: S.probe }); zeichnen();
}
/** danach: was passiert, wenn der letzte Satz erkannt ist */
function zuhoerenEnde(danach) { const d = S.hoert; if (!d || d.endet) { if (d && danach) d.danach = danach; return; } d.endet = true; d.danach = danach; d.phase = 'Letzter Satz …'; spracheAn({ op: 'stopp', i: d.i }); fussChat(); }
function verwerfen() { const d = S.hoert; if (!d) return; S.hoert = null; spracheAn({ op: 'stopp', i: d.i, weg: true }); if (d.art === 'diktat') S.entwurf = d.anfang ?? S.entwurf; fussChat(); }
const diktatText = d => anfuegen(d.fest, d.vor);
function diktatZeigen() { const d = S.hoert, ta = $('#eingabe textarea'); if (!d || d.art !== 'diktat') return; S.entwurf = diktatText(d); if (ta) { ta.value = S.entwurf; ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, innerHeight * 0.35) + 'px'; ta.scrollTop = ta.scrollHeight; } }
function satzDazu(d, t) {
  t = korrigieren(t); d.vor = ''; const b = befehlSuchen(t); if (!b) { d.fest = anfuegen(d.fest, t); return diktatZeigen(); }
  if (b.davor) d.fest = anfuegen(d.fest, b.davor); toast('Befehl: ' + b.was);
  if (b.was === 'Neue Zeile') d.fest = d.fest.trimEnd() + '\n'; else if (b.was === 'Neuer Absatz') d.fest = d.fest.trimEnd() + '\n\n'; else if (b.was === 'Alles löschen') d.fest = '';
  else if (b.was === 'Satz löschen') d.fest = d.fest.trimEnd().replace(/(^|[.!?…]\s+|\n+)[^.!?…\n]+[.!?…]*$/, '$1').trimEnd();
  else if (b.was === 'Neuer Chat') { if (S.lauf) toast('Die Antwort läuft noch.'); else { d.fest = d.vor = S.entwurf = ''; d.anfang = ''; neuerChat(); } }
  else zuhoerenEnde({ Abschicken: abschicken, Stopp: null, 'Lies vor': letzteVorlesen, 'Foto aufnehmen': () => anhangHolen('kamera'), 'Datei öffnen': () => anhangHolen('datei') }[b.was]);
  diktatZeigen();
}

/* ===== Meldungen von Android ===== */
function spracheSagt(m) {
  const v = m.v || {}, d = S.hoert;
  if (S.liest?.i === m.i) return liestSagt(m.a, v);
  if (m.i < 0) return tonSagt(m.i, m.a, v);
  if (!d || d.i !== m.i) return;
  if (m.a === 'laedt' || m.a === 'bereit') { d.laedt = m.a === 'laedt'; pegelZeigen(); }
  else if (m.a === 'hoert') { d.phase = d.art === 'diktat' ? 'Sprich jetzt' : 'Aufnahme läuft'; d.anfang ??= d.fest; pegelZeigen(); }
  else if (m.a === 'pegel') { d.pegel = v.v; d.sek = v.sek; pegelZeigen(); }
  else if (m.a === 'vorlaeufig') { d.laedt = false; d.vor = korrigieren(v.v); diktatZeigen(); }
  else if (m.a === 'satz') { d.laedt = false; satzDazu(d, v.v); }
  else if (m.a === 'aus') { if (!d.endet) { d.endet = true; d.phase = 'Letzter Satz …'; fussChat(); } }
  else if (m.a === 'fertig') {
    if (d.art === 'diktat') { d.vor = ''; S.entwurf = d.fest; } S.hoert = null;
    if (d.art === 'aufnahme') { if (v.text) S.anhang.push({ art: 'text', ton: true, name: 'Aufnahme ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }), text: korrigieren(v.text), sek: v.sek, wav: v.datei }); else toast('In der Aufnahme war keine Sprache zu hören.'); }
    if (S.ansicht === 'chat') fussChat(); d.danach?.(); vorladen();
  } else if (m.a === 'fehler' || m.a === 'abbruch') {
    if (d.art === 'diktat') S.entwurf = diktatText(d); S.hoert = null; if (S.ansicht === 'chat') fussChat();
    if (m.a === 'fehler') { if (v.erlaubnis) blatt('Mikrofon erlauben', h('div', null, h('p', null, 'Android fragt nicht noch einmal. Schalte die Erlaubnis so ein: Berechtigungen, dann Mikrofon, dann „Nur während der Nutzung“.'), kn('Einstellungen öffnen', () => { zu(); N.senden({ t: 'erlaubnis' }); }, 'haupt'))); else toast(v.x); }
  }
}
/** Audiodateien: Android wandelt sie nacheinander um */
function tonSagt(i, a, v) {
  if (a === 'beginn') { S.tonLaeuft.push({ i, name: v.name, stand: 'Wartet …' }); S.ansicht = 'chat'; if (!chat()) neuerChat(); return zeichnen(); }
  const t = S.tonLaeuft.find(x => x.i === i); if (!t) return;
  if (a === 'laedt') t.stand = 'Erkennung lädt …'; else if (a === 'bereit') t.stand = 'Beginnt …'; else if (a === 'fortschritt') t.stand = v.gesamt > 0 ? Math.min(99, Math.round(v.sek / v.gesamt * 100)) + ' % in Text umgewandelt' : dauer(v.sek) + ' umgewandelt';
  if (!['fertig', 'fehler', 'abbruch'].includes(a)) { const e = $(`[data-ton="${i}"]`); if (e) e.textContent = t.stand; return; }
  S.tonLaeuft = S.tonLaeuft.filter(x => x !== t);
  if (a === 'fertig') { if (v.text) S.anhang.push({ art: 'text', ton: true, name: t.name, text: korrigieren(v.text), sek: v.sek }); else toast(`In „${t.name}“ ist keine Sprache zu hören.`); }
  if (a === 'fehler') { S.anhangFehler = v.x; toast(v.x); }
  if (S.ansicht === 'chat') fussChat(); vorladen();
}
const dauer = s => { const n = Math.round(s); return (n >= 3600 ? Math.floor(n / 3600) + ':' + String(Math.floor(n / 60) % 60).padStart(2, '0') : Math.floor(n / 60)) + ':' + String(n % 60).padStart(2, '0'); };

/* ===== Leiste beim Zuhören ===== */
function pegelZeigen() { const d = S.hoert, b = $('#pegel'); if (!d || !b) return; b.querySelector('i').style.width = Math.round((d.endet ? 0 : d.pegel || 0) * 100) + '%'; $('#hoerzeit').textContent = (d.sek != null && !d.endet ? dauer(d.sek) + ' · ' : '') + (d.laedt && !d.endet ? 'Sprich ruhig schon, die Erkennung lädt noch' : d.phase); }
function hoerLeiste() {
  const d = S.hoert; requestAnimationFrame(pegelZeigen);
  return h('div', { class: 'reihe', style: { gap: '.4rem', flexWrap: 'nowrap', marginLeft: '-.45rem' } }, ib('zu', d.art === 'diktat' ? 'Diktat verwerfen' : 'Aufnahme verwerfen', verwerfen), h('div', { class: 'dehn' }, h('div', { id: 'pegel', class: 'pegel' }, h('i')), h('div', { id: 'hoerzeit', class: 'kl dim z', role: 'status' }, d.phase)),
    h('button', { class: 'senden hell', 'aria-label': d.art === 'diktat' ? 'Fertig, Text prüfen' : 'Aufnahme beenden', disabled: d.endet, onclick: () => zuhoerenEnde() }, ic(d.art === 'diktat' ? 'haken' : 'halt', 22)),
    d.art === 'diktat' ? h('button', { class: 'senden', 'aria-label': 'Fertig und senden', disabled: d.endet || !!S.lauf, onclick: () => zuhoerenEnde(abschicken) }, ic('senden', 22)) : null);
}
const tonChips = () => S.tonLaeuft.map(t => h('div', { class: 'chip' }, ic('ton', 22), h('span', { class: 'dehn' }, h('b', null, t.name), h('span', { class: 'kl dim', 'data-ton': t.i }, t.stand)), h('button', { class: 'chipweg', 'aria-label': 'Abbrechen: ' + t.name, onclick: () => { spracheAn({ op: 'stopp', i: t.i, weg: true }); S.tonLaeuft = S.tonLaeuft.filter(x => x !== t); fussChat(); } }, ic('zu', 15))));

/** Abschrift oder Dokument ansehen. Vor dem Senden lässt sich der Text noch verbessern. */
function textAnsehen(a, aendern) {
  const f = h('textarea', { class: 'inp', style: { minHeight: '46dvh' }, 'aria-label': 'Text', value: a.text, readonly: !aendern, onchange: () => { a.text = f.value; fussChat(); } });
  blatt(a.name, h('div', null, a.wav ? h('audio', { controls: true, preload: 'metadata', src: '/anhang/' + a.wav, style: { width: '100%', marginBottom: '.6rem' } }) : null, f, h('div', { class: 'reihe', style: { marginTop: '.7rem' } }, kn('Kopieren', () => kopieren(f.value)), kn('Teilen', () => N.senden({ t: 'teilen', v: f.value })), aendern && a.ton ? kn('Als Nachricht einfügen', () => { S.entwurf = anfuegen(S.entwurf, f.value.replace(/^\[[\d:]+\] /gm, '')); S.anhang = S.anhang.filter(x => x !== a); zu(); fussChat(); }) : null)));
}

/* ===== Vorlesen ===== */
function still() { const l = S.liest; if (!l) return; S.liest = null; spracheAn({ op: 'stopp', i: l.i }); lautKnopf(); }
function vorlesen(n) {
  if (S.liest?.n === n) return still(); if (!paketDa('sprechen')) return paketFragen('sprechen', 'Zum Vorlesen braucht die App eine Stimme.');
  if (S.hoert) return toast('Das Mikrofon ist noch an.'); const saetze = sprechSaetze(n.t); if (!saetze.length) return toast('Hier gibt es nichts vorzulesen.');
  S.liest = { i: N.nr(), n }; spracheAn({ op: 'sprich', i: S.liest.i, saetze, sid: S.st.stimme, tempo: S.st.sprechTempo }); lautKnopf();
}
function letzteVorlesen() { const n = chat()?.n.filter(x => x.r === 'm' && x.t).at(-1); if (n) { if (S.liest?.n !== n) vorlesen(n); } else toast('Es gibt noch keine Antwort zum Vorlesen.'); }
function liestSagt(a, v) { if (a === 'fertig' || a === 'fehler' || a === 'abbruch') { S.liest = null; lautKnopf(); if (a === 'fehler') toast(v.x); } }
const lautBild = n => { const an = S.liest?.n === n, b = ib(an ? 'halt' : 'laut', an ? 'Vorlesen stoppen' : 'Vorlesen', () => vorlesen(n), an ? 'an' : ''); b.nachricht = n; b.classList.add('lautkn'); return b; };
const lautKnopf = () => document.querySelectorAll('.lautkn').forEach(b => b.replaceWith(lautBild(b.nachricht)));

/* ===== Einstellungen ===== */
function abschnittSprache() {
  const ta = h('textarea', { class: 'inp', style: { marginTop: '.5rem' }, 'aria-label': 'Wörter korrigieren', autocapitalize: 'off', value: S.st.worte, onchange: () => { S.st.worte = ta.value; merken(); } });
  return h('div', null, ein('Wörter korrigieren', null, 'Versteht die App ein Wort immer falsch? Schreibe pro Zeile: gehört = richtig.', ta),
    schalter('befehle', 'Sprachbefehle', 'Beim Diktieren führt die App diese Sätze aus, statt sie zu schreiben. Mach vorher eine kurze Pause.'),
    h('details', { class: 'genau', style: { margin: '0 0 .6rem' } }, h('summary', null, 'Alle Befehle zeigen'), h('ul', { style: { margin: '.3rem 0', paddingLeft: '1.2rem' } }, BEFEHLE.map(b => h('li', null, `„${b[0]}“ ${b[2]}`)))),
    wahl('tonWeg', 'Audiodateien', '„In Text umwandeln“ geht mit jedem Modell und jeder Länge. „Direkt an Gemma“ hört auch Geräusche, aber höchstens 2 Minuten.', [['text', 'In Text umwandeln'], ['modell', 'Direkt an Gemma']], tonMelden),
    auswahl('stimme', 'Stimme', null, STIMMEN), h('div', { class: 'reihe', style: { margin: '.6rem 0' } }, kn('Stimme anhören', () => vorlesen({ t: 'Hallo, so klingt meine Stimme. Der Schutzleiterwiderstand beträgt 0,18 Ω.' }), 'klein')),
    regler('sprechTempo', 'Sprechtempo', null, 0.7, 1.5, 0.05, v => zahl(v, 2) + '×'), schalter('autoLesen', 'Antworten automatisch vorlesen', 'Beginnt, wenn die Antwort fertig geschrieben ist. So bleibt das Modell schnell.'),
    auswahl('sprachRuhe', 'Sprachmodelle entladen', 'Je länger sie geladen bleiben, desto schneller startet das nächste Diktat. Sie brauchen etwa 0,8 GB Arbeitsspeicher.', [[0, 'Gleich nach Gebrauch'], [5, 'Nach 5 Minuten'], [30, 'Nach 30 Minuten']], tonMelden));
}
