import test from 'node:test'
import assert from 'node:assert/strict'
import { bank, cards, questions } from '../server/bank.mjs'
import { initial, record, report, shift } from '../src/study.ts'
import {
  OUTLINE_ONLY_INDICES,
  QUALITY_SIX_ELEMENTS,
  STAGES,
  SYLLABUS_ITEMS,
  TEXTBOOK_CHAPTERS,
  TOPOLOGY_LINKS,
  itemProgress,
  itemsForCard,
  itemsForQuestion,
  matchQuestionsForItem,
  planPreviewForItem,
} from '../src/syllabus.ts'

test('考点拓扑结构完整：8 个阶段、27 个学习组、20 章教材索引与有效卡片关联', () => {
  assert.equal(STAGES.length, 8)
  assert.equal(SYLLABUS_ITEMS.length, 27)
  assert.equal(TEXTBOOK_CHAPTERS.length, 20)
  assert.equal(OUTLINE_ONLY_INDICES.length, 4)
  assert.equal(TOPOLOGY_LINKS.length, 7)

  const cardIds = new Set(cards.map((c) => c.id))
  const subjectCounts = [0, 0, 0]
  for (const item of SYLLABUS_ITEMS) {
    subjectCounts[item.subjectIndex]++
    assert.ok(item.cards.length >= 1, `${item.id} 应至少关联 1 张知识卡`)
    for (const cid of item.cards) assert.ok(cardIds.has(cid), `卡片 K${cid} 不存在`)
    const matched = matchQuestionsForItem(item, questions)
    assert.ok(matched.all.length > 0, `${item.name} 应关联到至少 1 道题`)
    assert.ok(matched.verified.length > 0, `${item.name} 应关联到至少 1 道已核对题`)
  }
  assert.deepEqual(subjectCounts, [13, 9, 5])
})

test('旗舰示范考点（质量属性与架构评估）双编号与 5 道原创三科题完整关联', () => {
  const quality = SYLLABUS_ITEMS[6]
  assert.equal(quality.name, '质量属性与架构评估')
  assert.match(quality.bookRef, /8\.1\.3/)
  assert.match(quality.outlineRef, /7\.1\.3/)
  assert.equal(QUALITY_SIX_ELEMENTS.length, 6)
  assert.deepEqual(quality.featuredIds, [
    'ap-scenario-1',
    'ap-scenario-2',
    'ap-scenario-3',
    'ap-scenario-4',
    'ap-scenario-5',
  ])
  const { verified } = matchQuestionsForItem(quality, questions)
  for (const id of quality.featuredIds) {
    assert.ok(
      verified.some((q) => q.id === id),
      `原创题 ${id} 应出现在已核对配套题中`,
    )
  }
})

test('反向查找：从题目和知识卡均可准确定位到对应考点', () => {
  const q1 = bank.get('ap-scenario-1')
  const fromQ1 = itemsForQuestion(q1)
  assert.equal(fromQ1[0].index, 6)

  const q5 = bank.get('ap-scenario-5')
  const fromQ5 = itemsForQuestion(q5)
  assert.ok(fromQ5.some((it) => it.index === 6 || it.index === 23))

  const eng = questions.find((q) => q.card === 39)
  assert.equal(itemsForQuestion(eng)[0].index, 12)

  assert.ok(itemsForCard(2).some((it) => it.index === 6))
  assert.ok(itemsForCard(10).some((it) => it.index === 2))
})

test('个人进度诊断区分样本不足、到期复习与主观题练习，加入计划尊重休息日', () => {
  const today = '2026-12-22'
  const state = initial(today)
  const quality = SYLLABUS_ITEMS[6]

  // Unstarted state
  const p0 = itemProgress(quality, questions, report(state, bank, today))
  assert.equal(p0.status, 'unstarted')
  assert.equal(p0.scoredTotal, 0)

  // Answer 1 scored question with guess -> triggers review due next day
  const q = bank.get('ap-scenario-1')
  const t0 = new Date(today + 'T10:00:00').getTime()
  const session = { key: 's1', ids: [q.id], answers: { [q.id]: q.answer }, guesses: [q.id] }
  state.history.push(record(q, session, [], t0))

  const pSameDay = itemProgress(quality, questions, report(state, bank, today))
  assert.equal(pSameDay.status, 'low_sample')
  assert.equal(pSameDay.scoredTotal, 1)
  assert.equal(pSameDay.unsure, 1)

  const tomorrow = shift(today, 1)
  const pTomorrow = itemProgress(quality, questions, report(state, bank, tomorrow))
  assert.equal(pTomorrow.status, 'need_review')
  assert.deepEqual(pTomorrow.dueIds, [q.id])

  // Plan preview skips rest day when today is excluded from plan.week
  state.plan.week = [2, 3, 4, 5, 6] // 2026-12-22 is Tuesday (weekday=1), so Wednesday 2026-12-23 is next available
  const preview = planPreviewForItem(quality, state, report(state, bank, today), today)
  assert.equal(preview.isRestToday, true)
  assert.equal(preview.targetDate, '2026-12-23')
  assert.equal(preview.alreadyPlanned, false)
})
