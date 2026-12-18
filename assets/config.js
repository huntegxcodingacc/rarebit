// Site settings. This is the only file you should need to edit.
window.SITE = {
  // From Supabase > Connect. Use the PUBLISHABLE key (sb_publishable_...).
  // Never put the secret key here, anyone can read this file.
  supabaseUrl: 'https://izifpzabzjulijswplbx.supabase.co',
  supabaseKey: 'sb_publishable_wBWzN_c8h6BXofdrdZ72ng_aTxu7jOH',

  // Ads. Turn "on" to true only once real ads are on the site: it starts the ad blocker check
  // and changes the ads line on the privacy page. wall true = no playing until the blocker is off.
  ads: {on: false, wall: true},

  // An email or link people can reach you at. It shows on the rules, terms and privacy pages.
  contact: 'huntegx@gmail.com',

  // The buttons on the front page. Paste your links between the quotes. No link = it says SOON.
  social: {
    tiktok: 'https://www.tiktok.com/@huntegx.dr',
    discord: 'https://discord.gg/kdQfrgXaAz',
  },

  // Paste your link between the quotes. Buttons with no link stay hidden.
  donate: [
    {name: 'Ko-fi', url: 'https://ko-fi.com/huntegx'},
  ],
};
