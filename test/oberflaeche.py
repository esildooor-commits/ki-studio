import http.server,threading,os,sys
from playwright.sync_api import sync_playwright
H=os.path.dirname(os.path.abspath(__file__)); A=os.path.join(H,'..','app/src/main/assets'); B=os.environ.get('BILDER',H)
class S(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=A,**k)
    def log_message(s,*a): pass
v=http.server.ThreadingHTTPServer(('127.0.0.1',8124),S); threading.Thread(target=v.serve_forever,daemon=True).start(); bad=0
def ok(n,c,w=''):
    global bad; print('ok    ' if c else 'FEHLER',n,'' if c else str(w)[:900]); bad+=not c
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox']); c=b.new_context(viewport={'width':392,'height':800},device_scale_factor=2,has_touch=True,is_mobile=True,color_scheme='dark',bypass_csp=True); c.add_init_script(path=os.path.join(H,'schein.js'))
    g=c.new_page(); err=[]; g.on('pageerror',lambda e:err.append(str(e))); g.on('console',lambda m:err.append(m.text) if m.type=='error' and 'favicon' not in m.text and '404' not in m.text else None)
    ev=lambda x:g.evaluate('async()=>{'+x+'}'); bild=lambda n:g.screenshot(path=os.path.join(B,n+'.png')); fertig=lambda:g.wait_for_function('!S.lauf',timeout=15000)
    def senden(t): g.fill('#eingabe textarea',t); g.click('[aria-label=Senden]')
    g.goto('http://127.0.0.1:8124/index.html'); g.wait_for_selector('text=Gemma 4 E2B'); bild('1modelle')
    ev('__D.mobil=true;__D.ladeTakt=400'); g.click('text=Herunterladen (2,48 GB)'); g.wait_for_selector('text=Über Mobilfunk herunterladen?'); g.click('text=Trotzdem herunterladen'); g.wait_for_selector('#lader .balken'); g.wait_for_timeout(500); bild('2laden')
    g.wait_for_function('S.modelle.length===1'); g.wait_for_timeout(300); ok('Modell geladen und ausgewählt',ev('return S.st.datei')=='/m/gemma-4-E2B-it.litertlm'); bild('3da')
    g.click('#fuss >> text=Chat'); ev('__D.ladeMs=900;__D.takt=60'); g.click('#eingabe textarea'); g.wait_for_timeout(100); ok('Lädt schon beim Antippen','wird geladen' in g.inner_text('#kopf')); senden('Was ist ein Schutzleiter?'); g.wait_for_timeout(300); ok('Zeigt das Laden an','Modell wird geladen' in g.inner_text('#live')); bild('4laedt'); g.wait_for_timeout(1000); fertig(); bild('5antwort')
    t=g.inner_text('.n.m'); ok('Antwort formatiert, Tempo darunter','9,4 Tok/s' in t and '187 Tokens' in t and g.locator('.n.m strong').count()==1 and g.locator('.n.m ol li').count()==2,t)
    ok('Kopf zeigt Grafikchip und Kontext','Grafikchip · Kontext 4.096' in g.inner_text('#kopf'))
    ev('__D.takt=5'); senden('Und wozu?'); fertig(); r=ev("return __LOG.filter(x=>x.op==='chat').at(-1)"); ok('Verlauf geht mit',[x['r'] for x in r['verlauf']]==['u','m'] and r['text']=='Und wozu?' and r['verlauf'][1]['t'].startswith('Das ist **fett**'),r)
    ok('Einstellungen gehen mit',r['k']['temperatur']==0.7 and r['m']=={'datei':'/m/gemma-4-E2B-it.litertlm','werk':'gpu','kerne':0,'kontext':4096,'turbo':'auto'} and 'Deutsch' in r['k']['rolle'],r)
    g.click('text=9,4 Tok/s >> nth=-1'); ok('Messwerte im Blatt','118,6' in g.inner_text('.blatt') or '119' in g.inner_text('.blatt'),g.inner_text('.blatt')); bild('6werte'); g.click('[aria-label=Schließen]')
    g.click('[aria-label="Antwort einstellen"]'); bild('7regler'); g.click('.blatt >> text=Genau'); ok('Stil Genau',ev('return S.st.temperatur')==0.2); g.click('[aria-label="Antwort einstellen"]'); g.click('text=Vorgabe des Modells'); ok('Vorgabe des Modells',ev('return [S.st.temperatur,S.st.topK]')==[1,64])
    g.click('[aria-label="Denken ist aus"]'); senden('Denk nach'); fertig(); ok('Denkprozess einklappbar',g.locator('.n.m').last.locator('details.denk').is_visible())
    ev('__D.takt=80'); senden('Lang'); g.wait_for_timeout(300); g.click('[aria-label=Stoppen]'); fertig(); r=ev('return chat().n.at(-1)'); ok('Stoppen behält den Text',r.get('halt') and len(r['t'])>0,r); ev('__D.takt=5')
    ev("__D.fehler='Das Modell konnte nicht geladen werden.'"); senden('Fehler'); fertig(); ok('Fehler mit Einzelheiten',g.locator('.fehl .genau').count()==1 and 'x/'*20 not in g.inner_text('.fehl') and ev("return document.querySelector('.fehl').scrollWidth<=document.querySelector('.fehl').clientWidth")); g.click('.fehl >> text=Einzelheiten'); ok('Einzelheiten laufen nicht über',ev("return document.querySelector('.fehl').scrollWidth<=document.querySelector('.fehl').clientWidth"));
    g.click('.fehl >> text=Noch einmal'); fertig(); ok('Noch einmal räumt den Fehler weg',g.locator('.fehl').count()==0)
    ev("__D.tot='absturz'"); senden('Absturz'); fertig(); t=g.inner_text('.fehl'); ok('Absturz wird erklärt','Grafiktreiber' in t and 'Mit Prozessor' in t and 'Ohne Turbo' in t,t); bild('8absturz')
    g.click('text=Mit Prozessor'); fertig(); r=ev("return __LOG.filter(x=>x.op==='chat').at(-1)"); ok('Wiederholen mit Prozessor',r['m']['werk']=='cpu' and r['text']=='Absturz' and r['verlauf'][-1]['r']=='m',r); ok('Fehler ist weg',g.locator('.fehl').count()==0)
    g.click('#fuss >> text=Tempo'); g.wait_for_timeout(200); ev('__D.ladeMs=150'); bild('9tempo'); g.click('text=Test starten'); g.wait_for_timeout(200); ok('Zeigt den Fortschritt','von 3' in g.inner_text('.seite'),g.inner_text('.seite')); fertig(); g.wait_for_timeout(100); bild('10ergebnis')
    t=g.inner_text('.mess tr.best'); ok('Schnellste Variante markiert','Turbo' in t,t); g.click('text=Beste Einstellung übernehmen'); ok('Übernommen',ev('return [S.st.werk,S.st.turbo]')==['gpu','auto'])
    g.click('.karte >> text=Teilen'); t=ev("return __LOG.at(-1).v"); ok('Bericht zum Teilen','Xiaomi 14T' in t and 'Schreiben 14,2 Tok/s' in t,t); print(t)
    ev('__D.keineGpu=true'); g.click('text=Test starten'); fertig(); g.wait_for_timeout(100); ok('Kein Grafikchip: verständlich','kann dieses Modell nicht laden' in g.inner_text('.mess >> nth=0'))
    g.click('#fuss >> text=Einstellungen'); g.wait_for_timeout(100); bild('11einst'); ev("document.querySelectorAll('.abschn')[2].scrollIntoView()"); bild('12einst2'); g.click('.wahl >> text=Prozessor'); ok('Kerne nur beim Prozessor',g.locator('[aria-label=Prozessorkerne]').count()==1)
    g.click('text=Sicherung speichern'); s=ev("return __LOG.at(-1).v"); n=ev('return S.chats.length'); g.click('text=Alle Chats löschen'); g.click('.blatt >> text=Löschen >> nth=-1'); g.wait_for_timeout(200); ok('Chats gelöscht',ev('return S.chats.length')==0)
    g.evaluate('s=>einspielen(s)',s); g.wait_for_timeout(300); ok('Sicherung eingespielt',ev('return S.chats.length')==n and ev('return S.st.datei')!='')
    g.click('#fuss >> text=Modelle'); g.click('text=Mehr Modelle'); g.wait_for_selector('text=Qwen3.5-2B'); bild('13mehr'); g.click('.blatt >> text=Qwen3.5-2B'); g.wait_for_selector('.blatt >> text=1,97 GB'); ok('Weitere Modelle',True); ok('Zurück schließt das Blatt',ev('return KIBack()') is True and g.locator('.blatt').count()==0)
    g.reload(); g.wait_for_selector('#fuss'); g.wait_for_timeout(300); ok('Nach Neustart alles da',ev('return S.chats.filter(c=>c.n.length).length')==n)
    ev("P=0;KIPort.onmessage({data:JSON.stringify({t:'geteilt',v:'Geteilter Text'})})"); ok('Geteilter Text im Feld',g.input_value('#eingabe textarea')=='Geteilter Text')
    r=ev("const c={n:[{r:'u',t:'a'},{r:'m',t:'',fehler:'x'},{r:'u',t:'b'},{r:'m',t:'c'},{r:'u',t:'d'}]};return verlauf(c,4)"); ok('Fehlantworten nicht im Verlauf',r==[{'r':'u','t':'a\n\nb'},{'r':'m','t':'c'}],r)
    r=ev("const a=[];for(const x of ['modelle','tempo','mehr','chat']){S.ansicht=x;zeichnen();a.push(document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#inhalt *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).length)}return a"); ok('Nichts läuft über den Rand',r==[0,0,0,0],r)
    ev("S.st.thema='hell';aussehen();S.ansicht='chat';S.id=S.chats.find(c=>c.n.length).id;S.entwurf='';zeichnen()"); g.wait_for_timeout(100); bild('14hell'); g.click('[aria-label=Chats]'); bild('15liste')
    ev("S.ansicht='chat';S.id='x';S.chats.unshift({id:'x',titel:'Offen',ts:1,n:[{r:'u',t:'Offene Frage'}]});zu();zeichnen()"); g.click('text=Antwort holen'); ok('Ohne Modell geht es zur Modellseite',ev("return S.ansicht==='modelle'&&chat().n.length===1")); ev("__D.modelle=[{datei:'/m/a.litertlm',name:'A',groesse:1e9,zwischen:0}];await auffrischen();S.ansicht='chat';zeichnen()"); g.click('text=Antwort holen'); fertig(); ok('Offene Frage nachholen',ev('return chat().n.length')==2 and g.locator('text=Antwort holen').count()==0)
    ok('Keine Skriptfehler',not err,err); print('FEHLER' if bad else 'ALLES OK',bad); sys.exit(bad>0)
