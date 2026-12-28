# Öffnet jedes Fenster und jede Seite der App mit extra langen Texten und prüft, dass alles im Bild und antippbar bleibt.
# Der Android-Teil (Projekte, Dateien) läuft mit einem nachgebauten Android mit.
import http.server, threading, json, os, sys
from playwright.sync_api import sync_playwright
H=os.path.dirname(os.path.abspath(__file__)); W=os.path.abspath(os.path.join(H,'..','..')); B=os.environ.get('BILDER','/tmp')
SEITE=open(os.path.join(W,'index.html'),encoding='utf-8').read()
DROID="""<script>window.KIPort={postMessage(s){const m=JSON.parse(s),r=(o)=>setTimeout(()=>KIPort.onmessage({data:JSON.stringify(o)}),1),L='Prüfprotokoll_Maschinenhalle_Nord_Kaltgewalzte_Bänder_2026-12-28_Fassung_7_endgültig_unterschrieben.xlsx';
if(m.t==='load')r({t:'loaded',v:'{}',version:'2.3.0'});else if(m.t==='keys')r({t:'saved',i:m.i});else if(m.t==='req')r({t:'fail',i:m.i,x:'kein Netz'});
else if(m.t==='call')r({t:'ret',i:m.i,v:m.op==='list'?[L,'Unterordner/Noch ein Ordner/'+L,'a.pdf'].map((p,k)=>({path:p,size:123456789,ts:1.7e12+k})):m.op==='usage'?{files:123456789,packages:98765432}:m.op==='folder'?{root:'tree:x',name:'Dokumente/Maschinenprüfungen/Kaltgewalzte Bänder/2026/Dezember'}:0});}}</script><script src="android/android.js"></script><script src="android/projekte.js"></script>"""
class S(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=W,**k)
    def log_message(s,*a): pass
    def do_GET(s):
        if s.path.startswith('/app.html'):
            d=SEITE.replace('<!-- ANDROID -->',DROID).encode(); s.send_response(200); s.send_header('content-type','text/html; charset=utf-8'); s.send_header('content-length',str(len(d))); s.end_headers(); s.wfile.write(d)
        else: super().do_GET()
v=http.server.ThreadingHTTPServer(('127.0.0.1',8128),S); threading.Thread(target=v.serve_forever,daemon=True).start(); bad=0; n=0
WORT='Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft'
SATZ='Kannst du mir bitte ausführlich erklären, wie ich die Schutzleiterprüfung an der Hebebühne in Halle 7 richtig mache?'
PFAD='nvidia/llama-3.3-nemotron-super-49b-v1.5-instruct-reasoning-preview-20261228'
FUELL="""async([WORT,SATZ,PFAD])=>{window.WORT=WORT;window.SATZ=SATZ;const n=getProv('nvidia');Object.assign(n,{enabled:true,apiKey:'x',models:[{id:PFAD},{id:WORT},{id:'a/b'}]});
const c={id:'c_lang',name:WORT+' '+SATZ,type:'openai',baseUrl:'https://'+WORT+'.example.com/v1',apiKey:'x',enabled:true,builtin:false,models:[{id:PFAD}]};S.providers.push(c);await saveProviders();S.settings.defaultModel={p:'nvidia',m:PFAD};
S.agents.push({id:'lang',name:WORT+' '+SATZ,emoji:'🤖',prompt:(WORT+' '+SATZ+' ').repeat(3),tools:Object.keys(TOOLS),model:{p:'c_lang',m:PFAD},temperature:null,maxTokens:null,contextCount:30});await saveAgents();
S.projects=[{id:'p1',name:WORT+' '+SATZ,emoji:'📁',prompt:SATZ+WORT,root:'tree:x',folder:'Dokumente/Maschinenprüfungen/Kaltgewalzte_Bänder_2026_Dezember_'+WORT,agentId:'lang',createdAt:1}];await DB.put('kv',S.projects,'projects');
const u=(id,t,x)=>({id,role:'user',content:t,ts:Date.now(),...x}),a=(id,t,x)=>({id,role:'assistant',content:t,ts:Date.now(),model:{p:'nvidia',m:PFAD},usage:{in:123456,out:98765},ms:123456,...x});
S.chats=[];for(const [i,t] of [WORT,SATZ,'https://'+WORT+'.de/'+PFAD,'kurz'].entries()){const f=u('u'+i,t,{wissen:[{name:WORT+'.pdf',seite:123,text:SATZ+WORT},{name:SATZ+'.docx',text:WORT}],attachments:[{type:'text',name:WORT+'.txt',text:SATZ}]});f.fass=[null,[a('x'+i,'andere')]];f.akt=0;const ch={id:'c'+i,title:t,agentId:i%2?'lang':'default',createdAt:i,updatedAt:Date.now()-i*1e8,pin:i===0,model:{p:'nvidia',m:PFAD},messages:[f,a('a'+i,'# '+SATZ+'\\n\\n'+WORT+' **'+WORT+'** `'+WORT+PFAD+'` https://'+WORT+'.de/'+PFAD+' [1] [2]\\n\\n- '+WORT+'\\n  - '+SATZ+'\\n\\n| '+WORT+' | B | C | D |\\n|---|---|---|---|\\n| '+SATZ+' | '+WORT+' | - a <br> - '+WORT+' | 1 |\\n\\n```'+WORT+'\\n'+WORT.repeat(3)+'\\n```\\n\\n> '+WORT,{reasoning:SATZ+WORT,ueb:{ziel:'Portugiesisch (Brasilien)',text:SATZ+WORT}})]};if(i===3)ch.projectId='p1';S.chats.push(ch);await DB.put('chats',ch)}
for(let i=0;i<3;i++)await DB.put('notes',{id:'n'+i,title:[WORT,SATZ,'https://'+PFAD][i],text:SATZ+'\\n'+WORT,ts:Date.now()});
await DB.put('kv',[WORT,SATZ,'https://'+WORT+'/'+PFAD,'Tross,'].map((t,i)=>({id:'v'+i,text:t+' '+SATZ,aus:WORT+SATZ,ziel:i%2?'Portugiesisch (Brasilien)':'Russisch',ts:Date.now()})),'uebersetzt');
const w=await bereich('wissen');window.BASIS=await w.neueBasis(WORT+' '+SATZ);for(const t of [WORT+'.pdf',SATZ+'.docx','https://'+PFAD])await w.ablegen(BASIS.id,t,SATZ+' '+WORT+'\\n\\n'+WORT);await w.neueBasis('Kurz');
const vl=await bereich('vorlagen');await DB.put('kv',[...(await vl.laden()),{id:'lv',title:WORT+' '+SATZ,text:WORT+' {{'+WORT+'}} {{'+SATZ.slice(0,60)+'}}'}],'vorlagen');
await DB.put('kv',{ab:0,tage:Object.fromEntries([0,1,2,5].flatMap(d=>[PFAD,WORT,'a/b'].map((m,k)=>[tagVon(Date.now()-d*864e5)+'|'+(k?'nvidia':'c_lang')+'|'+m,[1234,123456789,98765432,1000]])))},'nutzung');
window.confirm=()=>true;openChat('c0')}"""
# Name: (vorbereiten, ist ein Fenster)
CHAT="S.view='chat';openChat('c0');"; TURN="const c=curChat(),ams=[c.messages[1]],t={kind:'ai',msgs:ams,frage:c.messages[0]};"
FENSTER={
 'Chat':(CHAT,0),'Chat mit Wissen':(CHAT+"curChat().wissen=[BASIS.id,'b2'];S.pending=[{type:'text',name:WORT+'.txt',text:'x'}];renderPending()",0),'Leerer Chat':("S.pending=[];newChat('lang')",0),'Chatliste':(CHAT+"S.panelOpen=true;render();await sleep(300)",0),
 'Antwort •••':(CHAT+TURN+"await antwortMenue(c,t,ams,true)",1),'Antwort bearbeiten':(CHAT+"antwortBearbeiten(curChat(),curChat().messages[1])",1),'Quelle':(CHAT+"document.querySelector('.quellen .chip').click()",1),'Chat-Menü':("chatMenu(S.chats.find(c=>c.id==='c0'))",1),'Chat umbenennen':("promptDialog('Chat umbenennen',WORT+SATZ)",1),
 'Chat löschen':("confirmDialog('Chat löschen?','„'+WORT+SATZ+'“ wird gelöscht.','Löschen')",1),'Agent wählen':("pickAgent(curChat())",1),'Denken':("pickThink(curChat())",1),'Plus-Menü':("anhangMenue(curChat())",1),'Modell wählen':("pickModel({onDone(){}})",1),'Modell für Bild':("modellFuer(curChat(),'b',WORT+' versteht keine Bilder.')",1),
 'Agent bearbeiten':("editAgent(S.agents.find(a=>a.id==='lang'));await sleep(200)",1),'Eigener Anbieter':("addCustomProvider()",1),'Modell-Fähigkeiten':("const p=getProv('nvidia');modellKann(p,p.models[0],()=>{})",1),'Modelle laden':("const l=listModels;window.listModels=async()=>[PFAD2,WORT,'a/b'];await loadModelsDialog(getProv('nvidia'),()=>{});window.listModels=l",1),
 'Übersetzer':("geheZu('uebersetzen');await sleep(150)",0),'Übersetzer Verlauf':("geheZu('uebersetzen');await sleep(150);document.querySelector('[title=Verlauf]').click();await sleep(150)",1),'Verlauf löschen':("confirmDialog('Verlauf löschen?','Alle gespeicherten Übersetzungen werden entfernt.','Löschen')",1),'Sprache wählen':("(await bereich('uebersetzen')).spracheWaehlen(()=>{})",1),
 'Notizen':("geheZu('notizen');await sleep(200)",0),'Notiz offen':("geheZu('notizen');await sleep(200);document.querySelector('.zeile').click();await sleep(200)",0),'Notiz-Menü':("document.querySelector('[title=Mehr]').click()",1),'Notiz überarbeiten':("document.querySelector('[title=Mehr]').click();[...document.querySelectorAll('.aliste .btn')].find(b=>/überarbeiten/.test(b.textContent)).click();await sleep(100)",1),
 'Wissen':("(await bereich('notizen')).zurueck();geheZu('wissen');await sleep(200)",0),'Sammlung':("geheZu('wissen');await sleep(200);[...document.querySelectorAll('.zeile')].find(z=>z.textContent.includes('Donau')).click();await sleep(250)",0),'Dokument-Menü':("document.querySelector('.page-in .zeile [aria-label=Mehr]').click()",1),
 'Dokument ansehen':("[...document.querySelectorAll('.aliste .btn')].find(b=>/ansehen/.test(b.textContent))?.click();await sleep(200)",2),'Sammlung-Menü':("document.querySelector('.bkopf [aria-label=Mehr]').click()",1),'Wissen hinzufügen':("[...document.querySelectorAll('.knoepfe .btn')][0].click()",1),'Notizen hinzufügen':("[...document.querySelectorAll('.aliste .btn')].find(b=>/Notizen/.test(b.textContent)).click();await sleep(200)",2),
 'Text hinzufügen':("[...document.querySelectorAll('.knoepfe .btn')][0].click();[...document.querySelectorAll('.aliste .btn')].at(-1).click();await sleep(100)",1),'Suchtest':("[...document.querySelectorAll('.knoepfe .btn')][1].click();await sleep(100);document.querySelector('.modal input').value='Schutzleiterprüfung '+WORT;[...document.querySelectorAll('.modal .btn')].find(b=>/Suchen/.test(b.textContent)).click();await sleep(200)",1),'Wissen im Chat':("(await bereich('wissen')).waehlen(curChat());await sleep(200)",1),
 'Vorlagen':("(await bereich('wissen')).zurueck();geheZu('vorlagen');await sleep(200)",0),'Vorlage bearbeiten':("[...document.querySelectorAll('.page-in .zeile')].at(-1).click();await sleep(200)",1),'Vorlage wählen':("(await bereich('vorlagen')).waehlen();await sleep(200)",1),'Vorlage ausfüllen':("[...document.querySelectorAll('.modal .zeile,.modal .mrow')].find(z=>z.textContent.includes('Donau')).click();await sleep(200)",2),
 'Statistik':("geheZu('statistik');await sleep(300);document.querySelector('.page-in details')?.setAttribute('open','')",0),'Bibliothek':("geheZu('bibliothek');await sleep(200)",0),'Start':("geheZu('start');await sleep(200)",0),'Agenten':("geheZu('agents');await sleep(100)",0),
 'Vergleich':("S.compare.models=[{p:'nvidia',m:PFAD2},{p:'nvidia',m:WORT}];S.compare.results=S.compare.models.map(ref=>({ref,text:SATZ+WORT,reasoning:'',status:'done',ms:1234,usage:{in:1,out:2}}));geheZu('compare');await sleep(100)",0),
 'Projekte':("geheZu('projects');await sleep(200)",0),'Projekt bearbeiten':("NATIVE.X.editProject(S.projects[0]);await sleep(100)",1),'Projekt-Dateien':("[...document.querySelectorAll('.card .btn')].find(b=>b.textContent==='Dateien').click();await sleep(200)",1),'Datei-Menü':("document.querySelector('.modal .mrow').click();await sleep(100)",2),'Arbeitsordner':("NATIVE.X.folderDialog(S.chats[0]);await sleep(200)",1),
 'Einstellungen Eigener Anbieter':("S.provSel='c_lang';S.tab='providers';geheZu('settings');await sleep(150)",0),'Einstellungen NVIDIA':("S.provSel='nvidia';render();await sleep(150)",0)}
TABS=['chat','appearance','tools','data','about']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    for (breit,hoch,schrift) in ((375,780,16),(340,700,16),(375,780,22)):
        c=b.new_context(viewport={'width':breit,'height':hoch},device_scale_factor=2,has_touch=True,is_mobile=True,color_scheme='dark',service_workers='block'); g=c.new_page(); err=[]; g.on('pageerror',lambda e:err.append(str(e)))
        g.route(lambda u:'127.0.0.1' not in u,lambda r:r.abort()); g.goto('http://127.0.0.1:8128/app.html'); g.wait_for_selector('.composer'); g.add_script_tag(path=os.path.join(H,'passt.js')); g.evaluate(FUELL,[WORT,SATZ,PFAD]); g.evaluate("x=>{window.PFAD2=x}",PFAD); g.evaluate("s=>{S.settings.uiFont=s;applyAppearance();render()}",schrift)
        alle=dict(FENSTER); alle.update({'Einstellungen '+t:(f"S.tab='{t}';geheZu('settings');await sleep(150)",0) for t in g.evaluate("()=>window.__TABS||['chat','appearance','tools','data','about']") if t})
        for name,(js,art) in alle.items():
            n+=1
            try:
                if art!=2: g.evaluate("()=>{for(const m of [...document.querySelectorAll('.mback')].reverse())m.querySelector('.mh .ib').click()}")
                g.evaluate("async()=>{"+js+"}") if not js.startswith(('promptDialog','confirmDialog','(await bereich')) else g.evaluate("async()=>{"+js.replace('promptDialog','void promptDialog',1).replace('confirmDialog','void confirmDialog',1)+"}"); g.wait_for_timeout(60)
                if art and not g.query_selector('.modal'): raise Exception('Fenster ging nicht auf')
                m=g.evaluate('()=>PASST()')
            except Exception as e: m=['Prüfung ging nicht: '+str(e).split('\n')[0][:200]]
            if m: bad+=1; print('FEHLER',f'{breit}px Schrift {schrift}:',name); [print('        ',x) for x in m]; g.screenshot(path=os.path.join(B,f'f-{breit}-{schrift}-{n}.png'))
        if err: bad+=1; print('FEHLER Skript',err[:3])
        c.close()
    b.close()
print(n,'Ansichten geprüft'); print('ALLES OK' if not bad else 'FEHLER',bad)
