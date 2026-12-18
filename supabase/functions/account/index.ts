// Lets an owner change a player's email or password. The database decides who counts as an owner.
// Deployed to Supabase as the Edge Function "account" with JWT checking on.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const pick = (dict, old) => { try { const v = JSON.parse(Deno.env.get(dict) || '{}'); const k = v.default || Object.values(v)[0]; if (k) return k; } catch (_) { /* older projects */ } return Deno.env.get(old); };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST only.' });
  try {
    const auth = req.headers.get('Authorization') || '';
    if (!/^Bearer .+/.test(auth)) return reply(401, { error: 'Log in first.' });
    const body = await req.json().catch(() => ({}));
    const { id, email, password } = body || {};
    if (!/^[0-9a-f-]{36}$/i.test(String(id))) return reply(400, { error: 'Which player?' });
    const change = {};
    if (email !== undefined) {
      if (typeof email !== 'string' || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, { error: 'That is not a real email.' });
      change.email = email.trim().toLowerCase(); change.email_confirm = true;
    }
    if (password !== undefined) {
      if (typeof password !== 'string' || password.length < 8 || password.length > 72) return reply(400, { error: 'Passwords are 8 to 72 characters.' });
      change.password = password;
    }
    if (!change.email && !change.password) return reply(400, { error: 'Nothing to change.' });

    const url = Deno.env.get('SUPABASE_URL'), opts = { auth: { persistSession: false, autoRefreshToken: false } };
    // acts as the person calling, so the database checks their real login and role
    const caller = createClient(url, pick('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { ...opts, global: { headers: { Authorization: auth } } });
    const ok = await caller.rpc('owner_login_check', { p_id: id });
    if (ok.error || ok.data !== true) return reply(403, { error: /owner|player/i.test(ok.error?.message || '') ? ok.error.message : 'Owners only.' });

    const admin = createClient(url, pick('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), opts);
    const done = await admin.auth.admin.updateUserById(id, change);
    if (done.error) return reply(400, { error: /already/i.test(done.error.message) ? 'Another account has that email.' : done.error.message });
    for (const what of ['email', 'password']) if (change[what]) await caller.rpc('owner_login_done', { p_id: id, p_what: what });
    return reply(200, { ok: true });
  } catch (_) {
    return reply(500, { error: 'That did not work. Try again.' });
  }
});
