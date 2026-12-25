'use strict';
/* Silbentrennung für viele Sprachen. Erkennt je Absatz die Sprache und lässt die WebView trennen, wenn sie es für diese Sprache kann.
   Sonst setzt die App weiche Trennzeichen nach dem Verfahren von Liang, die Muster liegen in trennung/ und laden erst bei Bedarf. */
const TRENNUNG = {};
/** Häufige kurze Wörter je Sprache. Entscheidend ist, wie viele davon im Text vorkommen. */
const WOERTER = Object.fromEntries(Object.entries({
  de: 'der die das und ist nicht ein eine einen mit für auf von zu den dem des im in es sie er ich du wir sind auch wird werden kann bei nach aus oder aber wie als dass wenn zum zur hier',
  en: 'what how why who when a me about between explain the and is of to in for with that are this it as on be by an or from at you was not have can which they their will your has but its here',
  fr: 'le la les et est de des du un une dans pour que qui sur pas avec ce cette sont au aux par plus vous il elle nous être ou mais leur ses',
  es: 'el la los las y es de del un una en para que por con se no su al lo como más este esta son pero muy también está cuando entre sus',
  it: 'il la le gli e è di del della dei un una in per che con si non sono al alla come più questo questa anche nel nella dal essere ma ed lo',
  pt: 'o a os as e é de do da dos das um uma em para que com não se por no na como mais este esta são ao também está pelo pela mas ou você',
  nl: 'de het een en is van in op te dat niet zijn voor met die aan er ook als maar om bij door naar deze dit wordt worden kan uit nog wel',
  pl: 'i w na z się jest to nie że do o jak po co od za dla przez są ten ta być który która oraz może tym tak ale czy jego również',
  cs: 'a v na je se že to s z do o jako pro ve který která jsou není být také nebo ale po k za od při jeho tak podle jen už jsem',
  sk: 'a v na je sa že to s z do o ako pre vo ktorý ktorá sú nie byť tiež alebo ale po k za od pri jeho tak podľa len už som',
  sl: 'in je v na se da za ki so z s kot tudi ne pa po od do iz pri lahko ali bi to ta kar če zelo ima biti bil',
  hr: 'i je u na se da za koji koja su s kao ne od do iz po ili može biti ovo to što ali nije također sve vrlo ima bio pri',
  ro: 'și în de la este cu pe un o că din pentru nu sunt care mai se au fi ca prin după dar sau acest această lui ce foarte fost',
  sv: 'och är att det som en ett i på av för med den inte till om har kan de från vi du jag eller men också var sig blir när så',
  da: 'nu efter end noget hvad kun mest op ud og er at det som en et i på af for med den ikke til om har kan de fra vi du jeg eller men også var sig bliver når så',
  nb: 'nå etter enn noe hva bare mest opp ut at og er å det som en et i på av for med den ikke til om har kan de fra vi du jeg eller men også var seg blir når så',
  fi: 'ja on ei se että hän oli ovat mutta kun niin kuin myös joka tai sen ole sitä voi nyt vain ovat tämä mitä jos hyvin olla kanssa',
  et: 'ja on ei see et ta oli kui ka mis või kes selle seda aga nii oma siis välja saab olla väga ning mida need kuid tema',
  lt: 'ir yra tai kad į su iš kaip ne jis ji bet apie nuo prie per dėl ar buvo gali kai taip pat jų kuris kuri labai šis',
  lv: 'un ir ka no uz ar par to kā bet tas tā nav pie pēc vai arī viņš bija var ļoti kas savu šis kurš lai pat jau',
  tr: 'nedir nasıl hakkında neden kaç mı mu bana ver ve bir bu da de için ile çok daha gibi olarak ne o ama en kadar var olan sonra her değil ya mi ki bunu şey veya',
  hu: 'a az és egy hogy nem is van ez azt volt meg már de csak mint ha vagy el ki kell lehet nagyon ezt után még aki minden',
}).map(([k, v]) => [k, new Set(v.split(' '))]));
const SONDER = { de: /[ß]/, pl: /[ąęłńśźż]/, cs: /[řěů]/, sk: /[ľĺŕô]/, ro: /[țășţ]/, tr: /[ığş]/, hu: /[őű]/, es: /[ñ¿¡]/, pt: /[ãõ]/, lt: /[ėįųū]/, lv: /[āēīņļķ]/, da: /[æ]/, nb: /[æ]/, sv: /[å]/, fr: /[œêùç]/, hr: /[đć]/ };
const zaehle = (t, r) => (t.match(r) || []).length;
/** Wörter, die es nur im Bulgarischen oder nur im Russischen gibt: Ohne „ы“ und „э“ sehen kurze Sätze sonst gleich aus. */
const NUR_BG = /(?<!\p{L})(е|са|се|ще|ми|си|ли|съм|като|какво|този|тази|това|което|които|която|най|чрез|много|бъде)(?!\p{L})/giu, NUR_RU = /(?<!\p{L})(что|это|для|из|есть|быть|который|которые|также|они|она|его|мне|если|чем|к)(?!\p{L})/giu;
function kyrillisch(t) {
  if (/[іїєґ]/i.test(t) && !/[ыэ]/i.test(t)) return 'uk'; if (/[ўі]/i.test(t)) return 'be'; if (/[ћђљњџј]/i.test(t)) return /[ѓќѕ]/i.test(t) ? 'mk' : 'sr';
  return !/[ыэё]/i.test(t) && zaehle(t, NUR_BG) > zaehle(t, NUR_RU) ? 'bg' : 'ru';
}
/** Kurze Texte ohne eindeutige Wörter: Deutsch oder Englisch nach den Endungen, bei fremden Buchstaben lieber gar nicht trennen. */
function vermutet(t) {
  if (schriftVon(t) === 'k') return kyrillisch(t); if (/[^\P{L}a-zäöüß]/iu.test(t)) return '';
  const en = zaehle(t, /(ing|tion|tions|ity|ous|ive|ence|ance|ness|ful|ble|ly|ed|al|ts|th|ck|sh)(?!\p{L})/giu), de = zaehle(t, /(ung|ungen|keit|heit|lich|liche|isch|ische|schaft|en|er|em|es|gen|chen)(?!\p{L})|[äöüß]|sch|ei/giu); return en > de ? 'en' : 'de';
}
const schriftVon = t => (/\p{Script=Cyrillic}/u.test(t) ? 'k' : /\p{Script=Greek}/u.test(t) ? 'g' : /\p{Script=Latin}/u.test(t) ? 'l' : '');
const ERKANNT = new Map();
/** Sprache eines Textes, zum Beispiel „ru“. Null, wenn er zu kurz ist, um sicher zu sein. */
function spracheVon(t) {
  t = t.slice(0, 3000); if (ERKANNT.has(t)) return ERKANNT.get(t);
  const z = r => (t.match(r) || []).length, k = z(/\p{Script=Cyrillic}/gu), g = z(/\p{Script=Greek}/gu), l = z(/\p{Script=Latin}/gu); let aus = null;
  if (k > l) aus = kyrillisch(t); else if (g > l && g > 8) aus = 'el';
  else if (l) {
    const w = t.toLowerCase().match(/\p{L}+/gu) || [], p = Object.entries(WOERTER).map(([s, m]) => [s, w.reduce((n, x) => n + (m.has(x) ? (x.length > 1 ? 1 : 0.5) : 0), 0) * (SONDER[s]?.test(t.toLowerCase()) ? 1.35 : 1)]).sort((a, b) => b[1] - a[1]);
    if (p[0][1] >= 2 && p[0][1] > p[1][1] && p[0][1] / w.length > 0.08) aus = p[0][0];
  }
  if (ERKANNT.size > 300) ERKANNT.clear(); ERKANNT.set(t, aus); return aus;
}

/** Trennt die WebView diese Sprache selbst? Gemessen an einem langen Wort in einer schmalen Spalte. */
const LANG = { de: 'Schutzleiterwiderstandsmessung', en: 'internationalization', ru: 'достопримечательность', uk: 'електропостачання', be: 'электразабеспячэнне', bg: 'електроснабдяване', sr: 'електроснабдевање', mk: 'електроснабдување', fr: 'constitutionnellement', es: 'internacionalización', it: 'internazionalizzazione', pt: 'internacionalização', nl: 'arbeidsongeschiktheidsverzekering', pl: 'międzynarodowego', cs: 'mezinárodního', sk: 'medzinárodného', sl: 'mednarodnega', hr: 'međunarodnoga', ro: 'internaționalizare', sv: 'internationalisering', da: 'internationalisering', nb: 'internasjonalisering', fi: 'kansainvälistyminen', et: 'rahvusvahelistumine', lt: 'tarptautiniams', lv: 'starptautiskajam', tr: 'uluslararasılaştırma', el: 'διεθνοποίησης', hu: 'nemzetközivé' };
const SELBST = {};
function trenntSelbst(s) {
  if (s in SELBST) return SELBST[s]; if (!LANG[s] || !document.body) return false;
  const e = document.createElement('div'); e.lang = s; e.style.cssText = 'position:absolute;visibility:hidden;width:5em;font:16px/20px sans-serif;overflow-wrap:normal;-webkit-hyphens:auto;hyphens:auto;hyphenate-limit-chars:auto'; e.textContent = LANG[s];
  document.body.append(e); const ja = e.offsetHeight > 25; e.remove(); return (SELBST[s] = ja);
}

/** Kürzeste Wortlänge und Buchstaben vor und nach dem Strich. Lange Zusammensetzungen brauchen mehr Abstand. */
const GRENZEN = { de: [7, 3, 3], nl: [7, 3, 3], sv: [7, 3, 3], da: [7, 3, 3], nb: [7, 3, 3], fi: [7, 3, 3], hu: [7, 3, 3], en: [6, 2, 3] };
const Trenner = (() => {
  const M = {}, W = {};
  const laden = s => { const m = (M[s] = new Map()); let max = 0; for (const p of TRENNUNG[s].split(' ')) { const w = p.replace(/\d/g, ''), z = []; let k = 0; for (const c of p) if (/\d/.test(c)) z[k] = +c; else k++; m.set(w, z); max = Math.max(max, w.length); } m.max = max; W[s] = new Map(); };
  const teilen = (w, s) => {
    const [kurz, vor, nach] = GRENZEN[s] || [6, 2, 2]; if (w.length < kurz) return w; const klein = w.toLowerCase(), aus = TRENNUNG[s + '_ausnahmen']?.[klein], m = M[s], t = '.' + klein + '.', n = t.length, z = new Array(n + 1).fill(0);
    if (!aus) for (let i = 0; i < n; i++) for (let l = 1; l <= m.max && i + l <= n; l++) { const p = m.get(t.slice(i, i + l)); if (p) p.forEach((v, k) => { if (v > z[i + k]) z[i + k] = v; }); }
    let r = ''; for (let k = 0; k < w.length; k++) { if (k >= vor && w.length - k >= nach && (aus ? aus.includes(k) : z[k + 1] % 2)) r += '\u00AD'; r += w[k]; } return r;
  };
  return { da: s => !!TRENNUNG[s], wort(w, s) { if (!M[s]) laden(s); let r = W[s].get(w); if (r == null) { r = teilen(w, s); if (W[s].size > 4000) W[s].clear(); W[s].set(w, r); } return r; } };
})();

/** Setzt die Sprache je Absatz und trennt Wörter, wo die WebView es nicht selbst macht. Programmcode, Formeln und Links bleiben ganz. */
function silben(e, an = true) {
  const text = e.textContent.replace(/\u00AD/g, ''), ganz = spracheVon(text) || vermutet(text), je = new Map(), fehlt = new Set(); e.lang = ganz; if (!an || !text) return fehlt;
  const passt = (s, x) => !!s && (s === 'el' ? 'g' : /^(ru|uk|be|bg|sr|mk)$/.test(s) ? 'k' : 'l') === x;
  const g = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, { acceptNode: k => (k.parentElement.closest('code,pre,.katex,a,button') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  while (g.nextNode()) {
    const k = g.currentNode, b = k.parentElement.closest('p,li,td,th,h1,h2,h3,h4,h5,h6') || e; let s = je.get(b);
    if (!s) { const t = b.textContent.replace(/\u00AD/g, ''); s = spracheVon(t) || (passt(ganz, schriftVon(t)) || !t.trim() ? ganz : vermutet(t)); je.set(b, s); if (b !== e && s !== ganz) b.lang = s; }
    const alt = k.data, neu = alt.replace(/\u00AD/g, '').replace(/\p{L}{6,}/gu, w => {
      const x = schriftVon(w), l = passt(s, x) ? s : x === 'k' ? (passt(ganz, 'k') ? ganz : kyrillisch(alt)) : passt(ganz, x) ? ganz : null; if (!l || (l === s && trenntSelbst(l))) return w;
      if (!Trenner.da(l)) { if (l !== 'be') fehlt.add(l); return w; } return Trenner.wort(w, l);
    }); if (alt !== neu) k.data = neu;
  }
  return fehlt;
}
