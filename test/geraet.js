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
const teil = async (n, f, zweit) => { try { await f(); } catch (e) { if (!zweit && /getrennt|Zeit:/.test(e.message)) { console.log('TEST Hinweis', n, e.message.slice(0, 80), '| neuer Versuch, Prozess', haupt()); start(); await verbinden(); await wait(2500); await warteAuf('!S.lauf&&!S.lader', 900000); return teil(n, f, true); } ok(n, false, e.message); bild('fehler-' + n.replace(/\W/g, '')); grund(); try { await ev('return 1', 5000); } catch { console.log(sh(`adb shell dumpsys activity exit-info ${P} | grep -E 'reason=|process=|description=' | head -9`).split('\n').map(z => 'TEST-WARUM ' + z.trim().slice(0, 300)).join('\n')); start(); await verbinden(); await wait(2500); } } };
const start = () => sh(`adb shell am start -W -n ${P}/.MainActivity`);
const GEMMA = !!process.env.GEMMA, [REPO, DATEI, GROSS] = GEMMA ? ['litert-community/gemma-4-E2B-it-litert-lm', 'gemma-4-E2B-it.litertlm', 2.48e9] : ['litert-community/LFM2.5-230M', 'LFM2.5-230M_int8.litertlm', 266e6];
const FRAGE = (t, ms = 240000) => ev(`if(S.lauf)throw Error('beschaeftigt');S.ansicht='chat';S.entwurf=${JSON.stringify(t)};abschicken();const t0=Date.now();while(S.lauf&&Date.now()-t0<${ms - 5000})await sleep(100);const n=chat().n.at(-1);return {t:n.t,f:n.fehler,w:n.w,notiz:n.notiz,halt:n.halt,tot:n.tot}`, ms);
const LOESCHEN = () => ev("S.ansicht='modelle';zeichnen();await sleep(600);[...document.querySelectorAll('.karte.an button')].find(b=>b.textContent==='Löschen').click();await sleep(300);document.querySelector('#lage .haupt').click();await sleep(4500)");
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
  await teil('Gemma Tempo', async () => { await ev("S.arten=['cpu4','cput'];S.ansicht='tempo';zeichnen();testen();while(S.lauf)await sleep(300)", 1200000); const l = await ev('return S.messungen[0].l'); ok('Turbo laeuft', l?.length === 2 && l.every(x => x.schreibTempo > 0), l.map(x => [x.name, x.x, x.schreibTempo, x.leseTempo, x.probe])); await wait(400); bild('g3tempo'); });
  await teil('Gemma weg', async () => { const f = await ev('await auffrischen();return [S.frei,S.modelle[0].groesse,S.modelle[0].zwischen]'); await LOESCHEN(); const r = await ev('return [S.frei,S.modelle.length]'); ok('Loeschen gibt den Speicher frei', r[1] === 0 && r[0] - f[0] > f[1] * 0.95, { f, r }); });
  if (bad) grund(); console.log('TEST', bad ? 'FEHLER ' + bad : 'ALLES OK'); process.exit(bad ? 1 : 0);
}
const warteAuf = async (x, ms = 120000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev('return ' + x)) return true; await wait(700); } return false; };
(async () => {
  start(); await verbinden(); await wait(3000);
  ok('Start', await ev("return N.da&&!!document.querySelector('#fuss')"), await ev('return [S.version,S.geraet]')); bild('1start');
  await teil('Modellliste', async () => {
    const f = await ev("const r=await N.ruf('suchen');return r.map(m=>m.name+' ('+m.art+' '+m.dateien.length+')')", 90000); ok('Modellliste von Hugging Face', f.length > 10, f.length + ' Modelle'); if (!GEMMA) for (let i = 0; i < f.length; i += 12) console.log('TEST-LISTE', f.slice(i, i + 12).join(', '));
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
      const alt = haupt(); sh(`adb shell kill -9 ${alt}`); await wait(2500); start(); await verbinden(); await wait(1500); const l = await ev('return S.lader||{}'); ok('App beendet: Download macht von selbst weiter', haupt() !== alt && (l.name === 'Testmodell' || (await ev('return S.modelle.length')) === 1), l);
      await warteAuf('!S.lader&&S.modelle.length', 900000);
    }
    const r = await ev('return {m:S.modelle,x:S.laderFehler,st:S.st.datei}'); ok('Modell da und geprueft', r.m.length === 1 && !r.x && r.st, r); bild('3modell');
  });
  await teil('Info', async () => ok('Merkmale lesbar', (await ev('return await infoHolen(S.st.datei)')).chat, await ev('return info()')));
  if (GEMMA) return gemma();
  await teil('Chat', async () => {
    await ev("Object.assign(S.st,{werk:'cpu',laenge:128,kontext:2048,temperatur:0.3,rolle:'You are a helpful assistant.'});merken();neuerChat()");
    await ev('await vorladen()', 200000); ok('Vorladen', (await ev('return S.motor.datei')) !== '', await ev('return [S.motor.gpu,S.motor.kontext,S.vorNicht]'));
    let r = await FRAGE('What is the capital of France?'); ok('Antwort vom Modell', !r.f && /Paris/i.test(r.t), r); ok('Messwerte', r.w?.schreibTempo > 0 && r.w?.leseTempo > 0 && r.w?.geschrieben > 0 && r.w?.erstes >= 0, r.w); bild('4chat');
    const g = r.w?.gelesen; r = await FRAGE('Which country did I ask about?'); ok('Verlauf bleibt geladen', !r.f && r.w?.weiter === true && r.w?.gelesen < 60, { t: r.t, w: r.w, vorher: g }); ok('Erinnert sich', /France/i.test(r.t), r.t);
    await ev('S.st.temperatur=0.5'); r = await FRAGE('Repeat the name of that country.'); ok('Neue Einstellung baut den Verlauf neu auf', !r.f && r.w?.weiter === false && r.w?.gelesen > 40, { t: r.t, w: r.w });
    await ev('nochmal(chat());while(S.lauf)await sleep(100)', 200000); ok('Neu antworten', (await ev('return chat().n.length')) === 6 && !!(await ev('return chat().n.at(-1).t')));
  });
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
