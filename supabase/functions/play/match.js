// Matches a typed question against bank.js. No AI, no network.
// The same file runs in the browser and on the server, so both judge a question the same way.
(function (root) {
function LHCORE(BANK, N = 7) {
  const NUM = {zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,first:1,second:2,third:3,fourth:4,fifth:5,sixth:6,seventh:7,eighth:8,ninth:9,tenth:10};
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
  const stem = w => {
    if (w in NUM) return String(NUM[w]);
    const o = w.match(/^(\d+)(st|nd|rd|th)$/); if (o) return o[1];
    return w.length > 4 ? w.replace(/(ies|ing|ed|es|s|e|y)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w;
  };
  const snd = w => w.replace(/ck|c(?![eiyh])|q/g, 'k').replace(/ph/g, 'f').replace(/z/g, 's').replace(/(.)\1/g, '$1');
  // edit distance up to max, a swap of two letters counts as 1
  const dist = (a, b, max) => {
    if (Math.abs(a.length - b.length) > max) return 9;
    let p2 = [], p = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      for (let j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1]));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      }
      p2 = p; p = c;
    }
    return p[b.length];
  };
  // typos: one letter off from 5 letters up, two letters off from 8 up, and sound-alikes (kombat/combat)
  const near = (a, b) => {
    if (a === b) return true;
    if (/\d/.test(a + b)) return false;
    const x = snd(a), y = snd(b), n = Math.min(x.length, y.length);
    if (x === y) return n > 2;
    return n > 7 ? dist(x, y, 2) < 3 : n > 4 ? dist(x, y, 1) < 2 : n > 3 && a.length > 4 && b.length > 4 && x[0] === y[0] && dist(x, y, 1) < 2;
  };
  const bank = new Map(), cats = []; let cat = '', ans = null;
  for (const raw of BANK.split('\n')) {
    const l = raw.trim(); if (!l) continue;
    if (l[0] === '#') { cat = l.slice(1).trim(); if (!cats.includes(cat)) cats.push(cat); continue }
    if (l[0] === '@') { bank.set(l.slice(1).trim(), ans = {cat, facts: []}); continue }
    const need = [], keys = [], words = l.slice(1).trim().split(' ').map(w => {
      const alts = w.replace(/^\*/, '').split('/');
      if (w[0] === '*') keys.push(alts[0].replace(/_/g, ' ')), need.push(alts.map(a => ({w: norm(a.replace(/_/g, ' ')).split(' ').map(stem), j: norm(a.replace(/_/g, ' ')).replace(/ /g, '')})));
      return (w[0] === '*' ? alts[0] : w).replace(/_/g, ' ');
    });
    ans.facts.push({t: +l[0] - 1, need, keys, text: words.join(' ') + '?'});
  }
  function leaks(a, q) {
    const na = norm(a).replace(/^(a|an|the) /, ''), nq = ' ' + norm(q) + ' ', st = na.length > 4 ? na.replace(/s$/, '') : na;
    return nq.includes(' ' + na + ' ') || (st.length > 3 && nq.includes(' ' + st));
  }
  // how many facts in the whole bank use a key word; words like "borders" or "evolves" prove nothing on their own
  const uses = {state: 99, country: 99, pokemon: 99, planet: 99, game: 99, anime: 99, name: 99, color: 99, movie: 99, what: 99, like: 99, make: 99};
  for (const {facts} of bank.values()) for (const f of facts) for (const g of f.need) for (const x of g) uses[x.j] = (uses[x.j] || 0) + 1;
  function find(a, q, loose) {
    const nq = norm(q), toks = nq.split(' ').map(stem), flat = nq.replace(/ /g, '');
    const hit = x => x.w.every(w => toks.some(t => near(w, t))) || (x.j.length > 5 && flat.includes(x.j));
    const all = bank.get(a).facts;
    if (!loose) return all.filter(f => f.need.every(g => g.some(hit)));
    return all.filter(f => {
      const got = f.need.filter(g => g.some(hit));
      return got.length * 2 >= f.need.length && got.some(g => g.some(x => x.j.length > 3 && uses[x.j] < 7 && !/^\d+$/.test(x.j) && hit(x)));
    });
  }
  // rarest match wins, but stuffing in lots of facts gets you the most common one
  // no full match: half of the key words is enough if one of them is distinctive, paid as the most common fact it fits
  // the fact that asks for the most of what was typed wins, so "baby sea dragon" is not counted as "pure Dragon type".
  // used: facts already used this run, skipped when another one fits
  function judge(a, q, used = []) {
    const fresh = l => { const n = l.filter(f => !used.includes(f.text)); return n.length ? n : l; };
    const qs = new Set(norm(q).split(' ').map(stem)), fit = f => f.need.length * 10 + norm(f.text).split(' ').map(stem).filter(w => qs.has(w)).length;
    const m = fresh(find(a, q)), most = Math.max(0, ...m.map(fit)), top = m.filter(f => fit(f) === most).sort((x, y) => y.t - x.t);
    if (top.length) return top.length > 2 ? top[top.length - 1] : top[0];
    return fresh(find(a, q, true)).sort((x, y) => fit(y) - fit(x) || x.t - y.t)[0] || null;
  }
  // answers added or switched off from the control room. Same spelling as a line in bank.js, without the number
  function add(a, t, line) {
    const e = bank.get(a); if (!e) return false; const need = [], keys = [];
    const text = line.trim().replace(/\?+$/, '').split(' ').map(w => {
      const alts = w.replace(/^\*/, '').split('/');
      if (w[0] === '*') keys.push(alts[0].replace(/_/g, ' ')), need.push(alts.map(a => ({w: norm(a.replace(/_/g, ' ')).split(' ').map(stem), j: norm(a.replace(/_/g, ' ')).replace(/ /g, '')})));
      return (w[0] === '*' ? alts[0] : w).replace(/_/g, ' ');
    }).join(' ') + '?';
    if (!need.length || e.facts.some(f => f.text === text)) return false;
    e.facts.push({t, need, keys, text}); e.facts.sort((x, y) => x.t - y.t); for (const g of need) for (const x of g) uses[x.j] = (uses[x.j] || 0) + 1; return true;
  }
  function off(a, text) { const e = bank.get(a); if (e && e.facts.length > 1) { const k = e.facts.findIndex(f => f.text === text); if (k >= 0) e.facts.splice(k, 1) } }
  // same date = same seven answers for everyone, each from a different category; a category repeats only once its list is used up
  const BASE = {}; for (const [a, v] of bank) if (!['Anime', 'Games', 'Pokemon'].includes(v.cat)) (BASE[v.cat] = BASE[v.cat] || []).push(a);
  function dailySet(day) {
    const [y, m, d] = day.split('-').map(Number), num = Math.round(Date.UTC(y, m - 1, d) / 864e5), cs = Object.keys(BASE), out = [];
    for (let k = 0; k < N; k++) {
      const c = (num + k) % cs.length, a = [...BASE[cs[c]]], cyc = Math.floor(num / a.length); let x = (cyc * 2654435761 + c * 40503) >>> 0;
      const rnd = () => { x = (x + 0x6D2B79F5) >>> 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
      for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]] }
      out.push(a[num % a.length]);
    }
    return out;
  }
  // big categories come up more, but not in proportion to their size
  const deal = (c, rnd = Math.random) => { const n = {}; bank.forEach(v => n[v.cat] = (n[v.cat] || 0) + 1); return [...bank].filter(([, v]) => !c || v.cat === c).map(([a, v]) => [-Math.log(1 - rnd()) * Math.sqrt(n[v.cat]), a]).sort((a, b) => b[0] - a[0]).map(x => x[1]) };
  return {bank, cats, norm, leaks, find, judge, add, off, dailySet, deal};
}
root.LHCORE = LHCORE; if (typeof module === 'object' && module.exports) module.exports = LHCORE; else if (typeof root.BANK === 'string') root.LONGHAUL = LHCORE(root.BANK);
})(typeof window === 'object' ? window : globalThis);
