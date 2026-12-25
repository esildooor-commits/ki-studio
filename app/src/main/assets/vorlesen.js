'use strict';
/* Macht aus einer Antwort gut sprechbaren Text. Die Stimme verschluckt Ziffern, Einheiten und Abkürzungen,
   deshalb wird alles ausgeschrieben: „0,18 Ω“ wird zu „null Komma eins acht Ohm“. */
const EINER = 'null ein zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn'.split(' ');
const ZEHNER = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
const MONATE = 'Januar Februar März April Mai Juni Juli August September Oktober November Dezember'.split(' ');
function unterTausend(n) { let s = ''; if (n >= 100) { s = EINER[Math.floor(n / 100)] + 'hundert'; n %= 100; if (!n) return s; } if (n < 20) return s + EINER[n]; const e = n % 10; return s + (e ? EINER[e] + 'und' : '') + ZEHNER[Math.floor(n / 10)]; }
function zahlWort(n) {
  n = Number(n); if (!Number.isSafeInteger(n) || n < 0 || n >= 1e12) return String(n).split('').map(z => (/\d/.test(z) ? (z === '1' ? 'eins' : EINER[+z]) : z)).join(' ');
  if (n === 0) return 'null'; let s = ''; const mrd = Math.floor(n / 1e9), mio = Math.floor(n / 1e6) % 1000, t = Math.floor(n / 1000) % 1000, r = n % 1000;
  if (mrd) s += (mrd === 1 ? 'eine Milliarde' : zahlWort(mrd) + ' Milliarden') + ' '; if (mio) s += (mio === 1 ? 'eine Million' : unterTausend(mio) + ' Millionen') + ' ';
  if (t) s += unterTausend(t) + 'tausend'; if (r) s += unterTausend(r) + (r % 100 === 1 ? 's' : ''); return s.trim();
}
const jahrWort = n => (n >= 1100 && n < 2000 ? unterTausend(Math.floor(n / 100)) + 'hundert' + (n % 100 ? unterTausend(n % 100) + (n % 100 === 1 ? 's' : '') : '') : zahlWort(n));
const ziffern = s => s.split('').map(z => (z === '1' ? 'eins' : EINER[+z])).join(' ');
function ordnung(n, en = 'er') { const w = { 1: 'erst', 3: 'dritt', 7: 'siebt', 8: 'acht' }; const r = n % 100, s = r < 20 && w[r] ? (n > 100 ? zahlWort(n - r) : '') + w[r] : zahlWort(n) + (r < 20 && r ? 't' : 'st'); return s + en; }
/** 1.024 und 0,18 und 12 in Worte */
function wert(s) { const [g, k] = s.replace(/\.(?=\d{3}(?:\D|$))/g, '').split(','); return zahlWort(g) + (k ? ' Komma ' + ziffern(k) : ''); }

const EINHEIT = { 'MΩ': 'Megaohm', 'kΩ': 'Kiloohm', 'mΩ': 'Milliohm', 'GΩ': 'Gigaohm', 'Ω': 'Ohm', 'µA': 'Mikroampere', 'mA': 'Milliampere', 'kA': 'Kiloampere', A: 'Ampere', mV: 'Millivolt', kV: 'Kilovolt', V: 'Volt', mW: 'Milliwatt', kWh: 'Kilowattstunden', kW: 'Kilowatt', MW: 'Megawatt', W: 'Watt', kVA: 'Ka Vau A', VA: 'Voltampere', kHz: 'Kilohertz', MHz: 'Megahertz', GHz: 'Gigahertz', Hz: 'Hertz', '°C': 'Grad Celsius', '°': 'Grad', '%': 'Prozent', '€': 'Euro', '$': 'Dollar', 'mm²': 'Quadratmillimeter', 'cm²': 'Quadratzentimeter', 'm²': 'Quadratmeter', 'm³': 'Kubikmeter', mm: 'Millimeter', cm: 'Zentimeter', km: 'Kilometer', 'km/h': 'Kilometer pro Stunde', kg: 'Kilogramm', mg: 'Milligramm', g: 'Gramm', ml: 'Milliliter', l: 'Liter', ms: 'Millisekunden', 'µs': 'Mikrosekunden', s: 'Sekunden', min: 'Minuten', h: 'Stunden', m: 'Meter', bar: 'Bar', Nm: 'Newtonmeter', N: 'Newton', kB: 'Kilobyte', MB: 'Megabyte', GB: 'Gigabyte', TB: 'Terabyte', 'Tok/s': 'Tokens pro Sekunde' };
const EH = Object.keys(EINHEIT).sort((a, b) => b.length - a.length).map(x => x.replace(/[$/]/g, '\\$&')).join('|');
const LETTER = { A: 'A', B: 'Be', C: 'Ce', D: 'De', E: 'E', F: 'Eff', G: 'Ge', H: 'Ha', I: 'I', J: 'Jott', K: 'Ka', L: 'Ell', M: 'Emm', N: 'Enn', O: 'O', P: 'Pe', Q: 'Ku', R: 'Err', S: 'Ess', T: 'Te', U: 'U', V: 'Vau', W: 'We', X: 'Ix', Y: 'Ypsilon', Z: 'Zett' };
const buchstaben = w => w.split('').map(b => LETTER[b] || b).join(' ');
const BUCHST = /^(DGUV|VDE|KI|FI|PE|IT|EU|USA|SPS|USB|IP|EN|UV|HV|CPU|GPU|RAM|ISO|EDV|GmbH)$/;
const KURZ = [[/\bz\. ?B\./g, 'zum Beispiel'], [/\bd\. ?h\./g, 'das heißt'], [/\bu\. ?a\./g, 'unter anderem'], [/\bz\. ?T\./g, 'zum Teil'], [/\bi\. ?d\. ?R\./g, 'in der Regel'], [/\bbzw\./g, 'beziehungsweise'], [/\busw\./g, 'und so weiter.'], [/\betc\./g, 'et cetera.'], [/\bca\./g, 'circa'], [/\bggf\./g, 'gegebenenfalls'], [/\bevtl\./g, 'eventuell'], [/\bvgl\./g, 'vergleiche'], [/\binkl\./g, 'inklusive'], [/\bmax\.(?=\s)/g, 'maximal'], [/\bmin\.(?=\s)/g, 'minimal'], [/\bNr\./g, 'Nummer'], [/\bAbs\./g, 'Absatz'], [/\bStr\./g, 'Straße'], [/\bDr\./g, 'Doktor'], [/§§?/g, 'Paragraf ']];

/** Eine Zeile ohne Formatierung in gesprochene Worte */
function sprechZeile(t) {
  for (const [a, b] of KURZ) t = t.replace(a, b);
  t = t.replace(/https?:\/\/\S+/g, 'Link').replace(/Ω/g, 'Ω').replace(/μ/g, 'µ');
  t = t.replace(/\bDGUV[- ]V(\d)\b/g, 'DGUV Vorschrift $1').replace(/\b([A-ZÄÖÜ]{1,4})[- ]?(\d+)\b(?![.,]\d)/g, (m, a, b) => (/^(A|V|W)$/.test(a) ? m : a + ' ' + b));
  t = t.replace(/\b(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})\b/g, (m, d, mo, j) => (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 ? `${d}. ${MONATE[mo - 1]} ${j.length === 2 ? '20' + j : j}` : m));
  t = t.replace(new RegExp(`(?:\\b(am|vom|zum|beim|dem|den|bis|der)\\s+)?\\b(\\d{1,2})\\. (${MONATE.join('|')})(?: (\\d{4}))?`, 'gi'), (m, v, d, mo, j) => (v ? v + ' ' : '') + ordnung(+d, v && !/^der$/i.test(v) ? 'en' : v ? 'e' : 'er') + ' ' + mo + (j ? ' ' + jahrWort(+j) : ''));
  t = t.replace(/\b([01]?\d|2[0-3]):([0-5]\d)(?: Uhr)?\b/g, (m, a, b) => (a === '1' || a === '01' ? 'ein' : zahlWort(+a)) + ' Uhr' + (+b ? ' ' + zahlWort(+b) : ''));
  t = t.replace(/(\d)\s*[–-]\s*(?=\d)/g, '$1 bis ').replace(/(\d)\s*[x×*·]\s*(?=\d)/g, '$1 mal ').replace(/(^|[\s(])[-−](?=\d)/g, '$1minus ').replace(/(\d)\s*\/\s*(?=\d)/g, '$1 durch ');
  t = t.replace(/≤/g, ' höchstens ').replace(/≥/g, ' mindestens ').replace(/</g, ' kleiner als ').replace(/>/g, ' größer als ').replace(/\s=\s/g, ' gleich ').replace(/±/g, ' plus minus ').replace(/(\d)\s*\+\s*(?=\d)/g, '$1 plus ').replace(/&/g, ' und ').replace(/→/g, ', ');
  t = t.replace(/\b(\d+),(\d\d) ?€/g, '$1 Euro $2');
  t = t.replace(new RegExp(`(\\d)\\s?(${EH})(?![\\p{L}\\d²³])`, 'gu'), (m, a, e) => a + ' ' + EINHEIT[e]);
  t = t.replace(/\b(Baujahr|Jahr|seit|im Jahr|von|bis|ab|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember) (1[1-9]\d\d|20\d\d)\b(?![.,]?\d| [A-ZÄÖÜ][a-zäöü]*(?:ohm|volt|watt|meter))/g, (m, a, j) => a + ' ' + jahrWort(+j));
  t = t.replace(/\b(\d+)\. (?=[a-zäöüA-ZÄÖÜ])/g, (m, n) => (+n <= 31 ? ordnung(+n, 'e') + ' ' : m));
  t = t.replace(/\d+(?:\.\d{3})*(?:,\d+)?/g, m => ' ' + wert(m) + ' ').replace(/ +/g, ' ');
  t = t.replace(/(^|[^\p{L}])eins (?=(?!Komma)[A-ZÄÖÜ]|mal |bar )/gu, '$1ein ').replace(/(Komma (?:[a-zäöüß]+ )*)ein (?=[A-ZÄÖÜ])/g, '$1eins ');
  t = t.replace(/\b(T)-?(N|T)-?(C-?S|C|S)?\b(?=[\s,.;:)-])/g, (m, a, b, d) => buchstaben((a + b + (d || '')).replace(/-/g, '')));
  t = t.replace(/\b[A-Z]{2,5}\b/g, w => (BUCHST.test(w) || !/[AEIOU]/.test(w) ? buchstaben(w) : w));
  return t.replace(/[„“”"»«*_`#|~^\\[\]{}]/g, ' ').replace(/[()]/g, ', ').replace(/[–—]/g, ', ').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').replace(/ +/g, ' ').replace(/ ([,.;:!?])/g, '$1').replace(/([,;:])(?:\s*,)+/g, '$1').replace(/,\s*([.!?])/g, '$1').replace(/^[\s,;:]+/, '').trim();
}
/** Formel aussprechen: \\frac{U}{I} wird „U durch I“ */
function sprechFormel(t) {
  t = t.replace(/\\(?:left|right|displaystyle|,|;|:|!)(?![A-Za-z])/g, ' ').replace(/\{,\}/g, ',').replace(/\\(?:begin|end)\{[^}]*\}|&/g, ' ').replace(/\\\\/g, ', ').replace(/\\(?:circ|degree)(?![A-Za-z])/g, '°').replace(/\^\{?°\}?/g, '°');
  for (let i = 0; i < 6 && /\\[a-z]|[_^]\{/i.test(t); i++) t = t.replace(/\\(?:text|mathrm|mathbf|textbf|operatorname|boxed|ce|unit|si)\{([^{}]*)\}/g, ' $1').replace(/\\(?:SI|qty)\{([^{}]*)\}\{([^{}]*)\}/g, '$1 $2').replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, ' $1 durch $2 ').replace(/\\sqrt\{([^{}]*)\}/g, ' Wurzel aus $1 ').replace(/\^\{([^{}\\]*)\}/g, ' hoch $1 ').replace(/_\{([^{}\\]*)\}/g, ' $1 ').replace(/\\(?:cdot|times)(?![A-Za-z])/g, ' mal ').replace(/\\(?:approx|sim)(?![A-Za-z])/g, ' ungefähr ').replace(/\\(?:Rightarrow|implies|rightarrow|to)(?![A-Za-z])/g, ', also ').replace(/\\(?:Omega|Delta|mu|pi|le|leq|ge|geq|pm|neq|ne|varphi|phi|eta|rho|alpha|beta|sigma|lambda|tau|omega|cdots|dots|ldots|infty|sum|div)(?![A-Za-z])/g, m => ({ Omega: 'Ω', mu: 'µ', le: '≤', leq: '≤', ge: '≥', geq: '≥', pm: '±', ne: ' ungleich ', neq: ' ungleich ', varphi: ' Phi ', infty: ' unendlich ', sum: ' Summe ', div: ' durch ', cdots: ' ', dots: ' ', ldots: ' ' }[m.slice(1)] ?? ' ' + m[1].toUpperCase() + m.slice(2) + ' '));
  return t.replace(/\^(-?\w)/g, ' hoch $1 ').replace(/_/g, ' ').replace(/[·×]/g, ' mal ').replace(/hoch\s+2\b/g, 'Quadrat').replace(/°\s*C(?![A-Za-z])/g, '°C').replace(/\s*=\s*/g, ' gleich ').replace(/\s\+\s/g, ' plus ').replace(/\s-\s/g, ' minus ').replace(/\\([%$#])/g, '$1').replace(/\\[A-Za-z]*|[{}]/g, ' ').replace(/ +/g, ' ');
}
/** Antwort in Sätze zerlegen, die die Stimme nacheinander spricht */
function sprechSaetze(md) {
  const aus = []; let t = md.replace(/```(?:latex|tex|math)\n([\s\S]*?)```/gi, (m, f) => '$$' + f.replace(/\$+|\\[[\]]/g, '').trim() + '$$').replace(/```[\s\S]*?(```|$)/g, '\n').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, (m, a, b) => sprechFormel(a ?? b).replace(/\n/g, ' ')).replace(/\\\((.+?)\\\)/g, (m, a) => sprechFormel(a)).replace(/(?<![\\$\p{L}\d])\$(?![\s$])((?:\\.|[^$\\\n])+?)(?<!\s)\$(?![\d$])/gu, (m, a) => (istFormel(a) ? sprechFormel(a) : m)).replace(/<br\s*\/?>/gi, ', ').replace(/<\/?(?:sub|sup|b|i|u|strong|em)>/gi, '');
  for (let z of t.split('\n')) {
    if (/^\s*\|?[\s:|-]+\|?\s*$/.test(z)) continue; // Trennzeile einer Tabelle
    if (/^\s*\|/.test(z)) z = z.split('|').map(x => x.trim()).filter(Boolean).join(', ');
    let num = ''; z = z.replace(/^\s*(?:[-*+•]|#{1,6}|>)\s+/, '').replace(/^\s*(\d{1,2})[.)]\s+/, (m, n) => { num = +n <= 12 ? ordnung(+n, 'ens') + ', ' : ''; return ''; });
    z = num + sprechZeile(z.replace(/\*\*|__/g, '')); if (!/[\p{L}]/u.test(z)) continue; z = z[0].toUpperCase() + z.slice(1); z = z.replace(/[\s,;:]+$/, ''); if (!/[.!?]$/.test(z)) z += '.';
    for (let s of z.match(/[^.!?]+[.!?]*\s*/g) || []) {
      s = s.trim(); if (!s) continue;
      while (s.length > 220) { let k = s.lastIndexOf(', ', 220); if (k < 80) k = s.lastIndexOf(' ', 220); if (k < 1) k = 220; aus.push(s.slice(0, k + 1).trim()); s = s.slice(k + 1).trim(); }
      const l = aus.at(-1); if (l && s.length < 25 && l.length + s.length < 160 && !/^[\p{L}]+ens, /u.test(s)) aus[aus.length - 1] = l + ' ' + s; else aus.push(s);
    }
  }
  return aus;
}
