// Serves /assets/notes.js: the notes that came with the site plus whatever was changed in the control room.
// The key is the public one, the same as in assets/config.js.
const base = require('./_notes.js');
const DB = process.env.RAREBIT_DB || 'https://izifpzabzjulijswplbx.supabase.co', KEY = 'sb_publishable_wBWzN_c8h6BXofdrdZ72ng_aTxu7jOH';

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
  try {
    const r = await fetch(DB + '/rest/v1/rpc/patch_notes', { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw Error('database said ' + r.status);
    const all = new Map(base.map((n) => [n.id, n]));
    for (const n of await r.json()) all.set(n.id, n);
    const list = [...all.values()].filter((n) => !n.hidden).sort((a, b) => (a.id < b.id ? 1 : -1));
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=20, stale-while-revalidate=40');
    res.status(200).send('window.NOTES = ' + JSON.stringify(list, null, 1) + ';\n');
  } catch (e) {
    // better no notes than wrong ones: the popup and the Discord bot both go by which note is newest
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).send('// patch notes are not available right now\n');
  }
};
