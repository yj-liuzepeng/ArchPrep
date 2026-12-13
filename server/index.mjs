import express from 'express'
import { DatabaseSync } from 'node:sqlite'
import { gzipSync } from 'node:zlib'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { cards, files, questions } from './bank.mjs'
import { aiService } from './ai.mjs'
import { examInfoService } from './exam-info.mjs'

const port = Number(process.env.PORT || 4317)
const dev = process.argv.includes('--dev')
process.umask(0o077)
mkdirSync('.local', { recursive: true })
const db = new DatabaseSync(process.env.ARCHPREP_DB || '.local/study.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS kv(key TEXT PRIMARY KEY,value TEXT NOT NULL)')
const ai = aiService(db)
const examInfo = examInfoService(db)
const read = db.prepare("SELECT value FROM kv WHERE key='study'")
const save = db.prepare("INSERT OR REPLACE INTO kv VALUES ('study',?)")
const snapshot = () => JSON.parse(read.get()?.value || '{"version":0}')
const app = express()
app.disable('x-powered-by')
app.use((req, res, next) => {
  const hosts = ['127.0.0.1:' + port, 'localhost:' + port]
  if (
    !hosts.includes(req.get('host')) ||
    (req.get('origin') && !hosts.some((h) => req.get('origin') === 'http://' + h))
  )
    return res.sendStatus(403)
  if (req.method !== 'GET' && req.method !== 'HEAD' && !req.is('application/json'))
    return res.sendStatus(415)
  res.set({
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Cross-Origin-Resource-Policy': 'same-origin',
  })
  if (!dev)
    res.set(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'",
    )
  next()
})
const payload = JSON.stringify({ questions, cards, files })
const gz = gzipSync(payload)
app.get('/api/health', (_req, res) => res.json({ app: 'ArchPrep', questions: questions.length }))
app.get('/api/bank', (req, res) => {
  res.type('json').vary('Accept-Encoding')
  if (req.acceptsEncodings('gzip')) res.set('Content-Encoding', 'gzip').send(gz)
  else res.send(payload)
})
app.use('/api', express.json({ limit: '16mb' }), (_req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})
app.get('/api/state', (_req, res) => res.json({ ...snapshot(), config: ai.stored() }))
app.put('/api/state', (req, res) => {
  const { version, state } = req.body
  if (!Array.isArray(state?.history) || !Array.isArray(state?.sessions) || !state?.plan)
    return res.sendStatus(400)
  if (version !== snapshot().version)
    return res.status(409).json({ error: '另一页面保存了新进度，请刷新后继续。' })
  save.run(JSON.stringify({ version: version + 1, state }))
  res.json({ version: version + 1 })
})
app.post('/api/config', async (req, res) => {
  try {
    res.json(await ai.configure(req.body))
  } catch (err) {
    res.status(400).json({
      error:
        err.message.includes('HTTP') || /[\u4e00-\u9fa5]/.test(err.message)
          ? err.message
          : '无法保存到系统钥匙串，请检查访问权限。',
    })
  }
})
app.post('/api/analyze', async (req, res) => {
  if (JSON.stringify(req.body).length > 50000)
    return res.status(400).json({ error: '分析内容过长，请分段提交。' })
  try {
    res.json(await ai.analyze(req.body))
  } catch (err) {
    res
      .status(400)
      .json({ error: /[\u4e00-\u9fa5]/.test(err.message) ? err.message : '分析暂时不可用，请稍后重试。' })
  }
})
app.get('/api/exam-info', async (_req, res) => {
  try {
    res.json(await examInfo.get())
  } catch {
    res.status(500).json({ error: '报考资讯加载失败，请稍后重试。' })
  }
})
app.post('/api/exam-info/refresh', async (_req, res) => {
  try {
    res.json(await examInfo.get({ force: true }))
  } catch {
    res.status(500).json({ error: '官网资讯刷新失败，请稍后重试。' })
  }
})
app.use('/api', (_req, res) => res.sendStatus(404))
app.use('/data/assets', express.static('data/assets', { fallthrough: false }))
app.use('/output/pdf', express.static('output/pdf', { fallthrough: false }))
if (dev) {
  const { createServer } = await import('vite')
  const vite = await createServer({
    server: {
      middlewareMode: true,
      hmr: false,
      watch: { ignored: ['**/.local/**', '**/.venv/**', '**/output/**', '**/data/**'] },
    },
  })
  app.use(vite.middlewares)
} else {
  app.use(express.static('dist'))
  app.get('/{*path}', (_req, res) => res.sendFile(resolve('dist/index.html')))
}
app.use((err, _req, res, _next) =>
  res.status(err.status || 500).json({ error: '本机服务暂时无法处理该请求。' }),
)
app.listen(port, '127.0.0.1', () => console.log('ArchPrep  http://127.0.0.1:' + port))
