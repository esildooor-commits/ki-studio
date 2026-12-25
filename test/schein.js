// Nachgebautes Android für den Oberflächentest im Browser
if (window === top) {
  const LOG = window.__LOG = [], D = window.__D = { modelle: [], antwort: 'Das ist **fett**.\n\n1. Eins\n2. Zwei', takt: 15, tot: null, fehler: null, pakete: {}, diktat: [], text: '[0:00] Presse 12 hat einen Mangel. Der ACD fehlt.', anhang: { bild: [{ art: 'bild', name: 'Typenschild.jpg', datei: 'a1.jpg', vorschau: null }], kamera: [], datei: [] }, info: { chat: true, maxKontext: 4096, dynamisch: true, turbo: true, denken: true, bilder: true, ton: true, werke: ['CPU', 'GPU'], vorgabe: { temperatur: 1, topK: 64, topP: 0.95 } } };
  const BILDCHEN = window.__BILD = (() => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); x.fillStyle = '#c9d4e2'; x.fillRect(0, 0, 320, 240); x.fillStyle = '#d33'; x.beginPath(); x.arc(160, 120, 70, 0, 7); x.fill(); return c.toDataURL('image/jpeg'); })();
  let geladen = '', stopp = false; const warte = ms => new Promise(r => setTimeout(r, ms));
  D.anhang.bild[0].vorschau = D.anhang.kamera.vorschau = BILDCHEN;
  const P = window.KIPort = { onmessage: null, async postMessage(s) {
    const m = JSON.parse(s); LOG.push(m); const re = o => setTimeout(() => P.onmessage({ data: JSON.stringify(o) }), 0), mo = (a, v = {}) => re({ t: 'motor', i: m.i, a, v });
    if (m.t === 'ruf') { const g = { ram: 12e9, ramFrei: 5.2e9, frei: 60e9, kerne: 8, geraet: 'Xiaomi 14T', chip: 'MediaTek MT6897', android: '16', grad: 29.4, drossel: 0 };
      const v = { start: { version: '1.0.test', lader: null, lage: g }, lage: g, liste: { modelle: D.modelle, teile: [], frei: 60e9, zwischen: 1.1e8, pakete: { hoeren: { da: !!D.pakete.hoeren, geladen: D.pakete.hoeren ? 671607441 : 0 }, sprechen: { da: !!D.pakete.sprechen, geladen: 0 } } }, paket: true, paketWeg: true, mobil: !!D.mobil, pdfBilder: [1, 2].map(n => ({ art: 'bild', name: 'Seite ' + n, datei: 'seite' + n + '.jpg', vorschau: BILDCHEN })), suchen: [{ repo: 'litert-community/Qwen3.5-2B', name: 'Qwen3.5-2B', art: 'text-generation', stand: '2026-11-02', ladungen: 12345, dateien: ['Qwen3.5-2B_int8.litertlm'] }, ...[['gemma-4-E2B-it-litert-lm', ''], ['LFM3-1.7B-LiteRT', 'text-generation'], ['LFM3-VL-2B-LiteRT', 'image-text-to-text'], ['Qwen4-35B-A3B', 'image-text-to-text'], ['LFM2.5-1.2B-JP', 'text-generation'], ['Qwen3.5-122B-A10B', 'text-generation'], ['SmolVLM2-500M', 'image-text-to-text']].map(([name, art]) => ({ repo: 'litert-community/' + name, name, art, stand: '2026-12-01', ladungen: 1, dateien: [name + '.litertlm'] }))], dateien: [{ pfad: 'Qwen3.5-2B_int8.litertlm', groesse: 1.97e9, sha256: '' }], holen: true }[m.op] ?? true;
      if (m.op === 'paketWeg') D.pakete[m.id] = false;
      if (m.op === 'paket') (async () => { re({ t: 'lader', v: 'laedt', name: 'Paket', paket: m.id, gesamt: 6e8, da: 3e8, tempo: 21e6 }); await warte(150); D.pakete[m.id] = true; re({ t: 'lader', v: 'fertig', name: 'Paket', paket: m.id }); })();
      if (m.op === 'loeschen') D.modelle = D.modelle.filter(x => x.datei !== m.datei);
      if (m.op === 'holen') (async () => { for (let k = 1; k <= 4; k++) { re({ t: 'lader', v: 'laedt', name: m.name, gesamt: 2.48e9, da: k * 0.6e9, tempo: 21e6 }); await warte(D.ladeTakt || 60); } const d = '/m/' + m.datei; D.modelle.push({ datei: d, name: m.name, groesse: 2.48e9, zwischen: 0 }); re({ t: 'lader', v: 'fertig', name: m.name, datei: d }); })();
      return re({ t: 'ret', i: m.i, v }); }
    if (m.t === 'anhang') { const l = D.anhang[m.was]; for (const v of l) { re({ t: 'anhang', start: 1 }); setTimeout(() => re(v.x ? { t: 'anhang', x: v.x } : { t: 'anhang', v: { ...v } }), 60); } return; }
    if (m.t === 'sprache') { const sp = (a, v = {}) => re({ t: 'sprache', i: m.i, a, v });
      if (m.op === 'stopp') { D.halt = m.i; if (m.weg) sp('abbruch'); return; } if (m.op === 'ende') return; D.halt = 0;
      if (D.keinMikro) { D.keinMikro = false; return sp('fehler', { x: 'Zum Sprechen braucht KI Lokal die Mikrofon-Erlaubnis.', erlaubnis: true }); }
      if (m.op === 'sprich') { sp('laedt'); await warte(30); for (let k = 0; k < m.saetze.length && D.halt !== m.i; k++) { sp('spricht', { n: k }); await warte(D.satzMs || 40); } return sp('fertig'); }
      sp('laedt'); sp('hoert'); sp('bereit'); let sek = 0; const uhr = setInterval(() => sp('pegel', { v: 0.3 + Math.random() * 0.6, sek: ++sek }), 40);
      if (m.op === 'diktat') for (const s of D.diktat) { if (D.halt === m.i) break; const w = s.split(' '); sp('vorlaeufig', { v: w.slice(0, Math.ceil(w.length / 2)).join(' ') }); await warte(D.wortMs || 60); sp('satz', { v: s }); await warte(D.wortMs || 60); }
      while (D.halt !== m.i) await warte(10); clearInterval(uhr); sp('aus'); await warte(30); return sp('fertig', m.op === 'aufnahme' ? { text: D.text, sek: 75, datei: 'x.wav' } : { text: '', sek }); }
    if (m.t !== 'motor') return;
    if (m.op === 'info') return mo('fertig', D.info);
    if (m.op === 'stopp') { stopp = true; return; }
    if (m.op === 'ende') { geladen = ''; return re({ t: 'motor', i: 0, a: 'tot', v: { gewollt: true } }); }
    stopp = false; const laden = async a => { const k = JSON.stringify(a); if (geladen !== k) { mo('stand', { v: 'laedt' }); await warte(D.ladeMs || 40); geladen = k; mo('geladen', { datei: a.datei, bild: a.bild, ton: a.ton, gpu: a.werk === 'gpu', kontext: a.kontext, merkmale: D.info }); } };
    if (m.op === 'laden') { await laden(m.m); return mo('fertig', {}); }
    if (m.op === 'chat') { await laden(m.m); if (D.tot) { const g = D.tot; D.tot = null; geladen = ''; return re({ t: 'motor', i: m.i, a: 'tot', v: { gewollt: false, grund: g } }); } if (D.fehler) { const x = D.fehler; D.fehler = null; return mo('fehler', { x, d: 'Failed to create engine: ' + 'x/'.repeat(90) }); }
      mo('stand', { v: 'liest' }); await warte(30); if (m.k.denken) mo('text', { v: '', d: 'Ich überlege kurz.' }); let n = 0; for (const w of D.antwort.match(/\S+\s*|\n/g)) { if (stopp) return mo('abbruch'); mo('text', { v: w, d: '' }); n++; await warte(D.takt); }
      return mo('fertig', { ms: 21345, erstes: 1834, ende: 'stop', kontext: m.m.kontext, gpu: m.m.werk === 'gpu', belegt: 412, gelesen: 96, geschrieben: 187, leseTempo: 118.6, schreibTempo: 9.4, weg: 0, weiter: m.verlauf.length > 0 }); }
    if (m.op === 'tempo') { for (let n = 0; n < m.laeufe.length; n++) { const l = m.laeufe[n]; mo('lauf', { n, v: 'laedt' }); await warte(D.ladeMs || 40); mo('lauf', { n, v: 'rechnet' }); await warte(40); if (stopp) return mo('abbruch'); mo('messung', l.werk === 'gpu' && D.keineGpu ? { n, x: 'Der Grafikchip kann dieses Modell nicht laden.', grad: 30, gradNach: 30 } : { n, ladeMs: 6200, erstes: l.werk === 'gpu' ? 2100 : 7400, schreibTempo: l.turbo === 'an' ? 14.2 : l.werk === 'gpu' ? 9.6 : 6.1, leseTempo: l.werk === 'gpu' ? 121 : 38.5, grad: 30.1, gradNach: 31.4, drossel: 0 }); } mo('fertig'); }
  } };
}
