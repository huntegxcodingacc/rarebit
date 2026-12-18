# Rarebit

Pixel art trivia site. Plain HTML, CSS and JavaScript. No build step, no install.

## Pages

| File | What it is |
|---|---|
| `index.html` | Front page with the gold button |
| `games.html` | All the games |
| `fathom.html` | Rare answer trivia: classic, Pokemon, anime, video games |
| `longhaul.html` | Reverse trivia with the train |
| `donate.html` | Donations |
| `privacy.html` | What gets saved. Update it if that ever changes |
| `schema.sql` | Database setup for Supabase |

## Setup

### 1. Database (Supabase)
1. Make a project at supabase.com. Save the database password it gives you somewhere safe.
2. Open **SQL Editor**, paste in all of `schema.sql`, press Run.
3. Press **Connect** at the top. Copy the project URL and the **publishable** key (`sb_publishable_...`) into `assets/config.js`.
   The publishable key is meant to be public. The **secret** key is not. Never put it in this repo.
4. In the Authentication settings, under the Email sign-in provider, turn off **Confirm email**. Supabase's built-in mailer only sends to your own team, so confirmation emails would never reach players.

### 2. GitHub
Make a repo and upload everything in this folder. `index.html` has to sit at the top level, not inside another folder.

### 3. Vercel
Add New Project, import the repo, framework "Other", leave the build settings empty, deploy. After that, every change you push goes live by itself.

### 4. Your domain
In the Vercel project: Settings, Domains, add your domain. Vercel shows a DNS record. Add that record at your registrar.

### 5. Password resets
1. In Supabase, open the URL settings under Authentication. Set **Site URL** to your real address and add `https://your-address/index.html` to the redirect URLs.
2. Set up a mail sender (custom SMTP). Until then, reset emails do not reach players.

## Turn on donations

Open `assets/config.js` and paste your links. A button shows up for each one that has a link.

## Add another Fathom game

1. Copy a file in `assets/packs/` and rename it, for example `music.js`. Change the id on its first line to match.
   `e` is a list of answers (`"Name=nickname=other nickname"`). `p` is a list of prompts. Each prompt has six lists, most common to rarest, holding numbers that point into `e` or plain answer text.
2. Add an entry with the same id to `PACKS` in `assets/sea.js`. It shows up on the games page by itself.

Longhaul questions are in `assets/bank.js`. The format is explained at the top of that file.

## How accounts work

`assets/api.js` talks to Supabase. Players cannot touch the tables directly, only the functions in `schema.sql`. With no keys in `config.js` the site falls back to saving in the browser, which is only good for testing.

Games run in the player's browser, so the database rejects impossible scores but cannot catch a believable fake one. To remove a cheater, delete their rows in `bests` and `dailies`, or delete the user under Authentication.

## Data credits

PokeAPI. anime-offline-database (ODbL 1.0). MyAnimeList and Steam datasets from TidyTuesday. VGChartz sales dataset. mledoze/countries (ODbL 1.0). Corpora (CC0). Fonts: VT323, Silkscreen and Pixelify Sans (SIL Open Font License). The anime and country data in `assets/packs/` is derived from the ODbL sources and stays under ODbL.

Rarity is an estimate. Fan-made, not affiliated with Nintendo, The Pokemon Company or any studio or publisher.
