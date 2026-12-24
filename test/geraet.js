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
const teil = async (n, f) => { try { await f(); } catch (e) { ok(n, false, e.message); bild('fehler-' + n.replace(/\W/g, '')); grund(); try { await ev('return 1', 5000); } catch { start(); await verbinden(); await wait(2500); } } };
const start = () => sh(`adb shell am start -W -n ${P}/.MainActivity`);
const REPO = 'litert-community/LFM2.5-230M', DATEI = 'LFM2.5-230M_int8.litertlm';
const FRAGE = (t, ms = 240000) => ev(`if(S.lauf)throw Error('beschaeftigt');S.ansicht='chat';S.entwurf=${JSON.stringify(t)};abschicken();const t0=Date.now();while(S.lauf&&Date.now()-t0<${ms - 5000})await sleep(100);const n=chat().n.at(-1);return {t:n.t,f:n.fehler,w:n.w,notiz:n.notiz,halt:n.halt,tot:n.tot}`, ms);
const warteAuf = async (x, ms = 120000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev('return ' + x)) return true; await wait(700); } return false; };
(async () => {
  start(); await verbinden(); await wait(3000);
  ok('Start', await ev("return N.da&&!!document.querySelector('#fuss')"), await ev('return [S.version,S.geraet]')); bild('1start');
  await teil('Modellliste', async () => {
    const f = await ev("const r=await N.ruf('suchen');return r.map(m=>m.name+': '+m.dateien.length)", 90000); ok('Modellliste von Hugging Face', f.length > 10, f.length + ' Modelle: ' + f.slice(0, 12).join(', '));
    for (const e of await ev('return EMPFOHLEN')) { const d = await ev(`return await N.ruf('dateien',{repo:${JSON.stringify(e.repo)}})`, 90000), x = d.find(y => y.pfad === e.datei); ok('Empfohlen: ' + e.name, x && Math.abs(x.groesse / e.groesse - 1) < 0.03 && x.sha256.length === 64, x || d.map(y => y.pfad)); }
  });
  await teil('Herunterladen', async () => {
    const h = `holen('${REPO}','${DATEI}','Testmodell',266e6)`;
    if (!(await ev('return S.modelle.length'))) {
      await ev(h + ';return 1'); if (await ev("await sleep(1500);return !!document.querySelector('#lage')")) await ev("document.querySelector('#lage .haupt').click()");
      ok('Fortschritt', await warteAuf('S.lader?.da>2e7')); bild('2laden'); await ev("await N.ruf('halten')"); await warteAuf('!S.lader', 20000); await wait(800);
      const t = await ev('return S.teile[0]?.groesse||0'); ok('Anhalten behaelt den Teil', t > 1e7, t);
      await ev(h + ';return 1'); if (await ev("await sleep(1500);return !!document.querySelector('#lage')")) await ev("document.querySelector('#lage .haupt').click()");
      await warteAuf('!S.lader&&S.modelle.length', 400000);
    }
    const r = await ev('return {m:S.modelle,x:S.laderFehler,st:S.st.datei}'); ok('Modell da und geprueft', r.m.length === 1 && !r.x && r.st, r); bild('3modell');
  });
  await teil('Info', async () => ok('Merkmale lesbar', (await ev('return await infoHolen(S.st.datei)')).chat, await ev('return info()')));
  await teil('Chat', async () => {
    await ev("Object.assign(S.st,{werk:'cpu',laenge:128,kontext:2048,temperatur:0.3,rolle:'You are a helpful assistant.'});merken();neuerChat()");
    await ev('await vorladen()', 200000); ok('Vorladen', (await ev('return S.motor.datei')) !== '', await ev('return [S.motor.gpu,S.motor.kontext,S.vorNicht]'));
    let r = await FRAGE('My name is Peter. What is the capital of France?'); ok('Antwort vom Modell', !r.f && /Paris/i.test(r.t), r); ok('Messwerte', r.w?.schreibTempo > 0 && r.w?.leseTempo > 0 && r.w?.geschrieben > 0 && r.w?.erstes >= 0, r.w); bild('4chat');
    const g = r.w?.gelesen; r = await FRAGE('What is my name?'); ok('Verlauf bleibt geladen', !r.f && r.w?.weiter === true && r.w?.gelesen < 60, { t: r.t, w: r.w, vorher: g }); ok('Erinnert sich', /Peter/i.test(r.t), r.t);
    await ev('S.st.temperatur=0.5'); r = await FRAGE('Say my name again.'); ok('Neue Einstellung baut den Verlauf neu auf', !r.f && r.w?.weiter === false && r.w?.gelesen > 40, { t: r.t, w: r.w });
    await ev('nochmal(chat());while(S.lauf)await sleep(100)', 200000); ok('Neu antworten', (await ev('return chat().n.length')) === 6 && !!(await ev('return chat().n.at(-1).t')));
  });
  await teil('Stopp', async () => {
    await ev("S.st.laenge=1024;neuerChat();S.entwurf='Write a very long story about the sea with many details.';abschicken();while(S.lauf&&!chat().n.at(-1).t)await sleep(50);await sleep(1200);stoppen();while(S.lauf)await sleep(50)", 200000);
    const r = await ev('return chat().n.at(-1)'); ok('Stopp', r.halt && r.t.length > 5, r); await ev('S.st.laenge=64'); const q = await FRAGE('What is 2 + 2?'); ok('Danach geht es weiter', !q.f && q.t.length > 0, q);
  });
  await teil('Kontext', async () => {
    let r = await ev("S.st.laenge=48;S.st.kontext=1024;neuerChat();const w='The sea is blue and the wind is strong today. ';for(let i=0;i<8;i++)chat().n.push({r:'u',t:w.repeat(9)},{r:'m',t:w.repeat(6)});return 1"); r = await FRAGE('What colour is the sea?');
    ok('Zu langer Verlauf wird gekuerzt', !r.f && r.w?.weg > 0 && r.w?.belegt <= 1100, r); await ev('neuerChat()'); r = await FRAGE('wort '.repeat(2500)); ok('Zu lange Nachricht wird erklaert', /zu lang/.test(r.f || ''), r.f); await ev('S.st.kontext=2048');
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
  await teil('Loeschen', async () => { const f = await ev('await auffrischen();return [S.frei,S.modelle[0].zwischen]'); await ev("await N.ruf('loeschen',{datei:S.modelle[0].datei});await auffrischen();zeichnen()"); const r = await ev('return [S.frei,S.modelle.length,S.st.datei]'); ok('Modell loeschen', r[1] === 0 && r[2] === '' && r[0] > f[0] + 2e8, { f, r }); });
  if (bad) grund(); console.log('TEST', bad ? 'FEHLER ' + bad : 'ALLES OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('TEST FEHLER Abbruch', e.message); bild('abbruch'); grund(); process.exit(1); });
