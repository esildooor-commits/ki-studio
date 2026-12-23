/* Python (Pyodide) in einem abgeschotteten Worker: kein Internet, kein Zugriff auf App, Schlüssel oder Chats.
   Sieht nur die Dateien, die mitgeschickt werden, unter /arbeit. PYBASE wird davor eingesetzt. */
let py = null, zeilen = [], menge = 0;
const sagen = t => { if (menge < 60000) { zeilen.push(t); menge += t.length + 1; } };
async function starten() {
  const { loadPyodide } = await import(PYBASE + 'pyodide.mjs');
  py = await loadPyodide({ indexURL: PYBASE, env: { HOME: '/arbeit', MPLBACKEND: 'Agg', PYTHONUTF8: '1' }, stdout: sagen, stderr: sagen });
  py.FS.mkdirTree('/arbeit'); py.FS.mkdirTree('/schrift'); py.FS.mkdirTree('/hilfe');
  py.FS.writeFile('/hilfe/helfer.py', await (await fetch(PYBASE + 'helfer.py')).text());
  py.runPython('import sys, os; sys.path.append("/hilfe"); os.chdir("/arbeit")');
}
const alle = (d = '/arbeit', o = []) => { for (const n of py.FS.readdir(d)) { if (n === '.' || n === '..') continue; const p = d + '/' + n; if (py.FS.isDir(py.FS.stat(p).mode)) alle(p, o); else o.push(p); } return o; };
const leeren = (d = '/arbeit') => { for (const n of py.FS.readdir(d)) { if (n === '.' || n === '..') continue; const p = d + '/' + n; if (py.FS.isDir(py.FS.stat(p).mode)) { leeren(p); py.FS.rmdir(p); } else py.FS.unlink(p); } };
const gleich = (a, b) => { if (!a || a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
self.onmessage = async e => {
  const m = e.data, r = { id: m.id, files: [] };
  zeilen = []; menge = 0;
  try {
    if (!py) { postMessage({ id: m.id, stand: 'Python startet …' }); await starten(); }
    py.runPython('import os; os.chdir("/arbeit")'); leeren();
    const vor = new Map();
    for (const f of m.files) { const p = '/arbeit/' + f.path, u = new Uint8Array(f.data); py.FS.mkdirTree(p.slice(0, p.lastIndexOf('/'))); py.FS.writeFile(p, u); vor.set(p, u); }
    // Pakete passend zum Programm laden
    const c = m.code, zusatz = [];
    if (/helfer/.test(c)) { if (/\bexcel\b/.test(c)) zusatz.push('openpyxl'); if (/\bpdf\b/.test(c)) zusatz.push('fpdf2'); if (/\blesen\b/.test(c)) zusatz.push(...(m.lesen || ['openpyxl', 'python-docx', 'python-pptx', 'pypdf'])); }
    if (/read_excel|to_excel/.test(c)) zusatz.push('openpyxl');
    const melden = { messageCallback: () => postMessage({ id: m.id, stand: 'Pakete werden geladen …' }), errorCallback: t => { r.paket = String(t).slice(0, 300); } };
    if (zusatz.length) await py.loadPackage([...new Set(zusatz)], melden);
    await py.loadPackagesFromImports(c, melden);
    if (/fpdf|\bpdf\s*\(/.test(c) && !py.FS.analyzePath('/schrift/DejaVuSans.ttf').exists)
      for (const n of ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf']) py.FS.writeFile('/schrift/' + n, new Uint8Array(await (await fetch(PYBASE + n)).arrayBuffer()));
    postMessage({ id: m.id, stand: 'Programm läuft …' });
    const raum = py.toPy({ __name__: '__main__' });
    try {
      const w = await py.runPythonAsync(c, { globals: raum, filename: 'programm.py' });
      if (w !== undefined && w !== null) { sagen(String(w)); w.destroy && w.destroy(); }
    } finally { raum.destroy(); py.runPython('import sys, gc, os; sys.stdout.flush(); sys.stderr.flush(); os.chdir("/arbeit"); gc.collect()'); }
    let sum = 0;
    for (const p of alle()) { const u = py.FS.readFile(p); if (gleich(vor.get(p), u)) continue; sum += u.length; if (sum > 60e6) throw new Error('Die erzeugten Dateien sind zusammen größer als 60 MB.'); r.files.push({ path: p.slice(8), data: u.buffer }); }
  } catch (x) {
    const t = String(x && x.message || x), i = t.indexOf('File "programm.py"');
    r.error = (i > 0 ? 'Traceback:\n  ' + t.slice(i) : t).trim().slice(-3000); r.files = [];
  }
  r.out = zeilen.join('\n');
  postMessage(r, r.files.map(f => f.data));
};
