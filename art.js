/* Articulation animations: a side view of the mouth that moves.
   window.ART.has(key), window.ART.mount(el, key, {onRelease}) */
(() => {
const NS = 'http://www.w3.org/2000/svg';
const PIV = [200, 108];
const lerp = (a, b, t) => a + (b - a) * t;
const R = (x, y, jaw) => { // rotate a point of the lower jaw
  const f = -jaw * 0.2, dx = x - PIV[0], dy = y - PIV[1], c = Math.cos(f), s = Math.sin(f);
  return [PIV[0] + dx * c - dy * s, PIV[1] + dx * s + dy * c];
};
const f1 = n => Math.round(n * 10) / 10;
const pt = p => `${f1(p[0])} ${f1(p[1])}`;
// smooth curve through points (Catmull-Rom as cubic Béziers)
function spline(P, closed) {
  const n = P.length, g = i => closed ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))];
  let d = `M${pt(P[0])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    d += `C${pt([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6])} ${pt([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6])} ${pt(p2)}`;
  }
  return d + (closed ? 'Z' : '');
}

/* ---------- postures ---------- */
// tongue points: root, back, dorsum, front, blade, tip
const base = {jaw: .12, r: 0, c: 0, d: 0, v: 0, aO: 0, aN: 0, fr: 0, fx: 0, fy: 0, puff: 0, lat: 0};
const P = (o, T) => Object.assign({}, base, o, {T});
const T_REST = [[218, 210], [206, 170], [176, 146], [146, 140], [116, 150], [94, 166]];
const POS = {
  rest: P({c: .9, v: 1}, T_REST),
  a:  P({jaw: 1, aO: 1}, [[224, 208], [210, 180], [180, 178], [148, 180], [122, 186], [102, 190]]),
  o:  P({jaw: .45, r: .7, aO: 1}, [[220, 210], [206, 160], [182, 144], [152, 152], [124, 164], [100, 176]]),
  e:  P({jaw: .4, aO: 1}, [[220, 210], [206, 162], [178, 148], [150, 152], [122, 162], [100, 174]]),
  i:  P({jaw: .1, aO: 1}, [[214, 206], [204, 160], [172, 130], [138, 127], [112, 138], [94, 164]]),
  u:  P({jaw: .2, r: 1, aO: 1}, [[216, 210], [206, 152], [184, 133], [152, 144], [122, 160], [98, 172]]),
  v:  P({jaw: .1, r: 1, aO: 1}, [[214, 206], [204, 160], [172, 130], [138, 127], [112, 138], [94, 164]]),
  b:  P({jaw: .1, c: 1}, [[220, 210], [206, 164], [180, 148], [150, 150], [122, 160], [96, 170]]),
  f:  P({jaw: .1, d: 1, aO: .7, fr: 1, fx: 66, fy: 158}, T_REST),
  d:  P({jaw: .1}, [[218, 210], [206, 170], [176, 154], [146, 142], [118, 126], [101, 127]]),
  g:  P({jaw: .15}, [[218, 200], [200, 115], [176, 121], [148, 136], [118, 156], [96, 168]]),
  j:  P({jaw: .08}, [[216, 206], [200, 160], [160, 126], [126, 117], [106, 140], [92, 166]]),
  jF: P({jaw: .08, aO: .7, fr: 1, fx: 122, fy: 124}, [[216, 206], [200, 160], [160, 128], [126, 123], [106, 142], [92, 166]]),
  zh: P({jaw: .1}, [[218, 210], [204, 170], [172, 154], [140, 150], [108, 142], [118, 121]]),
  zhF:P({jaw: .1, aO: .7, fr: 1, fx: 118, fy: 124}, [[218, 210], [204, 170], [172, 154], [140, 152], [108, 145], [118, 127]]),
  zhi:P({jaw: .14, aO: 1}, [[218, 210], [204, 170], [172, 154], [140, 152], [110, 148], [118, 132]]),
  z:  P({jaw: .1}, [[218, 210], [204, 166], [170, 146], [136, 136], [106, 134], [88, 145]]),
  zF: P({jaw: .1, aO: .7, fr: 1, fx: 90, fy: 140}, [[218, 210], [204, 166], [170, 148], [136, 140], [106, 139], [90, 148]]),
  zi: P({jaw: .14, aO: 1}, [[218, 210], [204, 166], [170, 148], [136, 142], [106, 141], [91, 151]]),
  n:  P({jaw: .3, v: 1, aN: 1}, [[220, 210], [206, 172], [178, 158], [148, 144], [118, 127], [101, 127]]),
  ng: P({jaw: .35, v: 1, aN: 1}, [[220, 204], [203, 138], [182, 142], [150, 160], [122, 172], [100, 180]]),
};
POS.bRel = Object.assign({}, POS.b, {c: 0, jaw: .25, aO: 1});
Object.assign(POS, {
  ee: P({jaw: .3, aO: 1}, [[214, 208], [204, 166], [174, 144], [140, 138], [114, 148], [96, 168]]),
  schwa: P({jaw: .3, aO: 1}, [[220, 210], [206, 164], [178, 152], [148, 154], [120, 164], [98, 175]]),
  aB: P({jaw: .9, aO: 1}, [[228, 210], [214, 174], [186, 172], [152, 180], [122, 186], [102, 190]]),
  oU: P({jaw: .25, r: .8, aO: 1}, [[216, 210], [206, 154], [184, 140], [152, 148], [122, 162], [98, 174]]),
  er: P({jaw: .3, aO: 1}, [[218, 210], [204, 168], [176, 152], [146, 152], [114, 150], [120, 136]]),
  m: P({jaw: .1, c: 1, v: 1, aN: 1}, POS.b.T),
  nI: P({jaw: .1, v: 1, aN: 1}, POS.d.T),
  l: P({jaw: .1, lat: 1}, POS.d.T),
  h: P({jaw: .15, aO: .7, fr: 1, fx: 196, fy: 128}, [[218, 202], [200, 126], [176, 130], [148, 142], [118, 158], [96, 168]]),
  rF: P({jaw: .1, aO: .7, fr: .5, fx: 118, fy: 124}, [[218, 210], [204, 170], [172, 154], [140, 152], [108, 146], [118, 129]]),
});
for (const k of ['o', 'e', 'jF', 'zhF', 'zF']) POS[k + 'P'] = Object.assign({}, POS[k], {puff: 1, aO: 1});

/* ---------- the sounds ---------- */
// each step: [posture, move ms, hold ms, caption]
const S = {
 b: {label: 'b', place: 'Both lips (双唇)', how: 'Unaspirated stop: no puff of air', demo: 'bō',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['b', 220, 450, 'Close both lips and hold the air in.'],
          ['bRel', 90, 0, 'Open the lips with only a small release of air.', 1], ['o', 160, 650, 'Go straight into the vowel: bo.'], ['rest', 350, 200, '']]},
 f: {label: 'f', place: 'Upper teeth on lower lip (唇齿)', how: 'Fricative: air hisses through a narrow gap', demo: 'fó',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['f', 240, 750, 'Rest the upper teeth lightly on the lower lip. Air hisses through.', 1],
          ['o', 200, 650, 'Then the vowel: fo.'], ['rest', 350, 200, '']]},
 d: {label: 'd', place: 'Tongue tip on the gum ridge (舌尖中)', how: 'Unaspirated stop: no puff of air', demo: 'dé',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['d', 220, 450, 'Press the tongue tip on the ridge behind the upper teeth.'],
          ['e', 130, 650, 'Drop the tongue with a small release: de.', 1], ['rest', 350, 200, '']]},
 g: {label: 'g', place: 'Back of the tongue on the soft palate (舌根)', how: 'Unaspirated stop: no puff of air', demo: 'gē',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['g', 240, 450, 'Raise the back of the tongue against the soft palate.'],
          ['e', 140, 650, 'Let go with a small release: ge.', 1], ['rest', 350, 200, '']]},
 j: {label: 'j', place: 'Front of the tongue on the hard palate (舌面)', how: 'Unaspirated affricate: stop, then a short hiss', demo: 'jī',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['j', 240, 400, 'Tongue tip down behind the lower teeth. Press the front of the tongue on the hard palate.'],
          ['jF', 90, 200, 'Open a narrow gap: a short hiss.', 1], ['i', 150, 650, 'Then the vowel: ji.'], ['rest', 350, 200, '']]},
 zh: {label: 'zh', place: 'Tongue tip curled up to the hard palate (舌尖后)', how: 'Unaspirated affricate: stop, then a short hiss', demo: 'zhī',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['zh', 260, 400, 'Curl the tongue tip up and back to the front of the hard palate.'],
          ['zhF', 90, 200, 'Open a narrow gap: a short hiss.', 1], ['zhi', 150, 650, 'Keep the tongue curled for the vowel: zhi.'], ['rest', 350, 200, '']]},
 z: {label: 'z', place: 'Tongue tip behind the upper teeth (舌尖前)', how: 'Unaspirated affricate: stop, then a short hiss', demo: 'zī',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['z', 240, 400, 'Put the flat tongue tip against the back of the upper teeth.'],
          ['zF', 90, 200, 'Open a narrow gap: a short hiss.', 1], ['zi', 150, 650, 'Keep the tongue flat and forward for the vowel: zi.'], ['rest', 350, 200, '']]},
 a: {label: 'a', place: 'Tongue low, mouth wide open', how: 'Lips relaxed', demo: 'ā',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['a', 320, 900, 'Open the mouth wide and keep the tongue low and flat.', 1], ['rest', 400, 200, '']]},
 i: {label: 'i', place: 'Tongue high and front', how: 'Lips spread, like a smile', demo: 'yī',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['i', 300, 900, 'Raise the front of the tongue close to the hard palate. Spread the lips.', 1], ['rest', 400, 200, '']]},
 u: {label: 'u', place: 'Tongue high and back', how: 'Lips rounded and pushed forward', demo: 'wū',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['u', 300, 900, 'Raise the back of the tongue. Round the lips into a small circle.', 1], ['rest', 400, 200, '']]},
 'ü': {label: 'ü', still: 'v', place: 'Tongue like i, lips like u', how: 'Lips rounded', demo: 'yū',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['i', 280, 450, 'First say i: tongue high and front.', 1],
          ['v', 260, 900, 'Keep the tongue there and round the lips: ü.'], ['rest', 400, 200, '']]},
 an: {label: 'an', still: 'n', place: 'a, then the tongue tip on the gum ridge', how: 'Ends in -n: air goes out through the nose', demo: 'ān',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['a', 300, 450, 'Start with a.', 1],
          ['n', 260, 700, 'Raise the tongue tip to the ridge behind the upper teeth. The soft palate drops and air goes out through the nose.'], ['rest', 400, 200, '']]},
 ang: {label: 'ang', still: 'ng', place: 'a, then the back of the tongue on the soft palate', how: 'Ends in -ng: air goes out through the nose', demo: 'āng',
  steps: [['rest', 0, 300, 'Start relaxed.'], ['a', 300, 450, 'Start with a.', 1],
          ['ng', 260, 700, 'Raise the back of the tongue to the lowered soft palate. Air goes out through the nose. The tongue tip stays down.'], ['rest', 400, 200, '']]},
};

const ASP = 'Aspirated: a strong puff of air', UNA = 'Unaspirated: no puff of air';
const R0 = ['rest', 0, 300, 'Start relaxed.'], R1 = ['rest', 350, 200, ''];
const stop = (lab, place, how, close, closeCap, rel, relCap, vow, vowCap) => ({label: lab, place, how,
  steps: [R0, [close, 230, 450, closeCap], [rel, 110, rel === vow ? 650 : 280, relCap, 1], ...(rel === vow ? [] : [[vow, 200, 550, vowCap]]), R1]});
const aff = (lab, place, how, close, closeCap, fr, frCap, vow, vowCap) => ({label: lab, place, how,
  steps: [R0, [close, 240, 400, closeCap], [fr, 90, 260, frCap, 1], [vow, 160, 650, vowCap], R1]});
const fric = (lab, place, how, pos, cap, vow, vowCap) => ({label: lab, place, how,
  steps: [R0, [pos, 240, 750, cap, 1], [vow, 200, 650, vowCap], R1]});
Object.assign(S, {
 p: stop('p', 'Both lips (双唇)', ASP, 'b', 'Close both lips and hold the air in.', 'oP', 'Open the lips with a strong puff of air.', 'o', 'Then the vowel: po.'),
 m: {label: 'm', place: 'Both lips (双唇)', how: 'Nasal: air goes out through the nose',
  steps: [R0, ['m', 230, 650, 'Close both lips and hum. The soft palate drops, so the air goes out through the nose.', 1], ['o', 200, 650, 'Open into the vowel: mo.'], R1]},
 t: stop('t', 'Tongue tip on the gum ridge (舌尖中)', ASP, 'd', 'Press the tongue tip on the ridge behind the upper teeth.', 'eP', 'Drop the tongue with a strong puff of air.', 'e', 'Then the vowel: te.'),
 n: {label: 'n', place: 'Tongue tip on the gum ridge (舌尖中)', how: 'Nasal: air goes out through the nose',
  steps: [R0, ['nI', 230, 650, 'Press the tongue tip on the gum ridge and hum. Air goes out through the nose.', 1], ['e', 200, 650, 'Drop the tongue into the vowel: ne.'], R1]},
 l: {label: 'l', place: 'Tongue tip on the gum ridge (舌尖中)', how: 'Lateral: air flows past both sides of the tongue',
  steps: [R0, ['l', 230, 650, 'Touch the gum ridge with the tongue tip. The voice flows out past both sides of the tongue (dotted line).', 1], ['e', 200, 650, 'Drop the tongue into the vowel: le.'], R1]},
 k: stop('k', 'Back of the tongue on the soft palate (舌根)', ASP, 'g', 'Raise the back of the tongue against the soft palate.', 'eP', 'Let go with a strong puff of air.', 'e', 'Then the vowel: ke.'),
 h: fric('h', 'Back of the tongue near the soft palate (舌根)', 'Fricative: air rubs through a narrow gap', 'h', 'Raise the back of the tongue close to the soft palate, leaving a narrow gap. Air rubs through it.', 'e', 'Then the vowel: he.'),
 q: aff('q', 'Front of the tongue on the hard palate (舌面)', 'Aspirated affricate: stop, then a hiss with a strong puff', 'j', 'Tongue tip down behind the lower teeth. Press the front of the tongue on the hard palate.', 'jFP', 'Open a narrow gap with a strong puff of air.', 'i', 'Then the vowel: qi.'),
 x: fric('x', 'Front of the tongue near the hard palate (舌面)', 'Fricative: air hisses through a narrow gap', 'jF', 'Tongue tip down behind the lower teeth. Bring the front of the tongue close to the hard palate and let air hiss through.', 'i', 'Then the vowel: xi.'),
 ch: aff('ch', 'Tongue tip curled up to the hard palate (舌尖后)', 'Aspirated affricate: stop, then a hiss with a strong puff', 'zh', 'Curl the tongue tip up and back to the front of the hard palate.', 'zhFP', 'Open a narrow gap with a strong puff of air.', 'zhi', 'Keep the tongue curled for the vowel: chi.'),
 sh: fric('sh', 'Tongue tip curled up near the hard palate (舌尖后)', 'Fricative: air hisses through a narrow gap', 'zhF', 'Curl the tongue tip up close to the hard palate, without touching. Air hisses through.', 'zhi', 'Keep the tongue curled for the vowel: shi.'),
 r: fric('r', 'Tongue tip curled up near the hard palate (舌尖后)', 'Voiced: like sh, but with the voice on and less hiss', 'rF', 'Curl the tongue tip up as for sh, a little more open. Turn the voice on.', 'zhi', 'Keep the tongue curled for the vowel: ri.'),
 c: aff('c', 'Tongue tip behind the upper teeth (舌尖前)', 'Aspirated affricate: stop, then a hiss with a strong puff', 'z', 'Put the flat tongue tip against the back of the upper teeth.', 'zFP', 'Open a narrow gap with a strong puff of air.', 'zi', 'Keep the tongue flat and forward for the vowel: ci.'),
 s: fric('s', 'Tongue tip behind the upper teeth (舌尖前)', 'Fricative: air hisses through a narrow gap', 'zF', 'Bring the flat tongue tip close to the back of the upper teeth. Air hisses through.', 'zi', 'Keep the tongue flat and forward for the vowel: si.'),
});

/* finals: a chain of vowel positions */
const VD = {
 a: 'a: open the mouth wide, tongue low.', aB: 'a: mouth wide open, tongue low and a little back.',
 o: 'o: tongue mid and back, lips rounded.', e: 'e: tongue mid and back, lips relaxed (not rounded).',
 ee: 'ê: tongue mid and front, lips relaxed.', schwa: 'e: tongue relaxed in the middle.',
 i: 'i: tongue high and front, lips spread.', u: 'u: tongue high and back, lips rounded.',
 v: 'ü: tongue high and front like i, lips rounded.', oU: 'o: tongue fairly high and back, lips rounded.',
 n: '-n: tongue tip to the gum ridge. The soft palate drops and air goes out through the nose.',
 ng: '-ng: back of the tongue to the lowered soft palate. Air goes out through the nose; the tongue tip stays down.',
 er: 'Curl the tongue tip up while you hold the e.',
};
const GLIDE = 'Glide smoothly; do not break it into two sounds.';
const fin = (lab, seq, place, how) => {
  const steps = [R0], n = seq.length;
  seq.forEach((k, i) => steps.push([k, i ? 230 : 300, n === 1 ? 900 : i === n - 1 ? 600 : 350, VD[k], i === 0 ? 1 : 0]));
  steps.push(['rest', 400, 200, '']);
  return {label: lab, place, how, still: ['n', 'ng', 'er'].includes(seq[n - 1]) ? seq[n - 1] : seq[0], steps};
};
const NAS_N = 'Ends in -n: tongue tip up, air through the nose', NAS_NG = 'Ends in -ng: back of the tongue up, air through the nose';
Object.assign(S, {
 o: fin('o', ['o'], 'Tongue mid and back', 'Lips rounded'),
 e: fin('e', ['e'], 'Tongue mid and back', 'Lips relaxed, not rounded'),
 '-i': {label: '-i', place: 'Two kinds: after z c s, and after zh ch sh r', how: 'Not the “ee” sound: the tongue stays where the initial was', still: 'zi',
  steps: [R0, ['zi', 300, 800, '-i after z c s: tongue flat, tip close to the upper teeth (zi, ci, si).', 'S-zi1'],
          ['rest', 300, 200, ''], ['zhi', 300, 800, '-i after zh ch sh r: tongue tip stays curled up (zhi, chi, shi, ri).', 'S-zhi1'], R1]},
 er: fin('er', ['schwa', 'er'], 'Tongue tip curls up', 'Say a relaxed e, then curl the tongue tip back'),
 ai: fin('ai', ['a', 'i'], 'From a toward i', GLIDE), ei: fin('ei', ['ee', 'i'], 'From ê toward i', GLIDE),
 ao: fin('ao', ['aB', 'u'], 'From a toward u', GLIDE), ou: fin('ou', ['o', 'u'], 'From o toward u', GLIDE),
 ia: fin('ia', ['i', 'a'], 'From i to a', 'The i is short and light'), ie: fin('ie', ['i', 'ee'], 'From i to ê', 'The i is short and light'),
 ua: fin('ua', ['u', 'a'], 'From u to a', 'The u is short and light'), uo: fin('uo', ['u', 'o'], 'From u to o', 'The u is short and light'),
 'üe': fin('üe', ['v', 'ee'], 'From ü to ê', 'Start with rounded lips, then relax them'),
 iao: fin('iao', ['i', 'aB', 'u'], 'i, then a, then toward u', GLIDE), iu: fin('iu', ['i', 'o', 'u'], 'i, then o, then u (iou)', GLIDE),
 uai: fin('uai', ['u', 'a', 'i'], 'u, then a, then toward i', GLIDE), ui: fin('ui', ['u', 'ee', 'i'], 'u, then ê, then i (uei)', GLIDE),
 en: fin('en', ['schwa', 'n'], 'Relaxed e, then -n', NAS_N), in: fin('in', ['i', 'n'], 'i, then -n', NAS_N),
 un: fin('un', ['u', 'schwa', 'n'], 'u, then e, then -n (uen)', NAS_N), 'ün': fin('ün', ['v', 'n'], 'ü, then -n', NAS_N),
 ian: fin('ian', ['i', 'ee', 'n'], 'i, then ê, then -n', NAS_N), uan: fin('uan', ['u', 'a', 'n'], 'u, then a, then -n', NAS_N),
 'üan': fin('üan', ['v', 'ee', 'n'], 'ü, then ê, then -n', NAS_N),
 eng: fin('eng', ['schwa', 'ng'], 'Relaxed e, then -ng', NAS_NG), ing: fin('ing', ['i', 'ng'], 'i, then -ng', NAS_NG),
 ong: fin('ong', ['oU', 'ng'], 'Rounded o, then -ng', NAS_NG), iang: fin('iang', ['i', 'aB', 'ng'], 'i, then a, then -ng', NAS_NG),
 uang: fin('uang', ['u', 'aB', 'ng'], 'u, then a, then -ng', NAS_NG), iong: fin('iong', ['v', 'oU', 'ng'], 'ü, then o, then -ng', NAS_NG),
});

/* ---------- drawing ---------- */
const SKIN = '#f4d9c6', SKIN2 = '#ddaf92', CAV = '#fffaf6', TONG = '#ec8f8f', TONG2 = '#c86868', LIP = '#e3a091';
const ROOF = 'M84 141 L90 136 Q98 128 110 125 C140 113 170 112 190 120';

function cavity(jaw) {
  const fl = [[200, 244], [150, 220], [112, 202], [92, 186], [82, 168]].map(p => pt(R(p[0], p[1], jaw))).join(' L');
  return `M80 151 ${ROOF.replace('M84 141', 'L84 141')} L206 112 C222 106 238 106 246 112 L246 268 L214 268 L${fl} Z`;
}

function frame(s) {
  const j = s.jaw, r = s.r;
  // lips
  const ub = [51 - 5 * r, 153];
  let T = R(52, 159, j); T = [lerp(T[0], ub[0] + 1, s.c), lerp(T[1], ub[1] + .5, s.c)];
  T = [lerp(T[0], 72, s.d), lerp(T[1], 160, s.d)];
  const chin = R(64, 188, j), lin = R(88, 184, j);
  const UL = `M56 123 Q${f1(47 - 5 * r)} 131 ${f1(46 - 6 * r)} 141 Q${f1(46 - 6 * r)} 150 ${pt(ub)} Q66 155 80 150 L86 138 Z`;
  const LL = `M${pt([T[0] + 26, T[1] + 4])} L${pt(T)} Q${pt([T[0] - 7 - 3 * r, T[1] + 5])} ${pt([T[0] - 5 - 3 * r, T[1] + 14])} Q${pt([T[0] - 3, T[1] + 25])} ${pt(chin)} L${pt(lin)} Z`;
  // jaw skin (chin and neck)
  const jawSkin = 'M' + [[86, 184], [64, 188], [56, 200], [57, 214], [70, 230], [96, 238], [128, 244], [140, 290], [230, 290], [230, 160], [120, 200]]
    .map(p => pt(R(p[0], p[1], j))).join(' L') + ' Z';
  // tongue: surface (root..tip) then underside in the jaw frame
  const under = [[96, 184], [116, 202], [160, 222], [204, 248]].map(p => R(p[0], p[1], j));
  const tip = s.T[5], ut = [(tip[0] + under[0][0]) / 2 + 7, (tip[1] + under[0][1]) / 2];
  const tongue = spline([...s.T, ut, ...under], true);
  // velum
  const vc = [lerp(214, 206, s.v), lerp(110, 128, s.v)], ve = [lerp(238, 210, s.v), lerp(119, 158, s.v)];
  const vel = `M184 121 Q${pt(vc)} ${pt(ve)}`;
  const lowT = R(86, 158, j);
  const lowTooth = `M${pt(R(82, 160, j))} Q${pt(R(86, 156, j))} ${pt(R(90, 160, j))} L${pt(R(94, 184, j))} L${pt(R(85, 184, j))} Z`;
  // front view of the lips
  const gap = Math.max(0, T[1] - ub[1]);
  const mw = 25 * (1 - .55 * r) * (1 - .2 * s.d), mh = Math.min(26, gap * .9);
  return {UL, LL, jawSkin, tongue, vel, lowTooth, cav: cavity(j), gap, mw, mh, lowT};
}

let uid = 0; // each mounted picture needs its own clip id, or a second picture borrows the first one's mouth shape
function build(el) {
  const cid = 'artClip' + (++uid);
  el.innerHTML = `<svg viewBox="0 0 360 280" class="art-svg" role="img" aria-label="Side view of the mouth">
  <defs><clipPath id="${cid}"><path class="a-cavp"/></clipPath></defs>
  <path d="M262 0 H96 C90 26 80 52 64 72 L28 100 Q20 109 32 113 L56 116 L56 124 L96 150 L126 236 L150 290 H262 Z" fill="${SKIN}"/>
  <path class="a-jaw" fill="${SKIN}"/>
  <path d="M66 112 C72 96 96 88 125 88 C175 88 215 90 246 102 L246 114 L206 112 C170 107 130 110 100 118 L70 118 Z" fill="${CAV}"/>
  <path class="a-cav" fill="${CAV}"/>
  <path d="${ROOF}" fill="none" stroke="${SKIN2}" stroke-width="2"/>
  <path d="M246 104 V268" stroke="${SKIN2}" stroke-width="2"/>
  <g clip-path="url(#${cid})"><path class="a-tongue" fill="${TONG}" stroke="${TONG2}" stroke-width="1.5"/></g>
  <path d="M86 134 C82 142 78 152 77 160 Q80 164 83 160 L92 139 Z" fill="#fff" stroke="#c9bfb6" stroke-width="1.2"/>
  <path class="a-ltooth" fill="#fff" stroke="#c9bfb6" stroke-width="1.2"/>
  <path class="a-vel1" fill="none" stroke="${SKIN2}" stroke-width="13" stroke-linecap="round"/>
  <path class="a-vel2" fill="none" stroke="${SKIN}" stroke-width="10" stroke-linecap="round"/>
  <path class="a-ll" fill="${LIP}"/><path class="a-ul" fill="${LIP}"/>
  <g class="a-air" fill="none" stroke-width="3" stroke-linecap="round" stroke-dasharray="7 9">
   <path class="a-airO" stroke="#2f7fd6" d="M230 258 V150 Q230 128 200 126 Q160 120 140 121 Q112 126 94 141 Q80 151 62 154 H14"/>
   <path class="a-airN" stroke="#2f7fd6" d="M236 258 V122 Q234 100 204 98 H110 Q80 100 18 108"/></g>
  <path class="a-airL" fill="none" stroke="#2f7fd6" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 6" d="M228 200 Q206 160 160 158 Q120 156 100 150 Q80 152 62 154 H14"/>
  <g class="a-puff" fill="#d6e8fa" stroke="#2f7fd6" stroke-width="1.5"><circle cx="26" cy="150" r="9"/><circle cx="14" cy="142" r="7"/><circle cx="12" cy="158" r="7"/><circle cx="4" cy="150" r="6"/></g>
  <g class="a-fr" stroke="#2f7fd6" stroke-width="2.2" fill="none" stroke-linecap="round"></g>
  <g font-family="Inter,sans-serif" font-size="10" fill="#8a7d73">
   <text x="118" y="80">nasal cavity</text><text x="132" y="108">hard palate</text>
   <text x="206" y="96" class="a-lab-vel">soft palate</text><text x="250" y="200">throat</text></g>
  <g transform="translate(300 52)">
   <text y="-34" text-anchor="middle" font-family="Inter,sans-serif" font-size="10" fill="#8a7d73">lips, front</text>
   <ellipse class="a-fo" rx="38" ry="24" fill="${LIP}"/>
   <ellipse class="a-fm" rx="20" ry="4" fill="#5a2a2a"/>
   <rect class="a-ft" x="-14" y="-6" width="28" height="7" rx="2" fill="#fff"/>
  </g>
 </svg>`;
  const q = c => el.querySelector('.' + c);
  return {cavp: q('a-cavp'), cav: q('a-cav'), jaw: q('a-jaw'), tongue: q('a-tongue'), lt: q('a-ltooth'), v1: q('a-vel1'), v2: q('a-vel2'),
    ul: q('a-ul'), ll: q('a-ll'), airO: q('a-airO'), airN: q('a-airN'), fr: q('a-fr'), airL: q('a-airL'), puff: q('a-puff'), fo: q('a-fo'), fm: q('a-fm'), ft: q('a-ft')};
}

function paint(g, s, t) {
  const f = frame(s);
  g.cavp.setAttribute('d', f.cav); g.cav.setAttribute('d', f.cav); g.jaw.setAttribute('d', f.jawSkin);
  g.tongue.setAttribute('d', f.tongue); g.lt.setAttribute('d', f.lowTooth);
  g.v1.setAttribute('d', f.vel); g.v2.setAttribute('d', f.vel);
  g.ul.setAttribute('d', f.UL); g.ll.setAttribute('d', f.LL);
  const off = -(t / 25) % 16;
  g.airO.setAttribute('opacity', s.aO.toFixed(2)); g.airO.setAttribute('stroke-dashoffset', off);
  g.airN.setAttribute('opacity', s.aN.toFixed(2)); g.airN.setAttribute('stroke-dashoffset', off);
  g.airL.setAttribute('opacity', s.lat.toFixed(2)); g.airL.setAttribute('stroke-dashoffset', off / 2);
  g.puff.setAttribute('opacity', s.puff.toFixed(2));
  const k = (.5 + .5 * s.puff).toFixed(2); g.puff.setAttribute('transform', `translate(16 150) scale(${k}) translate(-16 -150)`);
  if (s.fr > .02) {
    const w = Math.sin(t / 40) * 2;
    g.fr.setAttribute('opacity', s.fr.toFixed(2));
    g.fr.innerHTML = [-8, 0, 8].map(dy => `<path d="M${f1(s.fx - 8)} ${f1(s.fy + dy * .6 - 14)} q4 ${f1(-3 + w)} 8 0 t8 0"/>`).join('');
  } else g.fr.innerHTML = '';
  g.fo.setAttribute('rx', f1(38 - 10 * s.r)); g.fo.setAttribute('ry', f1(22 + 4 * s.r));
  g.fm.setAttribute('rx', f1(f.mw)); g.fm.setAttribute('ry', f1(Math.max(.6, f.mh / 2)));
  g.fm.setAttribute('opacity', f.mh < .6 ? .35 : 1);
  g.ft.setAttribute('opacity', s.d > .5 ? 1 : 0);
}

function mix(a, b, t) {
  const o = {};
  for (const k in base) o[k] = lerp(a[k], b[k], t);
  if (b.fr > 0 && a.fr === 0) { o.fx = b.fx; o.fy = b.fy } else if (a.fr > 0 && b.fr === 0) { o.fx = a.fx; o.fy = a.fy }
  o.T = a.T.map((p, i) => [lerp(p[0], b.T[i][0], t), lerp(p[1], b.T[i][1], t)]);
  return o;
}
const ease = t => .5 - .5 * Math.cos(Math.PI * t);

function mount(el, key, opt = {}) {
  const def = S[key]; if (!def) return null;
  const g = build(el.querySelector('.art-fig'));
  const cap = el.querySelector('.art-cap');
  let raf = 0, st = Object.assign({}, POS.rest);
  paint(g, st, 0);
  const stop = () => { cancelAnimationFrame(raf); raf = 0 };
  function play(speed = 1) {
    stop();
    const tl = []; let t0 = 0, prev = POS[def.steps[0][0]];
    for (const [k, mv, hold, say, cue] of def.steps) {
      tl.push({from: prev, to: POS[k], a: t0, b: t0 + mv * speed, end: t0 + (mv + hold) * speed, say, cue});
      t0 += (mv + hold) * speed; prev = POS[k];
    }
    let start = null, idx = -1;
    const tick = now => {
      if (start === null) start = now;
      const t = now - start;
      let i = tl.findIndex(x => t < x.end); if (i < 0) i = tl.length - 1;
      const seg = tl[i];
      if (i !== idx) { idx = i; if (seg.say) cap.textContent = seg.say; if (seg.cue && speed === 1) opt.onRelease && opt.onRelease(seg.cue) }
      const k = seg.b > seg.a ? ease(Math.min(1, Math.max(0, (t - seg.a) / (seg.b - seg.a)))) : 1;
      st = mix(seg.from, seg.to, k); paint(g, st, t);
      if (t < tl[tl.length - 1].end) raf = requestAnimationFrame(tick); else { raf = 0; paint(g, Object.assign({}, POS.rest), 0) }
    };
    raf = requestAnimationFrame(tick);
  }
  // show the key posture as a still picture before playing
  const still = def.steps.find(x => x[0] === def.still) || def.steps[1];
  paint(g, Object.assign({}, POS[still[0]]), 0); cap.textContent = still[3];
  return {play, stop, def};
}

window.ART = {has: k => !!S[k], get: k => S[k], mount};
})();
