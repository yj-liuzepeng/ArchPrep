import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { cards, questions } from '../server/bank.mjs'
import { examInfoService } from '../server/exam-info.mjs'

const base = process.env.VITE_BASE || '/ArchPrep/'
const skipLiveFetch = process.env.SKIP_LIVE_EXAM_INFO === '1'

console.log(`[build:pages] Building frontend with VITE_STATIC=1 VITE_BASE=${base}`)
execFileSync('npx', ['tsc', '--noEmit'], { stdio: 'inherit' })
execFileSync('npx', ['vite', 'build'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_STATIC: '1', VITE_BASE: base },
})

const outData = 'dist/static-data'
mkdirSync(outData, { recursive: true })

console.log(`[build:pages] Exporting ${questions.length} questions and ${cards.length} cards...`)
writeFileSync(
  `${outData}/bank.json`,
  JSON.stringify({ questions, cards, files: [] }),
)

console.log('[build:pages] Preparing official exam registration & news snapshot...')
const db = new DatabaseSync(':memory:')
db.exec('CREATE TABLE kv(key TEXT PRIMARY KEY, value TEXT NOT NULL)')
const svc = examInfoService(
  db,
  skipLiveFetch
    ? async () => {
        throw new Error('skip live fetch')
      }
    : fetch,
)
const info = await svc.get({ force: true })
console.log(
  `[build:pages] Exam info ready: source=${info.source}, batch=${info.batch}, regions=${info.regions.length}, notices=${info.notices.length}, contacts=${info.contacts.length}`,
)
writeFileSync(`${outData}/exam-info.json`, JSON.stringify(info))

if (existsSync('data/assets')) {
  const targetAssets = 'dist/data/assets'
  rmSync(targetAssets, { recursive: true, force: true })
  mkdirSync('dist/data', { recursive: true })
  cpSync('data/assets', targetAssets, { recursive: true })
  console.log('[build:pages] Copied data/assets -> dist/data/assets')
}

writeFileSync('dist/.nojekyll', '')
console.log('[build:pages] Done! Static site generated in dist/')
