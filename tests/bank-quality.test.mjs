import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { bank, questions } from '../server/bank.mjs'

test('所有已就绪客观题均具备 4 个互异有效选项且无占位文本', () => {
  for (const q of questions) {
    if (q.subject !== '综合知识' || q.review) continue
    const keys = Object.keys(q.options).sort()
    assert.deepEqual(keys, ['A', 'B', 'C', 'D'], `${q.id} 选项键异常`)
    assert.ok(q.answer && q.options[q.answer], `${q.id} 缺少答案或对应选项`)
    const values = Object.values(q.options).map((v) => String(v).trim())
    for (const v of values) {
      assert.ok(v.length > 0 && !v.includes('待补充'), `${q.id} 存在空白或占位选项: ${v}`)
    }
    assert.equal(new Set(values).size, 4, `${q.id} 存在重复选项`)
  }
})

test('题库解析不包含误入的尾注汇总或数据来源表', () => {
  for (const q of questions) {
    assert.doesNotMatch(
      q.explanation || '',
      /\n##\s*(答案汇总|数据来源)/,
      `${q.id} 解析尾部包含误入汇总/来源表`,
    )
  }
})

test('真题连续多空题的 (第N空) 编号完整且按序递增', () => {
  const byPaper = new Map()
  for (const q of questions) {
    if (q.subject !== '综合知识' || q.type === 'open_mock' || q.id.startsWith('ap-')) continue
    if (!byPaper.has(q.paper)) byPaper.set(q.paper, [])
    byPaper.get(q.paper).push(q)
  }
  for (const [paper, list] of byPaper) {
    list.sort((a, b) => a.number - b.number)
    const groups = new Map()
    for (const q of list) {
      if (q.stem.includes('（本题）') || q.stem.startsWith('请填写第 ')) continue
      const stripped = q.stem.replace(/^[（(]第\d+空[）)]\s*/, '').trim()
      const key = stripped.replace(/[^0-9a-zA-Z\u4e00-\u9fff]+/g, '').slice(0, 50)
      if (!key) continue
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(q)
    }
    for (const group of groups.values()) {
      if (group.length <= 1) continue
      const nums = group.map((q) => {
        const m = q.stem.match(/^[（(]第(\d+)空[）)]/)
        return m ? Number(m[1]) : null
      })
      assert.deepEqual(
        nums,
        group.map((_, i) => i + 1),
        `${paper} #${group.map((q) => q.number).join(',')} 多空编号异常`,
      )
    }
  }
})

test('重点核验与修复条目保持准确状态，JSONL 与 SQLite 完全一致', () => {
  // 2024下 #9: 原题 ans=C 曾指向“待补充”，已按原卷 PDF 补全
  const q2024n9 = bank.get('6b537a726fe44155a62c4c09251e67ee')
  assert.equal(q2024n9.review, false)
  assert.equal(q2024n9.options[q2024n9.answer], '相异成分规范评审、相异性确认、背对背测试')

  // 2024下 #6: 已按原卷 PDF 补全 4 项
  const q2024n6 = bank.get('b5b7c768aa924a7d987757cd32543265')
  assert.equal(q2024n6.review, false)
  assert.equal(q2024n6.options.D, '控制目标、安全漏洞、控制脚本和控制测试')

  // 2024下 #5/#7/#10: 原卷 D 项本身为“待补充”，需保持待核对
  for (const id of [
    '51ff70eb39144bdcb794f1aebe66686d',
    '3cb9638d89b342dc92e4db237c2dc5bd',
    '5ad7b779fe2046ecb6f0c30a051e67fc',
  ]) {
    assert.equal(bank.get(id).review, true, `${id} 应标记为待核对`)
  }

  // 2021下 #8 关系代数公式与选项恢复
  const q2021n8 = bank.get('0b70e526abe74e29b71b0c12be239598')
  assert.equal(q2021n8.review, false)
  assert.equal(q2021n8.options.A, 'π1,5(σ2=5(R × S))')

  // 2020下 #2 重复选项修复 & #72-#75 空号与解析修复
  assert.notEqual(
    bank.get('79bc709949324e78b72d2a00b6dc5b66').options.A,
    bank.get('79bc709949324e78b72d2a00b6dc5b66').options.B,
  )
  assert.match(bank.get('69559e282a4341869cfb3e3830dd6375').stem, /^\(第3空\)/)
  assert.match(bank.get('9c3d9cb026ec44e890a88f2597f47409').stem, /^\(第5空\)/)
  assert.equal(bank.get('ba94e430897e4859a356e5dcd159b02c').review, false)

  // 2025上 #84 清理 25KB 尾注溢出
  assert.ok(bank.get('or_7cb6217ff9993cfe').explanation.length < 200)

  // 14 道 PDF 补充题已全部转正
  assert.equal(bank.get('pdf_bca7b42c2f42367b').review, false)
  assert.equal(bank.get('pdf_bca7b42c2f42367b').options.B, '数据保密性')

  // JSONL 与 SQLite 一致性
  const jsonl = readFileSync('data/bank/questions.jsonl', 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
  const db = new DatabaseSync('data/bank/archprep.sqlite', { readOnly: true })
  try {
    const count = db.prepare('SELECT COUNT(*) AS c FROM questions').get().c
    assert.equal(count, jsonl.length)
    const reviewCount = db.prepare("SELECT COUNT(*) AS c FROM questions WHERE status = 'needs_review'").get().c
    assert.equal(reviewCount, 10)
    const check = db.prepare('SELECT stem, options, status FROM questions WHERE id = ?').get('6b537a726fe44155a62c4c09251e67ee')
    assert.equal(JSON.parse(check.options).C, '相异成分规范评审、相异性确认、背对背测试')
    assert.equal(check.status, 'ocr_consistent')
  } finally {
    db.close()
  }
})
