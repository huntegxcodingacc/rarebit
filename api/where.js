// Tells the visitor's own page which country and region it looks like they are in, for the owner's login log.
// Vercel works it out from the connection. No city, and nothing is stored here.
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ region: req.headers['x-vercel-ip-country-region'] || '', country: req.headers['x-vercel-ip-country'] || '' });
};
