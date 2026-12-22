import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Boxes,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  FilePenLine,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  PencilLine,
  Flame,
  ChartNoAxesCombined,
} from 'lucide-react'
import { useSite, go, browse, Panel, LinkButton, practice } from './context'
import { subjects, format, weekday, weeks, difference, shift, schedule } from './study'
import type { Task } from './study'
import { SYLLABUS_ITEMS } from './syllabus'

export function Tasks({ list }: { list: Task[] }) {
  const { run, open } = useSite()
  return (
    <Panel
      className="tasks"
      title={
        <>
          今日任务{' '}
          <span className="badge">
            {list.filter((t) => t.done).length} / {list.length}
          </span>
        </>
      }
      action={
        <button className="link" onClick={() => open({ kind: 'plan' })}>
          <SlidersHorizontal size={15} />
          调整计划
        </button>
      }
    >
      {list.map((t, i) => {
        const Icon = [t.title.includes('复习') ? RotateCcw : BookOpen, Boxes, FilePenLine][i]
        return (
          <button className={'task tone' + i} key={t.id} onClick={() => run(t)}>
            <span className="tile">
              <Icon size={24} strokeWidth={1.85} />
            </span>
            <span className="tasktext">
              <strong>{t.title}</strong>
              <span className="meta">
                {t.detail}
                <i />
                {t.ids.length} {t.detail === '段落写作' ? '段' : '题'}
                <i />
                {t.minutes} 分钟
              </span>
            </span>
            <span className={'task-action' + (t.done ? ' done' : '')}>
              {t.done ? (
                <>
                  <Check size={15} />
                  已完成
                </>
              ) : (
                <>
                  {t.session ? '继续' : '开始'}
                  <ChevronRight size={15} />
                </>
              )}
            </span>
          </button>
        )
      })}
    </Panel>
  )
}
export function Metrics() {
  const { stats } = useSite()
  return (
    <div className="metrics">
      {[
        ['累计刷题', format(stats.all.length), '题'],
        ['正确率', stats.accuracy, ''],
        ['连续学习', stats.streak, '天'],
      ].map(([label, num, unit]) => (
        <div key={label}>
          <span>{label}</span>
          <strong>
            {num}
            <small>{unit}</small>
          </strong>
        </div>
      ))}
    </div>
  )
}
function Overview() {
  const { today, stats, open } = useSite()
  const dates = weeks.map((_, i) => shift(today, i - weekday(today)))
  const active = dates.filter((d) => stats.days.includes(d)).length
  return (
    <Panel
      title="学习概览"
      className="overview"
      action={<LinkButton onClick={() => open({ kind: 'report' })}>查看详情</LinkButton>}
    >
      <Metrics />
      <div className="weekhead">
        <strong>本周打卡</strong>
        <span>
          <Flame size={16} strokeWidth={1.8} /> 已学习 {active} 天
        </span>
      </div>
      <div className="week">
        {dates.map((d, i) => (
          <div
            key={d}
            className={(d === today ? 'today ' : '') + (stats.days.includes(d) ? 'active' : '')}
            title={d}
          >
            <span>周{weeks[i]}</span>
            <b>{stats.days.includes(d) ? <Check size={17} /> : d === today ? '今' : Number(d.slice(-2))}</b>
          </div>
        ))}
      </div>
    </Panel>
  )
}

function Drawing({ index }: { index: number }) {
  return (
    <svg
      viewBox="0 0 104 96"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {index === 0 ? (
        <>
          <path d="m9 71 48-23 40 19-49 24Z" fill="currentColor" opacity=".12" />
          {[0, -13, -26].map((y, i) => (
            <g key={y} transform={'translate(0 ' + y + ')'}>
              <path d="m14 61 44-19 36 15-45 21-35-15Z" fill="var(--pale)" />
              <path d="m49 76 43-20v8L49 84z" fill="white" />
              <path d="m13 60 36 16v8L13 68Q9 64 13 60Z" fill="currentColor" fillOpacity=".32" />
              <path d="m13 60 44-20 37 15-45 21Z" fill={i === 2 ? 'var(--tint)' : 'var(--pale)'} />
              <path d="m49 84 45-20M21 57l36 15M55 76l32-15" strokeWidth=".9" />
            </g>
          ))}
          <path d="m42 28 16-7 10 4-16 7Z" fill="white" />
          <path d="m69 54 8-4v14l-4-2-4 5z" fill="currentColor" />
        </>
      ) : index === 1 ? (
        <>
          <path d="m5 72 55-26 38 20-53 26Z" fill="currentColor" opacity=".12" />
          {[
            [5, 47],
            [51, 48],
            [28, 13],
          ].map(([x, y]) => (
            <g key={x} transform={'translate(' + x + ' ' + y + ')'}>
              <path d="m0 10 21-10 21 10-21 11Z" fill="var(--pale)" />
              <path d="m0 10 21 11v22L0 32z" fill="currentColor" fillOpacity=".27" />
              <path d="M21 21 42 10v22L21 43z" fill="var(--tint)" />
              <path d="M5 18l11 6m-11 0 11 6M27 25l9-5" strokeWidth="1.2" />
            </g>
          ))}
          <path d="M9 46V30l13-6m54 0 13 6v15M50 4v6" strokeDasharray="3 3" />
        </>
      ) : (
        <>
          <path d="m7 69 49-27 41 22-51 26Z" fill="currentColor" opacity=".12" />
          <path d="m9 61 46-24 37 19-47 27L9 65z" fill="var(--tint)" />
          <path d="m9 61 46-26 37 20-47 24Z" fill="var(--pale)" />
          <path d="m23 60 24-13m-17 17 29-16m-21 19 19-10m-13 13 12-6" opacity=".75" />
          <path d="M53 60 66 28q7-14 28-23-1 16-7 24l-11 5 8 1-8 11-14 5 8 1Z" fill="var(--tint)" />
          <path d="M50 67Q66 38 87 14M69 37l1-11m-6 19 11-5" />
        </>
      )}
    </svg>
  )
}
function QuickBank() {
  const { questions } = useSite()
  return (
    <Panel
      title="题库速览"
      className="quick"
      action={<LinkButton onClick={() => browse()}>全部题库</LinkButton>}
    >
      <div className="quick-grid">
        {subjects.map((s, i) => (
          <button key={s} className={'subject tone' + i} onClick={() => browse({ subject: s })}>
            <strong>
              {s}
              <ArrowUpRight size={15} />
            </strong>
            <span>{format(questions.filter((q) => q.subject === s).length)} 道</span>
            <Drawing index={i} />
          </button>
        ))}
      </div>
    </Panel>
  )
}
export function Home() {
  const { today, state, tasks, stats, open, run } = useSite()
  const { plan } = state
  const now = new Date(),
    hour = now.getHours()
  const greeting =
    hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
  const remain = difference(plan.target, today)
  const session = state.sessions.find((s) => !s.finished)
  const task = tasks.find((t) => !t.done)
  const rest = !plan.week.includes(weekday(today))
  const { phase } = schedule(plan, today)
  const action = session ? '继续上次练习' : rest ? '自由练习' : task ? '开始今日学习' : '加练一组'
  const message = stats.weak
    ? '「' + stats.weak.name + '」还有提升空间。先复盘错题与猜答题，再做同类题，检查是否真正掌握。'
    : stats.due.length
      ? '有 ' + stats.due.length + ' 道题到期了，试着不看解析重新作答，再对照知识卡复盘。'
      : stats.all.length
        ? '继续练习，关注标记为“猜的”的题。对照解析，尝试用一句话复述判断依据。'
        : '从质量属性场景开始，分清刺激、响应和响应度量。完成练习后，查看你的薄弱考点。'
  return (
    <div className="home">
      <section className="hero">
        <div className="hero-meta">
          <CalendarDays size={16} />
          {now.getMonth() + 1} 月 {now.getDate()} 日&nbsp; 星期{weeks[weekday(today)]}
          <i />
          {phase.title}阶段
        </div>
        <h1>
          {greeting}，{state.name}
        </h1>
        <button
          className="countdown"
          title={'计划目标日 ' + plan.target + '，点击调整'}
          onClick={() => open({ kind: 'plan' })}
        >
          {remain >= 0 ? (
            <>
              距系统架构设计师目标日还有 <b>{remain}</b> 天
            </>
          ) : (
            '本期计划已结束，设置下一个目标'
          )}
          <PencilLine size={14} />
        </button>
        <div className="hero-actions">
          <button
            className="primary"
            onClick={() => (session ? practice(session.key) : !rest && task ? run(task) : browse())}
          >
            {action}
            <ArrowRight size={18} />
          </button>
          <button
            className="hero-map-link"
            onClick={() =>
              state.lastMapItem !== undefined && SYLLABUS_ITEMS[state.lastMapItem]
                ? go('map?item=' + state.lastMapItem)
                : go('map')
            }
          >
            {state.lastMapItem !== undefined && SYLLABUS_ITEMS[state.lastMapItem]
              ? '继续看 · ' + SYLLABUS_ITEMS[state.lastMapItem].short
              : '先看考试内容'}
            <ChevronRight size={15} />
          </button>
          <span>
            <Clock3 size={16} />
            {session ? '已自动保存' : rest ? '今日休息' : '今日计划 ' + plan.minutes + ' 分钟'}
          </span>
        </div>
      </section>
      <div className="home-grid">
        {rest ? (
          <Panel title="今日休息" action={<LinkButton onClick={() => go('plan')}>查看计划</LinkButton>}>
            <div className="empty">
              今天没有必做任务，可以自选专题或复习错题。
              <button className="outline" onClick={() => go('review')}>
                查看错题
              </button>
            </div>
          </Panel>
        ) : (
          <Tasks list={tasks} />
        )}
        <Overview />
        <QuickBank />
        <section className="coach">
          <div className="coach-art" aria-hidden>
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} style={{ inset: i * 6 }} />
            ))}
          </div>
          <h2>
            <Sparkles size={21} fill="currentColor" strokeWidth={1.5} />
            AI 学习助手
          </h2>
          <p>{message}</p>
          <button
            className="coach-btn"
            onClick={() =>
              open({
                kind: 'ai',
                data: {
                  kind: 'report',
                  summary: stats.summary + '每日计划 ' + plan.minutes + ' 分钟。',
                  card: stats.weak?.card || 2,
                },
              })
            }
          >
            <ChartNoAxesCombined size={17} />
            分析我的学情
            <ArrowRight size={15} />
          </button>
        </section>
      </div>
    </div>
  )
}
