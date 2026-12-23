// Stellt den Python-Teil zusammen: Pyodide, Office-Pakete und Schriften. Jede Datei wird gegen ihre Prüfsumme geprüft.
// Aufruf: node holen.mjs   (Ergebnis: android/py, wird nicht eingecheckt)
import { execSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, '..', 'py'), tmp = path.join(here, '..', 'out', 'npm');
const PYODIDE = '314.0.8', FEST = ['lxml', 'pillow', 'fonttools', 'typing-extensions'];
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(tmp, { recursive: true });
fs.writeFileSync(path.join(tmp, 'package.json'), '{}'); execSync(`npm i --no-audit --no-fund --ignore-scripts pyodide@${PYODIDE} dejavu-fonts-ttf@2.37.3`, { cwd: tmp, stdio: 'ignore' });
const P = path.join(tmp, 'node_modules', 'pyodide');
for (const f of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip']) fs.copyFileSync(path.join(P, f), path.join(out, f));
for (const f of ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf']) fs.copyFileSync(path.join(tmp, 'node_modules', 'dejavu-fonts-ttf', 'ttf', f), path.join(out, f));
const lock = JSON.parse(fs.readFileSync(path.join(P, 'pyodide-lock.json'))), base = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE}/full/`;
async function get(url, sha, file) {
  const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status); const b = Buffer.from(await r.arrayBuffer());
  const h = createHash('sha256').update(b).digest('hex'); if (h !== sha) throw Error('Prüfsumme falsch: ' + file);
  fs.writeFileSync(path.join(out, file), b); console.log('TEST Paket', file, (b.length / 1024).toFixed(0) + ' KB');
}
for (const n of FEST) await get(base + lock.packages[n].file_name, lock.packages[n].sha256, lock.packages[n].file_name);
for (const z of JSON.parse(fs.readFileSync(path.join(here, 'zusatz.json')))) {
  const j = await (await fetch(`https://pypi.org/pypi/${z.name}/${z.version}/json`)).json(), u = j.urls.find(x => x.filename === z.file_name);
  await get(u.url, z.sha256, z.file_name);
  lock.packages[z.name] = { ...z, install_dir: 'site', package_type: 'package', tool: {}, unvendored_tests: false };
}
fs.writeFileSync(path.join(out, 'pyodide-lock.json'), JSON.stringify(lock)); fs.writeFileSync(path.join(out, 'quelle.txt'), base);
fs.copyFileSync(path.join(here, 'helfer.py'), path.join(out, 'helfer.py'));
