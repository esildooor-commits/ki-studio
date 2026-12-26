# Baut aus models.dev (MIT) eine kleine Liste: Welches Modell nimmt Bild, Ton, Video, PDF an? Aufruf: python3 android/katalog.py <models.dev> lib/katalog.js
import tomllib, pathlib, json, sys, collections, subprocess
R = pathlib.Path(sys.argv[1]); M = R/'models'; P = R/'providers'
def lies(p):
    with open(p,'rb') as f: return tomllib.load(f)
def finde(i): 
    p = M/(i+'.toml'); return p if p.exists() else None
def voll(d, tiefe=0):
    b = d.get('base_model')
    if b and tiefe < 5:
        p = finde(b)
        if p:
            o = voll(lies(p), tiefe+1); r = dict(o)
            for k in ('modalities','capabilities'):
                r[k] = {**o.get(k,{}), **d.get(k,{})}
            return r
    return d
def zeichen(d):
    m = d.get('modalities',{}); i = m.get('input'); o = m.get('output',['text'])
    if not i or not any(x.startswith('text') for x in o): return None
    s = ''
    if any(x.startswith('image') for x in i): s += 'b'
    if any(x.startswith('audio') for x in i): s += 't'
    if any(x.startswith('video') for x in i): s += 'v'
    if any('pdf' in x for x in i): s += 'p'
    return s
if __name__=='__main__':
    prov = ['openai','anthropic','google','deepseek','openrouter','groq','mistral','xai','moonshotai','zhipuai','zai','alibaba','siliconflow','togetherai','nvidia','ollama-cloud','perplexity','nano-gpt']
    aus = {}
    for p in prov:
        d = P/p/'models'; e = {}
        if not d.exists(): print('fehlt',p); continue
        for f in sorted(d.rglob('*.toml')):
            z = zeichen(voll(lies(f)))
            if z is not None: e[str(f.relative_to(d))[:-5]] = z
        aus[p] = e
    lab = {}
    for f in sorted(M.rglob('*.toml')):
        z = zeichen(lies(f))
        if z is not None: lab[str(f.relative_to(M))[:-5]] = z
    # Kurzform: je Anbieter eine Gruppe pro Zeichenfolge
    def kurz(e):
        g = collections.defaultdict(list)
        for k,z in e.items(): g[z].append(k)
        return {z: ' '.join(sorted(l)) for z,l in sorted(g.items())}
    stand = subprocess.run(['git','-C',str(R),'log','-1','--format=%cs'],capture_output=True,text=True).stdout.strip()
    t = '/* Welches Modell versteht was? b = Bild, t = Ton, v = Video, p = PDF. Aus https://models.dev (MIT), erzeugt mit android/katalog.py */\nwindow.KATALOG = ' + json.dumps({'stand':stand,'anbieter':{k:kurz(v) for k,v in aus.items()},'modelle':kurz(lab)}, ensure_ascii=False, separators=(',',':')) + ';\n'
    pathlib.Path(sys.argv[2]).write_text(t, encoding='utf-8'); print(stand, {k:len(v) for k,v in aus.items()}, len(lab), len(t))
