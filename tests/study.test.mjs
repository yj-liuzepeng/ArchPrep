import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { bank, questions, cards, files } from '../server/bank.mjs'
import { aiService } from '../server/ai.mjs'
import { daily, initial, report, day, shift, record, settle, schedule, isDaily } from '../src/study.ts'
const d = '2026-12-12'
const attemptTime = new Date(d + 'T10:30:00').getTime()
const q = bank.get('ap-scenario-1')
const session = { key: 'test', ids: [q.id], answers: { [q.id]: q.answer }, guesses: [] }
test('题库、知识卡、图和 PDF 均可定位，模考三科齐全', () => {
  assert.ok(questions.length >= 2282)
  assert.equal(bank.size, questions.length)
  const hasPdfs = existsSync('output/pdf')
  if (hasPdfs) assert.ok(files.length >= 104)
  for (const q of questions) {
    assert.ok(q.stem && q.subject && q.paper && q.id)
    assert.ok(cards.some((c) => c.id === q.card) || q.topic === '综合考点')
    if (q.answer && !q.review) {
      assert.equal(Object.keys(q.options).length, 4)
      assert.ok(q.options[q.answer])
    }
    for (const img of q.images) assert.ok(existsSync(img), img)
    if (hasPdfs) for (const ref of q.refs) assert.ok(existsSync(ref.file), ref.file)
  }
  for (let i = 1; i <= 7; i++)
    assert.deepEqual(
      ['综合知识', '案例分析', '论文'].map(
        (s) =>
          questions.filter((q) => q.paper.startsWith('2026-模拟卷' + i + ' ') && q.subject === s).length,
      ),
      [75, 5, 4],
    )
})
test('每日三项覆盖计划时长，不重复且排除回忆、模考与待核对题', () => {
  const s = initial(d)
  for (const mins of [15, 30, 45, 60, 90]) {
    s.plan.minutes = mins
    for (let i = 0; i < 162; i += 3) {
      const date = shift(d, i)
      const tasks = daily(s, questions, report(s, bank, date), date)
      const ids = tasks.flatMap((t) => t.ids)
      assert.equal(tasks.length, 3)
      assert.equal(
        tasks.reduce((a, b) => a + b.minutes, 0),
        mins,
      )
      assert.equal(ids.length, new Set(ids).size)
      assert.ok(ids.every((id) => isDaily(bank.get(id))))
      assert.ok(tasks[0].ids.length && tasks[1].ids.length && tasks[2].ids.length)
    }
  }
  assert.equal(schedule(s.plan, d).ranges.at(-1).to, s.plan.target)
})
test('猜对进入复习，1、3、7、14 天间隔，四次答对后毕业，答错重置', () => {
  const state = initial(d)
  state.history.push(record(q, { ...session, guesses: [q.id] }, [], attemptTime))
  let now = attemptTime
  for (const interval of [1, 3, 7, 14]) {
    const due = state.history.at(-1).due
    assert.equal(due, shift(day(now), interval))
    assert.equal(report(state, bank, due).due[0].id, q.id)
    assert.ok(daily(state, questions, report(state, bank, due), due)[0].ids.includes(q.id))
    now += interval * 86400000
    state.history.push(record(q, session, state.history, now))
  }
  assert.equal(report(state, bank, day(now)).review.length, 0)
  const mistake = record(q, { ...session, answers: { [q.id]: 'A' } }, state.history, now)
  assert.equal(mistake.level, 0)
})
test('切走页面或下次启动后结算过期模考，重复检查不重复计分', () => {
  const s = initial(d)
  const other = questions.find((q) => q.type === 'open_mock')
  const timed = { ...session, ids: [q.id, other.id], end: attemptTime }
  s.sessions = [timed]
  assert.equal(settle(s, bank, attemptTime - 1), s)
  const result = settle(s, bank, attemptTime + 1)
  assert.equal(result.sessions[0].finished, attemptTime)
  assert.deepEqual(
    result.history.map((a) => a.correct),
    [true, false],
  )
  assert.equal(settle(result, bank, attemptTime + 2), result)
})
const makeAi = () => {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE kv(key TEXT PRIMARY KEY,value TEXT NOT NULL)')
  return aiService(db)
}
test('本机中文语义模型对照、引用、缓存以及提交前提示', async () => {
  const ai = makeAi()
  const data = {
    provider: 'local',
    kind: 'explain',
    id: 'ap-scenario-4',
    text: '超时后切换到只读缓存，显示更新时间。',
  }
  const res = await ai.analyze(data)
  assert.match(res.content, /你的原文/)
  assert.match(res.content, /K2 /)
  assert.equal((await ai.analyze(data)).cached, true)
  assert.doesNotMatch(
    (await ai.analyze({ ...data, kind: 'hint', id: q.id, text: '' })).content,
    /参考答案|主检索服务超时/,
  )
})
test('兼容接口分别使用讲题与长文模型，提交前不发送参考答案，不允许变更目标后继续调用', async (t) => {
  const calls = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    calls.push(JSON.parse(body))
    res.end(JSON.stringify({ choices: [{ message: { content: 'OK' } }] }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const ai = makeAi()
  const config = {
    provider: 'custom',
    url: 'http://127.0.0.1:' + server.address().port + '/v1',
    model: 'example',
    longModel: 'essay',
  }
  await ai.configure({ config })
  await ai.analyze({ ...config, id: q.id, kind: 'hint' })
  assert.ok(!calls.at(-1).messages[1].content.includes('reference'))
  await ai.analyze({ ...config, id: 'ap-scenario-5', kind: 'explain', text: '仅发送本段作答' })
  assert.equal(calls.at(-1).model, 'essay')
  assert.match(calls.at(-1).messages[1].content, /仅发送本段作答/)
  await assert.rejects(ai.analyze({ ...config, url: 'https://example.com' }), /变更/)
  await assert.rejects(ai.configure({ config: { ...config, url: 'http://example.com' } }), /HTTPS/)
})
test('共享英语阅读段落保留题号及前文', () => {
  for (const id of ['or_c91006c18ac9d441', 'or_ce1c53e73971e481']) {
    const q = bank.get(id)
    assert.equal(q.card, 39)
    assert.match(q.stem, /请填写第 7\d 空/)
    assert.ok(q.stem.length > 600)
  }
  for (const q of questions.filter((q) => q.type === 'open_mock' && q.number >= 71))
    assert.ok(q.stem.length > 600, q.id)
})
