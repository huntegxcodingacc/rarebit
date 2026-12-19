// Can this domain get email at all? Used at sign up to catch made up and misspelled addresses.
// It only gets the part after the @. Nothing is stored.
const { Resolver } = require('dns').promises;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const d = String((req.query || {}).d || '').toLowerCase();
  if (d.length > 200 || !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}$/.test(d)) return res.status(200).json({ ok: false });
  try {
    const dns = new Resolver({ timeout: 2000, tries: 2 }), mx = await dns.resolveMx(d);
    res.status(200).json({ ok: mx.some((m) => m.exchange && m.exchange !== '.') });
  } catch (e) {
    // only a clear "no mail here" counts. A slow lookup lets them through, the code still has to work
    res.status(200).json({ ok: !['ENOTFOUND', 'ENODATA'].includes(e.code) });
  }
};
