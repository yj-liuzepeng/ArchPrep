import { useState, type ReactNode } from 'react'
import {
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Shuffle,
  BookOpen,
  FileText,
  Star,
  History,
  Timer,
  BookMarked,
} from 'lucide-react'
import { useSite, browse, go, Heading, Panel, practice, asset } from './context'
import { type Question, subjects, sourceNames, format, unique, titleFor } from './study'
import { itemsForQuestion } from './syllabus'

export function SearchBox({
  value,
  onChange,
  placeholder,
  auto = false,
}: {
  value: string
  onChange: (s: string) => void
  placeholder: string
  auto?: boolean
}) {
  return (
    <div className="searchbox">
      <Search size={17} />
      <input
        type="search"
        autoFocus={auto}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
export function Tabs({
  labels,
  current,
  change,
}: {
  labels: string[]
  current: string
  change: (s: string) => void
}) {
  return (
    <div className="tabs">
      {labels.map((v) => (
        <button key={v} className={v === current ? 'selected' : ''} onClick={() => change(v)}>
          {v}
        </button>
      ))}
    </div>
  )
}
export function Paged<T>({
  items,
  row,
  empty = '没有符合条件的内容',
  size = 12,
}: {
  items: T[]
  row: (item: T, index: number) => ReactNode
  empty?: ReactNode
  size?: number
}) {
  const [current, set] = useState(0)
  const max = Math.ceil(items.length / size)
  const index = Math.max(0, Math.min(current, max - 1))
  function move(n: number) {
    set(n)
    window.scrollTo(0, 0)
  }
  return (
    <>
      {items.length ? (
        items.slice(index * size, index * size + size).map((item, i) => row(item, index * size + i))
      ) : (
        <div className="empty">{empty}</div>
      )}
      {max > 1 && (
        <div className="pages">
          <button className="icon" disabled={!index} onClick={() => move(index - 1)} aria-label="上一页">
            <ChevronLeft />
          </button>
          <select value={index} aria-label="页码" onChange={(e) => move(Number(e.target.value))}>
            {Array.from({ length: max }, (_, i) => (
              <option key={i} value={i}>
                {i + 1} / {max}
              </option>
            ))}
          </select>
          <button
            className="icon"
            disabled={index >= max - 1}
            onClick={() => move(index + 1)}
            aria-label="下一页"
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  )
}
export function Label({ q }: { q: Question }) {
  return (
    <>
      <span className={'badge' + (q.review ? ' amber' : '')}>
        {q.review ? '待核对' : sourceNames[q.type]}
      </span>
      <span>
        {q.paper.replaceAll(' ', '')} · 第 {q.number} 题
      </span>
    </>
  )
}
export function Row({
  q,
  detail,
  extra,
}: {
  q: Question
  detail?: ReactNode
  extra?: ReactNode
}) {
  const { state, toggle, start, stats } = useSite()
  const fav = state.favorites.includes(q.id)
  return (
    <div className="qrow">
      <button className="rowtext" onClick={() => start(q.topic, [q.id])}>
        <div className="meta">
          <Label q={q} />
          <span>{q.topic}</span>
          {stats.latest.has(q.id) && <span className="green">已练习</span>}
          {detail}
        </div>
        <strong>{titleFor(q)}</strong>
      </button>
      {extra}
      <button
        className={'icon star' + (fav ? ' picked' : '')}
        aria-label={fav ? '取消收藏' : '收藏'}
        onClick={() => toggle(q.id)}
      >
        <Star size={18} fill={fav ? 'currentColor' : 'none'} />
      </button>
      <button className="icon" onClick={() => start(q.topic, [q.id])} aria-label="进入练习">
        <ChevronRight />
      </button>
    </div>
  )
}
const selectable = ['全部科目', ...subjects]
const shuffled = <T,>(items: T[]) => {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
export function filterBy(q: Question, text: string) {
  const key = text.toLowerCase().trim()
  return (
    !key ||
    [q.stem, q.topic, q.paper, q.subject, ...q.parts, ...Object.values(q.options)].some((s) =>
      s.toLowerCase().includes(key),
    )
  )
}
export function QuestionBank({ params }: { params: URLSearchParams }) {
  const { questions, stats, start, state, open } = useSite()
  const [subject, setSubject] = useState(params.get('subject') || selectable[0])
  const [topic, setTopic] = useState(params.get('topic') || '')
  const [type, setType] = useState(params.get('type') || '')
  const [year, setYear] = useState('')
  const [status, setStatus] = useState('')
  const [text, setText] = useState(params.get('q') || '')
  const [batch, setBatch] = useState(10)
  const [mode, setMode] = useState('按题练习')
  const topics = unique(questions.map((q) => q.topic))
  const years = unique(questions.map((q) => q.paper.match(/^20\d\d/)?.[0] || '').filter(Boolean))
    .sort()
    .reverse()
  const items = questions.filter(
    (q) =>
      (subject === selectable[0] || subject === q.subject) &&
      (!topic || q.topic === topic) &&
      (!year || q.paper.startsWith(year)) &&
      (!type || type === q.type) &&
      (!status ||
        (status === '待核对'
          ? q.review
          : status === '收藏'
            ? state.favorites.includes(q.id)
            : status === '未练习'
              ? !stats.latest.has(q.id)
              : stats.latest.has(q.id))) &&
      filterBy(q, text),
  )
  const ready = items.filter((q) => !q.review && (type || year || q.type !== 'open_mock'))
  const groups = Object.entries(
    Object.groupBy(
      items.filter((q) => !['original', 'pdf_supplement', 'open_mock'].includes(q.type)),
      (q) => q.paper,
    ),
  ).sort(([a], [b]) => b.localeCompare(a, 'zh-CN'))
  const reset = () => {
    setText('')
    setSubject(selectable[0])
    setType('')
    setTopic('')
    setYear('')
    setStatus('')
  }
  function run(random = false) {
    const group = random ? shuffled(ready) : ready
    start(
      topic || (subject === selectable[0] ? '综合练习' : subject),
      group.slice(0, batch).map((q) => q.id),
    )
  }
  return (
    <>
      <Heading
        title="题库练习"
        desc={'收录 ' + format(questions.length) + ' 道题 · 历年试题、回忆版、章节补充、原创与模拟题'}
      >
        <button className="outline" onClick={() => open({ kind: 'resume' })}>
          <History />
          练习记录
        </button>
      </Heading>
      <div className="panel filters">
        <div className="between">
          <Tabs labels={selectable} current={subject} change={setSubject} />
          <SearchBox value={text} onChange={setText} placeholder="搜索题干、题目或选项" />
        </div>
        <div className="actions">
          <select aria-label="知识专题" value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="">全部专题</option>
            {topics.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select aria-label="年份" value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="">全部年份</option>
            {years.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select aria-label="来源" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">全部来源</option>
            {Object.entries(sourceNames).map(([v, t]) => (
              <option value={v} key={v}>
                {t}
              </option>
            ))}
          </select>
          <select aria-label="练习状态" value={status} onChange={(e) => setStatus(e.target.value)}>
            {['', '待核对', '未练习', '已练习', '收藏'].map((t) => (
              <option key={t} value={t}>
                {t || '全部状态'}
              </option>
            ))}
          </select>
          <button className="link" onClick={reset}>
            清空筛选
          </button>
        </div>
      </div>
      <div className="panel results">
        <div className="between">
          <Tabs labels={['按题练习', '历年试卷', '专题覆盖']} current={mode} change={setMode} />
          {mode === '按题练习' && (
            <div className="actions">
              <select aria-label="题量" value={batch} onChange={(e) => setBatch(Number(e.target.value))}>
                {[5, 10, 15, 20, 30, 50, 75].map((n) => (
                  <option key={n} value={n}>
                    {n} 题
                  </option>
                ))}
              </select>
              <button className="outline" disabled={!ready.length} onClick={() => run(true)}>
                <Shuffle />
                随机
              </button>
              <button className="primary" disabled={!ready.length} onClick={() => run()}>
                顺序练习
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
        {mode === '按题练习' ? (
          <>
            <p className="sub">
              共 {format(items.length)} 道 · 批量练习排除待核对题{!type && !year ? '，默认排除模拟题' : ''}
              ，回忆版不计入正确率
            </p>
            <Paged
              items={items}
              key={[text, subject, topic, year, type, status].join()}
              row={(q) => <Row q={q} key={q.id} />}
            />
          </>
        ) : mode === '历年试卷' ? (
          <>
            <p className="sub">按筛选结果组卷，含回忆版。部分场次资料不全，题数以实际收录为准。</p>
            <Paged
              key={[subject, topic, year].join()}
              items={groups}
              row={([title, group]) => {
                const items = group!.filter((q) => !q.review).sort((a, b) => a.number - b.number)
                return (
                  <div className="listrow" key={title}>
                    <FileText />
                    <div>
                      <strong>{title}</strong>
                      <p>
                        可练 {items.length} 道 · 已做 {items.filter((q) => stats.latest.has(q.id)).length}{' '}
                        道{items.some((q) => q.type === 'open_exam_recall') ? ' · 含回忆题' : ''}
                      </p>
                    </div>
                    <button
                      className="outline"
                      disabled={!items.length}
                      onClick={() =>
                        start(
                          title,
                          items.map((q) => q.id),
                        )
                      }
                    >
                      开始练习
                    </button>
                  </div>
                )
              }}
            />
          </>
        ) : (
          <>
            <p className="sub">按现有资料自动归类，按题目指纹去重统计。分类仅供检索。</p>
            {topics.map((t) => {
              const list = items.filter((q) => q.topic === t)
              const count = unique(list.map((q) => q.fp)).length
              return (
                <div className="listrow" key={t}>
                  <div>
                    <strong>{t}</strong>
                    <p>
                      独立题 {count} · 已练 {list.filter((q) => stats.latest.has(q.id)).length} · 待核对{' '}
                      {list.filter((q) => q.review).length} · 缺解析{' '}
                      {list.filter((q) => !q.explanation).length}
                    </p>
                  </div>
                  <button
                    className="link"
                    disabled={!count}
                    onClick={() => {
                      setTopic(t)
                      setMode('按题练习')
                      window.scrollTo(0, 0)
                    }}
                  >
                    查看题目
                    <ChevronRight size={16} />
                  </button>
                </div>
              )
            })}
          </>
        )}
      </div>
    </>
  )
}
export function Review() {
  const { stats, state, map, start, open } = useSite()
  const [tab, setTab] = useState(stats.due.length ? '今日到期' : '待复习')
  const tabs = ['今日到期', '待复习', '历史错题', '猜答题', '收藏夹', '我的笔记']
  const lists = [
    stats.due.map((a) => a.id),
    stats.review.map((a) => a.id),
    unique(state.history.filter((a) => a.correct === false).map((a) => a.id)).reverse(),
    unique(state.history.filter((a) => a.guess).map((a) => a.id)).reverse(),
    state.favorites,
    Object.keys(state.notes).filter((k) => state.notes[k]),
  ]
  const ids = lists[tabs.indexOf(tab)].filter((id) => map.has(id))
  return (
    <>
      <Heading
        title="错题本"
        desc="答错或标记猜答后，按 1、3、7、14 天的间隔复习。连续四次独立答对后移出待复习。"
      >
        <button className="outline" onClick={() => open({ kind: 'resume' })}>
          <History />
          练习记录
        </button>
      </Heading>
      <div className="panel results">
        <Tabs labels={tabs} current={tab} change={setTab} />
        <div className="between review-top">
          <p className="sub">
            {tab} · {ids.length} 道
          </p>
          <button className="primary" disabled={!ids.length} onClick={() => start(tab, ids.slice(0, 20))}>
            复习 {Math.min(ids.length, 20)} 题<ArrowRight />
          </button>
        </div>
        <Paged
          key={tab}
          items={ids}
          row={(id) => {
            const q = map.get(id)!
            const linked = itemsForQuestion(q)[0]
            return (
              <div key={id}>
                <Row
                  q={q}
                  detail={stats.latest.get(id)?.due && <span>复习日 {stats.latest.get(id)?.due}</span>}
                  extra={
                    linked && (
                      <button
                        className="link em-row-jump"
                        title={'回到考点：' + linked.name}
                        onClick={() => go('map?item=' + linked.index)}
                      >
                        回考点
                      </button>
                    )
                  }
                />
                {tab === '我的笔记' && <div className="smallbox pre">{state.notes[id]}</div>}
              </div>
            )
          }}
          empty={
            <>
              <BookMarked size={34} />
              这里暂时没有题目
              <button className="outline" onClick={() => browse()}>
                去题库练习
              </button>
            </>
          }
        />
      </div>
    </>
  )
}
export function Mocks() {
  const { questions, state, start, open } = useSite()
  const [selected, select] = useState('综合知识')
  const [minutes, setMinutes] = useState(120)
  const n = subjects.indexOf(selected)
  const [paper, setPaper] = useState(0)
  const [chosen, choose] = useState<string[]>([])
  const group = (num: number) =>
    questions
      .filter((q) => q.paper.startsWith('2026-模拟卷' + num + ' ') && q.subject === selected)
      .sort((a, b) => a.number - b.number)
  const target = [75, 3, 1][n]
  return (
    <>
      <Heading
        title="模拟考试"
        desc="7 套独立模拟卷，按科目计时。时长与选答规则为练习预设，可按需调整时长。"
      >
        <button className="outline" onClick={() => open({ kind: 'resume' })}>
          <History />
          考试记录
        </button>
      </Heading>
      <div className="panel filters between">
        <Tabs
          labels={subjects}
          current={selected}
          change={(v) => {
            select(v)
            setMinutes(v === '案例分析' ? 90 : 120)
          }}
        />
        <label className="actions">
          <Timer size={17} />
          考试时长
          <input
            type="number"
            min="1"
            max="300"
            value={minutes || ''}
            onChange={(e) => setMinutes(Number(e.target.value))}
          />
          分钟
        </label>
      </div>
      <div className="mock-grid">
        {Array.from({ length: 7 }, (_, i) => {
          const title = '2026 模拟卷 ' + (i + 1) + ' · ' + selected
          const last = state.sessions.find((s) => s.name === title && s.end)
          return (
            <div key={title} className={'panel mock tone' + (i % 3)}>
              <div className="between">
                <span className="tile">
                  <FileText size={24} />
                </span>
                <span className="sub">{last ? (last.finished ? '已交卷' : '进行中') : '未开始'}</span>
              </div>
              <h2>{title}</h2>
              <p>
                {['75 道单选 · 自动判分', '5 选 3 · 第一题必答', '4 选 1 · 独立写作'][n]} · {minutes} 分钟
              </p>
              <div className="actions">
                <button
                  className="primary"
                  disabled={!Number.isInteger(minutes) || minutes < 1 || minutes > 300}
                  onClick={() => {
                    setPaper(i + 1)
                    choose(n === 1 ? [group(i + 1)[0].id] : [])
                  }}
                >
                  {last ? '重新模拟' : '开始模拟'}
                  <ArrowRight />
                </button>
                {last && (
                  <button className="link" onClick={() => practice(last.key)}>
                    {last.finished ? '查看结果' : '继续考试'}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {paper > 0 && (
        <MockDialog close={() => setPaper(0)} title={'2026 模拟卷 ' + paper + ' · ' + selected}>
          <p className="sub">
            {n ? '请选择 ' + target + ' 道题，交卷后查看参考要点。' : '共 75 道单选，交卷前不显示答案。'}
            倒计时 {minutes} 分钟，离开页面仍然计时，到期自动结算。
          </p>
          {n !== 0 &&
            group(paper).map((q, i) => (
              <label className="choice-line" key={q.id}>
                <input
                  type={n === 2 ? 'radio' : 'checkbox'}
                  checked={chosen.includes(q.id)}
                  disabled={n === 1 && i === 0}
                  onChange={() =>
                    choose(
                      n === 2
                        ? [q.id]
                        : chosen.includes(q.id)
                          ? chosen.filter((id) => id !== q.id)
                          : [...chosen, q.id],
                    )
                  }
                />
                {titleFor(q).slice(0, 62)}…
              </label>
            ))}
          <button
            className="primary full"
            disabled={!!n && chosen.length !== target}
            onClick={() =>
              start(
                '2026 模拟卷 ' + paper + ' · ' + selected,
                group(paper)
                  .filter((q) => !n || chosen.includes(q.id))
                  .map((q) => q.id),
                { end: Date.now() + minutes * 60000, limit: minutes },
              )
            }
          >
            确认并开始计时
            <ArrowRight />
          </button>
        </MockDialog>
      )}
    </>
  )
}
function MockDialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="panel box">
        <div className="between">
          <h2>{title}</h2>
          <button className="link" onClick={close}>
            取消
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
export function Library() {
  const { cards, files, open, state, setState } = useSite()
  const [tab, setTab] = useState('知识专题')
  const [text, setText] = useState('')
  const term = text.trim().toLowerCase()
  const list = cards.filter((c) => c.group === tab && (c.title + c.body).toLowerCase().includes(term))
  return (
    <>
      <Heading title="知识库" desc={'28 个知识专题 · 案例模板与论文范文 · ' + files.length + ' 份本地 PDF'}>
        <button className="outline" onClick={() => open({ kind: 'card', id: 38 })}>
          来源与授权
        </button>
      </Heading>
      <div className="panel filters">
        <Tabs
          labels={['知识专题', '补充讲义', '案例模板', '论文指南', '论文范文', '原始 PDF', '项目素材']}
          current={tab}
          change={(v) => {
            setTab(v)
            setText('')
          }}
        />
        {tab !== '项目素材' && (
          <SearchBox
            value={text}
            onChange={setText}
            placeholder={tab === '原始 PDF' ? '搜索文件名' : '搜索标题或正文'}
          />
        )}
      </div>
      {tab === '项目素材' ? (
        <Panel title="我的项目素材">
          <p className="sub">只记录自己参与过的项目。此处内容独立保存在本机，AI 分析不读取素材库。</p>
          <textarea
            rows={15}
            value={state.material}
            placeholder={'项目背景与团队规模\n我的职责和关键决策\n备选方案、取舍与风险\n真实可核实的效果'}
            onChange={(e) => setState((s) => ({ ...s, material: e.target.value }))}
          />
        </Panel>
      ) : tab === '原始 PDF' ? (
        <div className="panel">
          <Paged
            items={files.filter((f) => f.toLowerCase().includes(term))}
            key={text}
            row={(f) => (
              <a className="listrow" key={f} href={asset('output/pdf/' + f)} target="_blank" rel="noreferrer">
                <FileText />
                <div>{f}</div>
                <ChevronRight />
              </a>
            )}
          />
        </div>
      ) : list.length ? (
        <div className="mock-grid">
          {list.map((c) => (
            <button
              key={c.id}
              className="panel library-item"
              onClick={() => open({ kind: 'card', id: c.id })}
            >
              <div className="between">
                <span className="badge">K{String(c.id).padStart(2, '0')}</span>
                <BookOpen size={19} />
              </div>
              <h2>{c.title}</h2>
              <p>
                {c.body
                  .replace(/[#>\-*|]/g, '')
                  .trim()
                  .slice(0, 70)}
              </p>
            </button>
          ))}
        </div>
      ) : (
        <div className="empty">没有匹配的资料</div>
      )}
    </>
  )
}
