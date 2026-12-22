import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Download,
  Upload,
  History,
  Settings,
  ShieldCheck,
  Sparkles,
  SlidersHorizontal,
  BookOpen,
  ArrowUpRight,
} from 'lucide-react'
import {
  useSite,
  go,
  practice,
  browse,
  Panel,
  LinkButton,
  Heading,
  Modal,
  request,
  Article,
  asset,
  STATIC_MODE,
  type Analysis,
  type DialogState,
} from './context'
import {
  day,
  weekday,
  weeks,
  shift,
  difference,
  unique,
  percent,
  schedule,
  daily,
  type Plan,
  type Config,
} from './study'
import { Tasks, Metrics } from './Home'
import { SearchBox, filterBy, Row, Paged } from './Library'
import { SYLLABUS_ITEMS, itemsForCard } from './syllabus'

function PlanEditor() {
  const { state, setState, today, questions, open } = useSite()
  const [p, set] = useState(state.plan)
  function patch(delta: Partial<Plan>) {
    set({ ...p, ...delta })
  }
  const options = unique(
    questions
      .filter(
        (q) => q.card && q.answer && q.type !== 'open_mock' && !q.review && q.type !== 'open_exam_recall',
      )
      .map((q) => q.card),
  )
  return (
    <Modal title="调整学习计划">
      <div className="form">
        <label>
          目标考试日
          <input
            type="date"
            min={today}
            max={shift(today, 1500)}
            value={p.target}
            onChange={(e) => patch({ target: e.target.value })}
          />
        </label>
        <p className="sub">默认按 2027 年 5 月 22 日安排，具体考试日期以官方通知为准。</p>
        <div>
          <h4>每日学习时长</h4>
          <div className="choices">
            {[15, 30, 45, 60, 90].map((n) => (
              <button
                className={p.minutes === n ? 'selected' : ''}
                key={n}
                onClick={() => patch({ minutes: n })}
              >
                {n} 分钟
              </button>
            ))}
          </div>
        </div>
        <div>
          <h4>每周学习日</h4>
          <div className="choices">
            {weeks.map((v, i) => (
              <button
                key={v}
                className={p.week.includes(i) ? 'selected' : ''}
                onClick={() =>
                  patch({ week: p.week.includes(i) ? p.week.filter((w) => w !== i) : [...p.week, i] })
                }
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        <label>
          专项重点
          <select value={p.focus} onChange={(e) => patch({ focus: Number(e.target.value) })}>
            <option value={0}>按阶段轮换 · 优先薄弱考点</option>
            {options.map((k) => (
              <option key={k} value={k}>
                {questions.find((q) => q.card === k)?.topic}
              </option>
            ))}
          </select>
        </label>
        <label>
          主观题安排
          <select value={p.writing} onChange={(e) => patch({ writing: e.target.value })}>
            {['交替练习', '案例分析', '论文'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <button
          className="primary full"
          disabled={!(p.target >= today && p.target <= shift(today, 1500) && p.week.length)}
          onClick={() => {
            setState((s) => ({ ...s, plan: { ...p, start: s.plan.target < today ? today : p.start } }))
            open(null)
          }}
        >
          保存计划
          <Check />
        </button>
      </div>
    </Modal>
  )
}
export function PlanPage() {
  const { state, setState, questions, today, tasks, stats, open } = useSite()
  const p = state.plan
  const { phase, ranges } = schedule(p, today)
  const days = Math.max(0, difference(p.target, today))
  const [week, set] = useState(0)
  const base = shift(today, week * 7)
  const planned = (state.plannedItems || []).filter((x) => SYLLABUS_ITEMS[x.itemId])
  return (
    <>
      <Heading
        title="学习计划"
        desc={
          '目标日期 ' +
          p.target +
          '（暂定） · 剩余 ' +
          days +
          ' 天 · 每周 ' +
          p.week.length +
          ' 天 · 每天 ' +
          p.minutes +
          ' 分钟'
        }
      >
        <button className="outline" onClick={() => go('info')}>
          报考资讯
          <ArrowUpRight size={15} />
        </button>
        <button className="primary" onClick={() => open({ kind: 'plan' })}>
          <SlidersHorizontal />
          调整计划
        </button>
      </Heading>
      <div className="plan-grid">
        <div className="stack">
          {p.week.includes(weekday(today)) && <Tasks list={tasks} />}
          {planned.length > 0 && (
            <Panel
              title={
                <>
                  已加入的考点
                  <span className="badge">{planned.length}</span>
                </>
              }
              action={<LinkButton onClick={() => go('map')}>考试内容</LinkButton>}
            >
              {planned.map((entry) => {
                const it = SYLLABUS_ITEMS[entry.itemId]
                return (
                  <div className="listrow" key={it.id}>
                    <span className="badge">{it.subject}</span>
                    <div>
                      <strong>{it.name}</strong>
                      <p>
                        预计安排：{entry.targetDate} · {it.bookRef}
                      </p>
                    </div>
                    <div className="actions">
                      <button className="link" onClick={() => go('map?item=' + it.index)}>
                        查看考点
                      </button>
                      <button
                        className="link"
                        onClick={() =>
                          setState((s) => ({
                            ...s,
                            plannedItems: (s.plannedItems || []).filter((x) => x.itemId !== it.index),
                          }))
                        }
                      >
                        移除
                      </button>
                    </div>
                  </div>
                )
              })}
            </Panel>
          )}
          <Panel
            title="每日安排"
            action={
              <div className="actions">
                <button className="link" disabled={week === 0} onClick={() => set(week - 1)}>
                  上周
                </button>
                <button className="link" onClick={() => set(0)}>
                  今天
                </button>
                <button className="link" disabled={shift(base, 7) > p.target} onClick={() => set(week + 1)}>
                  下周
                </button>
              </div>
            }
          >
            <p className="sub">根据学习日和薄弱项滚动更新，模拟卷可在模考页单独安排。</p>
            {weeks.map((_, i) => {
              const d = shift(base, i)
              if (d > p.target) return null
              const list = d === today ? tasks : daily(state, questions, stats, d)
              const rest = !p.week.includes(weekday(d))
              return (
                <div className="listrow" key={d}>
                  <span className={today === d ? 'badge' : 'sub'}>
                    {d.slice(5)} 周{weeks[weekday(d)]}
                  </span>
                  <div>
                    {rest ? (
                      '休息日'
                    ) : (
                      <>
                        <strong>{list[1].title}</strong>
                        <p>
                          {list[0].title} · {list[2].title}
                        </p>
                      </>
                    )}
                  </div>
                  <span className="sub">{rest ? '' : p.minutes + ' 分钟'}</span>
                </div>
              )
            })}
          </Panel>
        </div>
        <div className="stack">
          <Panel title="备考阶段">
            <div className="phases">
              {ranges.map((r) => (
                <div key={r.title} className={r === phase ? 'now' : ''}>
                  <strong>
                    {r.title}
                    {r === phase && <span className="badge">当前</span>}
                  </strong>
                  <small>
                    {r.from} — {r.to}
                  </small>
                  <p>{r.detail}</p>
                </div>
              ))}
            </div>
            <button className="outline full" onClick={() => go('mocks')}>
              前往模拟考试
              <ArrowRight />
            </button>
          </Panel>
        </div>
      </div>
    </>
  )
}
const defaults: Record<string, Config> = {
  local: { provider: 'local' },
  openai: {
    provider: 'openai',
    model: 'gpt-4.1-mini',
    longModel: 'gpt-4.1-mini',
    url: 'https://api.openai.com/v1',
  },
  deepseek: {
    provider: 'deepseek',
    model: 'deepseek-chat',
    longModel: 'deepseek-chat',
    url: 'https://api.deepseek.com',
  },
  custom: { provider: 'custom', model: '', longModel: '', url: 'http://127.0.0.1:11434/v1' },
}
const names: Record<string, string> = {
  local: STATIC_MODE ? '离线本地分析（浏览器）' : '本地语义模型 · BGE',
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
  custom: '自定义兼容接口',
}
function SettingsDialog() {
  const { config, setConfig, open, toast } = useSite()
  const [c, set] = useState(config)
  const [secret, key] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const local = c.provider === 'local'
  async function save(action = 'save') {
    setBusy(true)
    setError('')
    try {
      const res = await request<Config>('config', { config: c, key: secret, action })
      setConfig(res)
      open(null)
      toast(action === 'remove' ? '已删除该服务的密钥' : local ? '已启用本地分析' : '连接成功，已保存设置')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={
        <>
          <Sparkles />
          AI 分析设置
        </>
      }
    >
      <div className="form">
        <label>
          分析服务
          <select
            value={c.provider}
            onChange={(e) => {
              const id = e.target.value
              set(id === config.provider ? config : defaults[id])
              key('')
              setError('')
            }}
          >
            {Object.entries(names).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {local ? (
          <div className="smallbox">
            <h3>
              <ShieldCheck size={18} />
              离线分析
            </h3>
            <p>
              {STATIC_MODE
                ? '在浏览器本地离线匹配关联知识卡与参考要点，无需密钥。需要生成式讲题或长文反馈时，可切换到支持跨域的模型接口。'
                : '中文语义模型在本机匹配关联知识和作答要点，无需密钥。讲解摘自题库。需要生成式讲题或长文反馈时，可切换到模型接口。'}
            </p>
          </div>
        ) : (
          <>
            <label>
              接口地址
              <input
                value={c.url}
                readOnly={c.provider !== 'custom'}
                onChange={(e) => {
                  set({ ...c, url: e.target.value })
                  key('')
                }}
              />
            </label>
            <label>
              日常讲题模型
              <input
                value={c.model}
                placeholder="填写模型名称"
                onChange={(e) => set({ ...c, model: e.target.value })}
              />
            </label>
            <label>
              案例与论文模型
              <input
                value={c.longModel}
                placeholder="留空使用日常模型"
                onChange={(e) => set({ ...c, longModel: e.target.value })}
              />
            </label>
            <label>
              API Key
              <input
                type="password"
                autoComplete="off"
                placeholder={c.provider === 'custom' ? '本机接口可留空' : '留空使用该服务已保存的密钥'}
                value={secret}
                onChange={(e) => key(e.target.value)}
              />
            </label>
            <p className="sub">
              {STATIC_MODE
                ? '密钥仅保存在当前浏览器本地，不上传至任何第三方服务器；接口需支持浏览器 CORS。外部服务可能产生费用。'
                : '密钥只存入系统钥匙串。保存前会发送连接测试，分析前可预览发送内容。外部服务可能产生费用。'}
            </p>
            {c.provider === config.provider && c.url === config.url && (
              <button className="link bad" disabled={busy} onClick={() => save('remove')}>
                删除此服务密钥并恢复本地分析
              </button>
            )}
          </>
        )}
        {error && <div className="caution">{error}</div>}
        <button className="primary full" disabled={busy} onClick={() => save()}>
          {busy ? '正在连接…' : local ? '使用本地分析' : '测试连接并保存'}
        </button>
      </div>
    </Modal>
  )
}
function AiDialog({ data }: { data: Analysis }) {
  const { config, map, open, cards, stats, state } = useSite()
  const [text, setText] = useState(data.text || '')
  const [result, setResult] = useState('')
  const [cached, cache] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const q = map.get(data.id || '')
  const local = config.provider === 'local'
  const report = data.kind === 'report'
  const subject = q && !q.answer && data.kind === 'explain'
  const card =
    cards.find((c) => c.id === (report ? data.card : q?.card)) ||
    cards[q?.subject === '论文' ? 16 : q?.subject === '案例分析' ? 15 : 0]
  async function analyze() {
    setErr('')
    setBusy(true)
    try {
      const weak = stats.weak
      const focusId = stats.all.findLast(
        (a) => map.get(a.id)?.card === weak?.card && (a.guess || a.correct === false),
      )?.id
      const extra =
        local && report
          ? {
              minutes: state.plan.minutes,
              due: stats.due.length,
              focus: weak ? [weak.total, weak.right, weak.unsure] : undefined,
              focusId,
            }
          : {}
      const r = await request<{ content: string; cached: boolean }>('analyze', {
        ...data,
        ...extra,
        text,
        provider: config.provider,
        url: config.url,
      })
      setResult(r.content)
      cache(r.cached)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    if (local) void analyze()
  }, [])
  return (
    <Modal
      wide
      title={
        <>
          <Sparkles size={21} />
          {report
            ? 'AI 学情分析'
            : data.kind === 'hint'
              ? '解题提示'
              : subject
                ? 'AI 作答点评'
                : 'AI 题目解析'}
        </>
      }
    >
      <div className="between">
        <span className="badge">
          {names[config.provider]}
          {cached ? ' · 已缓存' : ''}
        </span>
        <button className="link" onClick={() => open({ kind: 'settings' })}>
          <Settings size={15} />
          分析设置
        </button>
      </div>
      {busy ? (
        <div className="empty">
          <Sparkles className="pulse" />
          {local ? '正在匹配知识点…' : '模型分析中…'}
        </div>
      ) : result ? (
        <>
          <Article text={result} />
          <div className="actions">
            <button className="outline" onClick={() => open({ kind: 'card', id: card.id })}>
              <BookOpen />K{card.id} 关联知识
            </button>
            {report && (
              <button
                className="primary"
                onClick={() => {
                  open(null)
                  browse({ topic: stats.weak?.name || '系统质量属性与架构评估' })
                }}
              >
                去专项练习
                <ArrowRight />
              </button>
            )}
          </div>
          <p className="sub">结果仅供复习，不能替代标准答案或官方评分。</p>
        </>
      ) : (
        <>
          {err && <div className="caution">{err}</div>}
          {!local && (
            <>
              <p>将发送至 {config.url}，仅包含以下资料。不会发送个人素材库、笔记和其他作答。</p>
              {data.summary && <p className="smallbox">{data.summary}</p>}
              {q && (
                <details>
                  <summary>预览题目和资料</summary>
                  <div className="pre">
                    {[
                      q.stem,
                      ...q.parts,
                      ...Object.entries(q.options).map((a) => a.join('. ')),
                      ...(data.kind === 'hint' ? [] : [q.answer, q.explanation]),
                    ].join('\n')}
                  </div>
                </details>
              )}
              <details>
                <summary>
                  知识卡 K{card.id} · {card.title}
                </summary>
                <Article text={card.body.slice(0, 2400)} />
              </details>
              {subject ? (
                <label className="field">
                  将要发送的作答（可删减，不影响原稿）
                  <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
                </label>
              ) : (
                text && <p>我的选择　{text}</p>
              )}
            </>
          )}
          <button className="primary full" onClick={analyze}>
            {local ? '重试' : '确认发送并分析'}
          </button>
        </>
      )}
    </Modal>
  )
}
function SearchDialog() {
  const { questions, cards, open } = useSite()
  const [text, set] = useState('')
  const list = questions.filter((q) => filterBy(q, text))
  return (
    <Modal title="搜索" wide>
      <SearchBox auto value={text} onChange={set} placeholder="搜索题目、选项和知识卡" />
      <div className="actions search-tags">
        {(text ? cards.filter((c) => (c.title + c.body).toLowerCase().includes(text.toLowerCase())) : cards)
          .slice(0, 5)
          .map((c) => (
            <button className="badge" key={c.id} onClick={() => open({ kind: 'card', id: c.id })}>
              {c.title}
            </button>
          ))}
      </div>
      <div className="between">
        <span className="sub">{list.length} 个题目</span>
        <LinkButton
          onClick={() => {
            open(null)
            browse({ q: text })
          }}
        >
          在题库查看
        </LinkButton>
      </div>
      {list.slice(0, 6).map((q) => (
        <Row key={q.id} q={q} />
      ))}
    </Modal>
  )
}
function Profile() {
  const { state, setState, open, toast } = useSite()
  const [name, set] = useState(state.name)
  function backup() {
    const href = URL.createObjectURL(
      new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.href = href
    a.download = 'ArchPrep-' + day() + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  }
  function restore(file: File | undefined) {
    if (!file) return
    file
      .text()
      .then((raw) => {
        const parsed = JSON.parse(raw)
        if (!Array.isArray(parsed?.history) || !Array.isArray(parsed?.sessions) || !parsed?.plan) {
          throw new Error('格式不匹配')
        }
        setState(parsed)
        open(null)
        toast('已恢复学习备份')
      })
      .catch(() => toast('备份文件格式无效，请选择 ArchPrep 导出的 JSON 文件'))
  }
  return (
    <Modal title="个人中心">
      <div className="form">
        <label>
          我的称呼
          <input maxLength={10} value={name} onChange={(e) => set(e.target.value)} />
        </label>
        <button
          className="primary"
          disabled={!name.trim()}
          onClick={() => {
            setState((s) => ({ ...s, name: name.trim() }))
            open(null)
          }}
        >
          保存称呼
        </button>
      </div>
      <button className="listrow full" onClick={() => open({ kind: 'resume' })}>
        <History />
        练习记录
        <ChevronRight />
      </button>
      <button className="listrow full" onClick={() => open({ kind: 'settings' })}>
        <Settings />
        AI 分析设置
        <ChevronRight />
      </button>
      <button className="listrow full" onClick={backup}>
        <Download />
        导出学习备份
        <ChevronRight />
      </button>
      <label className="listrow full" style={{ cursor: 'pointer' }}>
        <Upload />
        导入学习备份
        <ChevronRight />
        <input
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            restore(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </label>
      <p className="sub">
        {STATIC_MODE
          ? '进度保存在当前浏览器本地，换设备时可通过导入/导出备份迁移。备份不包含服务密钥。'
          : '进度保存在本机。备份包含作答、计划、收藏、个人项目与笔记，不包含服务密钥。'}
      </p>
    </Modal>
  )
}
export function Dialogs({ d }: { d: DialogState }) {
  const { state, cards, open, questions, stats } = useSite()
  if (d.kind === 'plan') return <PlanEditor />
  if (d.kind === 'profile') return <Profile />
  if (d.kind === 'search') return <SearchDialog />
  if (d.kind === 'settings') return <SettingsDialog />
  if (d.kind === 'ai') return <AiDialog data={d.data} />
  if (d.kind === 'image')
    return (
      <Modal title="查看题图" wide>
        <img className="zoom" src={asset(d.url)} alt="题图" />
      </Modal>
    )
  if (d.kind === 'card') {
    const c = cards.find((c) => c.id === d.id)!
    const q = questions.find((q) => q.card === c.id)
    const linkedItems = itemsForCard(c.id).slice(0, 3)
    return (
      <Modal title={'K' + c.id + ' · ' + c.title} wide>
        {(q || linkedItems.length > 0) && (
          <div className="actions em-card-modal-bar">
            {q && (
              <button
                className="outline"
                onClick={() => {
                  open(null)
                  browse({ topic: q.topic })
                }}
              >
                练习本专题
                <ArrowUpRight />
              </button>
            )}
            {linkedItems.map((it) => (
              <button
                key={it.id}
                className="outline"
                onClick={() => {
                  open(null)
                  go('map?item=' + it.index)
                }}
              >
                考点地图 · {it.short}
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
        )}
        <Article text={c.body} />
        {d.id < 38 && (
          <button className="link" onClick={() => open({ kind: 'card', id: 38 })}>
            资料来源 · awesome-ruankao · CC BY-SA 4.0
          </button>
        )}
      </Modal>
    )
  }
  if (d.kind === 'report')
    return (
      <Modal title="学习概览">
        <Metrics />
        <p className="sub">
          累计以不同题号统计，正确率按每道计分单选的最近一次作答计算，排除回忆版和待核对题。
        </p>
        <div className="smallbox">{stats.summary}</div>
        {stats.topics.map((t) => (
          <div className="listrow" key={t.name}>
            <div>
              <strong>{t.name}</strong>
              <p>
                答对 {t.right} / {t.total} 道 · 猜答 {t.unsure} 道
              </p>
            </div>
            <button
              className="link green"
              onClick={() => {
                open(null)
                browse({ topic: t.name })
              }}
            >
              {percent(t.right, t.total)}
              <ChevronRight size={16} />
            </button>
          </div>
        ))}
        <button
          className="primary full"
          onClick={() =>
            open({
              kind: 'ai',
              data: {
                kind: 'report',
                summary: stats.summary + ' 每日计划 ' + state.plan.minutes + ' 分钟。',
                card: stats.weak?.card || 2,
              },
            })
          }
        >
          <Sparkles />
          分析我的学情
        </button>
      </Modal>
    )
  return (
    <Modal title="练习记录" wide>
      <Paged
        items={state.sessions}
        empty="开始练习后，进度和历史版本会保存在这里。"
        row={(s) => (
          <div className="listrow" key={s.key}>
            <History />
            <div>
              <strong>{s.name}</strong>
              <p>
                {new Date(s.started).toLocaleString('zh-CN')} · {s.ids.length} 题 ·{' '}
                {s.finished ? '已完成' : s.end && s.end < Date.now() ? '已到时' : '进行中'}
              </p>
            </div>
            <button
              className="outline"
              onClick={() => {
                open(null)
                practice(s.key)
              }}
            >
              {s.finished ? '回顾' : '继续'}
              <ChevronRight />
            </button>
          </div>
        )}
      />
    </Modal>
  )
}
