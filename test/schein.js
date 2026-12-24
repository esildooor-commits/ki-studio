// Nachgebautes Android für den Oberflächentest im Browser
if (window === top) {
  const LOG = window.__LOG = [], D = window.__D = { modelle: [], antwort: 'Das ist **fett**.\n\n1. Eins\n2. Zwei', takt: 15, tot: null, fehler: null, info: { chat: true, maxKontext: 32768, dynamisch: true, turbo: true, denken: true, werke: ['CPU', 'GPU'], vorgabe: { temperatur: 1, topK: 64, topP: 0.95 } } };
  let geladen = '', stopp = false; const warte = ms => new Promise(r => setTimeout(r, ms));
  const P = window.KIPort = { onmessage: null, async postMessage(s) {
    const m = JSON.parse(s); LOG.push(m); const re = o => setTimeout(() => P.onmessage({ data: JSON.stringify(o) }), 0), mo = (a, v = {}) => re({ t: 'motor', i: m.i, a, v });
    if (m.t === 'ruf') { const g = { ram: 12e9, ramFrei: 5.2e9, frei: 60e9, kerne: 8, geraet: 'Xiaomi 14T', chip: 'MediaTek MT6897', android: '16', grad: 29.4, drossel: 0 };
      const v = { start: { version: '1.0.test', lader: null, lage: g }, lage: g, liste: { modelle: D.modelle, teile: [], frei: 60e9, zwischen: 1.1e8 }, mobil: !!D.mobil, suchen: [{ repo: 'litert-community/Qwen3.5-2B', name: 'Qwen3.5-2B', stand: '2026-11-02', ladungen: 12345, dateien: ['Qwen3.5-2B_int8.litertlm'] }], dateien: [{ pfad: 'Qwen3.5-2B_int8.litertlm', groesse: 1.97e9, sha256: '' }], holen: true }[m.op] ?? true;
      if (m.op === 'loeschen') D.modelle = D.modelle.filter(x => x.datei !== m.datei);
      if (m.op === 'holen') (async () => { for (let k = 1; k <= 4; k++) { re({ t: 'lader', v: 'laedt', name: m.name, gesamt: 2.48e9, da: k * 0.6e9, tempo: 21e6 }); await warte(D.ladeTakt || 60); } const d = '/m/' + m.datei; D.modelle.push({ datei: d, name: m.name, groesse: 2.48e9, zwischen: 0 }); re({ t: 'lader', v: 'fertig', name: m.name, datei: d }); })();
      return re({ t: 'ret', i: m.i, v }); }
    if (m.t !== 'motor') return;
    if (m.op === 'info') return mo('fertig', D.info);
    if (m.op === 'stopp') { stopp = true; return; }
    if (m.op === 'ende') { geladen = ''; return re({ t: 'motor', i: 0, a: 'tot', v: { gewollt: true } }); }
    stopp = false; const laden = async a => { const k = JSON.stringify(a); if (geladen !== k) { mo('stand', { v: 'laedt' }); await warte(D.ladeMs || 40); geladen = k; mo('geladen', { datei: a.datei, gpu: a.werk === 'gpu', kontext: a.kontext, merkmale: D.info }); } };
    if (m.op === 'laden') { await laden(m.m); return mo('fertig', {}); }
    if (m.op === 'chat') { await laden(m.m); if (D.tot) { const g = D.tot; D.tot = null; geladen = ''; return re({ t: 'motor', i: m.i, a: 'tot', v: { gewollt: false, grund: g } }); } if (D.fehler) { const x = D.fehler; D.fehler = null; return mo('fehler', { x, d: 'Failed to create engine: ' + 'x/'.repeat(90) }); }
      mo('stand', { v: 'liest' }); await warte(30); if (m.k.denken) mo('text', { v: '', d: 'Ich überlege kurz.' }); let n = 0; for (const w of D.antwort.match(/\S+\s*|\n/g)) { if (stopp) return mo('abbruch'); mo('text', { v: w, d: '' }); n++; await warte(D.takt); }
      return mo('fertig', { ms: 21345, erstes: 1834, ende: 'stop', kontext: m.m.kontext, gpu: m.m.werk === 'gpu', belegt: 412, gelesen: 96, geschrieben: 187, leseTempo: 118.6, schreibTempo: 9.4, weg: 0, weiter: m.verlauf.length > 0 }); }
    if (m.op === 'tempo') { for (let n = 0; n < m.laeufe.length; n++) { const l = m.laeufe[n]; mo('lauf', { n, v: 'laedt' }); await warte(D.ladeMs || 40); mo('lauf', { n, v: 'rechnet' }); await warte(40); if (stopp) return mo('abbruch'); mo('messung', l.werk === 'gpu' && D.keineGpu ? { n, x: 'Der Grafikchip kann dieses Modell nicht laden.', grad: 30, gradNach: 30 } : { n, ladeMs: 6200, erstes: l.werk === 'gpu' ? 2100 : 7400, schreibTempo: l.turbo === 'an' ? 14.2 : l.werk === 'gpu' ? 9.6 : 6.1, leseTempo: l.werk === 'gpu' ? 121 : 38.5, grad: 30.1, gradNach: 31.4, drossel: 0 }); } mo('fertig'); }
  } };
}
