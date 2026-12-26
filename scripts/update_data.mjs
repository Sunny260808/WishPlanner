// One command to refresh the two embedded data files from their public sources:
//
//   npm run update-data
//
// It downloads the banner calendar (TeyvatGuide, MIT) and installs the `genshin-db` package (MIT) in a temporary folder,
// then runs scripts/make_data.mjs on them to rewrite src/data/banners.json and src/data/items.json.
//
// Everything downloaded is treated as untrusted data: it goes into its own new, empty temporary folder, the npm package is
// installed with install scripts disabled, nothing downloaded is ever executed (only read as JSON), and the folder is
// deleted at the end. If the new data looks worse than the old (fewer characters or banners), the old files are put back.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptsDir = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(scriptsDir, '..')
const dataDir = path.join(root, 'src', 'data')
const itemsFile = path.join(dataDir, 'items.json')
const bannersFile = path.join(dataDir, 'banners.json')

const REPO = 'https://raw.githubusercontent.com/BTMuli/TeyvatGuide/master'
const GACHA_URL = `${REPO}/src/data/app/gacha.json`
const LICENSE_URL = `${REPO}/LICENSE`

const say = (text) => console.log(text)

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(90_000) })
  if (!response.ok) throw new Error(`Téléchargement impossible (${response.status}) : ${url}`)
  return response.text()
}

/** What we keep an eye on to compare old and new data. */
function summary() {
  const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null)
  const itemsText = read(itemsFile)
  const bannersText = read(bannersFile)
  const items = itemsText ? JSON.parse(itemsText) : null
  const banners = bannersText ? JSON.parse(bannersText).banners : null
  const names = new Map()
  for (const row of [...(items?.characters ?? []), ...(items?.weapons ?? [])]) names.set(row[0], row[2])
  return { itemsText, bannersText, characters: items?.characters.length ?? 0, weapons: items?.weapons.length ?? 0, banners: banners?.length ?? 0, names }
}

function restore(before) {
  if (before.itemsText !== null) fs.writeFileSync(itemsFile, before.itemsText)
  if (before.bannersText !== null) fs.writeFileSync(bannersFile, before.bannersText)
}

function npm(args, cwd) {
  // `npm_execpath` is set when this runs through `npm run`; it lets us call npm without a shell.
  const cli = process.env.npm_execpath
  const result =
    cli && cli.endsWith('.js')
      ? spawnSync(process.execPath, [cli, ...args], { cwd, stdio: 'inherit' })
      : spawnSync('npm', args, { cwd, stdio: 'inherit', shell: true })
  if (result.status !== 0) throw new Error('npm n’a pas réussi à installer genshin-db.')
}

async function main(work) {
  const before = summary()

  say('1/4  Téléchargement du calendrier des bannières (TeyvatGuide)…')
  const license = await download(LICENSE_URL)
  if (!/^The MIT License/i.test(license.trim())) {
    throw new Error('La licence de TeyvatGuide n’est plus la MIT : arrêt, à vérifier à la main avant de réutiliser ses données.')
  }
  const gachaDir = path.join(work, 'teyvatguide')
  fs.mkdirSync(gachaDir)
  const gachaText = await download(GACHA_URL)
  const gacha = JSON.parse(gachaText)
  const sane = Array.isArray(gacha) && gacha.length > 0 && gacha.every((b) => b && typeof b.from === 'string' && typeof b.to === 'string' && Array.isArray(b.up5List))
  if (!sane) throw new Error('Le calendrier téléchargé n’a plus la forme attendue : arrêt.')
  const gachaFile = path.join(gachaDir, 'gacha.json')
  fs.writeFileSync(gachaFile, gachaText)

  say('2/4  Installation de genshin-db dans un dossier temporaire (scripts d’installation désactivés)…')
  const gdbDir = path.join(work, 'genshin-db')
  fs.mkdirSync(gdbDir)
  fs.writeFileSync(path.join(gdbDir, 'package.json'), JSON.stringify({ name: 'wishplanner-data-tmp', private: true }))
  npm(['install', 'genshin-db', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error'], gdbDir)
  const packageDir = path.join(gdbDir, 'node_modules', 'genshin-db')
  const pkg = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'))
  if (pkg.license !== 'MIT') throw new Error(`La licence de genshin-db est « ${pkg.license} » et non MIT : arrêt, à vérifier à la main.`)
  const dataFile = path.join(packageDir, 'src', 'min', 'data.min.json')
  if (!fs.existsSync(dataFile)) throw new Error('Le fichier de données de genshin-db est introuvable (le paquet a changé de forme ?).')

  say(`3/4  Génération des fichiers (genshin-db ${pkg.version}, ce fichier de données est volumineux : ~1 minute)…`)
  const make = spawnSync(process.execPath, ['--max-old-space-size=6144', path.join(scriptsDir, 'make_data.mjs'), dataFile, gachaFile], {
    cwd: root,
    stdio: 'inherit',
  })
  if (make.status !== 0) {
    restore(before)
    throw new Error('La génération a échoué ; les anciens fichiers ont été remis en place.')
  }

  say('4/4  Vérification…')
  const after = summary()
  if (after.characters < before.characters || after.weapons < before.weapons || after.banners < before.banners) {
    restore(before)
    throw new Error(
      `Les nouvelles données sont plus petites que les anciennes (personnages ${before.characters} → ${after.characters}, ` +
        `armes ${before.weapons} → ${after.weapons}, bannières ${before.banners} → ${after.banners}) : anciens fichiers remis en place.`,
    )
  }

  const added = [...after.names].filter(([id]) => !before.names.has(id)).map(([, name]) => name)
  say('')
  say(`Personnages : ${before.characters} → ${after.characters}   Armes : ${before.weapons} → ${after.weapons}   Phases de bannières : ${before.banners} → ${after.banners}`)
  if (added.length > 0) say(`Nouveautés : ${added.slice(0, 20).join(', ')}${added.length > 20 ? `… (+${added.length - 20})` : ''}`)
  const unchanged = after.itemsText === before.itemsText && after.bannersText === before.bannersText
  say(unchanged ? 'Les données étaient déjà à jour, rien n’a changé.' : 'Données mises à jour. Lance maintenant « npm test » pour vérifier que tout tient.')
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'wishplanner-update-'))
try {
  await main(work)
} catch (error) {
  console.error(`\nÉchec : ${error.message}`)
  process.exitCode = 1
} finally {
  // Only the folder created above, and only if it really is inside the system's temporary folder.
  if (path.resolve(work).startsWith(path.resolve(os.tmpdir()))) fs.rmSync(work, { recursive: true, force: true })
}
