'use strict';
/* KI Lokal: Oberfläche. Gerechnet wird im Android-Teil (Motor.kt), hier wird nur angezeigt und eingestellt.
   Während das Modell schreibt, wird bewusst selten und ohne Animation gezeichnet, denn die Anzeige teilt sich den Grafikchip mit dem Modell. */

/* ===== Helfer ===== */
const $ = s => document.querySelector(s), uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function h(tag, at, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(at || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'html') el.innerHTML = v; else if (k === 'value') el.value = v; else if (k === 'checked' || k === 'disabled') el[k] = !!v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style') Object.assign(el.style, v); else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c);
  return el;
}
const BILD = {
  chat: 'M4 5h16v11H9l-5 4z', box: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9', tempo: 'M4 18a8 8 0 1 1 16 0M12 18l4-6', regler: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', menu: 'M4 7h16M4 12h16M4 17h16', plus: 'M12 5v14M5 12h14',
  senden: 'M12 19V5M6 11l6-6 6 6', halt: 'M8 8h8v8H8z', kopie: 'M9 9h10v11H9zM5 15V4h10', teilen: 'M12 3v12M8 7l4-4 4 4M5 13v7h14v-7', neu: 'M20 11a8 8 0 1 0-2 6M20 5v6h-6', stift: 'M4 20l4-1L19 8l-3-3L5 16z', weg: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', zu: 'M6 6l12 12M18 6L6 18', lampe: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.600 10.800c.7.6 1.100 1.400 1.100 2.200h5c0-.8.4-1.600 1.100-2.200A6 6 0 0 0 12 3z', ab: 'M6 9l6 6 6-6',
  kamera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z', bild: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 8.500v.01', datei: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5', ton: 'M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2', punkte: 'M12 5v.01M12 12v.01M12 19v.01', nadel: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  mikro: 'M12 3.500a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM6 11v.5a6 6 0 0 0 12 0V11M12 17.500V21M9 21h6', laut: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11', haken: 'M5 12.500l4.500 4.500L19 7.500', aufnahme: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
};
const ic = (n, g = 21) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: g, height: g, fill: n === 'halt' ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': n === 'punkte' ? 2.8 : 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', BILD[n]); s.append(p); return s; };
/** Punkte sind Linien ohne Länge, deshalb dicker */
const kn = (t, fn, art = '') => h('button', { class: 'kn ' + art, onclick: fn }, t);
const ib = (n, t, fn, art = '') => h('button', { class: 'ib ' + art, title: t, 'aria-label': t, onclick: fn }, ic(n));
const zahl = (n, k = 0) => Number(n || 0).toLocaleString('de-DE', { minimumFractionDigits: k, maximumFractionDigits: k });
const tempo = n => zahl(n, n >= 100 ? 0 : 1), sek = ms => zahl(ms / 1000, 1) + ' s';
const gross = n => (n >= 1e9 ? zahl(n / 1e9, 2) + ' GB' : zahl(n / 1e6) + ' MB');
function toast(t) { $('#toast')?.remove(); const e = h('div', { id: 'toast', role: 'status' }, t); document.body.append(e); setTimeout(() => e.remove(), 3500); }
function blatt(titel, inhalt, links) {
  zu(); const k = h('div', { id: 'lage', onclick: e => { if (e.target === k) zu(); } }, h('div', { class: 'blatt' + (links ? ' links' : ''), role: 'dialog', 'aria-label': titel }, h('header', null, h('h3', null, titel), ib('zu', 'Schließen', zu)), h('div', { class: 'koerper' }, inhalt)));
  document.body.append(k); return k;
}
const zu = () => { $('#lage')?.remove(); };
const fragen = (t, text, ja) => new Promise(res => { let ok = false; const k = blatt(t, h('div', null, h('p', null, text), h('div', { class: 'reihe', style: { justifyContent: 'flex-end', marginTop: '1rem' } }, kn('Abbrechen', () => k.remove()), kn(ja, () => { ok = true; k.remove(); }, 'haupt')))); new MutationObserver((_, o) => { if (!k.isConnected) { o.disconnect(); res(ok); } }).observe(document.body, { childList: true }); });

const eingeben = (t, wert, ja) => new Promise(res => {
  let aus = null; const f = h('input', { class: 'inp', value: wert, maxlength: 80, 'aria-label': t, onkeydown: e => { if (e.key === 'Enter') fertig(); } }), fertig = () => { aus = f.value.trim() || null; k.remove(); };
  const k = blatt(t, h('div', null, f, h('div', { class: 'reihe', style: { justifyContent: 'flex-end', marginTop: '1rem' } }, kn('Abbrechen', () => k.remove()), kn(ja, fertig, 'haupt'))));
  new MutationObserver((_, o) => { if (!k.isConnected) { o.disconnect(); res(aus); } }).observe(document.body, { childList: true }); f.focus(); f.select();
});

/* ===== Verbindung zu Android ===== */
const N = (() => {
  let nr = 0; const warten = new Map(), P = window.KIPort;
  const senden = o => P?.postMessage(JSON.stringify(o));
  if (P) P.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'ret') { const w = warten.get(m.i); warten.delete(m.i); if (w) m.x ? w[1](new Error(m.x)) : w[0](m.v); } else ({ motor: motorSagt, lader: laderSagt, anhang: anhangSagt, sprache: spracheSagt, sichtbar: m => { S.sichtbar = m.v; if (m.v) { DB.schreiben('offen', null); zeichnen(); } }, geteilt: m => { S.ansicht = 'chat'; S.entwurf = m.v; zeichnen(); }, sicherung: m => einspielen(m.v) })[m.t]?.(m); };
  return { da: !!P, senden, nr: () => ++nr, ruf: (op, a = {}) => new Promise((r, x) => { const i = ++nr; warten.set(i, [r, x]); senden({ ...a, t: 'ruf', op, i }); }) };
})();

/* ===== Speicher und Zustand ===== */
const DB = {
  auf() { return new Promise((r, x) => { const q = indexedDB.open('ki-lokal', 1); q.onupgradeneeded = () => { q.result.createObjectStore('kv'); q.result.createObjectStore('chats', { keyPath: 'id' }); }; q.onsuccess = () => { this.d = q.result; r(); }; q.onerror = () => x(q.error); }); },
  q(r) { return new Promise((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); }); },
  s(n, m) { return this.d.transaction(n, m).objectStore(n); },
  lesen: k => DB.q(DB.s('kv').get(k)), schreiben: (k, v) => DB.q(DB.s('kv', 'readwrite').put(v, k)),
  chats: () => DB.q(DB.s('chats').getAll()), chat: c => DB.q(DB.s('chats', 'readwrite').put(c)), chatWeg: id => DB.q(DB.s('chats', 'readwrite').delete(id)), leeren: () => DB.q(DB.s('chats', 'readwrite').clear()),
};
const VORGABE = { datei: '', werk: 'cpu', turbo: 'aus', kontext: 4096, kerne: 4, bildWerk: 'cpu', bildBudget: 280, je: {}, temperatur: 0.7, topK: 40, topP: 0.95, laenge: 1024, strafe: 1, seed: 0, denken: false, budget: 512, rolle: 'Du bist ein hilfreicher Assistent. Antworte auf Deutsch, klar und kurz. Wenn du etwas nicht sicher weißt, sag das.', thema: 'auto', schrift: 16, schriftChat: 16, schriftArt: 'system', schriftDicke: 400, zeilen: 1.5, zeilenEnde: 'trennen', symbole: true, ruhe: 10,
  worte: 'ACD = RCD\nDGU Vorschrift = DGUV Vorschrift\nTNC = TN-C\nTNS = TN-S\nTNCS = TN-C-S\nNotaus = Not-Aus', befehle: true, stimme: 2, sprechTempo: 1, autoLesen: false, tonWeg: 'text', sprachRuhe: 5 };
const S = { st: { ...VORGABE }, chats: [], id: null, ansicht: 'chat', entwurf: '', modelle: [], teile: [], frei: 0, zwischen: 0, lader: null, motor: { datei: '', gpu: false, kontext: 0, merkmale: {} }, lauf: null, messungen: [], geraet: {}, sichtbar: true, fest: true, info: {}, anhang: [], anhangLaedt: 0, pakete: {}, hoert: null, tonLaeuft: [], liest: null };
/** Motor-Einstellungen gelten je Modell: Beim Wechsel stellt sich die App von selbst um */
const JE = ['werk', 'turbo', 'kontext', 'kerne', 'bildWerk'], nur = o => Object.fromEntries(JE.map(k => [k, o[k]]));
const merken = () => { if (S.st.datei) S.st.je[S.st.datei] = nur(S.st); return DB.schreiben('st', S.st); };
function umstellen(datei) { if (S.st.datei) S.st.je[S.st.datei] = nur(S.st); S.st.datei = datei; Object.assign(S.st, nur(VORGABE), S.st.je[datei] || {}); return merken(); }
const chat = () => S.chats.find(c => c.id === S.id);
const modell = () => S.modelle.find(m => m.datei === S.st.datei);
const info = d => S.info[d || S.st.datei];
async function infoHolen(d) { if (!d || S.info[d]) return S.info[d]; try { S.info[d] = await motorFrage({ op: 'info', datei: d }); } catch (e) { S.info[d] = { fehler: e.message }; } return S.info[d]; }

const EMPFOHLEN = [
  { name: 'Gemma 4 E2B', repo: 'litert-community/gemma-4-E2B-it-litert-lm', datei: 'gemma-4-E2B-it.litertlm', groesse: 2.48e9, marke: 'Empfohlen', text: 'Dein Alltagsmodell: schnell, gutes Deutsch, versteht Bilder und Ton und kann nachdenken.' },
  { name: 'Gemma 4 E4B', repo: 'litert-community/gemma-4-E4B-it-litert-lm', datei: 'gemma-4-E4B-it.litertlm', groesse: 3.49e9, marke: 'Klüger, langsamer', text: 'Für schwierige Fragen, Bilder und Ton. Etwa halb so schnell und braucht viel Arbeitsspeicher.' },
  { name: 'LFM3 1.7B', repo: 'litert-community/LFM3-1.7B-LiteRT', datei: 'LFM3-1.7B_mixed_int4_ekv4096.litertlm', groesse: 1.44e9, marke: 'Klein, nur Text', text: 'Braucht am wenigsten Speicher. Macht im Deutschen mehr Fehler als Gemma und weiß weniger, mit „Denken“ wird es besser.' },
];

/* ===== Motor ===== */
const fragenOffen = new Map();
/** Die Teile für Bilder und Ton werden nur geladen, wenn der Chat sie braucht */
const braucht = art => [...(chat()?.n || []), { a: S.anhang }].some(n => n.a?.some(a => a.art === art));
const aufbau = (a = {}) => ({ datei: S.st.datei, werk: S.st.werk, kerne: S.st.kerne, kontext: S.st.kontext, turbo: S.st.turbo, bild: braucht('bild') && info()?.bilder ? S.st.bildWerk : '', budget: Math.min(280, S.st.bildBudget), ton: braucht('ton') && !!info()?.ton, ...a });
function motorFrage(o) { return new Promise((r, x) => { const i = N.nr(); fragenOffen.set(i, [r, x]); N.senden({ ...o, t: 'motor', i }); }); }
function motorSagt(m) {
  const v = m.v || {}, f = fragenOffen.get(m.i);
  if (m.a === 'tot') return motorTot(m);
  if (m.a === 'geladen') { S.motor = { ...v }; S.motorBau = S.bauNeu; S.info[v.datei] ??= v.merkmale; kopf(); }
  if (f && m.a === 'notiz') { S.notizVor = v; return; } // kam schon beim Vorladen, wird bei der nächsten Antwort gezeigt
  if (f) { if (m.a === 'fertig') { fragenOffen.delete(m.i); f[0](v); } else if (m.a === 'fehler' || m.a === 'abbruch') { fragenOffen.delete(m.i); f[1](new Error(v.x || 'Abgebrochen')); } return; }
  const L = S.lauf; if (!L || L.i !== m.i) return;
  L.sagt(m.a, v);
}
function motorTot(m) {
  S.motorBau = null; S.motor = { datei: '', gpu: false, kontext: 0, merkmale: {} };
  for (const [i, f] of fragenOffen) { fragenOffen.delete(i); f[1](new Error('Der Rechenteil wurde beendet.')); }
  if (S.lauf) S.lauf.sagt('tot', m.v || {}); else kopf();
}
const gleich = (a, b) => a && a.datei === b.datei && JE.every(k => k === 'bildWerk' || a[k] === b[k]) && (!b.bild || (a.bild === b.bild && a.budget === b.budget)) && (a.ton || !b.ton);
const geladenIst = d => !!S.motor.datei && S.motor.datei === (d || S.st.datei);
/** Lädt das Modell schon beim Antippen des Eingabefelds. Klappt das nicht, meldet es erst die nächste Frage. */
async function vorladen(laut) {
  const m = aufbau(), k = JSON.stringify(m); if (!modell() || S.lauf || S.vor || (laut !== true && S.vorNicht === k) || (geladenIst() && gleich(S.motorBau, m))) return;
  S.vor = true; S.bauNeu = m; kopf(); try { await motorFrage({ op: 'laden', m }); if (laut === true) toast(modell().name + ' ist geladen'); } catch (e) { S.vorNicht = k; if (laut === true) toast(e.message); } S.vor = false; kopf();
}
const auftragSenden = (o, sagt) => { const i = N.nr(); S.lauf = { i, sagt, art: o.op, t0: Date.now() }; S.bauNeu = o.m; N.senden({ ...o, t: 'motor', i }); };
function stoppen() { if (!S.lauf) return; S.lauf.stoppt = true; N.senden({ t: 'motor', op: 'stopp', i: 0 }); if (S.lauf.stand) S.lauf.stand('Wird gestoppt …'); fussChat(); }
function entladen() { if (S.lauf) return toast('Bitte zuerst stoppen.'); N.senden({ t: 'motor', op: 'ende', i: 0 }); }
/** Erst wenn der Rechenteil wirklich beendet ist, gibt Android die gelöschten Dateien frei */
async function motorAus() { if (!S.motor.datei) return; entladen(); for (let k = 0; k < 40 && S.motor.datei; k++) await new Promise(r => setTimeout(r, 100)); }

/* ===== Chat ===== */
function neuerChat() { const c = chat(); if (c && !c.n.length) { S.ansicht = 'chat'; return zeichnen(); } S.anhang = S.id && !S.anhangLaedt ? [] : S.anhang; const x = { id: uid(), titel: 'Neuer Chat', ts: Date.now(), n: [] }; S.chats.unshift(x); S.id = x.id; S.ansicht = 'chat'; S.fest = true; zeichnen(); }
const sichern = c => { c.ts = Date.now(); return DB.chat(c); };
/** Verlauf fürs Modell: nur echter Text, gleiche Rollen hintereinander zusammengefasst */
function verlauf(c, bis) {
  const a = []; for (const n of c.n.slice(0, bis)) { const t = n.mt ?? n.t, x = medien(n); if (!t && !x.length) continue; const l = a.at(-1); if (l && l.r === n.r) { l.t += '\n\n' + t; if (x.length) l.a = [...(l.a || []), ...x]; } else a.push({ r: n.r, t, ...(x.length ? { a: x } : {}) }); }
  while (a.length && a[0].r !== 'u') a.shift(); if (a.at(-1)?.r === 'u') a.pop(); return a;
}
const ohneModell = () => { if (modell()) return false; S.ansicht = 'modelle'; zeichnen(); toast('Lade zuerst ein Modell herunter.'); return true; };
function abschicken() {
  const l = S.anhang, t = S.entwurf.trim() || STANDARD[l[0]?.ton ? 'abschrift' : l[0]?.art] || ''; if (!t || S.lauf || S.hoert) return;
  if (S.anhangLaedt) return toast('Die Datei wird noch gelesen.'); if (S.tonLaeuft.length) return toast('Die Aufnahme wird noch in Text umgewandelt.'); still();
  if (ohneModell()) return; const i = info() || {};
  if (i.bilder === false && l.some(a => a.art === 'bild')) return toast('Dieses Modell kann keine Bilder ansehen.');
  if (i.ton === false && l.some(a => a.art === 'ton')) return toast('Dieses Modell kann keinen Ton hören.');
  if (!chat()) neuerChat();
  const c = chat(), n = { r: 'u', t, ts: Date.now() }; if (l.length) n.a = l; for (const a of l) if (a.art === 'bild') a.genau = S.st.bildBudget > 280;
  const mt = modellText(c, n); if (mt !== t) n.mt = mt;
  c.n.push(n); if (c.n.length === 1 && !c.eigen) c.titel = (S.entwurf.trim() || l[0].name).replace(/\s+/g, ' ').slice(0, 60);
  S.entwurf = ''; S.anhang = []; S.fest = true; sichern(c); antworten(c);
}
function antworten(c) {
  if (ohneModell()) return;
  const f = c.n.length - 1, st = S.st, a = { r: 'm', t: '', d: '', ts: Date.now(), m: modell().name }; c.n.push(a);
  if (S.notizVor) { a.notiz = S.notizVor.v; a.genau = S.notizVor.d; S.notizVor = null; }
  const k = { rolle: st.rolle, temperatur: st.temperatur, topK: st.topK, topP: st.topP, seed: st.seed, laenge: st.laenge, strafe: st.strafe, denken: st.denken, budget: st.budget };
  let uhr = 0, phase = S.vor ? 'Modell wird geladen …' : 'Startet …'; const el = () => $('#live');
  const stand = t => { phase = t; const s = $('#stand'); if (s) s.textContent = t; };
  const ende = () => { clearInterval(uhr); S.lauf = null; if (!a.t && !a.d && !a.fehler && !a.notiz) c.n.splice(c.n.indexOf(a), 1); sichern(c); if (S.ansicht === 'chat') zeichnen(); else kopf(); if (st.autoLesen && a.t && !a.fehler && !a.halt && S.id === c.id && paketDa('sprechen') && !S.hoert) vorlesen(a); };
  auftragSenden({ op: 'chat', m: aufbau(), k, verlauf: verlauf(c, f), text: c.n[f].mt ?? c.n[f].t, a: medien(c.n[f]) }, (was, v) => {
    if (was === 'stand') { stand(v.v === 'laedt' ? (modell()?.zwischen > 1e6 ? 'Modell wird geladen …' : 'Modell wird geladen, beim ersten Mal dauert das länger …') : v.v === 'sieht' ? 'Sieht sich deinen Anhang an …' : c.n[f].mt ? 'Liest das Dokument …' : 'Liest deine Nachricht …'); S.lauf.phase = v.v; if (v.v === 'laedt') { S.motor.datei = ''; kopf(); } }
    else if (was === 'geladen') stand('Modell ist bereit …');
    else if (was === 'notiz') { a.notiz = v.v; a.genau = v.d; zeichnen(); }
    else if (was === 'neu') { if (v.bild) { S.st.bildWerk = v.bild; merken(); S.bauNeu = aufbau(); } a.t = a.d = ''; a.notiz = v.v; a.genau = v.d; zeichnen(); }
    else if (was === 'text') {
      a.t += v.v || ''; a.d += v.d || ''; const e = el(); if (!e || S.id !== c.id) return;
      $('#stand')?.remove(); if (v.v) liveSetzen(c, a); if (v.d) { const d = e.querySelector('.denk'); d.hidden = false; d.querySelector('div').append(v.d); }
      if (S.fest) runter();
    }
    else if (was === 'fertig') { a.w = v; if (v.t != null) { if (st.denken && !a.d) a.d = a.t.slice(0, -v.t.length).replace(/<\/?think>/g, '').trim(); a.t = v.t; delete v.t; } if (!a.t && !a.d) a.fehler = 'Das Modell hat nichts geantwortet. Versuche es noch einmal oder formuliere anders.'; S.motor.belegt = v.belegt; ende(); }
    else if (was === 'abbruch') { a.halt = true; ende(); }
    else if (was === 'fehler') { a.fehler = v.x; a.genau = v.d; ende(); }
    else if (was === 'tot') { if (v.gewollt) a.halt = true; else { a.fehler = totText(v.grund); a.tot = true; if (c.n.some(x => x.a?.some(y => y.art === 'bild')) && S.st.bildWerk === 'gpu' && v.grund !== 'speicher') { S.st.bildWerk = 'cpu'; merken(); a.fehler = 'Der Grafiktreiber ist beim Bild abgestürzt. Bilder rechnet ab jetzt der Prozessor. Tippe auf „Noch einmal“.'; } } ende(); }
  });
  S.lauf.stand = stand; S.lauf.chat = c.id; zeichnen();
  uhr = setInterval(() => { const s = $('#stand'); if (s && S.sichtbar) s.textContent = phase + ' ' + Math.round((Date.now() - S.lauf.t0) / 1000) + ' s'; }, 1000);
}
const totText = g => (g === 'speicher' ? 'Android hat das Modell beendet, weil der Arbeitsspeicher knapp war. Schließe andere Apps, stelle das Kontextfenster kleiner oder nimm ein kleineres Modell.' : 'Der Rechenteil ist abgestürzt, meistens liegt das am Grafiktreiber. Deine Chats sind sicher.');
function nochmal(c) { if (S.lauf || ohneModell()) return; while (c.n.length && c.n.at(-1).r !== 'u') c.n.pop(); if (c.n.length) antworten(c); }
/** Antwort mit Formeln, Tabellen und Worttrennung */
function gesetzt(t) { const e = h('div', { class: 'md' }); setzen(e, t); return e; }
function setzen(e, t) { e.lang = textSprache(t); e.innerHTML = md(t, !S.st.symbole); silben(e); }
let liveUhr = 0, liveDauer = 0;
/** Während das Modell schreibt, wird der Text höchstens achtmal je Sekunde neu gesetzt, bei langen Antworten seltener. So bleibt die Rechenzeit beim Modell. */
function liveSetzen(c, a) {
  if (!liveUhr) liveUhr = setTimeout(() => { liveUhr = 0; const e = $('#live .md'); if (!e || !S.lauf || S.id !== c.id) return; const t0 = performance.now(); setzen(e, a.t); if (S.fest) runter(); liveDauer = performance.now() - t0; }, Math.max(120, liveDauer * 12));
}
const runter = () => { const f = $('#faden'); if (f) f.scrollTop = f.scrollHeight; };

function nachricht(c, n, i) {
  const letzte = i === c.n.length - 1, live = letzte && S.lauf?.chat === c.id;
  if (n.r === 'u') return h('div', { class: 'n u' }, n.a?.length ? h('div', { class: 'leiste' }, n.a.map(a => chip(a))) : null, h('div', { class: 'blase' }, n.t), h('div', { class: 'taten' }, ib('kopie', 'Kopieren', () => kopieren(n.t)), S.lauf ? null : ib('stift', 'Bearbeiten', async () => { if (i < c.n.length - 2 && !(await fragen('Nachricht bearbeiten?', 'Alles, was danach kommt, wird entfernt.', 'Bearbeiten'))) return; c.n.length = i; S.entwurf = n.t; S.anhang = n.a || []; await sichern(c); zeichnen(); $('#eingabe textarea')?.focus(); })), letzte && !S.lauf ? kn('Antwort holen', () => antworten(c), 'klein') : null);
  const denk = h('details', { class: 'denk' }, h('summary', null, 'Denkprozess'), h('div', null, n.d || '')); denk.hidden = !n.d;
  const genau = n.genau ? h('details', { class: 'genau' }, h('summary', null, 'Einzelheiten'), n.genau) : null;
  const fehl = n.fehler ? h('div', { class: 'fehl' }, h('div', null, n.fehler), genau, letzte && !S.lauf ? h('div', { class: 'reihe', style: { marginTop: '.6rem' } }, kn('Noch einmal', () => nochmal(c), 'klein'), S.st.werk === 'gpu' && S.st.turbo !== 'aus' && n.tot ? kn('Ohne Turbo', () => { S.st.turbo = 'aus'; merken(); nochmal(c); }, 'klein') : null, S.st.werk === 'gpu' ? kn('Mit Prozessor', () => { S.st.werk = 'cpu'; merken(); nochmal(c); }, 'klein') : null) : null) : null;
  return h('div', { class: 'n m', id: live ? 'live' : null }, n.notiz ? h('div', { class: 'notiz' }, n.notiz, n.fehler ? null : genau) : null, denk,
    live ? h('div', null, gesetzt(n.t), n.t || n.d ? null : h('div', { class: 'stand', id: 'stand' }, S.vor ? 'Modell wird geladen …' : 'Startet …')) : gesetzt(n.t), fehl,
    live ? null : [n.w ? h('button', { class: 'werte', onclick: () => werteBlatt(n) }, kurz(n.w) + (n.halt ? ' · gestoppt' : '')) : n.halt ? h('div', { class: 'werte' }, 'Gestoppt') : null,
      n.w?.weg ? h('div', { class: 'kl dim' }, `${n.w.weg} ältere Nachrichten passten nicht mehr ins Kontextfenster.`) : null,
      n.w?.ende === 'max_tokens' ? h('div', { class: 'kl dim' }, 'Abgeschnitten: Das Kontextfenster ist voll.') : n.w && n.w.geschrieben >= S.st.laenge ? h('div', { class: 'kl dim' }, 'Abgeschnitten: Die eingestellte Antwortlänge ist erreicht.') : null,
      n.t ? h('div', { class: 'taten' }, ib('kopie', 'Kopieren', () => kopieren(n.t)), ib('teilen', 'Teilen', () => N.senden({ t: 'teilen', v: n.t })), lautBild(n), letzte && !S.lauf ? ib('neu', 'Neu antworten', () => nochmal(c)) : null) : null]);
}
const kurz = w => [w.schreibTempo ? tempo(w.schreibTempo) + ' Tok/s' : null, w.geschrieben ? zahl(w.geschrieben) + ' Tokens' : null, w.erstes >= 0 ? 'erstes Wort ' + sek(w.erstes) : null].filter(Boolean).join(' · ');
const kopieren = t => { N.senden({ t: 'kopieren', v: t }); toast('Kopiert'); };
function werteBlatt(n) {
  const w = n.w, z = (a, b) => h('div', { class: 'ein' }, h('div', { class: 'kopfz' }, h('span', { class: 'dim' }, a), h('b', { class: 'z' }, b)));
  blatt('Messwerte', h('div', null, z('Modell', n.m || ''), z('Rechenwerk', w.gpu ? 'Grafikchip' : 'Prozessor' + (w.kerne ? ', ' + w.kerne + ' Kerne' : '')), w.turbo ? z('Turbo', { auto: 'Automatisch', an: 'An', aus: 'Aus' }[w.turbo]) : null, z('Schreiben', tempo(w.schreibTempo) + ' Tok/s'), z('Lesen', tempo(w.leseTempo) + ' Tok/s'), z('Neu gelesen', zahl(w.gelesen) + ' Tokens'), z('Geschrieben', zahl(w.geschrieben) + ' Tokens'), z('Erstes Wort nach', sek(w.erstes)), z('Gesamtzeit', sek(w.ms)), z('Kontextfenster', zahl(w.belegt) + ' von ' + zahl(w.kontext)),
    h('p', { class: 'kl dim' }, w.weiter ? 'Der Verlauf war noch geladen, gelesen wurde nur deine neue Nachricht.' : 'Der ganze Verlauf wurde neu gelesen. Bei der nächsten Frage im selben Chat geht es schneller.')));
}
function chatListe() {
  const l = S.chats.filter(c => c.n.length).sort((a, b) => b.ts - a.ts), oben = l.filter(c => c.oben), rest = l.filter(c => !c.oben);
  const zeile = c => h('div', { class: 'reihe', style: { flexWrap: 'nowrap', gap: 0 } }, h('button', { class: 'zeile dehn' + (c.id === S.id ? ' an' : ''), onclick: () => { if (S.id !== c.id) S.anhang = []; S.id = c.id; S.ansicht = 'chat'; S.fest = true; zu(); zeichnen(); } }, c.oben ? h('span', { class: 'nadel' }, ic('nadel', 17)) : null, h('span', { class: 'dehn' }, h('b', null, c.titel), h('span', { class: 'kl dim' }, new Date(c.ts).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })))), ib('punkte', 'Mehr zu: ' + c.titel, () => chatMenue(c)));
  blatt('Chats', h('div', null, kn('＋ Neuer Chat', () => { if (S.lauf) return toast('Bitte zuerst stoppen.'); zu(); neuerChat(); }, 'haupt'), l.length ? null : h('p', { class: 'dim' }, 'Noch keine Chats.'),
    oben.length ? [h('h3', { class: 'gruppe' }, 'Angepinnt'), oben.map(zeile)] : null, rest.length ? [h('h3', { class: 'gruppe' }, oben.length ? 'Weitere' : 'Letzte'), rest.map(zeile)] : null), true);
}
function chatMenue(c) {
  const z = (b, t, fn, art = '') => h('button', { class: 'zeile ' + art, onclick: fn }, ic(b, 22), h('span', { class: 'dehn' }, h('b', null, t)));
  blatt(c.titel, h('div', null,
    z('stift', 'Umbenennen', async () => { const t = await eingeben('Chat umbenennen', c.titel, 'Speichern'); if (t) { c.titel = t; c.eigen = true; await DB.chat(c); } chatListe(); }),
    z('nadel', c.oben ? 'Nicht mehr anpinnen' : 'Anpinnen', async () => { c.oben = !c.oben; await DB.chat(c); chatListe(); }),
    z('weg', 'Löschen', async () => { if (S.lauf?.chat === c.id) return toast('Bitte zuerst stoppen.'); if (await fragen('Chat löschen?', '„' + c.titel + '“ wird endgültig gelöscht.', 'Löschen')) { await DB.chatWeg(c.id); S.chats = S.chats.filter(x => x !== c); if (S.id === c.id) { S.id = null; neuerChat(); } anhangPutzen(); } chatListe(); }, 'rot')));
}

/* ===== Kopf und Fuß ===== */
function kopf() {
  const k = $('#kopf'); k.replaceChildren();
  if (S.ansicht !== 'chat') return k.append(h('h2', { class: 'dehn', style: { padding: '0 .4rem' } }, { modelle: 'Modelle', tempo: 'Tempo-Test', mehr: 'Einstellungen' }[S.ansicht]));
  if ($('#lage .modellblatt')) modellWahl(); const m = modell(), an = geladenIst(), l = (S.vor || S.lauf?.phase === 'laedt') && !an;
  k.append(ib('menu', 'Chats', chatListe), h('button', { class: 'modell', onclick: modellWahl, 'aria-label': 'Modell wählen' }, h('i', { class: 'punkt' + (l ? ' laedt' : an ? ' an' : '') }), h('span', { class: 'dehn' }, h('b', null, m ? m.name : 'Kein Modell'), h('span', { class: 'kl dim' }, l ? 'wird geladen …' : an ? (S.motor.gpu ? 'Grafikchip' : 'Prozessor') + ' · Kontext ' + zahl(S.motor.kontext) : m ? 'nicht geladen' : 'Tippe zum Auswählen')), ic('ab', 17)), ib('plus', 'Neuer Chat', () => { if (S.lauf) return toast('Bitte zuerst stoppen.'); neuerChat(); }));
}
/** Ein Tipp auf den Namen wählt das Modell, der Knopf daneben lädt oder entlädt es */
const merkmale = d => { const i = S.info[d]; return i && !i.fehler ? [i.bilder ? 'Bilder' : '', i.ton ? 'Ton' : '', i.denken ? 'Denken' : ''].filter(Boolean).join(', ') : ''; };
function ladeKnopf(m) {
  const dran = m.datei === S.st.datei, laedt = dran && (S.vor || S.lauf?.phase === 'laedt') && !geladenIst(m.datei);
  if (laedt) return h('button', { class: 'kn klein', disabled: true }, 'Lädt …');
  return geladenIst(m.datei) ? kn('Entladen', () => entladen(), 'klein') : kn('Laden', async () => { if (S.lauf || S.vor) return toast(S.vor ? 'Es lädt gerade ein Modell.' : 'Bitte zuerst stoppen.'); if (!dran) await benutzen(m); vorladen(true); }, 'klein haupt');
}
function modellWahl() {
  if (!S.modelle.length) { S.ansicht = 'modelle'; return zeichnen(); }
  blatt('Modell wählen', h('div', { class: 'modellblatt' }, S.modelle.map(m => h('div', { class: 'reihe modellzeile' + (m.datei === S.st.datei ? ' an' : '') }, h('button', { class: 'zeile dehn', 'aria-pressed': String(m.datei === S.st.datei), onclick: async () => { zu(); await benutzen(m); } }, h('i', { class: 'punkt' + (geladenIst(m.datei) ? ' an' : '') }), h('span', { class: 'dehn' }, h('b', null, m.name), h('span', { class: 'kl dim' }, [geladenIst(m.datei) ? 'Geladen' : gross(m.groesse), merkmale(m.datei)].filter(Boolean).join(' · ')))), ladeKnopf(m))),
    h('p', { class: 'kl dim' }, 'Es kann immer nur ein Modell geladen sein. Entladen gibt den Arbeitsspeicher frei.'), kn('Modelle verwalten', () => { zu(); S.ansicht = 'modelle'; zeichnen(); })));
}
async function benutzen(m) {
  if (S.lauf || S.vor) return toast(S.vor ? 'Es lädt gerade ein Modell.' : 'Bitte zuerst stoppen.');
  if (m.datei !== S.st.datei) umstellen(m.datei); zeichnen(); const i = await infoHolen(m.datei);
  if (i?.fehler) toast('Diese Datei lässt sich nicht lesen: ' + i.fehler); else if (i?.nurNpu) toast('Diese Datei ist nur für einen bestimmten KI-Chip gebaut.'); zeichnen();
}
function fuss() { $('#fuss').replaceChildren(...[['chat', 'chat', 'Chat'], ['modelle', 'box', 'Modelle'], ['tempo', 'tempo', 'Tempo'], ['mehr', 'regler', 'Einstellungen']].map(([a, b, t]) => h('button', { class: S.ansicht === a ? 'an' : '', 'aria-current': S.ansicht === a ? 'page' : null, onclick: () => { S.ansicht = a; zeichnen(); } }, ic(b), t))); }
function fussChat() {
  const e = $('#eingabe'); if (!e) return; const laeuft = !!S.lauf, i = info() || {};
  const leer = () => (!S.entwurf.trim() && !S.anhang.length) || !!S.anhangLaedt || !!S.tonLaeuft.length, ta = h('textarea', { rows: 1, readonly: S.hoert?.art === 'diktat', placeholder: 'Nachricht schreiben …', 'aria-label': 'Nachricht', value: S.entwurf, onfocus: vorladen, oninput: () => { S.entwurf = ta.value; hoch(); knopf.disabled = !S.lauf && leer(); } });
  const hoch = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, innerHeight * 0.35) + 'px'; };
  const knopf = h('button', { class: 'senden' + (laeuft ? ' halt' : ''), 'aria-label': laeuft ? 'Stoppen' : 'Senden', disabled: laeuft ? S.lauf.stoppt : leer(), onclick: () => (S.lauf ? stoppen() : abschicken()) }, ic(laeuft ? 'halt' : 'senden', 22));
  e.replaceChildren(...[anhangLeiste()].flat(Infinity).filter(Boolean), h('div', { class: 'feld' }, ta, S.hoert ? hoerLeiste() : h('div', { class: 'reihe', style: { gap: '.15rem', flexWrap: 'nowrap', marginLeft: '-.45rem' } }, ib('plus', 'Bild oder Datei hinzufügen', plusBlatt), i.denken ? ib('lampe', S.st.denken ? 'Denken ist an' : 'Denken ist aus', () => { S.st.denken = !S.st.denken; merken(); toast(S.st.denken ? 'Denken an: gründlicher, aber langsamer' : 'Denken aus'); fussChat(); }, S.st.denken ? 'an' : '') : null, h('span', { class: 'dehn' }), ib('mikro', 'Diktieren', diktieren), knopf)));
  requestAnimationFrame(hoch);
}

/* ===== Einstellungen ===== */
const ein = (t, rechts, text, unten) => h('div', { class: 'ein' }, h('div', { class: 'kopfz' }, h('b', null, t), rechts), text ? h('p', { class: 'kl dim' }, text) : null, unten);
function regler(k, t, text, min, max, step, form) { const w = h('span', { class: 'z' }, form(S.st[k])); return ein(t, w, text, h('input', { type: 'range', min, max, step, value: S.st[k], 'aria-label': t, oninput: e => { S.st[k] = +e.target.value; w.textContent = form(S.st[k]); }, onchange: () => { merken(); fussChat(); } })); }
function wahl(k, t, text, l, nach) { const b = h('div', { class: 'wahl', role: 'group', 'aria-label': t }, l.map(([v, n]) => h('button', { class: S.st[k] === v ? 'an' : '', 'aria-pressed': String(S.st[k] === v), onclick: e => { S.st[k] = v; merken(); S.vorNicht = ''; for (const x of b.children) { x.classList.toggle('an', x === e.target); x.setAttribute('aria-pressed', x === e.target); } nach?.(); } }, n))); return ein(t, null, text, b); }
const schalter = (k, t, text, nach) => { const b = h('button', { class: 'schalt' + (S.st[k] ? ' an' : ''), role: 'switch', 'aria-checked': String(!!S.st[k]), 'aria-label': t, onclick: () => { S.st[k] = !S.st[k]; b.classList.toggle('an', S.st[k]); b.setAttribute('aria-checked', S.st[k]); merken(); nach?.(); } }); return ein(t, b, text); };
const auswahl = (k, t, text, l, nach) => ein(t, null, text, h('select', { class: 'inp', style: { marginTop: '.5rem' }, 'aria-label': t, onchange: e => { S.st[k] = +e.target.value; merken(); nach?.(); } }, l.map(([v, n]) => { const o = h('option', { value: v }, n); if (S.st[k] === v) o.selected = true; return o; })));
const STILE = [['Genau', { temperatur: 0.2, topP: 0.9 }], ['Ausgewogen', { temperatur: 0.7, topP: 0.95 }], ['Kreativ', { temperatur: 1.1, topP: 0.98 }]];
function stil() {
  const v = info()?.vorgabe;
  return h('div', { class: 'reihe', style: { margin: '.2rem 0 .4rem' } }, STILE.map(([n, w]) => kn(n, () => { Object.assign(S.st, w, { topK: 40 }); merken(); zeichnen(); toast(n + ' eingestellt'); }, 'klein')), v ? kn('Vorgabe des Modells', () => { Object.assign(S.st, v); merken(); zeichnen(); toast(`Temperatur ${zahl(v.temperatur, 2)}, Top-K ${v.topK}, Top-P ${zahl(v.topP, 2)}`); }, 'klein') : null);
}
function abschnittAntwort() {
  const i = info() || {};
  return h('div', null, regler('temperatur', 'Temperatur', 'Niedrig: sachlich und gleichbleibend. Hoch: abwechslungsreich, aber mehr Fehler.', 0, 2, 0.05, v => zahl(v, 2)),
    regler('topK', 'Top-K', 'Aus wie vielen Wörtern das Modell höchstens wählt.', 1, 100, 1, v => zahl(v)), regler('topP', 'Top-P', 'Lässt unwahrscheinliche Wörter weg. Kleiner ist vorsichtiger.', 0.05, 1, 0.01, v => zahl(v, 2)),
    auswahl('laenge', 'Antwortlänge', 'Höchstens so viele Tokens. 100 Tokens sind etwa 70 Wörter.', [128, 256, 512, 1024, 2048, 4096].map(n => [n, zahl(n) + ' Tokens'])),
    regler('strafe', 'Wiederholungen bremsen', 'Hilft, wenn das Modell sich wiederholt. 1,00 ist aus.', 1, 1.5, 0.01, v => zahl(v, 2)),
    i.denken ? [schalter('denken', 'Denken', 'Das Modell überlegt erst. Bessere Antworten, dauert länger.', fussChat), auswahl('budget', 'Höchstens so lange denken', null, [[256, '256 Tokens'], [512, '512 Tokens'], [1024, '1.024 Tokens'], [2048, '2.048 Tokens'], [0, 'Unbegrenzt']])] : null,
    ein('Zufallszahl (Seed)', null, '0 heißt: jedes Mal neu. Mit einer festen Zahl kommt bei gleicher Frage dieselbe Antwort.', h('input', { class: 'inp', type: 'number', min: 0, max: 2147483647, inputmode: 'numeric', style: { marginTop: '.5rem' }, value: S.st.seed, 'aria-label': 'Zufallszahl', onchange: e => { S.st.seed = Math.max(0, Math.min(2147483647, Math.round(+e.target.value || 0))); e.target.value = S.st.seed; merken(); } })));
}
function abschnittMotor() {
  const i = info() || {};
  const kerne = [[0, 'Automatisch'], ...[2, 3, 4, 6, 8].filter(n => n <= (S.geraet.kerne || 8)).map(n => [n, n + ' Kerne'])];
  return h('div', null, wahl('werk', 'Rechenwerk', 'Auf deinem Handy schreibt der Prozessor meist schneller. Genau zeigt es der Tempo-Test.', [['cpu', 'Prozessor'], ['gpu', 'Grafikchip']], zeichnen),
    i.turbo === false ? ein('Turbo', null, 'Dieses Modell hat keinen Turbo.') : wahl('turbo', 'Turbo', 'Das Modell rät mehrere Wörter voraus und prüft sie. Die Antwort bleibt gleich gut. „Automatisch“ schaltet ihn ab, wenn er nichts bringt.', [['auto', 'Automatisch'], ['an', 'An'], ['aus', 'Aus']]),
    i.dynamisch === false && i.maxKontext ? ein('Kontextfenster', h('span', { class: 'z' }, zahl(i.maxKontext)), 'Bei diesem Modell fest eingebaut.') : auswahl('kontext', 'Kontextfenster', 'So viel Text behält das Modell im Blick. Größer braucht mehr Arbeitsspeicher und wird langsamer.' + (i.maxKontext ? ` Der Hersteller empfiehlt für dieses Modell ${zahl(i.maxKontext)}.` : ''), [1024, 2048, 4096, 8192, 16384, 32768].map(n => [n, zahl(n) + ' Tokens (etwa ' + zahl(n * 0.0025) + ' Seiten)'])),
    S.st.werk === 'cpu' ? auswahl('kerne', 'Prozessorkerne', 'Mehr ist nicht immer schneller. Oft sind 4 am besten.', kerne) : null,
    i.bilder ? [genauigkeit(), wahl('bildWerk', 'Bilder verarbeiten mit', 'Der Grafikchip kann bei Bildern schneller sein, ist aber noch nicht auf jedem Handy stabil.', [['cpu', 'Prozessor'], ['gpu', 'Grafikchip']])] : null,
    h('p', { class: 'kl dim' }, 'Nach einer Änderung wird das Modell bei der nächsten Frage neu geladen.'));
}
const ROLLEN = [['Assistent', VORGABE.rolle], ['Text verbessern', 'Verbessere den Text des Nutzers: Rechtschreibung, Grammatik und Stil. Behalte Inhalt und Ton bei. Gib nur den verbesserten Text aus.'], ['Zusammenfassen', 'Fasse den Text des Nutzers auf Deutsch in wenigen klaren Stichpunkten zusammen. Erfinde nichts dazu.'], ['Übersetzen', 'Übersetze den Text des Nutzers. Deutsch wird Englisch, alles andere wird Deutsch. Gib nur die Übersetzung aus.']];
const SCHRIFTEN = { system: ['Handy-Schrift', 'wie im System', 'system-ui,Roboto,sans-serif'], inter: ['Inter', 'klar und modern', "'KI Inter',system-ui,sans-serif"], atkinson: ['Atkinson', 'besonders gut lesbar', "'KI Atkinson',system-ui,sans-serif"], literata: ['Literata', 'wie im Buch', "'KI Literata',serif"], schmal: ['Roboto schmal', 'mehr Text je Zeile', "'KI Schmal',Roboto,sans-serif"] };
function schriftSetzen() {
  const r = document.documentElement, st = S.st, v = (k, x) => r.style.setProperty(k, x);
  v('--fs', st.schrift + 'px'); v('--cfs', st.schriftChat + 'px'); v('--cff', (SCHRIFTEN[st.schriftArt] || SCHRIFTEN.system)[2]); v('--cfw', st.schriftDicke); v('--cfb', Math.min(800, st.schriftDicke + 200)); v('--clh', st.zeilen); r.dataset.zeilen = st.zeilenEnde;
}
const SCHRIFTPROBE = 'Der Schutzleiterwiderstand am Verteilerschrank beträgt **0,18 Ω** und liegt unter dem Grenzwert. Die Berührungsspannung bleibt damit ungefährlich. 👍\n\n$$I = \\frac{U}{R} = \\frac{230\\,\\text{V}}{1000\\,\\Omega} = 0,23\\,\\text{A}$$';
function abschnittSchrift() {
  const probe = gesetzt(SCHRIFTPROBE); probe.classList.add('vorschau'); const neu = () => { schriftSetzen(); setzen(probe, SCHRIFTPROBE); };
  const arten = h('div', { class: 'arten', role: 'group', 'aria-label': 'Schriftart' }, Object.entries(SCHRIFTEN).map(([k, [n, t, f]]) => { const b = h('button', { class: S.st.schriftArt === k ? 'an' : '', 'aria-pressed': String(S.st.schriftArt === k), onclick: () => { S.st.schriftArt = k; merken(); for (const x of arten.children) { x.classList.toggle('an', x === b); x.setAttribute('aria-pressed', x === b); } neu(); } }, n, h('span', null, t)); b.style.fontFamily = f; return b; }));
  return h('div', null, probe, regler('schriftChat', 'Schriftgröße im Chat', null, 13, 28, 1, v => { schriftSetzen(); return v + ' px'; }), ein('Schriftart', null, null, arten),
    wahl('schriftDicke', 'Schriftstärke', null, [[300, 'Dünn'], [400, 'Normal'], [500, 'Kräftig']], neu), wahl('zeilen', 'Zeilenabstand', null, [[1.35, 'Eng'], [1.5, 'Normal'], [1.75, 'Weit']], neu),
    wahl('zeilenEnde', 'Zeilenende', '„Trennen“ teilt lange Wörter und füllt die Zeilen besser. „Blocksatz“ macht zusätzlich beide Ränder gerade.', [['aus', 'Normal'], ['trennen', 'Trennen'], ['block', 'Blocksatz']], neu),
    schalter('symbole', 'Emojis erlauben', 'Aus: Smileys und bunte Bildchen werden ausgeblendet. Zeichen wie ✓, → und Ω bleiben immer sichtbar.', neu));
}
/** Trennt die WebView deutsche Wörter selbst? Falls nicht, übernimmt das trennen.js mit eigenen Mustern. */
let trennt = null;
function trenntSelbst() { const e = h('div', { lang: 'de', style: { position: 'absolute', visibility: 'hidden', width: '6em', font: '16px/20px sans-serif' } }, 'Schutzleiterwiderstandsmessung'); e.style.hyphens = 'auto'; document.body.append(e); const ja = e.offsetHeight > 25; e.remove(); return ja; }
function silben(e) {
  if (S.st.zeilenEnde === 'aus' || e.lang !== 'de' || (trennt ??= trenntSelbst())) return; if (typeof Trenner !== 'undefined') return Trenner.element(e);
  if (silben.laedt) return; silben.laedt = true; const s = n => new Promise((ja, nein) => { const x = h('script', { src: n, onload: ja, onerror: nein }); document.head.append(x); }); s('trennmuster.js').then(() => s('trennen.js')).then(() => document.querySelectorAll('.md').forEach(silben)).catch(() => 0);
}
document.addEventListener('copy', e => { const t = String(getSelection()); if (/[\u00AD\u00A0]/.test(t)) { e.clipboardData.setData('text/plain', t.replace(/\u00AD/g, '').replace(/\u00A0/g, ' ')); e.preventDefault(); } });
function seiteMehr() {
  const ta = h('textarea', { class: 'inp', 'aria-label': 'Rolle', value: S.st.rolle, onchange: () => { S.st.rolle = ta.value; merken(); } });
  return h('div', { class: 'seite' }, h('h3', { class: 'abschn' }, 'Motor' + (modell() ? ' für ' + modell().name : '')), h('p', { class: 'kl dim' }, 'Diese Werte merkt sich die App für jedes Modell einzeln.'), abschnittMotor(), h('h3', { class: 'abschn' }, 'Antwort'), stil(), abschnittAntwort(),
    h('h3', { class: 'abschn' }, 'Rolle'), h('p', { class: 'kl dim' }, 'Diese Anweisung bekommt das Modell vor jedem Chat.'), h('div', { class: 'reihe', style: { margin: '.5rem 0' } }, ROLLEN.map(([n, t]) => kn(n, () => { ta.value = S.st.rolle = t; merken(); }, 'klein'))), ta,
    h('h3', { class: 'abschn' }, 'Sprache'), abschnittSprache(),
    h('h3', { class: 'abschn' }, 'Schrift im Chat'), abschnittSchrift(),
    h('h3', { class: 'abschn' }, 'App'), wahl('thema', 'Aussehen', null, [['auto', 'Automatisch'], ['hell', 'Hell'], ['dunkel', 'Dunkel']], aussehen), regler('schrift', 'Schriftgröße im Menü', 'Für Knöpfe, Listen und diese Einstellungen.', 13, 24, 1, v => { schriftSetzen(); return v + ' px'; }),
    auswahl('ruhe', 'Arbeitsspeicher freigeben', 'Wann das Modell entladen wird, wenn du die App verlässt. Danach dauert der Start wieder länger.', [[1, 'Nach 1 Minute'], [10, 'Nach 10 Minuten'], [30, 'Nach 30 Minuten'], [0, 'Nie']], () => N.senden({ t: 'ruhe', v: S.st.ruhe })),
    h('h3', { class: 'abschn' }, 'Daten'), h('p', { class: 'kl dim' }, 'Chats und Modelle liegen nur auf diesem Handy. Beim Löschen der App sind sie weg. Modelle und Bilder sind nicht in der Sicherung.'),
    h('div', { class: 'reihe', style: { marginTop: '.6rem' } }, kn('Sicherung speichern', () => N.senden({ t: 'sichern', name: 'KI-Lokal-' + new Date().toISOString().slice(0, 10) + '.json', v: JSON.stringify({ app: 'ki-lokal', st: { ...S.st, datei: '' }, chats: S.chats.filter(c => c.n.length) }) })), kn('Sicherung einspielen', () => N.senden({ t: 'waehlen' })), kn('Alle Chats löschen', async () => { if (S.lauf) return toast('Bitte zuerst stoppen.'); if (await fragen('Alle Chats löschen?', 'Das lässt sich nicht rückgängig machen.', 'Löschen')) { await DB.leeren(); S.chats = []; S.id = null; anhangPutzen(); toast('Alle Chats gelöscht'); } }, 'rot')),
    h('p', { class: 'kl dim', style: { marginTop: '1.6rem' } }, `KI Lokal ${S.version || ''} · rechnet mit LiteRT-LM 0.21 von Google (Apache 2.0). Sprache: sherpa-onnx 2.0 (Apache 2.0), Parakeet Ultra von Moondream und NVIDIA (CC BY 4.0), Supertonic 3 (OpenRAIL-M). Formeln: KaTeX (MIT). Schriften: Inter, Atkinson Hyperlegible, Literata, Roboto (OFL 1.1). Ins Internet geht die App nur, um Modelle von Hugging Face zu laden.`));
}
async function einspielen(t) {
  try { const d = JSON.parse(t); if (d.app !== 'ki-lokal') throw 0; const da = S.st.datei; S.st = { ...VORGABE, schriftChat: d.st?.schrift ?? S.st.schriftChat, ...d.st, je: { ...d.st?.je, ...S.st.je }, datei: da }; Object.assign(S.st, S.st.je[da] || {}); await merken(); let n = 0; for (const c of d.chats || []) if (c?.id && Array.isArray(c.n)) { await DB.chat(c); n++; } S.chats = (await DB.chats()).sort((a, b) => b.ts - a.ts); aussehen(); zeichnen(); toast(n + (n === 1 ? ' Chat' : ' Chats') + ' eingespielt'); } catch { toast('Das ist keine Sicherung von KI Lokal.'); }
}

/* ===== Modelle ===== */
async function auffrischen() { const l = await N.ruf('liste'); Object.assign(S, { modelle: l.modelle, teile: l.teile, frei: l.frei, zwischen: l.zwischen, pakete: l.pakete || {} }); if (!modell()) { if (S.modelle.length) umstellen(S.modelle[0].datei); else { S.st.datei = ''; merken(); } } }
function laderSagt(m) {
  S.lader = ['fertig', 'fehler', 'gestoppt'].includes(m.v) ? null : m;
  if (m.v === 'fehler') S.laderFehler = m.x; else if (m.v !== 'gestoppt') S.laderFehler = '';
  if (!S.lader) { auffrischen().then(() => { if (m.v === 'fertig' && m.paket) toast(m.paket === 'hoeren' ? 'Spracherkennung ist bereit. Tippe im Chat auf das Mikrofon.' : 'Die Stimme ist bereit. Tippe unter einer Antwort auf den Lautsprecher.'); else if (m.v === 'fertig') { delete S.info[m.datei]; toast(m.name + ' ist bereit'); if (!S.lauf) { umstellen(m.datei); infoHolen(m.datei).then(zeichnen); } } zeichnen(); }); return; }
  if (S.ansicht !== 'modelle') return; const k = $('#lader'); if (k) k.replaceWith(laderKarte()); else zeichnen();
}
function laderKarte() {
  const l = S.lader, p = l.gesamt ? Math.min(100, (l.da || 0) / l.gesamt * 100) : 0, rest = l.tempo ? (l.gesamt - l.da) / l.tempo : 0;
  return h('div', { class: 'karte an', id: 'lader' }, h('b', null, l.name), h('div', { class: 'balken', role: 'progressbar', 'aria-valuenow': Math.round(p) }, h('i', { style: { width: p + '%' } })),
    h('div', { class: 'reihe' }, h('span', { class: 'dehn kl dim z' }, l.v === 'prueft' ? 'Wird geprüft …' : l.v === 'wartet' ? 'Verbindung unterbrochen, versucht es weiter …' : l.da ? `${gross(l.da)} von ${gross(l.gesamt)} · ${zahl((l.tempo || 0) / 1e6, 1)} MB/s${rest ? ' · noch ' + (rest > 90 ? Math.round(rest / 60) + ' min' : Math.round(rest) + ' s') : ''}` : 'Startet …'), kn('Anhalten', () => N.ruf('halten'), 'klein')));
}
async function holen(repo, datei, name, groesse) {
  if (S.lader) return toast('Es wird gerade schon ein Modell heruntergeladen.');
  if (await N.ruf('mobil') && !(await fragen('Über Mobilfunk herunterladen?', `Du bist nicht im WLAN. Das Modell hat ${gross(groesse)} und kann dein Datenvolumen aufbrauchen.`, 'Trotzdem herunterladen'))) return;
  S.laderFehler = ''; S.lader = { name, v: 'start' }; S.ansicht = 'modelle'; zu(); zeichnen(); $('.seite')?.scrollTo(0, 0);
  if (!(await N.ruf('holen', { repo, datei, name }))) toast('Es wird gerade schon ein Modell heruntergeladen.');
}
function seiteModelle() {
  const da = new Set(S.modelle.map(m => m.datei.split('/').pop())), teil = d => S.teile.find(t => t.name === d);
  const eigene = S.modelle.map(m => { const i = S.info[m.datei]; return h('div', { class: 'karte' + (m.datei === S.st.datei ? ' an' : '') }, h('div', { class: 'reihe' }, h('b', { class: 'dehn' }, m.name), m.datei === S.st.datei ? h('span', { class: 'marke b' }, 'In Benutzung') : null),
    h('p', { class: 'kl dim' }, gross(m.groesse) + (m.zwischen > 1e6 ? ' + ' + gross(m.zwischen) + ' Zwischenspeicher' : '') + (i && !i.fehler ? [merkmale(m.datei) ? ' · ' + merkmale(m.datei) : '', i.dynamisch ? '' : i.maxKontext ? ' · Kontext ' + zahl(i.maxKontext) : ''].join('') : i?.fehler ? ' · nicht lesbar' : '')),
    h('div', { class: 'reihe' }, ladeKnopf(m), kn('Löschen', async () => { if (S.lauf) return toast('Bitte zuerst stoppen.'); if (!(await fragen('Modell löschen?', `${m.name} (${gross(m.groesse)}) wird vom Handy gelöscht. Du kannst es später neu herunterladen.`, 'Löschen'))) return; if (S.motor.datei === m.datei) await motorAus(); await N.ruf('loeschen', { datei: m.datei }); delete S.info[m.datei]; delete S.st.je[m.datei]; await auffrischen(); zeichnen(); }, 'klein rot'))); });
  const vor = EMPFOHLEN.filter(e => !da.has(e.datei) && S.lader?.name !== e.name).map(e => { const t = teil(e.datei); return h('div', { class: 'karte' }, h('div', { class: 'reihe' }, h('b', { class: 'dehn' }, e.name), h('span', { class: 'marke' + (e.marke === 'Empfohlen' ? ' b' : '') }, e.marke)), h('p', { class: 'kl dim' }, e.text), h('div', { class: 'reihe' }, kn((t ? 'Weiter herunterladen' : 'Herunterladen') + ' (' + gross(e.groesse - (t?.groesse || 0)) + ')', () => holen(e.repo, e.datei, e.name, e.groesse), 'klein' + (S.modelle.length || S.lader || e.marke !== 'Empfohlen' ? '' : ' haupt')), t ? kn('Angefangenes löschen', async () => { await N.ruf('teilWeg', { name: t.name }); await auffrischen(); zeichnen(); }, 'klein') : null)); });
  const fremd = S.teile.filter(t => !EMPFOHLEN.some(e => e.datei === t.name) && !S.lader);
  return h('div', { class: 'seite' }, S.lader ? laderKarte() : null, S.laderFehler ? h('div', { class: 'fehl' }, S.laderFehler) : null,
    S.modelle.length ? [h('h3', { class: 'abschn' }, 'Auf dem Handy'), eigene] : h('p', null, S.lader ? 'Du kannst die App verlassen, der Download läuft weiter.' : 'Lade zuerst ein Modell herunter, am besten im WLAN. Danach läuft alles ohne Internet.'),
    vor.length ? [h('h3', { class: 'abschn' }, 'Zum Herunterladen'), vor] : null, h('h3', { class: 'abschn' }, 'Sprache'), paketKarten(),
    fremd.map(t => h('div', { class: 'karte' }, h('b', null, t.name), h('p', { class: 'kl dim' }, gross(t.groesse) + ' angefangen'), kn('Löschen', async () => { await N.ruf('teilWeg', { name: t.name }); await auffrischen(); zeichnen(); }, 'klein rot'))),
    h('div', { class: 'reihe', style: { marginTop: '1rem' } }, kn('Mehr Modelle', mehrModelle), kn('Eigene Datei (.litertlm)', () => N.senden({ t: 'waehlen' }))),
    h('p', { class: 'kl dim', style: { marginTop: '1.2rem' } }, `Frei: ${gross(S.frei)}. Beim ersten Start legt jedes Modell einen Zwischenspeicher an, damit es später schneller lädt.`), S.zwischen > 5e7 ? kn(`Zwischenspeicher leeren (${gross(S.zwischen)})`, async () => { if (S.lauf) return toast('Bitte zuerst stoppen.'); await motorAus(); await N.ruf('zwischenWeg'); await auffrischen(); zeichnen(); }, 'klein') : null);
}
/* Hinweise zu den Modellen, die für ein Handy mit 12 GB und deutsche Texte infrage kommen */
const HINWEIS = { 'gemma-4-E2B-it-litert-lm': 'Bilder, Ton, gutes Deutsch. Die beste Wahl für den Alltag.', 'gemma-4-E4B-it-litert-lm': 'Bilder, Ton, gutes Deutsch. Klüger, aber langsamer.', 'LFM3-1.7B-LiteRT': 'Klein, nur Text. Im Deutschen schwächer als Gemma und im Test nicht schneller.', 'granite-4.2-3b': 'Stark bei Rechnen und Logik. Deutsch nur zweite Wahl, langsam.', 'Qwen3.5-2B': 'Allrounder für Text.', 'Qwen3.5-4B': 'Gute Testwerte, aber langsam und braucht viel Arbeitsspeicher.', 'Ministral-3-3B-Instruct-2512': 'Aus Frankreich, nur Text. Auf dem Prozessor langsam.', 'LFM3-VL-2B-LiteRT': 'Versteht Bilder, aber nur Englisch.', 'Xiaomi-OCR-0': 'Liest Text aus Dokumentfotos, nur Englisch und Chinesisch.' };
const BESTE = { 'LFM3-1.7B-LiteRT': 'LFM3-1.7B_mixed_int4_ekv4096.litertlm', 'granite-4.2-3b': 'granite-4.2-3b_int4.litertlm', 'LFM3-VL-2B-LiteRT': 'LFM3-VL-2B_int4.litertlm', 'gemma-4-E2B-it-litert-lm': 'gemma-4-E2B-it.litertlm', 'gemma-4-E4B-it-litert-lm': 'gemma-4-E4B-it.litertlm' };
const milliarden = n => { const m = /(?:^|[-_ ]E?)(\d+(?:\.\d+)?)([BM])(?![a-z])/i.exec(n); return m ? (m[2].toUpperCase() === 'M' ? m[1] / 1000 : +m[1]) : 0; };
const kannBild = m => /image|video|any-to-any/.test(m.art) || /gemma-4-E\dB/.test(m.name);
const FACH = /base|[-_]jp|tensor|coder|extract|think|reason|proof|shield|decider|3d|exp$|docling|cowork|preview|audio|omni/i;
/** Bekannte gute Modelle und künftige Nachfolger derselben Familien in Handygröße */
const passt = m => { const b = milliarden(m.name); return m.name in HINWEIS ? !/nur Englisch/.test(HINWEIS[m.name]) : /^(gemma-[5-9]|qwen([4-9]|3\.[6-9])|lfm[4-9]|ministral-[4-9]|granite-(4\.[3-9]|[5-9]))/i.test(m.name) && b >= 0.8 && b <= 4.5 && !FACH.test(m.name); };
async function mehrModelle() {
  const box = h('div', null, h('p', { class: 'dim' }, 'Liste wird geholt …')); blatt('Mehr Modelle', box);
  try {
    S.fund ??= await N.ruf('suchen'); let art = S.mehrArt || 'dich', q = ''; const liste = h('div'), da = new Set(S.modelle.map(m => m.datei.split('/').pop()));
    const rang = m => (HINWEIS[m.name] ? Object.keys(HINWEIS).indexOf(m.name) - 100 : 0);
    const male = () => { const l = S.fund.filter(m => m.name.toLowerCase().includes(q) && (q || art === 'alle' || (art === 'bild' ? kannBild(m) && (m.name in HINWEIS || (milliarden(m.name) >= 0.8 && milliarden(m.name) <= 4.5 && !FACH.test(m.name))) : passt(m)))); if (art !== 'alle') l.sort((a, b) => rang(a) - rang(b) || b.stand.localeCompare(a.stand));
      liste.replaceChildren(...(art === 'bild' && !q ? [h('p', { class: 'kl dim' }, 'Ein Zusatz ist nicht nötig: Gemma 4 E2B und E4B haben das Sehen schon eingebaut. Die anderen sind meist auf Englisch oder Chinesisch ausgelegt.')] : []), ...l.slice(0, 200).map(m => h('button', { class: 'zeile', onclick: () => modellDateien(m) }, h('span', { class: 'dehn' }, h('b', null, m.name), HINWEIS[m.name] ? h('span', { class: 'kl', style: { display: 'block' } }, HINWEIS[m.name]) : null, h('span', { class: 'kl dim' }, [m.dateien.some(d => da.has(d)) ? 'Auf dem Handy' : '', kannBild(m) ? 'Bilder' : '', 'Stand ' + m.stand.split('-').reverse().join('.')].filter(Boolean).join(' · '))), ic('ab', 16))), ...(l.length ? [] : [h('p', { class: 'dim' }, 'Nichts gefunden.')])); };
    const reiter = h('div', { class: 'wahl', role: 'group', 'aria-label': 'Auswahl' }, [['dich', 'Für dich'], ['bild', 'Mit Bildern'], ['alle', 'Alle']].map(([v, n]) => h('button', { class: art === v ? 'an' : '', onclick: e => { S.mehrArt = art = v; for (const x of reiter.children) x.classList.toggle('an', x === e.target); male(); } }, n)));
    box.replaceChildren(h('input', { class: 'inp', placeholder: 'Alle durchsuchen, z. B. qwen', 'aria-label': 'Suchen', oninput: e => { q = e.target.value.toLowerCase().trim(); male(); } }), reiter, liste); male();
  } catch (e) { box.replaceChildren(h('div', { class: 'fehl' }, e.message)); }
}
async function modellDateien(m) {
  const box = h('div', null, h('p', { class: 'dim' }, 'Dateien werden geholt …')); blatt(m.name, box);
  try {
    const d = (await N.ruf('dateien', { repo: m.repo })).filter(f => m.dateien.includes(f.pfad)), b = BESTE[m.name]; d.sort((x, y) => (y.pfad === b) - (x.pfad === b));
    box.replaceChildren(HINWEIS[m.name] ? h('p', null, HINWEIS[m.name]) : h('p', { class: 'kl dim' }, 'Dieses Modell wurde in dieser App noch nicht getestet.'), d.length > 1 ? h('p', { class: 'kl dim' }, 'int4 ist kleiner und schneller, int8 meist etwas genauer.') : null, ...d.map(f => h('div', { class: 'karte' }, h('div', { class: 'reihe' }, h('b', { class: 'dehn', style: { overflowWrap: 'anywhere' } }, f.pfad), f.pfad === b ? h('span', { class: 'marke b' }, 'Empfohlen') : null), h('p', { class: 'kl dim' }, gross(f.groesse) + (f.groesse > S.geraet.ram * 0.42 ? ' · wohl zu groß für dein Handy' : '')), kn('Herunterladen', () => holen(m.repo, f.pfad, EMPFOHLEN.find(e => e.datei === f.pfad)?.name || f.pfad.split('/').pop().replace(/\.litertlm$/, ''), f.groesse), 'klein' + (d.length === 1 || f.pfad === b ? ' haupt' : '')))));
  } catch (e) { box.replaceChildren(h('div', { class: 'fehl' }, e.message)); }
}

/* ===== Tempo-Test ===== */
const PROBE = 'Bei der Prüfung ortsfester elektrischer Anlagen wird zuerst besichtigt, dann erprobt und zuletzt gemessen. Beim Besichtigen achtet man auf Schäden, fehlende Abdeckungen, richtige Kennzeichnung und den Zustand der Leitungen. Beim Erproben wird geprüft, ob Schutzeinrichtungen, Not-Aus-Taster und Anzeigen richtig arbeiten. Gemessen werden unter anderem der Durchgang des Schutzleiters, der Isolationswiderstand, die Schleifenimpedanz und die Auslösung der Fehlerstrom-Schutzeinrichtungen. Alle Ergebnisse gehören in ein Protokoll, dazu die Grenzwerte, das Messgerät, das Datum und der Name der prüfenden Person. Werden Mängel gefunden, beschreibt man sie genau, bewertet die Gefahr und legt fest, bis wann sie behoben sein müssen. Bei unmittelbarer Gefahr wird die Anlage sofort abgeschaltet und gegen Wiedereinschalten gesichert. ';
const ARTEN = [['gpu', 'Grafikchip', { werk: 'gpu', turbo: 'aus' }], ['gput', 'Grafikchip + Turbo', { werk: 'gpu', turbo: 'an' }], ['cpu4', 'Prozessor, 4 Kerne', { werk: 'cpu', kerne: 4, turbo: 'aus' }], ['cput', 'Prozessor, 4 Kerne + Turbo', { werk: 'cpu', kerne: 4, turbo: 'an' }], ['cpu6', 'Prozessor, 6 Kerne', { werk: 'cpu', kerne: 6, turbo: 'aus' }], ['cpu8', 'Prozessor, 8 Kerne', { werk: 'cpu', kerne: 8, turbo: 'aus' }]];
S.arten = ['gpu', 'cpu4', 'cput'];
/** Typische Frage: 300 Tokens lesen, 200 schreiben */
const typisch = r => (r.x || !r.schreibTempo ? Infinity : 300 / (r.leseTempo || 1) + 200 / r.schreibTempo);
function testen() {
  if (S.lauf) return toast('Es läuft gerade schon etwas.'); const m = modell(); if (!m) return toast('Lade zuerst ein Modell herunter.');
  const i = info() || {}, l = ARTEN.filter(a => S.arten.includes(a[0]) && !(i.turbo === false && a[2].turbo === 'an')); if (!l.length) return toast('Wähle mindestens eine Variante.');
  const T = { ts: Date.now(), modell: m.name, datei: m.datei, l: [], n: l.length }; S.test = T;
  const ende = x => { S.lauf = null; S.test = null; if (x) T.x = x; if (T.l.length) { S.messungen.unshift({ ...T }); S.messungen.length = Math.min(8, S.messungen.length); DB.schreiben('messungen', S.messungen); } if (S.ansicht === 'tempo') zeichnen(); else kopf(); if (x) toast(x); };
  auftragSenden({ op: 'tempo', laeufe: l.map(a => aufbau({ kerne: 0, bild: '', ton: false, ...a[2] })), text: PROBE.repeat(2) + '\n\nErkläre den Text oben ausführlich in eigenen Worten.', laenge: 128 }, (was, v) => {
    if (was === 'lauf') { T.jetzt = l[v.n][1]; T.was = v.v === 'laedt' ? 'Modell wird geladen' : 'Rechnet'; T.nr = v.n + 1; if (S.ansicht === 'tempo') zeichnen(); }
    else if (was === 'messung') { T.l.push({ ...v, art: l[v.n][0], name: l[v.n][1] }); if (S.ansicht === 'tempo') zeichnen(); }
    else if (was === 'fertig') ende(); else if (was === 'abbruch') ende('Test gestoppt'); else if (was === 'fehler') ende(v.x);
    else if (was === 'tot') { if (T.jetzt && !v.gewollt) T.l.push({ art: '', name: T.jetzt, x: v.grund === 'speicher' ? 'Zu wenig Arbeitsspeicher' : 'Abgestürzt' }); ende(v.gewollt ? 'Test gestoppt' : 'Diese Variante läuft auf deinem Handy nicht stabil.'); }
  }); zeichnen();
}
/** Beste Variante eines Tests als Motor-Einstellung, null wenn keine lief */
function besteWerte(t) { const best = Math.min(...t.l.map(typisch)), a = best < Infinity && ARTEN.find(a => a[0] === t.l.find(r => typisch(r) === best).art); return a ? { werk: a[2].werk, kerne: a[2].kerne || 0, turbo: a[2].turbo } : null; }
function einstellen(datei, w) { if (datei === S.st.datei) Object.assign(S.st, w); else S.st.je[datei] = { ...nur(VORGABE), ...S.st.je[datei], ...w }; merken(); }
const eingestellt = (datei, w) => { const e = datei === S.st.datei ? S.st : S.st.je[datei]; return !!e && Object.keys(w).every(k => e[k] === w[k]); };
const messungWeg = async t => { S.messungen = t ? S.messungen.filter(x => x !== t) : []; await DB.schreiben('messungen', S.messungen); zeichnen(); };
function tafel(t) {
  const best = Math.min(...t.l.map(typisch)), w = besteWerte(t), da = S.modelle.some(m => m.datei === t.datei);
  return h('div', { class: 'karte' }, h('div', { class: 'reihe', style: { flexWrap: 'nowrap' } }, h('b', { class: 'dehn' }, t.modell), t === S.test ? null : ib('weg', 'Ergebnis löschen', () => messungWeg(t))), h('div', { class: 'kl dim' }, new Date(t.ts).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })),
    h('table', { class: 'mess' }, h('thead', null, h('tr', null, ['', 'Schreiben', 'Lesen', '1. Wort'].map(x => h('th', null, x)))), h('tbody', null, t.l.map(r => h('tr', { class: best < Infinity && typisch(r) === best ? 'best' : '' }, h('td', null, r.name), r.x ? h('td', { colspan: 3, style: { whiteSpace: 'normal' } }, r.x) : [h('td', null, tempo(r.schreibTempo)), h('td', null, tempo(r.leseTempo)), h('td', null, sek(r.erstes))])))),
    h('p', { class: 'kl dim' }, 'Schreiben und Lesen in Tok/s. ' + (best < Infinity ? `Eine normale Antwort dauert mit der besten Variante etwa ${zahl(best)} s.` : '')),
    h('div', { class: 'reihe' }, w && da && t !== S.test ? (eingestellt(t.datei, w) ? h('span', { class: 'marke b' }, '✓ Ist eingestellt') : kn('Beste Einstellung übernehmen', () => { einstellen(t.datei, w); zeichnen(); toast('Gilt ab jetzt für ' + t.modell); }, 'klein haupt')) : null, kn('Teilen', () => N.senden({ t: 'teilen', v: berichten(t) }), 'klein')));
}
const berichten = t => `KI Lokal ${S.version}: Tempo-Test\n${S.geraet.geraet}, ${S.geraet.chip}, ${zahl(S.geraet.ram / 1e9)} GB RAM, Android ${S.geraet.android}\nModell: ${t.modell}\n\n` + t.l.map(r => `${r.name}: ` + (r.x ? r.x : `Schreiben ${tempo(r.schreibTempo)} Tok/s, Lesen ${tempo(r.leseTempo)} Tok/s, erstes Wort ${sek(r.erstes)}, Laden ${sek(r.ladeMs)}, Akku ${zahl(r.grad, 1)} → ${zahl(r.gradNach, 1)} °C, Drosselung ${r.drossel}`)).join('\n');
function seiteTempo() {
  const g = S.geraet, i = info() || {}, T = S.test;
  return h('div', { class: 'seite' }, h('p', { class: 'kl dim z' }, `${g.geraet || ''} · ${g.chip || ''} · ${zahl((g.ram || 0) / 1e9)} GB Arbeitsspeicher, davon ${zahl((g.ramFrei || 0) / 1e9, 1)} GB frei · Akku ${zahl(g.grad, 1)} °C`),
    T ? h('div', { class: 'karte an' }, h('b', null, `${T.nr || 1} von ${T.n}: ${T.jetzt || 'Startet …'}`), h('p', { class: 'dim' }, (T.was || 'Startet') + ' … Bitte die App offen lassen.'), kn('Test stoppen', stoppen, 'klein')) : h('div', { class: 'karte' }, h('b', null, 'Was ist für ' + (modell()?.name || 'dein Modell') + ' am schnellsten?'), h('p', { class: 'kl dim' }, 'Jede Variante liest denselben Text und schreibt 128 Tokens. Das dauert meistens 2 bis 4 Minuten. Am genauesten wird es mit kühlem Handy und ohne andere Apps. Das Ergebnis gilt nur für dieses Modell.'),
      ARTEN.filter(a => !(i.turbo === false && a[2].turbo === 'an') && (a[2].kerne || 0) <= (g.kerne || 8)).map(a => h('label', { class: 'reihe', style: { minHeight: '2.6rem' } }, h('input', { type: 'checkbox', style: { width: '1.25rem', height: '1.25rem', accentColor: 'var(--ac)' }, checked: S.arten.includes(a[0]), onchange: e => { S.arten = e.target.checked ? [...S.arten, a[0]] : S.arten.filter(x => x !== a[0]); } }), a[1])), h('div', { style: { marginTop: '.5rem' } }, kn('Test starten', testen, 'haupt'))),
    T?.l.length ? tafel(T) : null, S.messungen.map(tafel), S.messungen.length > 1 && !T ? kn('Alle Ergebnisse löschen', async () => { if (await fragen('Alle Ergebnisse löschen?', 'Deine Einstellungen bleiben erhalten.', 'Löschen')) messungWeg(); }, 'rot') : null);
}

/* ===== Zeichnen ===== */
function zeichnen() {
  kopf(); fuss(); const I = $('#inhalt'), alt = $('.seite')?.scrollTop;
  if (S.ansicht === 'chat') {
    const c = chat(), f = h('div', { id: 'faden', onscroll: () => { S.fest = f.scrollHeight - f.scrollTop - f.clientHeight < 60; } }); const vor = $('#faden')?.scrollTop;
    if (c?.n.length) f.append(...c.n.map((n, i) => nachricht(c, n, i)));
    else f.append(h('div', { class: 'leer' }, S.modelle.length ? [h('h2', null, 'Alles bleibt auf deinem Handy'), h('p', { class: 'dim' }, 'Das Modell rechnet hier auf dem Gerät. Du brauchst kein Internet und keinen Schlüssel.')] : [h('h2', null, 'Erst ein Modell herunterladen'), h('p', { class: 'dim' }, 'Einmal im WLAN herunterladen, danach läuft alles ohne Internet.'), kn('Modell aussuchen', () => { S.ansicht = 'modelle'; zeichnen(); }, 'haupt')]));
    I.replaceChildren(f, h('div', { id: 'eingabe' })); fussChat(); if (S.fest) runter(); else if (vor != null) f.scrollTop = vor;
  } else {
    const s = { modelle: seiteModelle, tempo: seiteTempo, mehr: seiteMehr }[S.ansicht](); const gleich = I.dataset.a === S.ansicht; I.replaceChildren(s); if (gleich && alt) s.scrollTop = alt;
    if (S.ansicht === 'tempo' && !gleich) N.ruf('lage').then(l => { S.geraet = l; if (S.ansicht === 'tempo' && !S.test) zeichnen(); });
    if (S.ansicht === 'modelle' && !gleich && !S.lader) auffrischen().then(async () => { for (const m of S.modelle) await infoHolen(m.datei); if (S.ansicht === 'modelle' && !$('#lage')) zeichnen(); });
  }
  I.dataset.a = S.ansicht;
}
function aussehen() { const d = S.st.thema === 'dunkel' || (S.st.thema === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.dataset.thema = d ? 'dunkel' : 'hell'; schriftSetzen(); N.senden({ t: 'farbe', bg: d ? '#15171b' : '#ffffff', dunkel: d }); }
window.KIBack = () => { if ($('#lage')) { zu(); return true; } if (S.hoert) { zuhoerenEnde(); return true; } if (S.ansicht !== 'chat') { S.ansicht = 'chat'; zeichnen(); return true; } return false; };
document.addEventListener('click', e => { const b = e.target.closest('[data-act=copycode]'); if (b) kopieren(b.closest('.code').querySelector('code').textContent); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aussehen);
let hoehe = innerHeight; addEventListener('resize', () => { hoehe = Math.max(hoehe, innerHeight); document.body.classList.toggle('tast', innerHeight < hoehe * 0.75 && document.activeElement?.tagName === 'TEXTAREA'); if (S.fest && S.ansicht === 'chat') runter(); });

/** Bis Version 1.0 galt eine Einstellung für alle Modelle. Wer den Tempo-Test gemacht hat, bekommt je Modell das beste Ergebnis. */
async function alteEinstellungen() {
  const alt = await DB.lesen('st'); S.st = { ...VORGABE, schriftChat: alt?.schrift ?? VORGABE.schrift, ...alt, je: alt?.je || {} }; if (!alt || alt.je) return;
  for (const t of [...S.messungen].reverse()) { const w = besteWerte(t); if (w) S.st.je[t.datei] = { ...nur(VORGABE), kontext: S.st.kontext, ...w }; }
  Object.assign(S.st, alt.werk === 'gpu' && !S.st.je[alt.datei] ? { werk: 'cpu', kerne: 4, turbo: 'aus' } : S.st.je[alt.datei] || {}); await merken();
}
/** Android kann die App beenden, während die Kamera offen ist: Entwurf und Anhänge zurückholen */
async function wiederherstellen() {
  const o = await DB.lesen('offen'); if (!o || Date.now() - o.ts > 900000) return; await DB.schreiben('offen', null);
  if (S.chats.some(c => c.id === o.id)) S.id = o.id; S.entwurf = o.entwurf || ''; S.anhang = o.anhang || []; zeichnen();
}
(async () => {
  await DB.auf(); S.messungen = (await DB.lesen('messungen')) || []; await alteEinstellungen(); S.chats = (await DB.chats()).filter(c => c.n.length).sort((a, b) => b.ts - a.ts); aussehen();
  if (!N.da) return document.body.replaceChildren(h('p', { class: 'leer' }, 'Diese Seite läuft nur in der App KI Lokal.'));
  const s = await N.ruf('start'); S.version = s.version; S.geraet = s.lage; S.lader = s.lader; await auffrischen();
  N.senden({ t: 'ruhe', v: S.st.ruhe }); tonMelden(); S.id = null; neuerChat(); await wiederherstellen(); if (!S.modelle.length) { S.ansicht = 'modelle'; zeichnen(); }
  N.senden({ t: 'bereit' }); if (S.st.datei) { await infoHolen(S.st.datei); if (S.ansicht === 'chat') fussChat(); }
  anhangPutzen(); for (const m of S.modelle) await infoHolen(m.datei);
})();
