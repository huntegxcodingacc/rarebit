// @ts-nocheck
// The play server. Every logged-in game runs through here: it picks the prompt, runs the clock,
// judges what was typed and adds up the score. The browser only sends text, so a score cannot be faked.
// Deployed to Supabase as the Edge Function "play" with JWT checking on. fcore.js and match.js are the
// same files the site uses, so the server judges an answer exactly the way the game screen does.
import { createClient } from 'npm:@supabase/supabase-js@2';
import './fcore.js';
import './match.js';

const SITE = Deno.env.get('RAREBIT_SITE') || 'https://rarebit-gold.vercel.app';
const N = 7, GRACE = 1500, HOLD = 6000;
const FT = [50, 150, 300, 500, 750, 1000], FN = ['Puddle', 'Shallows', 'Open water', 'Twilight', 'Trench', 'Abyss'];
const LT = [10, 25, 50, 100, 200, 400], LN = ['Gravel hopper', 'Boxcar', 'Tanker', 'Dining car', 'Observation dome', 'Gold vault'];
const PACKS = ['general', 'pokemon', 'anime', 'games', 'movies', 'tv', 'music', 'sports', 'animals', 'food', 'geography', 'minecraft', 'heroes', 'history'];

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const key = (dict, old) => { try { const v = JSON.parse(Deno.env.get(dict) || '{}'); const k = v.default || Object.values(v)[0]; if (k) return k; } catch (_) { /* older projects */ } return Deno.env.get(old); };
const URL_ = Deno.env.get('SUPABASE_URL'), OPTS = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, key('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), OPTS);
class Say extends Error {}
const no = m => { throw new Say(m); };

// ---------- answer data, fetched from the site and kept for 10 minutes ----------
const cache = {};
async function grab(path) {
  const c = cache[path], now = Date.now();
  if (c && now - c.at < 600000) return c;
  const r = await fetch(SITE + path, { headers: c && c.tag ? { 'If-None-Match': c.tag } : {} });
  if (r.status === 304 && c) { c.at = now; return c; }
  if (!r.ok) { if (c) return c; throw new Error('data ' + r.status); }
  return cache[path] = { at: now, tag: r.headers.get('etag'), text: await r.text(), v: (c ? c.v : 0) + 1 };
}
const built = {};
// tweaks from the control room are put on a fresh copy whenever they change
async function fathom(p, tweaks) {
  const c = await grab('/assets/packs/' + p + '.js'), sig = c.v + JSON.stringify(tweaks);
  if (built[p] && built[p].sig === sig) return built[p].F;
  const DATA = { [p]: JSON.parse(c.text.replace(/^\s*\(window\.FATHOM_DATA=window\.FATHOM_DATA\|\|\{\}\)\.\w+=/, '').trim().replace(/;$/, '')) };
  const F = globalThis.FCORE(DATA, N); F.tweak(p, tweaks); F.DATA = DATA;
  built[p] = { sig, F }; return F;
}
async function longhaul(tweaks) {
  const c = await grab('/assets/bank.js'), sig = c.v + JSON.stringify(tweaks);
  if (built.lh && built.lh.sig === sig) return built.lh.L;
  const t = c.text, L = globalThis.LHCORE(t.slice(t.indexOf('`') + 1, t.lastIndexOf('`')), N);
  for (const [, a, q, , tier, kind] of tweaks) kind === 'off' ? L.off(a, q) : L.add(a, tier, q);
  built.lh = { sig, L }; return L;
}

// ---------- hints ----------
// shows most of a word: r_bb_t. At least one letter is always missing
const holes = w => { const c = [...w], n = c.filter(x => /[a-z0-9]/i.test(x)).length; if (n < 2) return '_'; let k = 0; return c.map(x => /[a-z0-9]/i.test(x) ? (k++, k > 1 && (k % 3 === 0 || n < 3 || n === k && n < 5) ? '_' : x) : x).join(''); };
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function hintText(game, G, st, kind) {
  const q = st.cur;
  if (!st.aim || st.aim.q !== q) {
    // one answer that still counts, on the rare side. It stays the same until the prompt changes
    let l = [];
    if (game === 'longhaul') { const old = st.asked[q] || []; l = G.bank.get(q).facts.filter(f => !old.includes(f.text) && f.keys.length).map(f => ({ n: f.text, t: f.t, keys: f.keys })); }
    else { const old = st.asked[q] || []; G.DATA[game].p[G.pi(game, q)][1].forEach((a, t) => a.forEach(x => { const n = G.label(game, x); if (!old.includes(n) && /[a-z]/i.test(n) && n.length > 2) l.push({ n, t }); })); }
    const b = Math.min(...l.map(x => Math.abs(x.t - 3))); l = l.filter(x => Math.abs(x.t - 3) === b);
    st.aim = { q, x: l[Math.random() * l.length | 0] || null };
  }
  const x = st.aim.x; if (!x) return '';
  if (game === 'longhaul') {
    const k = x.keys, long = k.slice().sort((a, b) => b.length - a.length), swap = g => long.reduce((t, w) => t.replace(new RegExp('(^|[^A-Za-z0-9])' + esc(w)), (m, a) => a + g(w)), x.n);
    if (kind === 'basic') return `There is a ${LN[x.t]} in here. One key word starts with ${long[0][0].toUpperCase()}.`;
    return kind === 'ultra' ? swap(() => '____') : swap(w => w.split(' ').map(holes).join(' '));
  }
  const w = x.n.split(' ').length;
  return kind === 'basic' ? `One ${FN[x.t]} answer starts with ${x.n[0].toUpperCase()}${w > 1 ? ' and has ' + w + ' words' : ''}.`
    : kind === 'ultra' ? `${FN[x.t]}: ${x.n.replace(/[\p{L}\p{N}]+/gu, v => v[0] + '_'.repeat(v.length - 1))}`
    : `${FN[x.t]}: ${x.n.split(' ').map(holes).join(' ')}`;
}

// ---------- one run ----------
const freshEndless = lh => lh ? { cars: [], n: 0, worth: 0, best: 0, bestN: 0, used: [], pool: [], cat: '', cur: '', asked: {}, gift: 0, giftN: 0, edited: 0, hints: 0, dl: 0, done: 1 }
  : { depth: 0, n: 0, best: 0, bestN: 0, log: [], cur: '', pool: [], asked: {}, gift: 0, giftN: 0, edited: 0, hints: 0, dl: 0, done: 1 };
const freshDaily = (lh, day, set) => lh ? { day, set, i: 0, log: [], cars: [], n: 0, worth: 0, end: 0, dl: 0, over: false, gift: 0, giftN: 0, edited: 0 }
  : { day, set, i: 0, t: [], log: [], n: 0, depth: 0, end: 0, dl: 0, over: false, gift: 0, giftN: 0, edited: 0 };

// what the browser gets back. The upcoming prompts stay here
function view(st, mode, now) {
  const v = { ...st }; delete v.pool; delete v.aim; delete v.offer; delete v.asked; delete v.used;
  if (mode === 'endless' && st.dl && !st.done) v.left = Math.max(0, st.dl - now);
  if (mode === 'daily') { v.left = st.dl ? Math.max(0, st.dl - now) : 0; v.end = st.dl ? Date.now() + v.left : 0; }
  if (st.offer) v.offer = st.offer.map(x => x[1]);
  return v;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST only.' });
  try {
    const auth = req.headers.get('Authorization') || '';
    if (!/^Bearer .+/.test(auth)) return reply(401, { error: 'Log in first.' });
    const b = await req.json().catch(() => ({})) || {};
    const game = String(b.game || ''), mode = b.mode === 'daily' ? 'daily' : 'endless', op = String(b.op || 'get');
    const lh = game === 'longhaul';
    if (!lh && !PACKS.includes(game)) return reply(400, { error: 'That game does not exist.' });
    // the browser's date. One day either side of the server covers every time zone
    let day = '2000-01-01';
    if (mode === 'daily') {
      day = String(b.day || ''); const d = Date.parse(day + 'T12:00:00Z');
      if (!/^\d{4}-\d\d-\d\d$/.test(day) || !(Math.abs(d - Date.now()) < 36 * 3600e3)) return reply(400, { error: 'Your clock is off. Fix the date on your device.' });
    }
    const caller = createClient(URL_, key('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { ...OPTS, global: { headers: { Authorization: auth } } });
    const me = await caller.rpc('play_check', { p_game: game });
    if (me.error) return reply(403, { error: me.error.message || 'Log in first.' });
    const who = me.data, uid = who.id, secs = (+(who.secs || {})[lh ? 'longhaul' : 'fathom'] || (lh ? 90 : 25)) * 1000;
    const G = lh ? await longhaul(who.tweaks || []) : await fathom(game, who.tweaks || []);
    const rpc = async (f, a) => { const r = await admin.rpc(f, a); if (r.error) throw new Error(f + ': ' + r.error.message); return r.data; };

    // read, change, save. If two calls land at once, the second starts over with the saved run
    for (let tries = 0; tries < 4; tries++) {
      const row = await rpc('srv_run_get', { p_id: uid, p_game: game, p_mode: mode, p_day: day });
      const now = Date.now(), said = [], out = {};
      let st = row.st, after = [];
      if (!st) st = mode === 'daily' ? freshDaily(lh, day, lh ? G.dailySet(day) : G.dailySet(game, day)) : freshEndless(lh);
      if (!st.asked && mode === 'endless') st.asked = {};
      const score = lh ? 'worth' : 'depth', T = lh ? LT : FT;
      const running = () => mode === 'daily' ? !!st.dl && !st.over : !!st.dl && !st.done;
      const prompt = () => mode === 'daily' ? st.set[st.i] : st.cur;
      // a daily finishing or a new best goes on the leaderboard (gifts and edited runs never do)
      const post = () => {
        if (mode === 'daily') { if (st.over && !st.edited && !st.gift) after.push(() => rpc('srv_daily', { p_id: uid, p_game: game, p_day: day, p_score: st[score], p_answers: st.n })); return; }
        const own = st.edited ? 0 : st[score] - (st.gift || 0);
        if (own > st.best) { st.best = own; st.bestN = st.n - (st.giftN || 0); const b2 = st.best, n2 = st.bestN, h2 = st.hints || 0; after.push(() => rpc('srv_best', { p_id: uid, p_game: game, p_best: b2, p_answers: n2, p_hints: h2 })); }
      };
      const step = t => { if (lh) { st.log[st.i] = t; } else st.t[st.i] = t; st.i++; st.dl = 0; st.offer = null; if (st.i >= N) st.over = true; };
      // the clock ran out
      const lose = () => {
        const q = prompt(); out.res = { kind: 'late', q };
        if (lh) { const c = st.cars.pop(); if (c) { st.n = Math.max(0, st.n - 1); st.worth = Math.max(0, st.worth - T[c.t]); if (c.by) { st.gift -= T[c.t]; st.giftN--; } out.res.lost = c.t; } }
        else if (mode === 'endless') { const l = Math.min(300, st.depth); st.depth -= l; out.res.lost = l; }
        if (!lh) out.res.h = G.others(game, q);
        if (mode === 'daily') step(-1); else { st.done = 1; st.dl = 0; st.offer = null; }
        post();
      };
      const late = () => running() && now > st.dl + GRACE;
      if (late() && op !== 'boss') lose();

      const give = (t, name, q, by, typed) => {
        if (st.force >= 0) { t = st.force; st.force = -1; st.edited = 1; }
        const e = by ? { t, by } : { t };
        if (lh) { st.cars.push({ ...e, a: q, q: typed || name }); st.cars = st.cars.slice(-500); st.worth += T[t]; }
        else { st.log.push({ ...e, a: name, q }); st.log = st.log.slice(-200); st.depth += T[t]; }
        st.n++; if (by) { st.gift = (st.gift || 0) + T[t]; st.giftN = (st.giftN || 0) + 1; }
        if (mode === 'endless') { const all = lh ? G.bank.get(q).facts.length : 1e9, n = [...(st.asked[q] || []), name]; st.asked[q] = n.length >= all ? [] : n.slice(-60); }
        out.res = { kind: 'hit', t, name, q, by: by || '' };
        if (lh) { const all = G.bank.get(q).facts, old = st.asked[q] || [], hard = all.filter(x => x.t > t && !old.includes(x.text)), h = hard[Math.random() * hard.length | 0]; out.res.most = all[0].text; out.res.rarer = h ? h.text : ''; }
        else out.res.h = G.others(game, q, name);
        if (mode === 'daily') step(t); else { st.done = 1; st.dl = 0; st.offer = null; }
        post();
      };

      if (op === 'get') { /* only the view */ }
      else if (op === 'go') {
        // endless: a new prompt and the clock starts now. Daily: the next one of the seven
        if (mode === 'daily') { if (!st.over && !st.dl) { st.dl = now + secs; st.offer = null; } }
        else if (!running()) {
          if (lh) {
            if (st.cur) { st.used.push(st.cur); st.used = st.used.slice(-600); }
            if (!st.pool.length) { st.pool = G.deal(st.cat); if (st.pool.length > 1 && st.pool[st.pool.length - 1] === st.cur) st.pool.unshift(st.pool.pop()); }
          } else if (!st.pool.length) { st.pool = G.order(game, Math.random).reverse(); if (st.pool[st.pool.length - 1] === st.cur) st.pool.unshift(st.pool.pop()); }
          st.cur = st.pool.pop(); st.dl = now + secs; st.done = 0; st.offer = null;
          if (lh && !G.bank.has(st.cur)) { st.pool = []; continue; }
        }
      }
      else if (op === 'late') {
        // the page says its clock ran out. Up to a second early is fine, the page clock can drift
        if (running() && now >= st.dl - 1000) lose();
      }
      else if (op === 'skip') {
        if (running()) { if (mode === 'daily') { step(-1); post(); } else { st.done = 1; st.dl = 0; st.offer = null; } }
      }
      else if (op === 'cat') { if (mode === 'endless' && lh) { const c = String(b.cat || ''); st.cat = G.cats.includes(c) ? c : ''; st.pool = []; } }
      else if (op === 'reset') {
        if (mode === 'endless') { const keep = { best: st.best, bestN: st.bestN, cat: st.cat || '', asked: st.asked, used: st.used }; st = Object.assign(freshEndless(lh), keep); }
      }
      else if (op === 'answer' || op === 'pick') {
        const q = prompt(), text = String(b.text || '').trim().slice(0, 200), by = typeof b.by === 'string' ? b.by.slice(0, 60) : '';
        if (by && who.rank < 1) no('Staff only.');
        if (!running() || !q) { out.res = out.res || { kind: 'late', q }; }
        else if (op === 'pick') {
          const hit = (st.offer || []).find(x => x[1] === text);
          if (!hit) no('Pick one of the buttons.');
          if (now > st.dl + GRACE) lose();
          else { st.dl = Math.max(st.dl, now); give(hit[0], hit[1], q, by); }
        }
        else if (!text) no('Type something.');
        else if (lh) {
          const norm = G.norm(text);
          said.push({ g: game, m: mode, q, a: text });
          if (norm.split(' ').length < 3) out.no = 'At least three words.';
          else if (G.leaks(q, text)) out.no = 'You put the answer in the question. Take it out.';
          else {
            const old = mode === 'endless' && st.asked[q] || [], f = G.judge(q, text, old);
            if (!f) out.no = 'Not in the bank. Try another angle.';
            else if (old.includes(f.text)) out.no = 'You already used that one. Find a new one.';
            else { said[0].t = f.t; said[0].c = f.text; give(f.t, f.text, q, by, text); }
          }
        } else {
          const j = G.judge(game, G.pi(game, q), text), old = mode === 'endless' && st.asked[q] || [];
          said.push({ g: game, m: mode, q, a: text });
          if (j.hit) { if (old.includes(j.hit[1])) out.no = `You already used ${j.hit[1]} here.`; else { said[0].t = j.hit[0]; said[0].c = j.hit[1]; give(j.hit[0], j.hit[1], q, by); } }
          else if (j.ask) {
            const o = j.ask.filter(x => !old.includes(x[1]));
            if (!o.length) out.no = `You already used ${j.ask[0][1]} here.`;
            else if (by) give(o[0][0], o[0][1], q, by);
            // "Do you mean" holds the clock for up to 6 seconds
            else { st.offer = o; st.dl = Math.max(st.dl, now + HOLD); out.ask = o.map(x => x[1]); }
          }
          else if (j.many) out.no = j.many === 1 ? 'Type the full name.' : `${j.many} answers have that in them. Be more specific.`;
          else if (j.real) out.no = `${j.real} does not fit this one.`;
          else out.no = 'Not in the database. Try another.';
        }
        if (by) said.length = 0;
      }
      else if (op === 'hint') {
        if (mode !== 'endless') no('Hints work in endless only.');
        if (!running()) no('Start the clock first.');
        const kind = String(b.kind || '');
        if (!['basic', 'ultra', 'mega'].includes(kind)) no('That hint does not exist.');
        st.seen = st.seen && st.seen.q === st.cur ? st.seen : { q: st.cur, k: [] };
        if (st.seen.k.includes(kind)) no('You already have that one.');
        const text = hintText(game, G, st, kind);
        if (!text) no('No hint left for this one.');
        // pay first. If paying fails, nothing is shown
        const r2 = await admin.rpc('use_hint', { p_id: uid, p_kind: kind, p_game: game });
        if (r2.error) no(/coins/.test(r2.error.message) ? r2.error.message : 'That did not work. Try again.');
        st.seen.k.push(kind); st.hints = (st.hints || 0) + 1; out.hint = text; out.wallet = r2.data;
      }
      else if (op === 'boss') {
        // owner menu: the run then stays off the leaderboard
        if (who.rank < 2) no('Owners only.');
        const v = b.set || {};
        if (Number.isInteger(v.next) && v.next >= -1 && v.next < 6) st.force = v.next;
        if (Number.isInteger(v.score) && v.score >= 0 && v.score < 1e8) { st[score] = v.score; st.edited = 1; }
        if (Number.isFinite(v.time) && v.time >= 0 && v.time < 3600 && running()) { st.dl = now + v.time * 1000; st.edited = 1; }
        if (Number.isInteger(v.round) && v.round >= 1 && v.round < 1e6) {
          st.edited = 1;
          if (mode === 'daily') { st.i = Math.min(N - 1, v.round - 1); const k = lh ? 'log' : 't'; st[k] = Array.from({ length: st.i }, (_, i) => st[k][i] ?? -1); st.over = false; st.dl = now + secs; }
          else st.n = v.round;
        }
      }
      else no('Unknown move.');

      if (!await rpc('srv_run_put', { p_id: uid, p_game: game, p_mode: mode, p_day: day, p_ver: row.ver, p_st: st })) continue;
      for (const f of after) await f();
      if (said.length) await rpc('srv_said', { p_id: uid, p_items: said }).catch(() => {});
      const pr = running() || out.res ? prompt() : '';
      return reply(200, { ...out, run: view(st, mode, now), prompt: running() ? prompt() : '', q: out.res ? out.res.q : pr, now });
    }
    return reply(409, { error: 'Too fast. Try again.' });
  } catch (e) {
    if (e instanceof Say) return reply(400, { error: e.message });
    console.error(e);
    return reply(500, { error: 'That did not work. Try again.' });
  }
});
