// Ko-fi calls this every time somebody pays (Ko-fi > More > API > Webhooks).
// It only passes the payment on. The database checks the secret token from Ko-fi, so a made up payment does nothing.
// The key is the public one, the same as in assets/config.js.
const DB = process.env.RAREBIT_DB || 'https://izifpzabzjulijswplbx.supabase.co', KEY = 'sb_publishable_wBWzN_c8h6BXofdrdZ72ng_aTxu7jOH';

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Ko-fi only' });
  let data;
  try {
    const b = typeof req.body === 'string' ? Object.fromEntries(new URLSearchParams(req.body)) : req.body || {};
    data = typeof b.data === 'string' ? JSON.parse(b.data) : b.data;
    if (!data || typeof data !== 'object') throw Error('empty');
  } catch (e) { return res.status(400).json({ error: 'not from Ko-fi' }) }
  try {
    const r = await fetch(DB + '/rest/v1/rpc/kofi_paid', { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify({ p_data: data }), signal: AbortSignal.timeout(8000) });
    if (r.ok) return res.status(200).json({ ok: true });
    const m = ((await r.json().catch(() => ({}))).message || '');
    // a wrong token will not get better by trying again. Anything else: Ko-fi sends it again later
    return res.status(/wrong token|no transaction/.test(m) ? 401 : 503).json({ error: /wrong token/.test(m) ? 'wrong token' : 'try again' });
  } catch (e) { res.status(503).json({ error: 'try again' }) }
};
