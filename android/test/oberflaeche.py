# Prüft Zeichen, Sperren und Fehlertexte im normalen Browser. Die Anbieter sind nachgebaut, NVIDIA antwortet wie am 26.12.2026.
import http.server, threading, json, os, base64
from playwright.sync_api import sync_playwright
H=os.path.dirname(os.path.abspath(__file__)); W=os.path.join(H,'..','..'); D=os.path.join(H,'dateien'); B=os.environ.get('BILDER','/tmp')
class S(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=W,**k)
    def log_message(s,*a): pass
v=http.server.ThreadingHTTPServer(('127.0.0.1',8126),S); threading.Thread(target=v.serve_forever,daemon=True).start(); bad=0
def ok(n,c,w=''):
    global bad; print('ok    ' if c else 'FEHLER',n,'' if c else str(w)[:900]); bad+=not c
LOG=[]; LAGE={'nvidia':'gestoert'}; CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
def sse(*t,err=None): return ''.join('data: '+json.dumps(x)+'\n\n' for x in ([{'error':{'message':err}}] if err else [{'choices':[{'delta':{'content':y}}]} for y in t]+[{'choices':[{'delta':{},'finish_reason':'stop'}]}]))+'data: [DONE]\n\n'
def anbieter(r):
    q=r.request; u=q.url
    if q.method=='OPTIONS': return r.fulfill(status=204,headers=CORS)
    if 'models.dev' in u:
        LOG.append(('katalog',u)); return r.fulfill(json={'id':'x','models':{'neu/zauber-9':{'id':'neu/zauber-9','modalities':{'input':['text','image/png','audio/wav']}}}},headers=CORS)
    if u.endswith('/models') or 'detailed=true' in u:
        LOG.append(('liste',u)); return r.fulfill(json={'data':[{'id':'neu/zauber-9'},{'id':'qwen/qwen4-35b-a3b'},{'id':'nvidia/nemotron-3.5-lightning-30b-a3b'},{'id':'eigen/sieht','architecture':{'input_modalities':['text','image','video']}},{'id':'eigen/blind','capabilities':{'vision':False}}]},headers=CORS)
    j=json.loads(q.post_data); LOG.append((j['model'],j)); t=json.dumps(j['messages']); med=[p['type'] for m in j['messages'] if isinstance(m['content'],list) for p in m['content'] if p['type']!='text']
    ev={**CORS,'content-type':'text/event-stream'}
    if 'nvidia.com' in u and med:
        if 'lightning' in j['model']: return r.fulfill(body=sse(err='Received multimodal data but multimodal processing is not enabled. Use --enable-multimodal flag to enable multimodal processing.'),headers=ev)
        if LAGE['nvidia']=='gestoert': return r.fulfill(status=503,json={'error':{'message':'content safety screening is temporarily unavailable'}},headers=CORS)
    if j['model']=='raetsel-1' and med: return r.fulfill(status=400,json={'error':{'message':"This model does not support image input"}},headers=CORS)
    r.fulfill(body=sse('Ich sehe: ',','.join(med) or 'nichts'),headers=ev)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox']); c=b.new_context(viewport={'width':392,'height':820},device_scale_factor=2,has_touch=True,is_mobile=True,color_scheme='dark',service_workers='block'); g=c.new_page(); err=[]
    g.on('pageerror',lambda e:err.append(str(e))); g.route(lambda u:'127.0.0.1' not in u,anbieter); ev=lambda x:g.evaluate('async()=>{'+x+'}'); bild=lambda n:g.screenshot(path=os.path.join(B,'ks-'+n+'.png'))
    fertig=lambda:(g.wait_for_timeout(60),g.wait_for_function('!S.running.size',timeout=15000),g.wait_for_timeout(60)); letzte=lambda:ev('return curChat().messages.at(-1)')
    def senden(t): g.fill('.cbox textarea',t); g.click('.send')
    def datei(zeile,f):
        g.click('[title="Hinzufügen"]')
        with g.expect_file_chooser() as fc: g.click(f'.azeile:has(b:text-is("{zeile}"))')
        fc.value.set_files(os.path.join(D,f)); g.wait_for_function('S.pending.length>0',timeout=20000); g.wait_for_timeout(100)
    g.goto('http://127.0.0.1:8126/index.html'); g.wait_for_selector('.composer')
    ok('Katalog eingebaut',ev("return !!window.KATALOG&&KATALOG.anbieter.nvidia['']!=null"))
    ev("""const nv=getProv('nvidia');Object.assign(nv,{enabled:true,apiKey:'x',models:['nvidia/nemotron-3.5-lightning-30b-a3b','nvidia/nemotron-3.5-super-vl-120b-a12b','qwen/qwen4-35b-a3b'].map(id=>({id}))});Object.assign(getProv('deepseek'),{enabled:true,apiKey:'x'});
      S.providers.push({id:'c_x',name:'Eigener',type:'openai',baseUrl:'https://eigen.example/v1',apiKey:'x',enabled:true,models:[{id:'raetsel-1'},{id:'raetsel-2'}]});await saveProviders();newChat();curChat().model={p:'nvidia',m:'nvidia/nemotron-3.5-lightning-30b-a3b'};render()""")
    r=ev("""const k=(p,m)=>Object.keys(ARTEN).map(a=>{const x=kann({p,m},a);return x===true?a:x===false?'-':'?'}).join('');Object.assign(getProv('gemini'),{models:[{id:'gemini-3.8-flash'},{id:'gemini-9-ganzneu'}]});
      return {li:k('nvidia','nvidia/nemotron-3.5-lightning-30b-a3b'),vl:k('nvidia','nvidia/nemotron-3.5-super-vl-120b-a12b'),qw:k('nvidia','qwen/qwen4-35b-a3b'),omni:k('nvidia','nvidia/nemotron-3-nano-omni-30b-a3b-reasoning'),dsf:k('deepseek','deepseek-flash'),dsp:k('deepseek','deepseek-v4-pro'),ge:k('gemini','gemini-3.8-flash'),neu:k('gemini','gemini-9-ganzneu'),cl:k('anthropic','claude-opus-5-6'),r:k('c_x','raetsel-1'),glm:k('c_x','irgendwer/glm-5.3-flash')}""")
    ok('Fähigkeiten stimmen',r=={'li':'---','vl':'b-v','qw':'b--','omni':'btv','dsf':'b--','dsp':'---','ge':'btv','neu':'btv','cl':'b--','r':'???','glm':'b--'} or r['glm'][0]=='b' and {k:v for k,v in r.items() if k!='glm'}=={'li':'---','vl':'b-v','qw':'b--','omni':'btv','dsf':'b--','dsp':'---','ge':'btv','neu':'btv','cl':'b--','r':'???'},r)
    g.click('.chead .chip >> nth=1'); g.wait_for_timeout(150); t=g.inner_text('.modal'); bild('1modelle'); ok('Zeichen in der Liste','Bild' in t and 'nur Text' in t and 'Bild: nicht bekannt' in t,t)
    g.click('.afilter >> text=Bild'); t=g.inner_text('.mlist'); ok('Filter Bild','super-vl' in t and 'deepseek-flash' in t and 'lightning' not in t and 'raetsel' not in t,t); g.click('.afilter >> text=Ton'); t=g.inner_text('.mlist'); bild('2ton'); ok('Filter ohne Treffer erklärt','Keines deiner Modelle versteht Tonaufnahmen' in t,t); g.click('.modal .mh .ib')
    # Gesperrtes Format
    g.click('[title="Hinzufügen"]'); g.wait_for_timeout(120); bild('3menue'); r=ev("return [...document.querySelectorAll('.azeile')].map(x=>[x.querySelector('b').textContent,x.classList.contains('aus')])"); ok('Menü sperrt Bild, Ton, Video',r==[['Foto oder Bild',True],['PDF',False],['Dokument oder Text',False],['Ton',True],['Video',True],['Vorlage',False],['Wissen',False],['Kontext leeren',False]],r)
    g.click('.azeile >> nth=0'); g.wait_for_timeout(120); bild('4wechsel'); ok('Nennt den Grund','nemotron-3.5-lightning-30b-a3b versteht keine Bilder' in g.inner_text('.modal'))
    with g.expect_file_chooser() as fc: g.click('.mrow:has-text("deepseek-flash")')
    fc.value.set_files(os.path.join(D,'foto.jpg')); g.wait_for_function('S.pending.length===1'); ok('Wechselt und öffnet die Auswahl',ev('return curChat().model.m')=='deepseek-flash'); senden('Was steht da?'); fertig(); ok('Bild geht an deepseek-flash',letzte()['content']=='Ich sehe: image_url' and LOG[-1][0]=='deepseek-flash',letzte())
    # Bild anhängen, dann Modell wechseln
    datei('Foto oder Bild','foto.jpg'); ev("curChat().model={p:'nvidia',m:'nvidia/nemotron-3.5-lightning-30b-a3b'};render()"); g.wait_for_timeout(80); bild('5warnung'); ok('Warnt am Anhang','versteht keine Bilder' in g.inner_text('.pwarn')); n=len(LOG); senden('Wo ist das?'); g.wait_for_timeout(150); ok('Sendet nicht blind',len(LOG)==n and g.locator('.modal').count()==1); bild('6senden')
    g.click('text=Ohne Bild senden'); fertig(); m=LOG[-1][1]['messages']; ok('Textmodell bekommt keine alten Bilder',letzte()['content']=='Ich sehe: nichts' and 'wurde nicht mitgeschickt' in json.dumps(m,ensure_ascii=False) and '"type": "image_url"' not in json.dumps(m),(letzte(),m[1:]))
    # NVIDIA gestört
    ev("newChat();curChat().model={p:'nvidia',m:'nvidia/nemotron-3.5-super-vl-120b-a12b'};render()"); datei('Foto oder Bild','foto.jpg'); senden('Wo ist das?'); fertig(); m=letzte(); bild('7gestoert'); ok('Störung auf Deutsch erklärt','NVIDIA (NIM) nimmt gerade keine Bilder an (Fehler 503)' in m.get('error','') and 'screening' in m.get('roh','') and m.get('wechsel')=='b',m)
    g.click('.chead .chip >> nth=1'); g.wait_for_timeout(100); bild('8stoerliste'); ok('Störung steht in der Liste','Bild gestört' in g.inner_text('.mlist')); g.click('.modal .mh .ib')
    n=len(LOG); senden('Weiter'); fertig(); m=letzte(); ok('Weiter klappt trotz altem Bild',m['content']=='Ich sehe: nichts' and 'Ältere Bilder' in m.get('note','') and len(LOG)==n+2,m)
    ev("curChat().messages.splice(-2);render()"); g.click('text=Mit anderem Modell versuchen'); g.click('.mrow:has-text("deepseek-flash")'); fertig(); ok('Knopf stellt die Frage neu',letzte()['content']=='Ich sehe: image_url' and letzte()['model']['m']=='deepseek-flash',letzte())
    LAGE['nvidia']='geht'; ev("curChat().model={p:'nvidia',m:'nvidia/nemotron-3.5-super-vl-120b-a12b'};render()"); senden('Und jetzt?'); fertig(); ok('Störung vorbei, Hinweis weg',letzte()['content']=='Ich sehe: image_url' and ev("return !getProv('nvidia').stoerung"),letzte())
    # Unbekanntes Modell lernt
    for mo,soll in (('raetsel-1',False),('raetsel-2',True)):
        ev(f"newChat();curChat().model={{p:'c_x',m:'{mo}'}};render()"); g.click('[title="Hinzufügen"]'); u='Probier es einfach' in g.inner_text('.azeile >> nth=0'); g.click('.modal .mh .ib'); datei('Foto oder Bild','foto.jpg'); senden('Hallo'); fertig(); m=letzte(); ok('Unbekanntes Modell gelernt: '+mo,u and ev(f"return kann({{p:'c_x',m:'{mo}'}},'b')")==soll and (m['content']=='Ich sehe: image_url' if soll else 'raetsel-1 versteht keine Bilder' in m.get('error','')),m)
    # Andere Formate
    ev("newChat();curChat().model={p:'c_x',m:'raetsel-2'};getProv('c_x').models[1].selbst={t:true,v:true};render()"); datei('Ton','ton.m4a'); senden('Was hörst du?'); fertig(); a=[p for p in LOG[-1][1]['messages'][-1]['content'] if p['type']=='input_audio']; d=base64.b64decode(a[0]['input_audio']['data']) if a else b''; ok('M4A wird zu WAV',letzte()['content']=='Ich sehe: input_audio' and d[:4]==b'RIFF' and 60000<len(d)<70000 and a[0]['input_audio']['format']=='wav',(len(d),letzte()))
    datei('Video','film.mp4'); senden('Und hier?'); fertig(); ok('Video geht mit',letzte()['content']=='Ich sehe: input_audio,video_url',letzte()); bild('9medien')
    ev("newChat();render()"); datei('PDF','scan.pdf'); ok('Gescanntes PDF als Seitenbilder',ev('return S.pending[0].seiten.length')==2); senden('Lies vor'); fertig(); ok('Seiten gehen als Bilder',letzte()['content']=='Ich sehe: image_url,image_url' and 'Gescanntes PDF, 2 Seiten' in json.dumps(LOG[-1][1],ensure_ascii=False),letzte())
    r=ev("const m=[{role:'user',content:'x',attachments:[{type:'audio',name:'a',dataUrl:'data:audio/wav;base64,AAAA'},{type:'video',name:'b',dataUrl:'data:video/mp4;base64,BBBB'}]}];return toGemini(m)[0].parts.slice(1)"); ok('Gemini bekommt Ton und Video',r==[{'inlineData':{'mimeType':'audio/wav','data':'AAAA'}},{'inlineData':{'mimeType':'video/mp4','data':'BBBB'}}],r)
    # Internet ist in neuen Chats aus
    an=lambda:(g.wait_for_timeout(150),g.get_attribute('[title="Internet"]','aria-pressed')=='true')[1]; plus=lambda:g.click('.chead [title="Neuer Chat"]'); werk=lambda:[t['function']['name'] for t in LOG[-1][1].get('tools',[])]
    ev("S.view='chat';S.settings.search.provider='tavily';S.settings.search.tavilyKey='x';await saveSettings();newChat();curChat().model={p:'deepseek',m:'deepseek-flash'};render()"); r=[an()]; senden('Hallo'); fertig(); r+=[an(),[x for x in werk() if x.startswith('web')or x=='wikipedia']]; ok('Neuer Chat ohne Internet',r==[False,False,[]] and 'calculator' in werk(),(r,werk()))
    g.click('[title="Internet"]'); r=[an()]; senden('Suche'); fertig(); r+=['web_search' in werk()]; alt=ev('return curChat().id'); plus(); r+=[an()]; g.click('[title="Internet"]'); r+=[an()]; plus(); r+=[an()]; ev(f"openChat('{alt}')"); r+=[an()]; ok('Einschalten gilt nur für diesen Chat',r==[True,True,False,True,False,True],r)
    plus(); g.click('.chead .chip >> nth=0'); g.click('.mrow:has-text("Recherche-Agent")'); r=[an()]; g.click('.chead .chip >> nth=0'); g.click('.mrow:has-text("Allgemeiner")'); r+=[an()]; ev("newChat('research')"); r+=[an()]; ev("newChat('default')"); r+=[an()]; ok('Nur der Recherche-Agent startet mit Internet',r==[True,False,True,False],r)
    ev("S.chats=[];S.chatId=null;render()"); ok('Allererster Chat ohne Internet',not an()); ev("await DB.put('chats',{id:'altweb',title:'alt',agentId:'default',createdAt:1,updatedAt:1,messages:[{id:'a',role:'user',content:'x',ts:1}]});S.chats.push(await DB.get('chats','altweb'));openChat('altweb')"); ok('Bestehende Chats unverändert',an())
    q=c.new_page(); q.route('**/lib/katalog.js',lambda x:x.abort()); r=[]
    for u in ('?dark=1&night=1','?dark=0&night=0',''): q.goto('http://127.0.0.1:8126/index.html'+u,wait_until='commit'); q.wait_for_function('document.body'); r.append(q.evaluate("getComputedStyle(document.body).backgroundColor"))
    q.close(); ok('Farbe steht vor dem ersten Bild fest',r==['rgb(27, 28, 30)','rgb(255, 255, 255)','rgb(27, 28, 30)'],r)
    # Einstellungen
    ev("S.view='settings';S.tab='providers';S.provSel='nvidia';render()"); g.wait_for_timeout(150); g.locator('.mchips').scroll_into_view_if_needed(); bild('10anbieter'); g.click('text=Modelle laden'); g.wait_for_selector('.modal .mrow'); g.wait_for_timeout(200); bild('11laden'); g.click('.modal .afilter >> text=Bild'); t=g.inner_text('.modal .mlist'); ok('Modelle laden mit Zeichen und Filter',all(x in t for x in ('zauber-9','qwen4','sieht')) and 'blind' not in t and 'lightning' not in t,t); ok('Neue Angaben von models.dev',any(x[0]=='katalog' and x[1].endswith('/nvidia.json') for x in LOG))
    g.click('.mrow:has-text("eigen/sieht")'); g.click('text=Übernehmen'); r=ev("return getProv('nvidia').models.map(m=>[m.id,m.kann])"); ok('Angabe des Anbieters gemerkt',['eigen/sieht','bv'] in r and len(r)==4,r)
    g.click('.mcn:has-text("lightning")'); g.wait_for_timeout(100); bild('12kann'); g.select_option('.modal select >> nth=0','1'); g.click('.modal >> text=Fertig'); ok('Von Hand änderbar',ev("return kann({p:'nvidia',m:'nvidia/nemotron-3.5-lightning-30b-a3b'},'b')")==True)
    r=ev("const w=document.documentElement.scrollWidth;return w<=innerWidth"); ok('Nichts läuft über den Rand',r); ok('Keine Skriptfehler',not err,err); b.close()
print('ALLES OK' if not bad else 'FEHLER',bad)
