import { createRoot } from 'react-dom/client'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Search, Settings, Menu, X, Sparkles } from 'lucide-react'
import { Site, request, practice, asset, STATIC_MODE, type DialogState } from './context'
import {
  daily,
  day,
  initial,
  report,
  settle,
  type Study,
  type Bank,
  type Config,
  type Task,
  type Session,
} from './study'
import { Home } from './Home'
import { Library, QuestionBank, Review, Mocks } from './Library'
import { PlanPage, Dialogs } from './Dialogs'
import { Workspace } from './Workspace'
import { ExamInfo } from './ExamInfo'
import { ExamMap } from './ExamMap'
import './style.css'

type Snapshot = { state?: Study; config: Config; version: number }
const links = [
  ['home', '学习首页'],
  ['map', '考试内容'],
  ['bank', '题库练习'],
  ['mocks', '模拟考试'],
  ['review', '错题本'],
  ['plan', '学习计划'],
  ['library', '知识库'],
  ['info', '报考资讯'],
]

function usePersistence(state: Study, initialVersion: number) {
  const version = useRef(initialVersion)
  const pending = useRef<Study | null>(null)
  const inFlight = useRef(false)
  const first = useRef(true)
  const [error, setError] = useState('')
  const drain = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    while (pending.current) {
      const data: Study = pending.current
      pending.current = null
      try {
        version.current = (
          await request<{ version: number }>('state', { version: version.current, state: data }, 'PUT')
        ).version
        setError('')
      } catch (err) {
        pending.current ??= data
        setError((err as Error).message)
        break
      }
    }
    inFlight.current = false
  }, [])
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    pending.current = state
    const timer = setTimeout(drain, 110)
    return () => clearTimeout(timer)
  }, [state, drain])
  useEffect(() => {
    const flush = () => {
      if (document.hidden) void drain()
    }
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current || inFlight.current) {
        void drain()
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('visibilitychange', flush)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('visibilitychange', flush)
    }
  }, [drain])
  return { error, drain }
}
function App({ bank, snapshot }: { bank: Bank; snapshot: Snapshot }) {
  const [state, setState] = useState<Study>(snapshot.state || initial(day()))
  const [today, setToday] = useState(day())
  const [config, setConfig] = useState(snapshot.config)
  const [hash, setHash] = useState(location.hash)
  const [menu, setMenu] = useState(false)
  const [dialog, open] = useState<DialogState | null>(null)
  const [notice, toast] = useState('')
  const { error, drain } = usePersistence(state, snapshot.version)
  const [path, query] = hash.slice(2).split('?')
  const [route = 'home', key] = path.split('/')
  const page = route || 'home'
  const map = useMemo(() => new Map(bank.questions.map((q) => [q.id, q])), [bank])
  useEffect(() => {
    const ends = state.sessions.filter((s) => s.end && !s.finished).map((s) => s.end!)
    if (!ends.length) return
    const expire = () => {
      const now = Date.now()
      if (now >= Math.min(...ends)) {
        setState((st) => settle(st, map, now))
        toast('时间到，试卷已自动提交。')
      }
    }
    const timer = setTimeout(expire, Math.max(0, Math.min(...ends) - Date.now()))
    document.addEventListener('visibilitychange', expire)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', expire)
    }
  }, [state.sessions, map])
  const stats = useMemo(() => report(state, map, today), [state.history, map, today])
  const tasks = useMemo(
    () => daily(state, bank.questions, stats, today),
    [state.plan, state.sessions, stats, today],
  )
  useEffect(() => {
    const update = () => {
      setHash(location.hash)
      open(null)
      setMenu(false)
      window.scrollTo(0, 0)
    }
    const search = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        open({ kind: 'search' })
      }
    }
    const interval = setInterval(() => setToday(day()), 20000)
    window.addEventListener('hashchange', update)
    window.addEventListener('keydown', search)
    return () => {
      clearInterval(interval)
      window.removeEventListener('hashchange', update)
      window.removeEventListener('keydown', search)
    }
  }, [])
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => toast(''), 2600)
    return () => clearTimeout(t)
  }, [notice])
  function start(name: string, ids: string[], options: Partial<Session> = {}) {
    if (!ids.length) {
      toast('当前没有可开始的题目')
      return
    }
    const session: Session = {
      key: crypto.randomUUID(),
      name,
      ids,
      index: 0,
      answers: {},
      guesses: [],
      started: Date.now(),
      ...options,
    }
    setState((s) => ({ ...s, sessions: [session, ...s.sessions] }))
    open(null)
    practice(session.key)
  }
  function run(t: Task) {
    if (t.session) practice(t.session.key)
    else start(t.title, t.ids, { dayTask: t.id })
  }
  function toggle(id: string) {
    setState((s) => ({
      ...s,
      favorites: s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [id, ...s.favorites],
    }))
  }
  const activeSession = state.sessions.find((t) => t.key === key)
  return (
    <Site.Provider
      value={{
        ...bank,
        state,
        setState,
        config,
        setConfig,
        today,
        map,
        tasks,
        stats,
        open,
        start,
        run,
        toggle,
        toast,
      }}
    >
      <header>
        <div className="shell bar">
          <a className="brand" href="#/home">
            <img src={asset('logo.svg')} alt="" />
            ArchPrep
          </a>
          <nav className={menu ? 'shown' : ''}>
            {links.map(([p, title]) => (
              <a
                key={p}
                href={'#/' + p}
                className={page === p ? 'active' : ''}
                onClick={() => setMenu(false)}
              >
                {title}
                {p === 'review' && !!stats.due.length && <i />}
              </a>
            ))}
          </nav>
          <div className="tools">
            <button
              className="icon"
              title="搜索题目或知识卡（⌘K）"
              aria-label="搜索"
              onClick={() => open({ kind: 'search' })}
            >
              <Search />
            </button>
            <button
              className="icon"
              aria-label="AI 设置"
              title="AI 设置"
              onClick={() => open({ kind: 'settings' })}
            >
              <Settings />
            </button>
            <span className="bar-divider" />
            <button
              className="avatar"
              title="个人中心"
              aria-label="个人中心"
              onClick={() => open({ kind: 'profile' })}
            />
            <button className="icon mobile" aria-label="菜单" onClick={() => setMenu(!menu)}>
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        {page === 'study' && activeSession ? (
          <Workspace key={key} session={activeSession} />
        ) : page === 'map' ? (
          <ExamMap key={hash} params={new URLSearchParams(query)} />
        ) : page === 'bank' ? (
          <QuestionBank key={hash} params={new URLSearchParams(query)} />
        ) : page === 'mocks' ? (
          <Mocks />
        ) : page === 'review' ? (
          <Review />
        ) : page === 'plan' ? (
          <PlanPage />
        ) : page === 'library' ? (
          <Library />
        ) : page === 'info' ? (
          <ExamInfo />
        ) : (
          <Home />
        )}
      </main>
      <footer className="shell">
        <span>ArchPrep · 系统架构设计师备考</span>
        <button onClick={() => open({ kind: 'card', id: 38 })}>资料来源与授权</button>
        <button onClick={() => open({ kind: 'settings' })}>
          <Sparkles size={13} />
          {config.provider === 'local' ? '本地语义分析' : config.model}
        </button>
      </footer>
      {dialog && <Dialogs key={dialog.kind} d={dialog} />}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="toast warning" role="alert">
          进度未保存 · {error} <button onClick={drain}>重试</button>
        </div>
      )}
    </Site.Provider>
  )
}
document.documentElement.style.setProperty('--mountains', `url("${asset('mountains.png')}")`)
const root = createRoot(document.getElementById('root')!)
root.render(
  <div className="splash">
    <img src={asset('logo.svg')} alt="" />
    ArchPrep
  </div>,
)
Promise.all([request<Bank>('bank'), request<Snapshot>('state')])
  .then(([bank, snapshot]) => root.render(<App bank={bank} snapshot={snapshot} />))
  .catch(() =>
    root.render(
      <div className="empty">
        {STATIC_MODE ? '题库加载失败，请检查网络后重新加载。' : '题库加载失败，请确认本机服务运行中。'}
        <button className="primary" onClick={() => location.reload()}>
          重新加载
        </button>
      </div>,
    ),
  )
