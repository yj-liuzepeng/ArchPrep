export const subjects = ['综合知识', '案例分析', '论文']
export const sourceNames: Record<string, string> = {
  paper_web_ocr: '历年试题',
  open_exam_recall: '回忆版',
  pdf_supplement: '章节补充',
  open_mock: '模拟题',
  original: '原创练习',
}
export type Question = {
  id: string
  type: string
  source: string
  paper: string
  number: number
  subject: string
  stem: string
  options: Record<string, string>
  parts: string[]
  answer: string | null
  explanation: string | null
  flags: string[]
  review: boolean
  images: string[]
  refs: { file: string; page: number }[]
  card: number
  topic: string
  fp: string
}
export type Card = { id: number; title: string; body: string; group: string }
export type Bank = { questions: Question[]; cards: Card[]; files: string[] }
export type Attempt = {
  id: string
  at: number
  text: string
  correct: boolean | null
  guess: boolean
  session: string
  due?: string
  level?: number
}
export type Session = {
  key: string
  name: string
  ids: string[]
  index: number
  answers: Record<string, string>
  guesses: string[]
  started: number
  end?: number
  limit?: number
  finished?: number
  dayTask?: string
}
export type Plan = {
  start: string
  target: string
  minutes: number
  focus: number
  writing: string
  week: number[]
}
export type PlannedItem = {
  itemId: number
  addedAt: number
  targetDate: string
}
export type Study = {
  plan: Plan
  history: Attempt[]
  favorites: string[]
  sessions: Session[]
  notes: Record<string, string>
  material: string
  name: string
  region?: string
  examChecks?: string[]
  lastMapItem?: number
  plannedItems?: PlannedItem[]
}
export type Config = { provider: string; model?: string; longModel?: string; url?: string }
export const day = (when: Date | number = new Date()) => {
  const d = new Date(when)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export const shift = (date: string, n: number) =>
  day(new Date(new Date(date + 'T12:00:00').getTime() + n * 86400000))
export const difference = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000)
export const weekday = (d: string) => (new Date(d + 'T12:00:00').getDay() + 6) % 7
export const weeks = '一二三四五六日'.split('')
export const initial = (today: string): Study => ({
  plan: {
    start: today,
    target: '2027-05-22' > today ? '2027-05-22' : shift(today, 120),
    minutes: 30,
    focus: 0,
    writing: '交替练习',
    week: [0, 1, 2, 3, 4, 5, 6],
  },
  history: [],
  favorites: [],
  sessions: [],
  notes: {},
  material: '',
  name: '架构师',
})
export const titleFor = (q: Question) =>
  (q.type === 'original' && q.subject !== '论文' ? q.stem.split('\n\n').at(-1)! : q.stem)
    .replace(/【考友回忆版】|\*\*|###|\[图片\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
export const unique = <T>(a: T[]) => [...new Set(a)]
export const isDaily = (q: Question) =>
  !q.review && !!q.explanation && !['open_exam_recall', 'open_mock'].includes(q.type)
export const isScored = (q: Question) => !q.review && q.type !== 'open_exam_recall' && !!q.answer
export const format = (n: number) => n.toLocaleString('en-US')
export const percent = (n: number, total: number) => (total ? Math.round((n * 100) / total) + '%' : '—')
export const lastById = (history: Attempt[]) => new Map(history.map((a) => [a.id, a]))
export const report = (s: Study, map: Map<string, Question>, today: string) => {
  const latest = lastById(s.history.filter((a) => map.has(a.id)))
  const all = [...latest.values()]
  const review = all.filter((a) => a.due).sort((a, b) => a.due!.localeCompare(b.due!))
  const due = review.filter((a) => a.due! <= today)
  const days = unique(s.history.map((a) => day(a.at)))
  let streak = 0
  const from = days.includes(today) ? today : shift(today, -1)
  while (days.includes(shift(from, -streak))) streak++
  const scored = all.filter((a) => isScored(map.get(a.id)!))
  const tally = new Map<
    string,
    { name: string; card: number; total: number; right: number; unsure: number }
  >()
  for (const a of scored) {
    const q = map.get(a.id)!
    const t = tally.get(q.topic) || { name: q.topic, card: q.card, total: 0, right: 0, unsure: 0 }
    t.total++
    if (a.correct) t.right++
    if (a.guess) t.unsure++
    tally.set(q.topic, t)
  }
  const topics = [...tally.values()].sort(
    (a, b) =>
      (b.total - b.right + b.unsure * 0.5) / (b.total + 2) -
      (a.total - a.right + a.unsure * 0.5) / (a.total + 2),
  )
  const weak = topics.find((t) => t.right < t.total || t.unsure)
  const accuracy = percent(scored.filter((a) => a.correct).length, scored.length)
  const summary = all.length
    ? '累计练习 ' +
      all.length +
      ' 道，计分客观题 ' +
      scored.length +
      ' 道，正确率 ' +
      accuracy +
      '，到期复习 ' +
      due.length +
      ' 道。' +
      topics
        .slice(0, 4)
        .map((t) => t.name + '答对 ' + t.right + '/' + t.total + ' 道，猜答 ' + t.unsure + ' 道。')
        .join('')
    : '还没有作答记录。建议先从质量属性场景入手，分清刺激、响应和响应度量。'
  return { latest, all, due, review, streak, days, topics, weak, accuracy, scored, summary }
}
export function record(q: Question, session: Session, history: Attempt[], at = Date.now()): Attempt {
  const text = session.answers[q.id] || ''
  const correct = q.answer ? text === q.answer : null
  const guess = session.guesses.includes(q.id)
  const old = history.findLast((a) => a.id === q.id)
  const attempt: Attempt = { id: q.id, at, text, correct, guess, session: session.key }
  if (!q.review && q.answer && (guess || !correct || old?.due)) {
    const level = correct && !guess ? (old?.level || 0) + 1 : 0
    if (level < 4) {
      attempt.level = level
      attempt.due = shift(day(at), [1, 3, 7, 14][level])
    }
  }
  return attempt
}
export const phases = [
  { title: '基础夯实', ratio: 0.35, detail: '按专题练习综合知识，做完后对照知识卡，整理常错概念。' },
  {
    title: '专项强化',
    ratio: 0.65,
    detail: '优先补弱项。案例按问题列出依据、方案、代价，论文积累真实项目素材。',
  },
  {
    title: '真题实战',
    ratio: 0.88,
    detail: '混合考点限时训练。每周完成一套模拟卷，分科复盘未答和猜答题。',
  },
  { title: '考前冲刺', ratio: 1, detail: '回做错题，精简论文提纲，集中回顾薄弱专题和高频知识卡。' },
]
export function schedule(plan: Plan, date: string) {
  const length = Math.max(difference(plan.target, plan.start) + 1, 1)
  const ranges = phases
    .map((p, i) => ({
      ...p,
      from: shift(plan.start, i ? Math.ceil(phases[i - 1].ratio * length) : 0),
      to: shift(plan.start, Math.ceil(p.ratio * length) - 1),
    }))
    .filter((p) => p.from <= p.to)
  const phase = ranges.find((p) => date <= p.to) || ranges.at(-1)!
  return { ranges, phase }
}
export type Task = {
  id: string
  title: string
  detail: string
  minutes: number
  ids: string[]
  session?: Session
  done: boolean
}
const order = [
  2, 1, 5, 6, 3, 4, 11, 8, 9, 10, 7, 12, 18, 15, 23, 25, 13, 14, 24, 39, 27, 20, 19, 21, 22, 26,
]
export function daily(
  s: Study,
  questions: Question[],
  stats: ReturnType<typeof report>,
  date: string,
): Task[] {
  const p = s.plan
  const passed = Math.max(0, difference(date, p.start))
  const index =
    Math.floor(passed / 7) * p.week.length +
    Array.from({ length: passed % 7 }, (_, i) => i).filter((i) =>
      p.week.includes((weekday(p.start) + i) % 7),
    ).length
  const phase = schedule(p, date).phase
  const pool = questions.filter(isDaily)
  const objective = pool.filter((q) => q.answer)
  const priority = (q: Question) => stats.latest.get(q.id)?.at || 0
  const sort = (a: Question, b: Question) => priority(a) - priority(b)
  const choices = new Set(objective.map((q) => q.card))
  const cycle = order.filter((card) => choices.has(card))
  const strengthen = phase.title === '基础夯实' ? index % 3 === 2 : index % 3 !== 1
  const adaptive = strengthen && stats.weak && choices.has(stats.weak.card) ? stats.weak.card : 0
  const focus = (choices.has(p.focus) && p.focus) || adaptive || cycle[index % cycle.length]
  const topic = objective.find((q) => q.card === focus)?.topic || '综合考点'
  const [warm, practice] = [Math.round(p.minutes / 6), Math.round(p.minutes / 2)]
  const count = Math.max(1, Math.floor(warm * 0.6))
  const due = stats.review.filter((a) => a.due! <= date).map((a) => a.id)
  const position = new Map(due.map((id, i) => [id, i]))
  const planned = new Set<string>(
    s.sessions.filter((t) => t.dayTask?.startsWith(date)).flatMap((t) => t.ids),
  )
  const take = (list: Question[], n: number, part: number) => {
    const existing = s.sessions.find((t) => t.dayTask === date + '-' + part)
    if (existing) return existing.ids
    const ids: string[] = []
    for (const q of list)
      if (!planned.has(q.id) && !ids.includes(q.id)) {
        ids.push(q.id)
        planned.add(q.id)
        if (ids.length === n) break
      }
    return ids
  }
  const review = take(
    [
      ...questions
        .filter((q) => position.has(q.id))
        .sort((a, b) => position.get(a.id)! - position.get(b.id)!),
      ...objective.slice().sort(sort),
    ],
    count,
    0,
  )
  const focusPool = objective.filter((q) => q.card === focus).sort(sort)
  const second = take([...focusPool, ...objective.slice().sort(sort)], Math.ceil(practice / 1.5), 1)
  const subject = p.writing === '交替练习' ? (index % 2 ? '论文' : '案例分析') : p.writing
  const writing = pool
    .filter((q) => q.subject === subject && q.stem.length > 45)
    .sort(
      (a, b) =>
        Number(stats.latest.has(a.id)) - Number(stats.latest.has(b.id)) ||
        Number(a.card !== focus) - Number(b.card !== focus) ||
        sort(a, b),
    )
  const third = writing[0] || pool.find((q) => q.subject === subject)!
  const task = (n: number, title: string, detail: string, minutes: number, ids: string[]): Task => {
    const id = date + '-' + n
    const session = s.sessions.find((t) => t.dayTask === id)
    if (n === 2 && session) detail = session.name.startsWith('论文') ? '段落写作' : '简答训练'
    if (n === 0 && session) detail = session.name.includes('复习') ? '间隔复习' : '综合知识'
    return {
      id,
      title: session?.name || title,
      detail,
      minutes,
      ids: session?.ids || ids,
      session,
      done: !!session?.finished,
    }
  }
  const replay = due.some((id) => review.includes(id))
  const mix = second.some((id) => !focusPool.find((q) => q.id === id))
  return [
    task(0, replay ? '到期错题复习' : '基础知识热身', replay ? '间隔复习' : '综合知识', warm, review),
    task(
      1,
      (focus === 2 ? '质量属性与架构评估' : topic) + (mix ? ' · 混合训练' : ''),
      '专项练习',
      practice,
      second,
    ),
    task(
      2,
      subject +
        ' · ' +
        (third.type === 'original'
          ? subject === '论文'
            ? '架构决策写作'
            : '服务降级策略'
          : third.topic.replace(/^系统质量属性与架构评估$/, '质量属性')),
      subject === '论文' ? '段落写作' : '简答训练',
      p.minutes - warm - practice,
      [third.id],
    ),
  ]
}

// Derive the deadline from the absolute timestamp, even after closing the tab.
export function settle(state: Study, map: Map<string, Question>, now: number) {
  const expired = state.sessions
    .filter((s) => s.end && s.end <= now && !s.finished)
    .sort((a, b) => a.end! - b.end!)
  if (!expired.length) return state
  const history = [...state.history]
  for (const session of expired) {
    const ids = new Set(history.filter((a) => a.session === session.key).map((a) => a.id))
    for (const id of session.ids) {
      const q = map.get(id)
      if (q && !ids.has(id)) history.push(record(q, session, history, session.end))
    }
  }
  return {
    ...state,
    history: history.sort((a, b) => a.at - b.at),
    sessions: state.sessions.map((s) => (expired.includes(s) ? { ...s, finished: s.end } : s)),
  }
}
