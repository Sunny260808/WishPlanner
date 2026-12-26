# WishPlanner

A decision aid for **Genshin Impact** wishes: *"is it realistic to get this character or weapon by this date?"*

An unofficial fan project, **not affiliated with HoYoverse**. It complements tools such as paimon.moe and Genshin Optimizer; it does not replace them.

**Live site: <https://sunny260808.github.io/WishPlanner/>**

> The interface is in **French**; the code and its comments are in English.

## What it does
- **Simulation**: the probability of getting a character (C0 to C6) or a weapon (R1 to R5) with a given number of wishes, or the number of wishes needed for a target probability. The calculation is **exact** (a Markov chain, no random draws) and covers the 50/50, the guarantee, Capturing Radiance and Fate Points.
- **Planner**: a plan over several banners with a primogem income per phase. The result comes from Monte-Carlo simulations (run in a Web Worker), and the margin of error is displayed. A plan can be shared as a link or as text: the link holds the objectives and the income, never your reserve, pity or history.
- **History**: import a wish history (paimon.moe or UIGF export), one profile per account, a luck report, and a collection imported from a Genshin Optimizer export (characters and weapons only).
- **Backup**: everything the app remembers can be saved to a file and restored, on the same device or another one (History page).

## Privacy
Everything happens **in your browser**. No data is sent to a server: imported files are read locally. The account ID (UID) of a history is never read or stored, and the artifacts in a Genshin Optimizer file are ignored. Your data stays in the browser's local storage. A shared link carries the plan after the `#` of the address, the part a browser never sends to the server.

## Known limits
- The weapon banner rates are not all officially documented: the rise of the weapon 5★ rate is an assumption, calibrated on the consolidated 1.85 % rate and isolated in `src/engine/rates.ts`.
- The Planner never makes up an income: it is 0 until you enter one.
- Names and the banner calendar are bundled with the app: without an update, a very recent character is not recognised (see `npm run update-data`).

## Running the project
You need [Node.js](https://nodejs.org) (developed with Node 26).

```
npm ci --ignore-scripts
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | development server |
| `npm run build` | production build in `dist/` |
| `npm test` | tests (Vitest) |
| `npm run check` | type checking |
| `npm run update-data` | refreshes the banner calendar and the names (safe download, with a fallback to the previous files) |

## Publishing and data updates
- **Publishing**: every push to `main` runs `.github/workflows/deploy.yml`, which runs the tests, the type check and the build, and only then publishes the site on GitHub Pages.
- **Data updates**: `.github/workflows/update-data.yml` runs every Monday (and on demand). It runs `npm run update-data` and, if the banner calendar or the names changed, opens a pull request after the tests, the type check and the build pass. Nothing is published until that pull request is merged.
- GitHub switches off scheduled workflows after 60 days without any activity in a public repository. If no pull request has appeared for a while and a new game version is out, re-enable the workflow in the **Actions** tab, or run it by hand.

## Data and licences
The banner calendar comes from [TeyvatGuide](https://github.com/BTMuli/TeyvatGuide) and the names from [genshin-db](https://github.com/theBowja/genshin-db), both under the MIT licence: see `THIRD_PARTY_NOTICES.md`. Genshin Impact and its content belong to HoYoverse. No game image is bundled.

## Licence
[MIT](LICENSE).
