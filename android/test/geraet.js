// Steuert die App im Emulator über die Prüfschnittstelle und meldet Ergebnisse.
const { execSync } = require('child_process'); const P = 'de.lukaschewitsch.kistudio';
const sh = c => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return ''; } };
const wait = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const ok = (n, c, v = '') => { console.log('TEST', c ? 'ok    ' : 'FEHLER', n, typeof v === 'string' ? v.slice(0, 200) : JSON.stringify(v).slice(0, 200)); if (!c) bad++; };
let ws, pid0, id = 0, wait4 = new Map();
async function connect() {
  for (let k = 0; k < 40; k++) {
    const pid = sh('adb shell pidof ' + P); if (pid) { sh(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`);
      try { const l = await (await fetch('http://127.0.0.1:9222/json')).json(); const t = l.find(x => x.type === 'page' && x.url.includes('index.html'));
        if (t) { ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((a, b) => { ws.onopen = a; ws.onerror = b; }); pid0 = pid; ws.onclose = () => { for (const f of wait4.values()) f({ result: { exceptionDetails: { text: 'Verbindung getrennt' } } }); wait4.clear(); }; ws.onmessage = e => { const m = JSON.parse(e.data); if (wait4.has(m.id)) { wait4.get(m.id)(m); wait4.delete(m.id); } }; return pid; } } catch { /* noch nicht bereit */ } }
    await wait(1500);
  }
  throw Error('App nicht erreichbar');
}
const ev = (x, ms = 60000) => new Promise((res, rej) => { const i = ++id; const t = setTimeout(() => rej(Error('Zeit: ' + x.slice(0, 80))), ms); wait4.set(i, m => { clearTimeout(t); const r = m.result; if (r?.exceptionDetails) rej(Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)); else res(r?.result?.value); }); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true, userGesture: true } })); });
const grund = () => console.log(sh(`adb logcat -d -b all | grep -E 'am_(kill|proc_died|crash|anr)|FATAL|KIStudio|Anzeigeprozess|E chromium|F DEBUG' | grep -E '${P}|KIStudio|chromium|FATAL|DEBUG|webview' | tail -14 | cut -c1-330 | sed 's/^/TEST-WARUM /'`));
// Scheitert ein Schritt, wird der Grund protokolliert, neu verbunden und einmal wiederholt
const part = async (n, f) => { for (let k = 0; k < 2; k++) try { return await f(); } catch (e) {
  console.log('TEST Hinweis', n, 'Versuch', k + 1, e.message.slice(0, 120), '| pid', pid0, '->', sh('adb shell pidof ' + P) || 'beendet'); grund();
  if (k) return ok(n, false, String(e.message)); try { ws.close(); } catch { /* zu */ } start(); await connect(); await wait(3000); } };
const start = () => sh(`adb shell am start -W -n ${P}/.MainActivity`);
(async () => {
  start(); await connect(); await wait(2500);
  ok('Start', await ev("return !!NATIVE&&S.providers.length>10&&!!document.querySelector('.composer')"), await ev('return NATIVE.version'));
  await part('Anbieter', async () => {
    await ev("S.providers.push({id:'mock',name:'Testserver',type:'openai',baseUrl:'http://10.0.2.2:8099/v1',apiKey:'geheim-123',enabled:true,models:[{id:'test-a'}]});S.settings.search.tavilyKey='tv-geheim';await saveProviders();await saveSettings();S.settings.defaultModel={p:'mock',m:'test-a'};await saveSettings();render()");
    const raw = await ev("return JSON.stringify([await DB.get('kv','providers'),await DB.get('kv','settings')])"); ok('Schluessel nicht in der Datenbank', !/geheim/.test(raw));
    const tr = sh(`adb shell cat /data/data/${P}/shared_prefs/tresor.xml`); ok('Tresor verschluesselt', /tresor/.test(tr) && !/geheim/.test(tr), tr.length + ' Zeichen');
  });
  ws.close(); sh('adb shell am force-stop ' + P); await wait(1500); console.log('TEST Neustart:', start().replace(/\n/g, ' ')); await wait(6000); console.log('TEST pid', await connect()); await wait(1500);
  try { await ev('return 1', 15000); } catch (e) { console.log('TEST keine Antwort:', e.message); sh('adb exec-out screencap -p > android/out/shot-0haengt.png'); console.log(sh(`adb logcat -d -b all | grep -iE 'kistudio|KIStudio|chromium|FATAL|am_kill|am_proc|anr' | tail -40 | cut -c1-240 | sed 's/^/TEST-LOG /'`)); ws.close(); console.log('TEST pid neu', await connect()); await wait(2000); }
  ok('Schluessel nach Neustart da', await ev("return getProv('mock').apiKey==='geheim-123'&&S.settings.search.tavilyKey==='tv-geheim'"));
  await part('Modelle', async () => ok('Modelle laden', (await ev("return listModels(getProv('mock'))")).length === 2));
  await part('Streaming', async () => {
    const r = await ev("S.draft='Hallo Umlaut ä';doSend();const L=[];while(!S.running.size)await sleep(20);while(S.running.size){L.push(curChat().messages.at(-1).content.length);await sleep(100)}const m=curChat().messages.at(-1);return {stufen:new Set(L).size,text:m.content,err:m.error,us:m.usage}");
    ok('Antwort erscheint laufend', r.stufen >= 4 && /Wört7/.test(r.text) && !r.err, r); });
  await part('Werkzeug', async () => { const r = await ev("newChat();S.draft='WERKZEUG bitte';doSend();while(!S.running.size)await sleep(20);while(S.running.size)await sleep(100);return curChat().messages.at(-1).content"); ok('Agent nutzt Werkzeug', /Ergebnis: 42/.test(r), r); });
  await part('Vergleich', async () => { const r = await ev("S.compare.models=[1,2,3,4].map(i=>({p:'mock',m:'test-'+i}));S.compare.prompt='Hi';S.view='compare';render();await runCompare();return S.compare.results.map(x=>x.error||x.text.length)"); const l = await (await fetch('http://127.0.0.1:8099/log')).json(); ok('4 Modelle gleichzeitig', r.every(x => x > 20) && l.max >= 4, { r, max: l.max }); ok('Schluessel kommt an', l.auth.at(-1) === 'Bearer geheim-123'); });
  await part('Abbruch', async () => { const r = await ev("S.view='chat';newChat();S.draft='LANG';doSend();while(!S.running.size)await sleep(20);await sleep(3500);S.running.get(S.chatId).abort();await sleep(800);const m=curChat().messages.at(-1);return {a:m.aborted,t:m.content.length,run:S.running.size}"); await wait(1500); const l = await (await fetch('http://127.0.0.1:8099/log')).json(); ok('Stopp trennt die Verbindung', r.a && r.t > 0 && !r.run && l.cut >= 1, { ...r, cut: l.cut }); });
  await part('CORS', async () => { for (const u of ['https://api.deepseek.com/models', 'https://integrate.api.nvidia.com/v1/models', 'https://ollama.com/v1/models', 'https://api.openai.com/v1/models', 'https://api.anthropic.com/v1/models', 'https://nano-gpt.com/api/v1/models', 'https://api.tavily.com/search']) { const r = await ev(`try{const r=await fetch('${u}');return r.status+' '+(await r.text()).length}catch(e){return 'Fehler '+e.message}`); ok('direkt erreichbar ' + new URL(u).hostname, /^[1-5]\d\d /.test(r), r); } });
  await part('Web', async () => {
    let r = await ev("return (await runTool({name:'web_fetch',args:{url:'https://example.com'}})).text"); ok('Webseite lesen', /Example Domain/.test(r), r);
    r = await ev("return await runTool({name:'web_fetch',args:{url:'http://10.0.2.2:8099/log'}})"); ok('Werkzeug kommt nicht ins Heimnetz', r.error && /eigenen Netz/.test(r.text), r);
    r = await ev("return (await runTool({name:'wikipedia',args:{query:'Schaltschrank'}})).text"); ok('Wikipedia', /wikipedia\.org/.test(r), r);
    r = await ev("try{await fetch('http://example.com');return 'offen'}catch(e){return e.message}"); ok('http ins Internet gesperrt', /https/.test(r), r); });
  await part('Sandbox', async () => {
    let r = await ev("return await runSandbox('return 2+2+\" \"+typeof KIPort')"); ok('JavaScript-Sandbox', r.result === '4 undefined', r);
    r = await ev("return await new Promise(res=>{const f=document.createElement('iframe');f.sandbox='allow-scripts';addEventListener('message',e=>{if(e.source===f.contentWindow)res(e.data)});f.srcdoc='<script>parent.postMessage(typeof KIPort+typeof NATIVE,\"*\")<\\/script>';document.body.append(f)})"); ok('KI-Code hat keinen Zugriff auf Android', r === 'undefinedundefined', r); });
  await part('PDF', async () => { const r = await ev(`const o=['<</Type/Catalog/Pages 2 0 R>>','<</Type/Pages/Kids[3 0 R]/Count 1>>','<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>','<</Length 44>>stream\\nBT /F1 18 Tf 20 100 Td (Pruefprotokoll 7) Tj ET\\nendstream','<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];let p='%PDF-1.4\\n',x=[];o.forEach((b,i)=>{x.push(p.length);p+=(i+1)+' 0 obj'+b+'endobj\\n'});const s=p.length;p+='xref\\n0 6\\n0000000000 65535 f \\n'+x.map(v=>String(v).padStart(10,'0')+' 00000 n \\n').join('')+'trailer<</Size 6/Root 1 0 R>>\\nstartxref\\n'+s+'\\n%%EOF';newChat();await addFiles([new File([p],'t.pdf',{type:'application/pdf'})]);const t=S.pending[0]?.text;S.pending=[];return t||'leer'`); ok('PDF lesen (offline)', /Pruefprotokoll 7/.test(r), r); });
  await part('Teilen', async () => { sh(`adb shell "am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Geteilter Text' ${P}/.MainActivity"`); await wait(2500); ok('Teilen aus anderer App', (await ev('return S.draft')) === 'Geteilter Text', await ev('return S.draft')); await ev("S.draft='';render()"); });
  await part('Zurueck', async () => { ok('Zurueck-Taste', await ev("S.view='settings';render();const a=KIBack();return a&&S.view==='chat'&&!KIBack()")); });
  await part('Hintergrund', async () => {
    await ev("newChat();S.draft='LANG im Hintergrund';doSend()"); await wait(3000); sh('adb shell input keyevent 3'); await wait(5000);
    const sv = sh(`adb shell dumpsys activity services ${P} | grep -c isForeground=true`); sh('adb shell input keyevent 223'); await wait(50000); sh('adb shell input keyevent 224; adb shell wm dismiss-keyguard');
    const r = await ev("return {run:S.running.size,t:curChat().messages.at(-1).content.slice(-8),e:curChat().messages.at(-1).error}"); ok('Antwort laeuft im Hintergrund fertig', !r.run && /44/.test(r.t), { ...r, dienst: sv });
    ok('Dienst danach beendet', sh(`adb shell dumpsys activity services ${P} | grep -c isForeground=true`) !== '1'); });
  await part('Umzug', async () => {
    await ev("const d={app:'ki-studio',version:1,settings:{chatFont:21,workerUrl:'https://alt.example.workers.dev',search:{provider:'tavily',tavilyKey:'tv-neu',jinaKey:''}},providers:[{id:'nvidia',name:'NVIDIA (NIM)',type:'openai',baseUrl:'https://integrate.api.nvidia.com/v1',apiKey:'nv-geheim',enabled:true,proxy:true,models:[{id:'m1'}],builtin:true},{id:'c_nano',name:'NanoGPT',type:'openai',baseUrl:'https://nano-gpt.com/api/v1',apiKey:'nano-geheim',enabled:true,models:[]}],agents:S.agents,chats:[{id:'alt1',title:'Alter Chat',agentId:'default',createdAt:1,updatedAt:1,messages:[{id:'x',role:'user',content:'hallo',ts:1}]}],notes:[]};importAll(new File([JSON.stringify(d)],'b.json'));await sleep(400);[...document.querySelectorAll('.mf .btn')].at(-1).click();await sleep(300)").catch(() => {});
    await wait(4000); ws.close(); await connect(); await wait(1500);
    const r = await ev("return {nv:getProv('nvidia').apiKey,nano:getProv('c_nano')?.apiKey,tv:S.settings.search.tavilyKey,fs:S.settings.chatFont,chat:S.chats.some(c=>c.id==='alt1'),adr:baseOf(getProv('nvidia')),raw:/geheim|tv-neu/.test(JSON.stringify([await DB.get('kv','providers'),await DB.get('kv','settings')]))}");
    ok('Backup aus der Web-App', r.nv === 'nv-geheim' && r.nano === 'nano-geheim' && r.tv === 'tv-neu' && r.fs === 21 && r.chat && !r.raw, r); ok('Worker wird nicht mehr benutzt', r.adr === 'https://integrate.api.nvidia.com/v1', r.adr); });
  start(); await wait(2500); const shot = n => sh(`adb exec-out screencap -p > android/out/shot-${n}.png`);
  await ev("S.view='chat';render()"); await wait(800); shot('1chat'); await ev("S.view='settings';S.tab='providers';S.provSel='nvidia';render()"); await wait(800); shot('2anbieter'); await ev("S.tab='appearance';S.settings.theme='dark';applyAppearance();render()"); await wait(800); shot('3dunkel');
  sh('adb shell settings put secure show_ime_with_hard_keyboard 1');
  await ev("S.view='chat';S.draft='';render()"); await wait(1500);
  const y = await ev("const b=UI.ta.getBoundingClientRect();return [b.x+60,b.y+b.height/2,devicePixelRatio,screen.height,innerHeight]");
  const top = +(sh("adb shell dumpsys window | grep -oE 'statusBars.*frame=\\[0,0\\]\\[[0-9]+,[0-9]+' | head -1 | grep -oE '[0-9]+$'") || 128);
  sh(`adb shell input tap ${Math.round(y[0] * y[2])} ${Math.round(y[1] * y[2]) + top}`); await wait(5000); shot('4tastatur');
  { const r = await ev("return [innerHeight,Math.round(document.querySelector('.composer').getBoundingClientRect().bottom),document.activeElement.tagName]"); const im = sh("adb shell dumpsys input_method | grep -oE 'mInputShown=[a-z]+' | head -1"); ok('Eingabe ueber der Tastatur', r[0] < y[4] - 150 && r[1] <= r[0], { r, im, top, y }); }
  console.log(sh(`adb logcat -d | grep -E 'FATAL|KIStudio|E AndroidRuntime' | cut -c1-220 | tail -15 | sed 's/^/TEST-LOG /'`));
  console.log('TEST', bad ? bad + ' FEHLER' : 'ALLES OK'); process.exit(0);
})().catch(e => { console.log('TEST FEHLER Abbruch', e.message, sh(`adb logcat -d | grep -E 'FATAL|KIStudio|E AndroidRuntime|Exception' | cut -c1-250 | tail -20`)); process.exit(0); });
