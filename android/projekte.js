'use strict';
/* Nur Android: Projekte mit eigenem Ordner, Python mit Office-Dateien und Schalter für die Funktionen.
   index.html ruft diesen Teil über NATIVE.X auf; S, h, TOOLS usw. kommen von dort. Ohne Android-App passiert nichts. */
(() => {
  const N = window.NATIVE; if (!N) return;
  const OFFICE = /\.(xlsx|xlsm|docx|pptx)$/i, OLD = /\.(xls|doc|ppt)$/i, TEXT = /\.(txt|md|csv|tsv|json|js|ts|py|html?|css|xml|yml|yaml|ini|log|sql|sh|c|cpp|h|java|tex|svg)$/i;
  const LESEN = { xlsx: ['openpyxl'], xlsm: ['openpyxl'], docx: ['python-docx'], pptx: ['python-pptx'], pdf: ['pypdf'] };
  const MAX_IN = 30e6, PART = 11000;
  const FN = [
    ['python', 'Python und Office-Dateien', 'Excel, Word, PowerPoint und PDF erstellen und lesen, rechnen, auswerten. Läuft abgeschottet und nur, wenn es gebraucht wird.', ['run_python']],
    ['dateien', 'Dateien im Arbeitsordner', 'Agenten dürfen Dateien im offenen Projekt oder Chat lesen und schreiben, sonst nirgends. Löschen können sie nichts.', ['files_list', 'file_read', 'file_write']],
    ['internet', 'Internet-Werkzeuge', 'Wikipedia, Webseite lesen, Websuche.', ['wikipedia', 'web_fetch', 'web_search']],
    ['notizen', 'Notizen', 'Notizen speichern und lesen.', ['notes_save', 'notes_list']],
    ['js', 'JavaScript', 'Kleine Programme in einer abgeschotteten Umgebung.', ['run_js']],
    ['pakete', 'Zusatzpakete für Python', 'Lädt große Pakete wie pandas oder matplotlib einmalig nach, wenn ein Programm sie braucht (je etwa 5 bis 20 MB).', []],
  ];
  const OFFICE_AGENT = {
    id: 'office', name: 'Office-Helfer', emoji: '🗂️', model: null, temperature: null, maxTokens: null, contextCount: 30,
    tools: ['run_python', 'files_list', 'file_read', 'file_write', 'notes_save', 'notes_list', 'calculator', 'get_datetime'],
    prompt: 'Du bist ein Office-Helfer und arbeitest mit Dateien im Arbeitsordner. Antworte auf Deutsch, kurz und klar.\n\nSo gehst du vor:\n1. Lies zuerst die Dateien, um die es geht (file_read), bevor du etwas änderst.\n2. Erstelle oder ändere Excel, Word, PowerPoint und PDF mit run_python. Beim Ändern lädst du die vorhandene Datei und lässt Aufbau, Formeln und Formatierung stehen.\n3. Prüfe das Ergebnis: Lies die erzeugte Datei noch einmal und kontrolliere Zahlen und Text.\n4. Sag am Ende in ein bis zwei Sätzen, was du gemacht hast und wie die Datei heißt. Die App zeigt die Datei selbst zum Öffnen an.\n\nErfinde keine Werte, Namen oder Messergebnisse. Fehlt etwas, lass das Feld leer und sag es. Daten im Format TT.MM.JJJJ, Dateinamen kurz und verständlich.',
  };

  /* ===== Python ===== */
  const PY = {
    frame: null, run: null, seq: 0, idle: 0, queue: Promise.resolve(),
    kill(msg) { clearTimeout(this.idle); this.frame?.remove(); this.frame = null; const r = this.run; this.run = null; if (r) { clearTimeout(r.tm); r.rej(new Error(msg)); } },
    async start() {
      if (this.frame) return;
      const src = `const PYBASE=${JSON.stringify(location.origin + '/py/')};\n` + await (await fetch('py-worker.js')).text();
      const js = s => JSON.stringify(s).replace(/</g, '\\u003c');
      const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.style.display = 'none';
      const own = location.origin + '/py/';
      // Nur der mitgelieferte Python-Teil ist erreichbar, das Internet nicht
      f.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob: ${own}; worker-src blob:; connect-src ${own}">
<script>const w=new Worker(URL.createObjectURL(new Blob([${js(src)}],{type:'text/javascript'})));w.onmessage=e=>parent.postMessage(e.data,'*',(e.data.files||[]).map(f=>f.data));w.onerror=e=>parent.postMessage({absturz:String(e.message||'Python ist abgestürzt')},'*');onmessage=e=>{if(e.source===parent)w.postMessage(e.data,e.data.files.map(f=>f.data))};parent.postMessage({bereit:1},'*')<\/script>`;
      this.frame = f;
      await new Promise((res, rej) => {
        const t = setTimeout(() => { this.kill(''); rej(new Error('Python startet nicht')); }, 20000);
        f.ready = () => { clearTimeout(t); res(); }; document.body.append(f);
      });
    },
    /** files: [{path, data: ArrayBuffer}] → {out, error, files} */
    exec(o) { const p = this.queue.then(() => this.exec1(o)); this.queue = p.catch(() => {}); return p; },
    async exec1({ code, files = [], lesen, signal, stand }) {
      if (signal?.aborted) throw new Error('Abgebrochen');
      clearTimeout(this.idle); await this.start();
      const stop = () => this.kill('Abgebrochen'); signal?.addEventListener('abort', stop);
      try {
        return await new Promise((res, rej) => {
          const r = this.run = { id: ++this.seq, res, rej, tm: 0 };
          r.limit = s => { clearTimeout(r.tm); r.tm = setTimeout(() => this.kill(`Zeitüberschreitung: Das Programm lief länger als ${s} Sekunden und wurde beendet.`), s * 1000); };
          r.stand = t => { r.limit(/läuft/.test(t) ? 120 : 300); stand?.(t); };
          r.limit(300); this.frame.contentWindow.postMessage({ id: r.id, code, files, lesen }, '*', files.map(f => f.data));
        });
      } finally { signal?.removeEventListener('abort', stop); if (this.frame) this.idle = setTimeout(() => this.kill(''), 120000); }
    },
  };
  addEventListener('message', e => {
    if (!PY.frame || e.source !== PY.frame.contentWindow) return;
    const m = e.data || {}, r = PY.run;
    if (m.bereit) return PY.frame.ready?.();
    if (m.absturz) return PY.kill('Python wurde beendet: ' + String(m.absturz).slice(0, 200));
    if (!r || m.id !== r.id) return;
    if (m.stand) return r.stand(String(m.stand));
    PY.run = null; clearTimeout(r.tm); r.res(m);
  });

  /* ===== Arbeitsordner ===== */
  const bufOf = b64 => N.bytes(b64).buffer, base = p => p.slice(p.lastIndexOf('/') + 1), ext = p => (/\.([^.]+)$/.exec(p) || [, ''])[1].toLowerCase();
  const mb = n => (n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB');
  const proj = id => S.projects.find(p => p.id === id) || null;
  const rootP = p => p.root || 'app:p_' + p.id;
  const rootOf = c => { const p = proj(c.projectId); return p ? rootP(p) : 'app:c_' + c.id; };
  const saveProjects = () => DB.put('kv', S.projects, 'projects');
  const list = root => N.call('list', { root });
  const read = async (root, path) => bufOf(await N.call('read', { root, path }));
  const put = (root, path, buf, op = 'write') => N.call(op, { root, path, d: b64OfBuffer(buf) });
  const on = k => S.settings.funktionen?.[k] !== false;
  const groupOf = t => FN.find(f => f[3].includes(t));
  const usable = n => { const g = groupOf(n); return !g || on(g[0]); };
  const emojiOf = p => ({ xlsx: '📊', xlsm: '📊', csv: '📊', docx: '📝', pptx: '📽️', pdf: '📕', png: '🖼️', jpg: '🖼️', jpeg: '🖼️', svg: '🖼️', zip: '🗜️' })[ext(p)] || '📄';
  const hasFiles = a => on('dateien') && (a.tools || []).some(t => ['run_python', 'file_read'].includes(t) && usable(t));

  async function toText(name, buf, signal) {
    const e = ext(name);
    if (e === 'pdf') return (await pdfToText(buf)) || '(Kein Text im PDF, vermutlich ein Scan)';
    if (OLD.test(name)) throw new Error(`Das alte Format .${e} geht nicht. Bitte in Office als .${e}x speichern.`);
    if (OFFICE.test(name)) {
      if (!on('python')) throw new Error('Für Office-Dateien bitte Python einschalten (Einstellungen → Werkzeuge).');
      const r = await PY.exec({ code: `import helfer\nprint(helfer.lesen('datei.${e}'))`, files: [{ path: 'datei.' + e, data: buf }], lesen: LESEN[e], signal });
      if (r.error) throw new Error('Datei nicht lesbar: ' + r.error.trim().split('\n').pop());
      return r.out;
    }
    const u = new Uint8Array(buf); if (u.subarray(0, 4000).includes(0)) throw new Error('Diese Datei enthält keinen lesbaren Text.');
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch { return new TextDecoder('windows-1252').decode(u); }
  }

  /* ===== Werkzeuge ===== */
  const str = d => ({ type: 'string', description: d });
  const NEW_TOOLS = {
    run_python: {
      label: 'Python', description: `Führt ein Python-Programm (3.14) aus. Damit Dateien erstellen, ändern, auswerten. Arbeitsverzeichnis ist der Arbeitsordner: Dateien über ihren Namen öffnen und speichern, neue und geänderte Dateien bekommt der Nutzer automatisch. Jeder Aufruf startet neu, Variablen bleiben nicht erhalten. Kein Internet, keine Eingaben, höchstens 120 Sekunden. Ergebnisse mit print() ausgeben.
Bibliotheken: openpyxl und xlsxwriter (Excel), python-docx (Word), python-pptx (PowerPoint), fpdf2 und pypdf (PDF), Pillow, lxml. Nur wenn wirklich nötig: pandas, numpy, matplotlib (großer Download).
Helfer: "import helfer"
- helfer.excel('Liste.xlsx', {'Blatt': [['Kopf1','Kopf2'],[1,2]]}) schreibt eine formatierte Tabelle. Zahlen als Zahl, Daten als datetime.date, Formeln als '=SUM(A2:A9)' (englische Funktionsnamen).
- p = helfer.pdf(quer=False) gibt eine FPDF-Seite mit der Schrift 'Sans' (auch 'B' für fett) zurück, die Umlaute und € kann. Danach p.multi_cell(0, 6, text, new_x='LMARGIN', new_y='NEXT'), p.table(), p.output('Datei.pdf').
- helfer.lesen('Datei.docx') liefert den Text einer Excel-, Word-, PowerPoint- oder PDF-Datei.`,
      parameters: { type: 'object', properties: { code: str('Vollständiges Python-Programm') }, required: ['code'] },
      async run({ code }, ctx) {
        code = String(code || ''); const inn = [], skip = []; let root = null, sum = 0;
        if (on('dateien') && ctx.chat) {
          root = rootOf(ctx.chat);
          // Nur mitgeben, was das Programm nennt; durchsucht es den Ordner, dann alles bis zur Grenze
          const all = await list(root), every = /listdir|scandir|glob|os\.walk|iterdir|rglob/.test(code);
          for (const f of all) {
            if (!every && !code.includes(base(f.path)) && !code.includes(base(f.path).replace(/\.[^.]+$/, ''))) continue;
            if (sum + f.size > MAX_IN) { skip.push(f.path); continue; }
            sum += f.size; inn.push({ path: f.path, data: await read(root, f.path) });
          }
        }
        const r = await PY.exec({ code, files: inn, signal: ctx.signal, stand: ctx.stand }), files = [];
        if (root) for (const f of r.files) { await put(root, f.path, f.data); files.push({ path: f.path, size: f.size ?? f.data.byteLength }); }
        const p = [];
        if (r.out) p.push('Ausgabe:\n' + (r.out.length > 9000 ? r.out.slice(0, 9000) + '\n…[gekürzt]' : r.out));
        if (r.error) p.push('Fehler (es wurden keine Dateien gespeichert):\n' + r.error);
        if (r.error && /ModuleNotFoundError|No module named/.test(r.error)) p.push(on('pakete') ? 'Diese Bibliothek gibt es hier nicht.' + (r.paket ? ' ' + r.paket : '') : 'Zusatzpakete sind in den Einstellungen ausgeschaltet.');
        if (skip.length) p.push('Zu groß, nicht mitgegeben: ' + skip.slice(0, 10).join(', '));
        if (files.length) p.push('Gespeichert: ' + files.map(f => `${f.path} (${mb(f.size)})`).join(', '));
        else if (r.files.length && !root) p.push('Der Dateizugriff ist ausgeschaltet, Dateien wurden nicht gespeichert.');
        return { text: p.join('\n\n') || '(keine Ausgabe, nutze print())', files, error: !!r.error };
      },
    },
    files_list: {
      label: 'Dateien auflisten', description: 'Listet die Dateien im Arbeitsordner mit Größe und Änderungsdatum auf.',
      parameters: { type: 'object', properties: {} },
      async run(a, ctx) { const l = await list(rootOf(ctx.chat)); return l.length ? l.slice(0, 300).map(f => `${f.path} · ${mb(f.size)} · ${new Date(f.ts).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}`).join('\n') + (l.length > 300 ? `\n… und ${l.length - 300} weitere` : '') : 'Der Arbeitsordner ist leer.'; },
    },
    file_read: {
      label: 'Datei lesen', description: 'Liest eine Datei aus dem Arbeitsordner als Text: Excel (mit Zellen und Formeln), Word, PowerPoint, PDF, CSV, Text. Lange Dateien kommen in Teilen.',
      parameters: { type: 'object', properties: { path: str('Dateiname im Arbeitsordner'), part: { type: 'integer', description: 'Teil bei langen Dateien, beginnt bei 1' } }, required: ['path'] },
      async run({ path, part }, ctx) {
        const t = await toText(String(path), await read(rootOf(ctx.chat), String(path)), ctx.signal), n = Math.max(1, Math.ceil(t.length / PART)), i = Math.min(n, Math.max(1, +part || 1));
        return (n > 1 ? `[Teil ${i} von ${n}]\n` : '') + (t.slice((i - 1) * PART, i * PART) || '(leer)');
      },
    },
    file_write: {
      label: 'Textdatei schreiben', description: 'Schreibt eine reine Textdatei (txt, md, csv, html, json …) in den Arbeitsordner. Eine vorhandene Fassung wird vorher unter „Alt“ gesichert. Für Excel, Word, PowerPoint und PDF run_python benutzen.',
      parameters: { type: 'object', properties: { path: str('Dateiname'), text: str('Vollständiger Inhalt') }, required: ['path', 'text'] },
      async run({ path, text }, ctx) {
        path = String(path); if (OFFICE.test(path) || OLD.test(path) || /\.pdf$/i.test(path)) throw new Error('Für dieses Format bitte run_python benutzen.');
        const b = new TextEncoder().encode((/\.csv$/i.test(path) ? '\ufeff' : '') + String(text)); await put(rootOf(ctx.chat), path, b.buffer);
        return { text: `Gespeichert: ${path} (${mb(b.length)})`, files: [{ path, size: b.length }] };
      },
    },
  };

  /* ===== Oberfläche ===== */
  const busyRow = t => h('p', { class: 'dim sm row' }, h('span', { class: 'spin' }), t);
  const act = async (op, root, path) => { try { await N.call(op, { root, path }); } catch (e) { toast(e.message); } };
  const fileMenu = (root, f, redraw) => actionSheet(base(f.path), [
    { label: 'Öffnen', fn: () => act('open', root, f.path) }, { label: 'Teilen', fn: () => act('share', root, f.path) }, { label: 'Speichern unter …', fn: () => act('saveAs', root, f.path) },
    { label: 'Löschen', danger: true, fn: async () => { if (await confirmDialog('Datei löschen?', '„' + f.path + '“ wird endgültig gelöscht.', 'Löschen')) { await act('delete', root, f.path); redraw(); } } },
  ]);
  function fileList(root, onCount) {
    const box = h('div');
    const draw = async () => {
      box.innerHTML = ''; box.append(busyRow('Dateien werden gelesen …'));
      try {
        const l = await list(root); box.innerHTML = ''; onCount?.(l);
        box.append(h('p', { class: 'dim sm' }, l.length ? `${l.length} ${l.length === 1 ? 'Datei' : 'Dateien'}, ${mb(l.reduce((s, f) => s + f.size, 0))}` + (l.length >= 500 ? ' (es werden nur die ersten 500 gezeigt)' : '') : 'Noch keine Dateien.'),
          h('div', { class: 'mlist' }, l.map(f => h('div', { class: 'mrow', onclick: () => fileMenu(root, f, draw) }, h('span', null, emojiOf(f.path)), h('span', { style: { flex: 1 } }, f.path), h('span', { class: 'dim sm' }, mb(f.size))))));
      } catch (e) { box.innerHTML = ''; box.append(h('p', { class: 'err' }, e.message)); }
    };
    const inp = h('input', { type: 'file', multiple: true, hidden: true, onchange: async e => {
      const fs = [...e.target.files]; e.target.value = '';
      for (const f of fs) try { if (f.size > MAX_IN) throw new Error('größer als 30 MB'); await put(root, f.name, await f.arrayBuffer(), 'add'); } catch (x) { toast(f.name + ': ' + x.message); }
      draw();
    } });
    draw(); return h('div', null, box, inp, h('button', { class: 'btn sm', style: { marginTop: '.6rem' }, onclick: () => inp.click() }, '＋ Dateien hinzufügen'));
  }
  async function moveChat(c, id) {
    if (S.running.has(c.id)) return toast('Bitte zuerst stoppen.');
    const from = rootOf(c), own = !c.projectId; c.projectId = id || undefined;
    try { if (own && id && await N.call('copyAll', { root: from, to: rootOf(c) })) toast('Dateien ins Projekt übernommen'); if (own && id) await N.call('wipe', { root: from }); }
    catch (e) { c.projectId = own ? undefined : c.projectId; return toast(e.message); }
    if (S.project !== null) S.project = c.projectId || null;
    await saveChat(c); render();
  }
  function folderDialog(chat) {
    const ag = getAgent(chat.agentId), p = proj(chat.projectId);
    const m = openModal({ title: 'Arbeitsordner', body: h('div', null,
      h('div', { class: 'field' }, h('label', null, 'Projekt für diesen Chat'), select([['', 'Kein Projekt'], ...S.projects.map(x => [x.id, x.emoji + ' ' + x.name])], chat.projectId || '', async v => { m.close(); await moveChat(chat, v); })),
      p ? h('p', { class: 'dim sm' }, p.root ? 'Ordner auf dem Handy: ' + p.folder : 'Dateien liegen in der App') : h('p', { class: 'dim sm' }, 'Ohne Projekt gehören die Dateien nur zu diesem Chat und werden mit ihm gelöscht.'),
      hasFiles(ag) ? null : h('div', { class: 'banner' }, h('p', null, `Der Agent „${ag.name}“ arbeitet nicht mit Dateien.`), S.agents.some(a => a.id === 'office') ? h('button', { class: 'btn sm primary', onclick: async () => { chat.agentId = 'office'; await saveChat(chat); m.close(); render(); } }, 'Zum Office-Helfer wechseln') : null),
      fileList(rootOf(chat))), buttons: [{ label: 'Schließen' }] });
  }
  function editProject(p) {
    const neu = !p, d = p ? { ...p } : { id: uid(), name: '', emoji: '📁', prompt: '', root: null, folder: '', agentId: 'office', createdAt: Date.now() };
    const name = h('input', { class: 'inp', value: d.name, placeholder: 'z. B. Maschinenprüfung' }), emoji = h('input', { class: 'inp', value: d.emoji, maxlength: 4, style: { width: '4.5rem', textAlign: 'center' } });
    const prompt = h('textarea', { class: 'inp', style: { minHeight: '7rem' }, value: d.prompt, placeholder: 'Was soll der Agent in diesem Projekt immer wissen oder beachten?' });
    const where = h('div'), drawWhere = () => {
      where.innerHTML = ''; where.append(h('p', { class: 'dim sm' }, d.root ? 'Auf dem Handy: ' + d.folder + '. Bleibt erhalten, auch wenn du die App löschst.' : d.lost ? `Der Ordner „${d.lost}“ muss neu gewählt werden.` : 'In der App. Beim Löschen der App sind die Dateien weg.'),
        h('div', { class: 'row knoepfe' }, h('button', { class: 'btn sm', onclick: async () => { const r = await N.call('folder'); if (r) { d.root = r.root; d.folder = r.name; d.lost = ''; drawWhere(); } } }, d.root ? 'Anderen Ordner wählen' : 'Eigenen Ordner wählen'),
          d.root ? h('button', { class: 'btn sm', onclick: () => { d.root = null; d.folder = ''; drawWhere(); } }, 'In der App speichern') : null));
    }; drawWhere();
    const buttons = [{ label: 'Abbrechen' }, { label: 'Speichern', primary: true, onClick: async () => {
      if (!name.value.trim()) { toast('Bitte einen Namen eingeben.'); return false; }
      Object.assign(d, { name: name.value.trim(), emoji: emoji.value.trim() || '📁', prompt: prompt.value.trim() });
      if (p && rootP(p) !== rootP(d)) try {
        if ((await list(rootP(p))).length && await confirmDialog('Dateien mitnehmen?', 'Die vorhandenen Dateien werden in den neuen Ordner kopiert. Am alten Ort bleiben sie liegen.', 'Kopieren')) await N.call('copyAll', { root: rootP(p), to: rootP(d) });
      } catch (e) { toast(e.message); }
      if (neu) S.projects.push(d); else Object.assign(p, d);
      await saveProjects(); render();
    } }];
    if (!neu) buttons.unshift({ label: 'Löschen', danger: true, onClick: async () => {
      let n = 0; if (!p.root) try { n = (await list(rootP(p))).length; } catch { /* leer */ }
      const t = 'Die Chats bleiben erhalten. ' + (p.root ? `Der Ordner „${p.folder}“ und seine Dateien bleiben auf dem Handy.` : n ? `${n} ${n === 1 ? 'Datei' : 'Dateien'} in der App und die Projektnotizen werden endgültig gelöscht.` : 'Die Projektnotizen werden gelöscht.');
      if (!(await confirmDialog('Projekt löschen?', t, 'Löschen'))) return false;
      for (const c of S.chats) if (c.projectId === p.id) { S.running.get(c.id)?.abort(); delete c.projectId; await saveChat(c); }
      for (const x of await DB.all('notes')) if (x.projectId === p.id) await DB.del('notes', x.id);
      await N.call('wipe', { root: 'app:p_' + p.id }); S.projects = S.projects.filter(x => x !== p); if (S.project === p.id) S.project = null; await saveProjects(); render();
    } });
    openModal({ title: neu ? 'Neues Projekt' : 'Projekt bearbeiten', wide: true, buttons, body: h('div', null,
      h('div', { class: 'field row' }, h('div', null, h('label', { class: 'dim sm' }, 'Symbol'), emoji), h('div', { style: { flex: 1 } }, h('label', { class: 'dim sm' }, 'Name'), name)),
      h('div', { class: 'field' }, h('label', null, 'Speicherort der Dateien'), where),
      h('div', { class: 'field' }, h('label', null, 'Anweisungen'), prompt),
      h('div', { class: 'field' }, h('label', null, 'Agent für neue Chats'), select(S.agents.map(a => [a.id, a.emoji + ' ' + a.name]), getAgent(d.agentId).id, v => { d.agentId = v; }))) });
  }
  function openProject(p) {
    S.project = p.id; const c = S.chats.find(x => x.projectId === p.id && x.messages.length);
    if (c) openChat(c.id); else newChat(getAgent(p.agentId).id);
  }
  function page() {
    const cards = S.projects.map(p => {
      const info = h('div', { class: 'dim sm' }, 'Größe wird gelesen …'), n = S.chats.filter(c => c.projectId === p.id && c.messages.length).length;
      list(rootP(p)).then(l => { info.textContent = `${n} ${n === 1 ? 'Chat' : 'Chats'} · ${l.length >= 500 ? 'über 500' : l.length} ${l.length === 1 ? 'Datei' : 'Dateien'} · ${mb(l.reduce((s, f) => s + f.size, 0))}`; }, e => { info.textContent = e.message; info.className = 'err'; });
      return h('div', { class: 'card' }, h('div', { class: 'em' }, p.emoji), h('b', null, p.name), p.prompt ? h('div', { class: 'desc' }, p.prompt) : null,
        h('div', { class: 'badges' }, h('span', { class: 'badge' }, p.root ? '📂 ' + p.folder : p.lost ? '⚠ Ordner neu wählen' : 'In der App')), info,
        h('div', { class: 'row' }, h('button', { class: 'btn sm primary', onclick: () => openProject(p) }, 'Öffnen'),
          h('button', { class: 'btn sm', onclick: () => openModal({ title: p.emoji + ' ' + p.name, body: fileList(rootP(p)), buttons: [{ label: 'Schließen' }] }) }, 'Dateien'),
          h('button', { class: 'btn sm', onclick: () => editProject(p) }, 'Bearbeiten')));
    });
    return h('main', { class: 'main' }, h('div', { class: 'page' }, h('div', { class: 'page-in' },
      h('div', { class: 'row' }, h('h2', { style: { flex: 1 } }, 'Projekte'), h('button', { class: 'btn primary', onclick: () => editProject(null) }, '＋ Neues Projekt')),
      h('p', { class: 'dim sm' }, 'Ein Projekt sammelt Chats, Dateien, Notizen und Anweisungen zu einem Thema. Der Agent sieht nur das Projekt, in dem der Chat liegt.'),
      cards.length ? h('div', { class: 'cards' }, cards) : h('p', { class: 'dim pad' }, 'Noch keine Projekte.'))));
  }

  const raw = new WeakMap(); // Originaldateien der Anhänge bis zum Senden
  const usageRow = () => {
    const t = h('span', { class: 'dim sm' }, '…'), draw = () => N.call('usage').then(u => { t.textContent = `Dateien: ${mb(u.files)} · Zusatzpakete: ${mb(u.packages)}`; }).catch(() => {}); draw();
    return srow('Dateien und Python', h('div', null, t, h('br'), h('button', { class: 'btn sm', onclick: async () => { PY.kill(''); await N.call('clearPackages'); draw(); toast('Zusatzpakete gelöscht'); } }, 'Zusatzpakete löschen')), 'Zusatzpakete werden bei Bedarf neu geladen.');
  };

  N.X = {
    PY, FN, usable, rootOf, list, toText, page, editProject, folderDialog, usageRow, OFFICE,
    async load() {
      Object.assign(TOOLS, NEW_TOOLS); S.project = null;
      const st = S.settings; st.funktionen = { ...Object.fromEntries(FN.map(f => [f[0], true])), ...(st.funktionen || {}) };
      S.projects = (await DB.get('kv', 'projects')) || [];
      if (!st.officeAgent) { if (!S.agents.some(a => a.id === 'office')) { S.agents.splice(1, 0, structuredClone(OFFICE_AGENT)); await saveAgents(); } st.officeAgent = 1; await saveSettings(); }
      // Der allgemeine Assistent darf ins Internet (einmalige Ergänzung für vorhandene Einrichtungen)
      if (!st.webAgent) { const d = S.agents.find(a => a.id === 'default'); if (d) { d.tools = [...new Set([...(d.tools || []), 'web_search', 'web_fetch', 'wikipedia'])]; await saveAgents(); } st.webAgent = 1; await saveSettings(); }
      // Die Schalter „vorher fragen“ waren missverständlich beschriftet: bei harmlosen Werkzeugen einmalig aus
      if (!st.frageNeu) { for (const k of ['web_search', 'web_fetch', 'wikipedia', 'get_datetime', 'calculator', 'notes_list', 'files_list', 'file_read']) st.confirm[k] = false; st.frageNeu = 1; await saveSettings(); }
      N.call('packages', { on: on('pakete') }).catch(() => {});
    },
    // Text für den Systemprompt: Projekt und Dateien
    async system(agent, chat) {
      const p = proj(chat.projectId); let s = '';
      if (p) s += `\n\nProjekt: „${p.name}“.` + (p.prompt ? '\nAnweisungen zum Projekt:\n' + p.prompt : '');
      if (hasFiles(agent)) try {
        const l = await list(rootOf(chat));
        s += '\n\nDateien im Arbeitsordner: ' + (l.length ? l.slice(0, 80).map(f => f.path).join('; ') + (l.length > 80 ? ` … und ${l.length - 80} weitere (files_list)` : '') : 'noch keine') + '.';
      } catch (e) { s += '\n\nDer Arbeitsordner ist gerade nicht erreichbar: ' + e.message; }
      return s;
    },
    steps: (n, tools) => Math.max(n, tools.some(t => t.name === 'run_python') ? 15 : 0),
    // Office-Anhang lesen; gibt false zurück, wenn der Dateityp nicht passt
    async attach(f) {
      if (OLD.test(f.name)) { toast('Altes Format. Bitte in Office als .xlsx, .docx oder .pptx speichern.'); return true; }
      if (!OFFICE.test(f.name)) return false;
      if (f.size > MAX_IN) { toast('Datei zu groß (max. 30 MB): ' + f.name); return true; }
      toast('Datei wird gelesen …');
      try { let t = await toText(f.name, await f.arrayBuffer()); if (t.length > 200000) t = t.slice(0, 200000) + '\n…[gekürzt]'; S.pending.push({ type: 'text', name: f.name, text: t }); }
      catch (e) { toast(e.message); }
      return true;
    },
    remember(f, n) { for (const a of S.pending.slice(n)) raw.set(a, f); },
    // Beim Senden: Anhänge in den Arbeitsordner legen, wenn der Agent mit Dateien arbeitet
    async keep(chat, agent) {
      const m = [...chat.messages].reverse().find(x => x.role === 'user'); if (!m || !hasFiles(agent)) return;
      for (const a of m.attachments || []) {
        const f = raw.get(a); if (!f || a.path || f.size > MAX_IN) continue;
        try { a.path = await put(rootOf(chat), f.name, await f.arrayBuffer(), 'add'); if (a.type === 'text' && a.text.length > 8000) a.text = a.text.slice(0, 8000) + `\n…[gekürzt, alles mit file_read lesen]`; }
        catch (e) { toast(f.name + ': ' + e.message); }
        raw.delete(a);
      }
    },
    files(chat, msgs) {
      const m = new Map(); for (const t of msgs) for (const f of t.files || []) { m.delete(f.path); m.set(f.path, f); }
      if (!m.size) return null; const root = rootOf(chat);
      return h('div', { class: 'fcards' }, [...m.values()].map(f => h('div', { class: 'fcard' }, h('span', { class: 'fe' }, emojiOf(f.path)),
        h('div', { class: 'fn' }, h('b', null, base(f.path)), h('span', { class: 'dim sm' }, mb(f.size))),
        h('div', { class: 'fb' }, h('button', { class: 'btn sm primary', onclick: () => act('open', root, f.path) }, 'Öffnen'), h('button', { class: 'btn sm', onclick: () => act('share', root, f.path) }, 'Teilen'), h('button', { class: 'btn sm', onclick: () => act('saveAs', root, f.path) }, 'Speichern')))));
    },
    chip(chat) {
      const p = proj(chat.projectId);
      return h('button', { class: p ? 'chip fchip' : 'ib', title: 'Projekt und Dateien', 'aria-label': 'Projekt und Dateien', onclick: () => folderDialog(chat) }, p ? [h('span', null, p.emoji), h('span', { class: 'cl' }, p.name)] : ic('folder'));
    },
    filter: c => S.project === null || c.projectId === S.project,
    label: c => { const p = S.project === null && proj(c.projectId); return p ? p.emoji + ' ' + p.name + ' · ' : ''; },
    picker: () => (S.projects.length ? h('div', { class: 'ps' }, select([['', 'Alle Chats'], ...S.projects.map(p => [p.id, p.emoji + ' ' + p.name])], S.project || '', v => { S.project = v || null; renderChatList(); })) : null),
    newId: () => (S.project && proj(S.project) ? S.project : undefined),
    newAgent: () => (S.project ? proj(S.project)?.agentId : null),
    gone: c => N.call('wipe', { root: 'app:c_' + c.id }).catch(() => {}),
    switches: () => [h('h3', null, 'Funktionen'), h('p', { class: 'dim sm' }, 'Was hier aus ist, kann kein Agent benutzen.'),
      FN.map(([k, l, d]) => { const r = srow(l, sw(on(k), v => { S.settings.funktionen[k] = v; if (k === 'python' && !v) PY.kill(''); if (k === 'pakete') N.call('packages', { on: v }); saveSettings(); }), d); r.classList.add('kurz'); return r; })],
    export: () => ({ projects: S.projects }),
    async import(d) {
      if (d.projects) { for (const p of d.projects) { const x = proj(p.id); if (x) Object.assign(x, p, { root: x.root, folder: x.folder }); else S.projects.push({ ...p, root: null, folder: '', lost: p.folder || p.lost || '' }); } await saveProjects(); }
      if (d.agents && !d.settings?.officeAgent) S.settings.officeAgent = 0;
      if (d.agents && !d.settings?.webAgent) S.settings.webAgent = 0;
      await saveSettings();
    },
    async reset() { PY.kill(''); await N.call('wipe', { root: 'app:*' }); await N.call('clearPackages'); },
  };
})();
