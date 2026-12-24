// Prüft die App auf dem virtuellen Android mit einem echten kleinen Modell. Steuerung über die Prüfschnittstelle der WebView.
const { execSync } = require('child_process'); const P = 'de.lukaschewitsch.kilokal';
const sh = (c, t = 30000) => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'], timeout: t, maxBuffer: 5e7 }).toString().trim(); } catch (e) { if (e.code === 'ETIMEDOUT') console.log('TEST Hinweis Befehl hing:', c.slice(0, 90)); return ''; } };
const wait = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const ok = (n, c, v = '') => { console.log('TEST', c ? 'ok    ' : 'FEHLER', n, (typeof v === 'string' ? v : JSON.stringify(v)).replace(/\s+/g, ' ').slice(0, 330)); if (!c) bad++; };
const bild = n => sh(`adb exec-out screencap -p > out/shot-${n}.png`);
const pids = () => sh(`adb shell "ps -A -o PID,NAME | grep ${P}"`).split('\n').map(z => z.trim().split(/\s+/)); const motor = () => (pids().find(p => p[1]?.endsWith(':motor')) || [])[0] || '', haupt = () => (pids().find(p => p[1] === P) || [])[0] || '';
const grund = () => console.log(sh(`adb logcat -d -b main,system,crash,events | grep -E 'KILokal|FATAL|F DEBUG|am_(kill|proc_died|crash|anr)|litert|tflite|native *:' | grep -vE 'gms|vending' | tail -45 | cut -c1-300 | sed 's/^/TEST-WARUM /'`));
let ws, id = 0; const offen = new Map();
async function verbinden() {
  for (let k = 0; k < 40; k++) {
    const pid = haupt(); if (pid) { sh(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`);
      try { const t = (await (await fetch('http://127.0.0.1:9222/json')).json()).find(x => x.type === 'page' && x.url.includes('index.html'));
        if (t) { ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((a, b) => { ws.onopen = a; ws.onerror = b; }); ws.onclose = () => { for (const f of offen.values()) f({ result: { exceptionDetails: { text: 'Verbindung getrennt' } } }); offen.clear(); }; ws.onmessage = e => { const m = JSON.parse(e.data); offen.get(m.id)?.(m); offen.delete(m.id); }; return pid; } } catch { /* noch nicht bereit */ } }
    await wait(1500);
  }
  bild('0weg'); grund(); throw Error('App nicht erreichbar');
}
const ev = (x, ms = 60000) => new Promise((res, rej) => { const i = ++id, t = setTimeout(() => rej(Error('Zeit: ' + x.slice(0, 80))), ms); offen.set(i, m => { clearTimeout(t); const r = m.result; if (r?.exceptionDetails) rej(Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)); else res(r?.result?.value); }); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: `(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));${x}})()`, awaitPromise: true, returnByValue: true, userGesture: true } })); });
const teil = async (n, f, zweit) => { try { await f(); } catch (e) { if (!zweit && /getrennt|Zeit:/.test(e.message)) { console.log('TEST Hinweis', n, e.message.slice(0, 80), '| neuer Versuch, Prozess', haupt()); console.log(sh(`adb shell dumpsys activity exit-info ${P} | grep -E 'timestamp=|reason=|process=|description=' | head -8`).split('\n').map(z => 'TEST-ENDE ' + z.trim().slice(0, 300)).join('\n')); console.log(sh(`adb logcat -d | grep -E 'FATAL|Fatal signal|chromium.*(ERROR|crash)|ActivityManager: (Killing|Force|Process)' | tail -12`).split('\n').map(z => 'TEST-ENDE ' + z.slice(0, 260)).join('\n')); start(); await verbinden(); await wait(2500); await warteAuf('!S.lauf&&!S.lader', 900000); return teil(n, f, true); } ok(n, false, e.message); bild('fehler-' + n.replace(/\W/g, '')); grund(); try { await ev('return 1', 5000); } catch { console.log(sh(`adb shell dumpsys activity exit-info ${P} | grep -E 'reason=|process=|description=' | head -9`).split('\n').map(z => 'TEST-WARUM ' + z.trim().slice(0, 300)).join('\n')); start(); await verbinden(); await wait(2500); } } };
const start = () => sh(`adb shell am start -W -n ${P}/.MainActivity`);
const GEMMA = !!process.env.GEMMA, LFM = !!process.env.LFM, [REPO, DATEI, GROSS] = LFM ? ['litert-community/LFM3-1.7B-LiteRT', 'LFM3-1.7B_mixed_int4_ekv4096.litertlm', 1.44e9] : GEMMA ? ['litert-community/gemma-4-E2B-it-litert-lm', 'gemma-4-E2B-it.litertlm', 2.48e9] : ['litert-community/LFM2.5-230M', 'LFM2.5-230M_int8.litertlm', 266e6];
const FRAGE = (t, ms = 240000) => ev(`if(S.lauf)throw Error('beschaeftigt');S.ansicht='chat';S.entwurf=${JSON.stringify(t)};abschicken();const t0=Date.now();while(S.lauf&&Date.now()-t0<${ms - 5000})await sleep(100);const n=chat().n.at(-1);return {t:n.t,d:(n.d||'').slice(0,80),f:n.fehler,g:n.genau,w:n.w,notiz:n.notiz,halt:n.halt,tot:n.tot}`, ms);
const LOESCHEN = () => ev("S.ansicht='modelle';zeichnen();await sleep(600);[...document.querySelectorAll('.karte.an button')].find(b=>b.textContent==='Löschen').click();await sleep(300);document.querySelector('#lage .haupt').click();await sleep(4500)");
/** Testdateien in den Speicher der App legen und wie aus der Dateiauswahl lesen */
const proben = () => { sh('adb push test/dateien /data/local/tmp/'); sh(`adb shell "D=/data/data/${P}/files; mkdir -p \\$D/probe; cp /data/local/tmp/dateien/* \\$D/probe/; chown -R \\$(stat -c %u:%g \\$D) \\$D/probe; restorecon -R \\$D/probe"`); };
const HOLEN = n => ev(`S.anhangFehler='';let v;try{v=await N.ruf('probe',{name:'${n}'})}catch(e){return [{fehler:e.message}]}await anhangSagt({v});return S.anhangFehler?[{fehler:S.anhangFehler}]:S.anhang.map(a=>({art:a.art,name:a.name,b:a.breit,h:a.hoch,sek:a.sek,seiten:a.seiten,teile:a.teile?.length,l:a.text?.length,t:a.text?.slice(0,160)}))`, 120000);
/** Tippt wie ein Nutzer auf ein Element einer anderen App */
async function tippen(muster, versuche = 8, lang = false) {
  for (let k = 0; k < versuche; k++) { sh('adb shell uiautomator dump /sdcard/ui.xml'); const x = sh('adb shell cat /sdcard/ui.xml'); if (/aerr_wait/.test(x) && !/aerr/.test(String(muster))) { await tippen(/aerr_wait/, 1); continue; } const n = (x.match(/<node [^>]*>/g) || []).find(z => muster.test(z)), b = n && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n); if (b) { const px = `${(+b[1] + +b[3]) >> 1} ${(+b[2] + +b[4]) >> 1}`; sh(lang ? `adb shell input swipe ${px} ${px} 1200` : `adb shell input tap ${px}`); await wait(1800); return true; } await wait(1500); }
  bild('nicht-gefunden'); console.log('TEST Hinweis nicht gefunden', String(muster), (sh('adb shell cat /sdcard/ui.xml').match(/(text|content-desc|resource-id)="[^"]+"/g) || []).join(' ').slice(0, 700)); return false;
}
/** Kamera, Galerie, Dateiauswahl und Teilen mit den echten Apps des Systems */
async function echteWege() {
  sh('adb shell mkdir -p /sdcard/Pictures /sdcard/Download'); sh('adb push test/dateien/typenschild.png /sdcard/Pictures/typenschild.png'); sh('adb push test/dateien/liste.xlsx /sdcard/Download/liste.xlsx'); sh('adb shell "content call --uri content://media --method scan_volume --arg external_primary"', 60000); await wait(4000);
  const leer = () => ev("S.id=null;S.anhang=[];S.anhangFehler='';neuerChat()"), da = async n => { await warteAuf('(S.anhang.length||S.anhangFehler)&&!S.anhangLaedt', 20000); const a = await ev("return {f:S.anhangFehler,a:S.anhang.map(a=>[a.art,a.name,a.breit,a.hoch,a.text?.slice(0,40)])}"); ok(n, a.a.length === 1 && !a.f, a); return a.a[0]; };
  await teil('Galerie', async () => { await leer(); await ev("plusBlatt();[...document.querySelectorAll('.blatt .zeile')].find(z=>/Galerie/.test(z.textContent)).click()"); await wait(3500); await tippen(/content-desc="(Photo|Image)[^"]*"|icon_thumbnail/); await tippen(/resource-id="[^"]*button_add"|text="(Add|Done)[^"]*"/); await da('Bild aus der Galerie gewählt'); });
  await teil('Dateiauswahl', async () => { await leer(); await ev("N.senden({t:'anhang',was:'datei'});return 1"); await wait(3500); await tippen(/text="liste\.xlsx"/); await da('Excel aus der Dateiauswahl'); });
  await teil('Kamera', async () => { await leer(); await ev("N.senden({t:'anhang',was:'kamera'});return 1"); await wait(6000); await tippen(/resource-id="[^"]*shutter_button"/); await wait(3000); await tippen(/resource-id="[^"]*done_button"/); const a = await da('Foto mit der Kamera'); console.log('TEST Hinweis Foto', JSON.stringify(a)); bild('c1kamera'); });
  await teil('Teilen aus Dateien', async () => { await leer(); sh('adb shell am start -W -a android.intent.action.VIEW_DOWNLOADS'); await wait(3000); await tippen(/text="liste\.xlsx"/, 8, true); await tippen(/resource-id="[^"]*action_menu_share"|content-desc="Share"/); await wait(2500); bild('c2teilen'); await tippen(/text="KI Lokal[^"]*"/); await da('Aus der Dateien-App geteilt'); });
  await leer();
}
async function dateien() {
  proben();
  await teil('Dateien', async () => { // ohne Modell: wird alles richtig gelesen?
    console.log('TEST Hinweis WebView', await ev('return navigator.userAgent.match(/Chrome\\S+/)[0]'));
    for (const [n, f] of Object.entries({ 'typenschild.png': a => a[0].b === 1000 && a[0].h === 700, 'kreis.jpg': a => a[0].b === 800, 'handbuch.pdf': a => a[0].seiten === 40 && a[0].l > 90000, 'scan.pdf': a => a[0].art === 'bild', 'sprache.m4a': a => a[0].teile === 1, 'liste.xlsx': a => /Säge 4/.test(a[0].t), 'bericht.docx': a => /UV-7/.test(a[0].t) })) { await ev('S.id=null;S.anhang=[];neuerChat()'); const a = await HOLEN(n); ok('Lesen: ' + n, a.length > 0 && !a[0].fehler && f(a), a); }
    await ev('S.anhang=[];zeichnen()');
  });
  await echteWege();
  if (process.env.KURZ) { console.log(sh("adb logcat -d | grep -E 'KILokal|chromium|ImageDecoder|skia' | tail -60 | cut -c1-260 | sed 's/^/TEST-WARUM /'")); process.exit(0); }
  await teil('Bild', async () => {
    await ev("Object.assign(S.st,{werk:'cpu',kerne:4,turbo:'aus',kontext:4096,laenge:120,temperatur:0,denken:false,bildBudget:280,bildWerk:'cpu'});merken();S.id=null;S.anhang=[];neuerChat()");
    const b = await HOLEN('typenschild.png'); ok('Bild vorbereitet', b[0]?.art === 'bild' && b[0].b === 1000, b); const t0 = Date.now(); await ev('while(S.vor)await sleep(100)', 300000); bild('b1leiste');
    let r = await FRAGE('Welche Spannung und welches Baujahr stehen auf dem Schild? Antworte kurz.', 600000); ok('Typenschild gelesen (280)', !r.f && /400/.test(r.t) && /2019/.test(r.t), { geladenNach: Date.now() - t0, ...r }); bild('b2antwort');
    r = await FRAGE('Und welche Leistung?', 600000); ok('Nachfrage zum Bild', !r.f && /7[,.]5/.test(r.t) && r.w?.weiter, r);
    await HOLEN('kreis.jpg'); r = await FRAGE('Welche Farbe hat der Kreis auf diesem Bild?', 600000); ok('Zweites Bild im selben Chat', !r.f && /rot/i.test(r.t), r);
    await ev('S.st.temperatur=0.1'); r = await FRAGE('Welches Baujahr stand auf dem ersten Bild?', 600000); ok('Bilder im neu aufgebauten Verlauf', !r.f && /2019/.test(r.t) && r.w?.weiter === false, r); bild('b3zwei');
    for (const n of [140, 280, 1400]) { await ev(`S.st.bildBudget=${n};S.st.temperatur=0;S.id=null;neuerChat()`); await HOLEN('typenschild.png'); await ev('while(S.vor)await sleep(100)', 300000); r = await FRAGE('Lies den ganzen Text auf dem Schild vor.', 600000); ok('Bildgenauigkeit ' + n, !r.f && r.t.length > 5, { t: r.t, erstes: r.w?.erstes, gelesen: r.w?.gelesen }); }
    await ev('S.st.bildBudget=280;merken()');
  });
  await teil('Ton', async () => { await ev('S.id=null;S.anhang=[];neuerChat()'); let gut = 0;
    for (const [d, f, rolle] of [['sprache2.m4a', 'Schreibe die folgende Sprachaufnahme Wort für Wort auf.', 1], ['sprache.m4a', 'Schreibe die folgende Sprachaufnahme Wort für Wort auf.', 1], ['sprache2.m4a', 'Transcribe the following speech segment in German into German text.', 1], ['sprache2.m4a', 'Transkribiere die folgende deutsche Aufnahme.', 0], ['sprache2.m4a', 'Wann ist die nächste Prüfung?', 1]]) {
      await ev(`S.id=null;S.anhang=[];neuerChat();S.st.rolle=${rolle ? 'VORGABE.rolle' : "''"}`); await HOLEN(d); const r = await FRAGE(f, 600000), g = !r.f && /Montag/i.test(r.t); gut += g; console.log('TEST Hinweis Ton', d, '|', f, '|', g, '|', r.t || r.f, r.w?.erstes, r.w?.gelesen); }
    await ev('S.st.rolle=VORGABE.rolle'); ok('Deutsche Sprache verstanden', gut >= 3, gut + ' von 5'); bild('b4ton'); });
  await teil('Dokumente', async () => {
    await ev('S.id=null;S.anhang=[];neuerChat()'); let a = await HOLEN('handbuch.pdf'); ok('PDF gelesen', a[0]?.art === 'text' && a[0].seiten === 40, a); let r = await FRAGE('Welches Öl braucht der Kompressor K-47 und wie oft?', 600000); ok('Findet die Stelle auf Seite 27', !r.f && /Tellus/i.test(r.t) && /850/.test(r.t), r); bild('b5pdf');
    await ev('S.id=null;S.anhang=[];neuerChat()'); a = await HOLEN('scan.pdf'); ok('Scan kommt als Bild', a[0]?.art === 'bild', a); r = await FRAGE('Welche Leistung in kW steht auf dem Schild?', 600000); ok('Scan gelesen', !r.f && /7[,.]5/.test(r.t), r);
    await ev('S.id=null;S.anhang=[];neuerChat()'); a = await HOLEN('liste.xlsx'); ok('Excel gelesen', /11\.12\.2026/.test(a[0]?.t) && /Säge 4/.test(a[0]?.t), a); r = await FRAGE('Welchen Wert hat die Säge 4?', 600000); ok('Frage zur Tabelle', !r.f && /0[,.]35/.test(r.t), r);
    await ev('S.id=null;S.anhang=[];neuerChat()'); a = await HOLEN('bericht.docx'); ok('Word gelesen', /UV-7 hat 0,18/.test(a[0]?.t), a); await ev('S.anhang=[]');
  });
  await teil('Auswahl', async () => { for (const w of ['bild', 'datei', 'kamera']) { await ev(`N.senden({t:'anhang',was:'${w}'});return 1`); await wait(4000); const o = sh("adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity'"); bild('b6' + w); for (let k = 0; k < 3 && !/kilokal\/\.Main/.test(sh("adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity'")); k++) { sh('adb shell input keyevent 4'); await wait(1500); } ok('Auswahl öffnet sich: ' + w, !!o && !/kilokal/.test(o), o.trim().slice(0, 120)); } ok('App ist danach noch da', await ev('return N.da')); });
}
async function lfm() {
  await teil('LFM3', async () => {
    await ev("Object.assign(S.st,{werk:'cpu',kerne:4,turbo:'aus',laenge:400,temperatur:0,denken:false});merken();S.id=null;neuerChat()"); await ev('await vorladen(true)', 600000);
    for (const f of ['Was ist die Hauptstadt von Sachsen? Antworte in einem Satz.', 'Wer bist du?', 'Verbessere diesen Satz: Gestern ich habe die Anlage geprüft und war alles in ordnung gewesen.', 'Fasse zusammen: Die Presse 12 hat einen Isolationsfehler. Der Schutzleiter ist in Ordnung. Die Anlage muss bis Freitag repariert werden.', 'Rechne: 17 + 25']) { const r = await FRAGE(f, 600000); ok('LFM3 antwortet ohne Denken', !r.f && r.t.length > 1 && !r.d && !/think>/.test(r.t), r); }
    await ev('S.st.denken=true;S.st.budget=256'); const r = await FRAGE('Ein Kabel ist 48 m lang. Ein Drittel wird abgeschnitten. Wie viel bleibt?', 600000); ok('LFM3 denkt', !r.f && /32/.test(r.t), r); bild('l1');
  });
  if (bad) grund(); console.log('TEST', bad ? 'FEHLER ' + bad : 'ALLES OK'); process.exit(bad ? 1 : 0);
}
/** Das empfohlene Modell mit deutschen Fragen, langsam auf dem Prozessor des virtuellen Androiden */
async function gemma() {
  await teil('Gemma', async () => {
    await ev("Object.assign(S.st,{werk:'cpu',laenge:160,kontext:2048,temperatur:0.2,denken:false,turbo:'aus'});merken();neuerChat()"); const t0 = Date.now(); await ev('await vorladen()', 600000); ok('Gemma geladen', (await ev('return S.motor.kontext')) === 2048, Math.round((Date.now() - t0) / 1000) + ' s');
    let r = await FRAGE('Ich heiße Sergej. Was ist die Hauptstadt von Sachsen? Antworte in einem Satz.', 600000); ok('Deutsche Antwort', !r.f && /Dresden/.test(r.t), r); bild('g1chat');
    r = await FRAGE('Wie heiße ich?', 600000); ok('Erinnert sich', /Sergej/.test(r.t) && r.w?.weiter && r.w?.gelesen < 40, r);
    await ev('S.st.denken=true;S.st.budget=256;S.st.laenge=512'); r = await FRAGE('Ein Kabel ist 48 m lang. Ein Drittel wird abgeschnitten. Wie viele Meter bleiben übrig?', 600000); const d = await ev('return chat().n.at(-1).d'); ok('Denken', !r.f && /32/.test(r.t) && d.length > 20, { d: d.slice(0, 120), t: r.t, w: r.w }); await ev('zeichnen()'); bild('g2denken');
    await ev('S.st.denken=false'); r = await FRAGE('Danke! Und wie heißt der Fluss in Dresden?', 600000); ok('Danach ohne Denken', /Elbe/.test(r.t) && !(await ev('return chat().n.at(-1).d')), r);
    await ev('S.st.kontext=1024;S.st.laenge=64;neuerChat()'); r = await FRAGE('Nenne drei Farben.', 600000); ok('Kleineres Kontextfenster', r.w?.kontext === 1024 && !r.f, r);
  });
  await teil('Gemma Kontext', async () => { // mehr als die voreingestellten 4.096 Tokens
    await ev("S.st.kontext=8192;S.st.laenge=48;S.st.temperatur=0;neuerChat();const w=n=>Array.from({length:n},(_,i)=>'Verteiler '+(i+1)+' wurde besichtigt und gemessen, alles in Ordnung.').join(' ');chat().n.push({r:'u',t:'Merke dir das Codewort Bernsteinzimmer. '+w(260)},{r:'m',t:'Verstanden, ich habe mir das Codewort gemerkt.'});return 1");
    const r = await FRAGE('Wie lautet das Codewort?', 900000); ok('Grosses Kontextfenster wird genutzt', !r.f && /Bernsteinzimmer/i.test(r.t) && r.w?.kontext === 8192 && r.w?.gelesen > 4300 && !r.w?.weg, r); });
  await dateien();
  await teil('Gemma Tempo', async () => { await ev("S.id=null;S.anhang=[];neuerChat();ARTEN.push(['cpua','Prozessor, 4 Kerne + Automatik',{werk:'cpu',kerne:4,turbo:'auto'}]);S.arten=['cpu4','cput','cpua'];S.ansicht='tempo';zeichnen();testen();while(S.lauf)await sleep(300)", 1200000); const l = await ev('return S.messungen[0].l'); ok('Turbo laeuft', l?.length === 3 && l.every(x => x.schreibTempo > 0), l.map(x => [x.name, x.x, x.schreibTempo, x.leseTempo, x.probe])); await wait(400); bild('g3tempo'); });
  await teil('Gemma weg', async () => { const f = await ev('await auffrischen();return [S.frei,S.modelle[0].groesse,S.modelle[0].zwischen]'); await LOESCHEN(); const r = await ev('return [S.frei,S.modelle.length]'); ok('Loeschen gibt den Speicher frei', r[1] === 0 && r[0] - f[0] > f[1] * 0.95, { f, r }); });
  if (bad) grund(); console.log('TEST', bad ? 'FEHLER ' + bad : 'ALLES OK'); process.exit(bad ? 1 : 0);
}
const warteAuf = async (x, ms = 120000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev('return ' + x)) return true; await wait(700); } return false; };
(async () => {
  start(); await verbinden(); await wait(3000); if (process.env.KURZ) return dateien();
  ok('Start', await ev("return N.da&&!!document.querySelector('#fuss')"), await ev('return [S.version,S.geraet]')); bild('1start');
  await teil('Modellliste', async () => {
    const f = await ev("const r=await N.ruf('suchen');return r.map(m=>m.name+' ('+m.art+' '+m.dateien.length+')')", 90000); ok('Modellliste von Hugging Face', f.length > 10, f.length + ' Modelle'); if (!GEMMA && !LFM) { const l = await ev("const r=await N.ruf('suchen');return [r.filter(passt).map(m=>m.name),r.filter(m=>kannBild(m)&&milliarden(m.name)<=4.5).map(m=>m.name)]", 90000); console.log('TEST-LISTE Fuer dich:', l[0].join(', ')); console.log('TEST-LISTE Mit Bildern:', l[1].join(', ')); }
    for (const e of await ev('return EMPFOHLEN')) { const d = await ev(`return await N.ruf('dateien',{repo:${JSON.stringify(e.repo)}})`, 90000), x = d.find(y => y.pfad === e.datei); ok('Empfohlen: ' + e.name, x && Math.abs(x.groesse / e.groesse - 1) < 0.03 && x.sha256.length === 64, x || d.map(y => y.pfad)); }
  });
  await teil('Herunterladen', async () => {
    const h = `holen('${REPO}','${DATEI}','Testmodell',${GROSS})`;
    if (!(await ev('return S.modelle.length'))) {
      await ev(h + ';return 1'); if (await ev("await sleep(1500);return !!document.querySelector('#lage')")) await ev("document.querySelector('#lage .haupt').click()");
      ok('Fortschritt', await warteAuf('S.lader?.da>2e7')); bild('2laden'); await ev("await N.ruf('halten')"); await warteAuf('!S.lader', 20000); await wait(800);
      const t = await ev('return S.teile[0]?.groesse||0'); ok('Anhalten behaelt den Teil', t > 1e7, t);
      await ev(h + ';return 1'); if (await ev("await sleep(1500);return !!document.querySelector('#lage')")) await ev("document.querySelector('#lage .haupt').click()");
      ok('Setzt an derselben Stelle fort', await warteAuf('S.lader?.da>' + (t + 2e7)));
      const alt = haupt(); sh(`adb shell kill -9 ${alt}`); await wait(2500); start(); await verbinden(); await wait(1500); const l = await ev('return S.lader||{}');
      if (await ev("return await N.ruf('mobil')")) { ok('App beendet: über Mobilfunk nie von selbst', !l.name, l); await ev(h + ';return 1'); await ev("await sleep(1500);document.querySelector('#lage .haupt')?.click()"); }
      else ok('App beendet: Download macht von selbst weiter', haupt() !== alt && (l.name === 'Testmodell' || (await ev('return S.modelle.length')) === 1), l);
      await warteAuf('!S.lader&&S.modelle.length', 900000);
    }
    const r = await ev('return {m:S.modelle,x:S.laderFehler,st:S.st.datei}'); ok('Modell da und geprueft', r.m.length === 1 && !r.x && r.st, r); bild('3modell'); if (!r.m.length) { grund(); console.log('TEST FEHLER Abbruch: kein Modell'); process.exit(1); }
  });
  await teil('Info', async () => ok('Merkmale lesbar', (await ev('return await infoHolen(S.st.datei)')).chat, await ev('return info()')));
  if (LFM) return lfm(); if (GEMMA) return gemma();
  await teil('Chat', async () => {
    await ev("Object.assign(S.st,{werk:'cpu',laenge:128,kontext:2048,temperatur:0.3,rolle:'You are a helpful assistant.'});merken();neuerChat()");
    await ev('await vorladen()', 200000); ok('Vorladen', (await ev('return S.motor.datei')) !== '', await ev('return [S.motor.gpu,S.motor.kontext,S.vorNicht]'));
    let r = await FRAGE('What is the capital of France?'); ok('Antwort vom Modell', !r.f && /Paris/i.test(r.t), r); ok('Messwerte', r.w?.schreibTempo > 0 && r.w?.leseTempo > 0 && r.w?.geschrieben > 0 && r.w?.erstes >= 0, r.w); bild('4chat');
    const g = r.w?.gelesen; r = await FRAGE('Which country did I ask about?'); ok('Verlauf bleibt geladen', !r.f && r.w?.weiter === true && r.w?.gelesen < 60, { t: r.t, w: r.w, vorher: g }); ok('Erinnert sich', /France/i.test(r.t), r.t);
    await ev('S.st.temperatur=0.5'); r = await FRAGE('Repeat the name of that country.'); ok('Neue Einstellung baut den Verlauf neu auf', !r.f && r.w?.weiter === false && r.w?.gelesen > 40, { t: r.t, w: r.w });
    await ev('nochmal(chat());while(S.lauf)await sleep(100)', 200000); ok('Neu antworten', (await ev('return chat().n.length')) === 6 && !!(await ev('return chat().n.at(-1).t')));
  });
  await teil('Zwischenspeicher', async () => { await wait(500); const l = () => sh(`adb shell ls /data/data/${P}/files/zwischen/*`).split(/\s+/).filter(Boolean); const a = l(); await ev("S.st.kerne=2;merken()"); await FRAGE('Hi'); ok('Nur eine Kopie im Zwischenspeicher', a.length === 1 && a[0] === 'cpu' && l().length === 1, [a, l()]); await ev("S.st.kerne=4;merken()"); });
  await teil('Blatt', async () => { await ev("S.ansicht='chat';zeichnen();modellWahl()"); bild('9blatt'); await ev("[...document.querySelectorAll('.modellzeile button')].find(b=>b.textContent==='Entladen').click()"); ok('Entladen im Blatt', await warteAuf("!S.motor.datei&&!!document.querySelector('.modellblatt')", 8000) && !motor()); await ev("[...document.querySelectorAll('.modellzeile button')].find(b=>b.textContent==='Laden').click()"); ok('Laden im Blatt', await warteAuf('!!S.motor.datei&&!S.vor', 60000)); await ev('zu()'); });
  await teil('Stopp', async () => {
    await ev("S.st.laenge=1024;neuerChat();S.st.temperatur=0;S.entwurf='Write a long story about a train.';abschicken();while(S.lauf&&!chat().n.at(-1).t)await sleep(50);await sleep(1200);stoppen();while(S.lauf)await sleep(50)", 200000);
    const r = await ev('return chat().n.at(-1)'); ok('Stopp', r.halt && r.t.length > 5, r); await ev('S.st.laenge=64'); const q = await FRAGE('What is 2 + 2?'); ok('Danach geht es weiter', !q.f && q.t.length > 0, q);
  });
  await teil('Kontext', async () => {
    let r = await ev("S.st.laenge=48;S.st.kontext=1024;neuerChat();const w='The sea is blue and the wind is strong today. ';for(let i=0;i<8;i++)chat().n.push({r:'u',t:w.repeat(36)},{r:'m',t:w.repeat(24)});return 1"); r = await FRAGE('What colour is the sea?');
    ok('Zu langer Verlauf wird gekuerzt', !r.f && r.w?.weg > 0 && r.w?.belegt <= r.w?.kontext, r); await ev('neuerChat()'); r = await FRAGE('wort '.repeat(2500)); ok('Zu lange Nachricht wird erklaert', /zu lang/.test(r.f || ''), r.f); await ev('S.st.kontext=2048');
  });
  await teil('Tempotest', async () => { await ev("S.arten=['cpu4','cpu8'];S.ansicht='tempo';zeichnen();testen();while(S.lauf)await sleep(200)", 500000); const r = await ev('return S.messungen[0]'); ok('Tempo-Test', r?.l?.length === 2 && r.l.some(x => x.schreibTempo > 0), r?.l); await wait(500); bild('5tempo'); });
  await teil('Absturz', async () => {
    await ev("S.st.laenge=1024;neuerChat();S.entwurf='Write a very long story about a mountain.';abschicken();while(S.lauf&&!chat().n.at(-1).t)await sleep(50)", 200000); const p = motor(), h = haupt(); sh(`adb shell kill -9 ${p}`); await warteAuf('!S.lauf', 30000); await wait(500);
    const r = await ev('return chat().n.at(-1)'); ok('Motor weg: App bleibt offen und erklaert es', r.tot && r.fehler && haupt() === h, { p, r }); bild('6absturz'); await ev('S.st.laenge=48'); const q = await FRAGE('What is the capital of Italy?'); ok('Motor startet neu', !q.f && q.t.length > 0 && motor() !== p, q);
  });
  await teil('Hintergrund', async () => {
    await ev("S.st.laenge=300;neuerChat();S.entwurf='Write a long story about a train.';abschicken();while(S.lauf&&!chat().n.at(-1).t)await sleep(50)", 200000); sh('adb shell input keyevent 3'); await wait(4000); const d = sh(`adb shell dumpsys activity services ${P} | grep -c isForeground=true`);
    await wait(25000); start(); await warteAuf('!S.lauf', 120000); const r = await ev('return chat().n.at(-1)'); ok('Antwort laeuft im Hintergrund fertig', !r.fehler && r.w?.geschrieben > 50, { dienst: d, w: r.w });
    await ev("N.senden({t:'ruhe',v:1});return 1"); const p = motor(); sh('adb shell input keyevent 3'); await wait(68000); ok('Speicher wird im Hintergrund frei', !!p && !motor() && !!haupt(), { p, danach: motor() }); start(); await wait(1500); ok('Anzeige stimmt danach', (await ev('return S.motor.datei')) === ''); await ev("N.senden({t:'ruhe',v:10});return 1");
  });
  await teil('Grafikchip', async () => { // Der virtuelle Android hat keinen passenden Grafikchip: Die App muss trotzdem antworten oder den Grund nennen
    await ev("S.st.werk='gpu';S.st.laenge=48;neuerChat()"); const r = await FRAGE('What is the capital of Spain?', 300000); ok('Ohne passenden Grafikchip', (r.t && !r.f) || (r.f && r.f.length > 20), r); bild('7gpu'); const q = await (async () => { await ev("S.st.werk='cpu'"); return FRAGE('What is the capital of Spain?'); })(); ok('Danach wieder mit Prozessor', !q.f && !!q.t, q);
  });
  await teil('Teilen', async () => { sh(`adb shell "am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Geteilter Text' ${P}/.MainActivity"`); await wait(2500); ok('Text aus anderer App', (await ev('return S.entwurf')) === 'Geteilter Text'); await ev("S.entwurf='';zeichnen()"); });
  await teil('Zurueck', async () => { ok('Zurueck', await ev("S.ansicht='mehr';zeichnen();const a=KIBack();return a&&S.ansicht==='chat'&&!KIBack()")); await ev("S.ansicht='mehr';zeichnen()"); await wait(300); bild('8einstellungen'); });
  await teil('Neustart', async () => { const n = await ev('await sleep(500);return S.chats.filter(c=>c.n.length).length'); ws.close(); sh('adb shell am force-stop ' + P); await wait(1500); start(); await verbinden(); await wait(3000); const r = await ev('return {n:S.chats.filter(c=>c.n.length).length,m:S.modelle.length,w:S.st.werk,t:S.messungen.length}'); ok('Nach Neustart alles da', r.n === n && r.m === 1 && r.w === 'cpu' && r.t > 0, { n, r }); const q = await FRAGE('What is the capital of Germany?'); ok('Antwort nach Neustart', !q.f && !!q.t, { t: q.t, w: q.w }); });
  await teil('Loeschen', async () => { const f = await ev('await auffrischen();return [S.frei,S.modelle[0].zwischen]'); await LOESCHEN(); const r = await ev('return [S.frei,S.modelle.length,S.st.datei]'); ok('Modell loeschen', r[1] === 0 && r[2] === '' && r[0] > f[0] + 2e8, { f, r }); });
  if (bad) grund(); console.log('TEST', bad ? 'FEHLER ' + bad : 'ALLES OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('TEST FEHLER Abbruch', e.message); bild('abbruch'); grund(); process.exit(1); });
