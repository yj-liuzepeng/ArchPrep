import { useEffect, useState, useRef } from 'react'
import {
  Clock3,
  ChevronRight,
  ChevronLeft,
  Star,
  Sparkles,
  Check,
  BookOpen,
  Info,
  ArrowRight,
  SquarePen,
  CheckCircle2,
  TriangleAlert,
  History,
} from 'lucide-react'
import { useSite, Article, Back, go, Panel, asset } from './context'
import { type Question, type Session, record, percent, isScored, settle } from './study'
import { itemsForQuestion } from './syllabus'
import { Label } from './Library'

function QuestionText({ text }: { text: string }) {
  return /^### |\*\*|^\|.*\||^```/m.test(text) ? <Article text={text} /> : <div className="pre">{text}</div>
}
function Reference({ q, answer }: { q: Question; answer: string }) {
  const { open, files } = useSite()
  const correct = answer === q.answer
  return (
    <div className="reference">
      <div className="between">
        <h3 className={q.answer && !correct ? 'bad' : 'green'}>
          {q.answer ? (
            <>
              {correct ? <CheckCircle2 size={20} /> : <Info size={20} />}
              {!isScored(q)
                ? '仅供参考'
                : correct
                  ? '回答正确'
                  : answer
                    ? '回答错误'
                    : '未作答'}　参考答案 {q.answer}
            </>
          ) : (
            '参考要点'
          )}
        </h3>
        <button
          className="ai-small"
          onClick={() => open({ kind: 'ai', data: { kind: 'explain', id: q.id, text: answer } })}
        >
          <Sparkles size={16} />
          {!q.answer ? 'AI 点评' : !correct ? '分析错因' : 'AI 解析'}
        </button>
      </div>
      {q.explanation ? (
        <QuestionText text={q.explanation} />
      ) : (
        <p className="sub">该题暂无文字解析，请结合原卷或相关知识卡核对。</p>
      )}
      <div className="actions">
        {q.card > 0 && (
          <button className="link green" onClick={() => open({ kind: 'card', id: q.card })}>
            <BookOpen size={15} /> K{q.card} · 关联知识
          </button>
        )}
        {itemsForQuestion(q)
          .slice(0, 2)
          .map((it) => (
            <button
              className="link"
              key={it.id}
              onClick={() => go('map?item=' + it.index)}
            >
              考点地图 · {it.short}
            </button>
          ))}
        {q.refs.map((r) => {
          const label = `${r.file.split('/').pop()?.split('-试卷')[0].replace('.pdf', '')} p.${r.page}`
          return files.length ? (
            <a
              className="link"
              key={r.file + r.page}
              href={asset(r.file) + '#page=' + r.page}
              target="_blank"
              rel="noreferrer"
            >
              {label}
            </a>
          ) : (
            <span className="sub" key={r.file + r.page}>
              {label}
            </span>
          )
        })}
      </div>
      <p className="sub">来源 · {q.source}</p>
    </div>
  )
}
function Notes({ q }: { q: Question }) {
  const { state, setState } = useSite()
  const versions = state.history.filter((a) => a.id === q.id && a.text)
  return (
    <>
      <details>
        <summary>
          <SquarePen size={17} />
          我的笔记{state.notes[q.id] ? ' · 已记录' : ''}
        </summary>
        <textarea
          rows={4}
          value={state.notes[q.id] || ''}
          onChange={(e) => {
            const value = e.target.value
            setState((s) => ({ ...s, notes: { ...s.notes, [q.id]: value } }))
          }}
          placeholder="写下思路或易错点，自动保存在本机"
        />
      </details>
      {!q.answer && versions.length > 0 && (
        <details>
          <summary>
            <History size={17} />
            历史版本 · {versions.length}
          </summary>
          {versions.toReversed().map((a, i) => (
            <div key={a.session} className="smallbox pre">
              <h4>
                第 {versions.length - i} 版 · {new Date(a.at).toLocaleString('zh-CN')} ·{' '}
                {a.text.trim().length} 字
              </h4>
              {a.text}
            </div>
          ))}
        </details>
      )}
    </>
  )
}
function Meter({ seconds }: { seconds: number }) {
  return (
    <span className={'timer' + (seconds < 300 ? ' bad' : '')}>
      <Clock3 size={16} />
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </span>
  )
}
export function Workspace({ session: s }: { session: Session }) {
  const { state, setState, map, open, toggle, run, start, tasks } = useSite()
  const [summary, setSummary] = useState(!!s.finished)
  const [confirm, setConfirm] = useState(false)
  const [seconds, setSeconds] = useState(
    Math.max(0, Math.ceil(((s.end || Date.now()) - Date.now()) / 1000)),
  )
  const timed = !!s.end && !s.finished
  const current = map.get(s.ids[s.index])
  const attempts = state.history.filter((a) => a.session === s.key)
  const answered = new Map(attempts.map((a) => [a.id, a]))
  const answeredCount = s.end ? Object.values(s.answers).filter((t) => t.trim()).length : attempts.length
  const left = s.ids.length - answeredCount
  const section = useRef<HTMLDivElement>(null)
  function patch(delta: Partial<Session>, ids: string[] = []) {
    setState((st) => {
      const active = st.sessions.find((t) => t.key === s.key)!
      if (active.finished && delta.index === undefined) return st
      if (active.end && !active.finished && active.end <= Date.now()) return settle(st, map, Date.now())
      const session = { ...active, ...delta }
      const seen = new Set(st.history.filter((a) => a.session === s.key).map((a) => a.id))
      const extra = ids
        .filter((id) => !seen.has(id) && map.has(id))
        .map((id) => record(map.get(id)!, session, st.history))
      return {
        ...st,
        sessions: [session, ...st.sessions.filter((t) => t.key !== s.key)],
        history: extra.length ? [...st.history, ...extra] : st.history,
      }
    })
  }
  function finish() {
    patch({ finished: Date.now() }, timed ? s.ids : [])
    setConfirm(false)
    setSummary(true)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (!timed) return
    const check = () => {
      const remaining = Math.max(0, Math.ceil((s.end! - Date.now()) / 1000))
      setSeconds(remaining)
    }
    check()
    const timer = setInterval(check, 500)
    return () => clearInterval(timer)
  }, [timed, s.end])
  useEffect(() => {
    if (s.finished) {
      setConfirm(false)
      setSummary(true)
    }
  }, [s.finished])
  function move(index: number) {
    setSummary(false)
    patch({ index })
    window.scrollTo(0, 0)
  }
  const exit = () => {
    if (s.dayTask) go('home')
    else if (s.end) go('mocks')
    else go('bank')
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        !current ||
        summary ||
        confirm ||
        document.querySelector('dialog[open]') ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.repeat ||
        /INPUT|TEXTAREA|SELECT|SUMMARY/.test((e.target as HTMLElement)?.tagName) ||
        ((e.target as HTMLElement)?.tagName === 'BUTTON' && !(e.target as HTMLElement).closest('.options'))
      )
        return
      if (!locked && current?.answer && /^[1-4a-d]$/i.test(e.key)) {
        e.preventDefault()
        setAnswer('ABCD'[Number(e.key) - 1] || e.key.toUpperCase())
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        if (timed || locked) advance()
        else submit()
      }
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  })
  if (!current)
    return (
      <div className="empty">
        该题已不在当前题库。<Back onClick={exit}>返回</Back>
      </div>
    )
  const q = current
  const answer = s.answers[q.id] || ''
  const guess = s.guesses.includes(q.id)
  const locked = !!s.finished || answered.has(q.id)
  const favorite = state.favorites.includes(q.id)
  const next = s.ids.findIndex((id) => !answered.has(id))
  const last = s.index === s.ids.length - 1
  const setAnswer = (value: string) => patch({ answers: { ...s.answers, [q.id]: value } })
  const nextTask = tasks.find((t) => t.id !== s.dayTask && !t.done)
  const scored = attempts.filter((a) => isScored(map.get(a.id)!))
  const wrong = attempts.filter((a) => a.correct === false || a.guess)
  function submit() {
    if (!answer.trim() || locked || timed) return
    patch({}, [q.id])
    setTimeout(() => section.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50)
  }
  function advance() {
    if (timed && last) {
      setConfirm(true)
      return
    }
    if (!timed && next < 0 && (!s.finished || last)) {
      finish()
      return
    }
    move(last ? next : s.index + 1)
  }
  const sheet = (
    <Panel
      title="答题卡"
      action={
        <span className="sub">
          {answeredCount} / {s.ids.length}
        </span>
      }
      className="sheet"
    >
      <div className="numbers">
        {s.ids.map((id, i) => {
          const a = answered.get(id)
          const status = timed
            ? s.answers[id]?.trim()
              ? 'filled'
              : ''
            : a
              ? a.correct === false
                ? 'wrong'
                : a.correct === true
                  ? 'right'
                  : 'filled'
              : ''
          return (
            <button
              key={id}
              className={
                status +
                (i === s.index && !summary ? ' current' : '') +
                (s.guesses.includes(id) ? ' marked' : '')
              }
              onClick={() => move(i)}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      <p className="sub">
        {timed ? '绿色为已填，橙点为猜答。计时期间离开不会暂停。' : '橙点为猜答，练习进度自动保存。'}
      </p>
      {q.answer && !summary && <p className="sub shortcuts">按 1–4 选择，回车提交或继续。</p>}
      {timed
        ? !last && (
            <button className="primary full" onClick={() => setConfirm(true)}>
              交卷
            </button>
          )
        : !summary && (
            <button className="outline full" onClick={() => (left && !s.finished ? move(next) : finish())}>
              {left && !s.finished ? '跳至未答题' : s.finished ? '返回总结' : '完成练习'}
            </button>
          )}
    </Panel>
  )
  return (
    <div className="workspace">
      <div className="between worktop">
        <Back onClick={exit}>{s.dayTask ? '返回首页' : s.end ? '返回模考' : '返回题库'}</Back>
        <strong>{s.name}</strong>
        {timed ? (
          <Meter seconds={seconds} />
        ) : (
          <span className="sub">{s.finished ? '已完成' : '练习中'}</span>
        )}
      </div>
      <div className="workgrid">
        {summary ? (
          <Panel title={s.end ? '模考总结' : '练习完成'} className="end">
            <div className="success">
              <CheckCircle2 size={41} />
              <h1>
                {scored.length
                  ? percent(scored.filter((a) => a.correct).length, scored.length)
                  : '已完成复盘'}
              </h1>
              <p>
                {scored.length
                  ? '计分单选答对 ' + scored.filter((a) => a.correct).length + ' / ' + scored.length + ' 道'
                  : '主观题与回忆版、待核对题不计分'}{' '}
                · 提交 {attempts.filter((a) => a.text.trim()).length} / {s.ids.length} 道
              </p>
            </div>
            <p>
              {wrong.length
                ? '错题或猜答共 ' + wrong.length + ' 道。可点击答题卡查看解析，或进入错题本复习。'
                : q.answer
                  ? '可以通过答题卡回顾每题的作答和解析。'
                  : '可以查看参考要点，或使用 AI 对照你的回答。'}
            </p>
            <div className="actions">
              {s.dayTask && nextTask ? (
                <button className="primary" onClick={() => run(nextTask)}>
                  下一项 · {nextTask.title}
                  <ArrowRight />
                </button>
              ) : (
                <button className="primary" onClick={() => go('home')}>
                  回到首页
                </button>
              )}
              {!!wrong.length && (
                <button
                  className="outline"
                  onClick={() =>
                    start(
                      '错题回顾',
                      wrong.map((a) => a.id),
                    )
                  }
                >
                  重练错题
                </button>
              )}
              <button className="outline" onClick={() => move(0)}>
                回顾解析
              </button>
            </div>
          </Panel>
        ) : (
          <section className="panel paper" key={q.id}>
            <div className="between">
              <div className="meta">
                <Label q={q} />
              </div>
              <button
                className={'icon star' + (favorite ? ' picked' : '')}
                aria-label="收藏本题"
                onClick={() => toggle(q.id)}
              >
                <Star fill={favorite ? 'currentColor' : 'none'} />
              </button>
            </div>
            <div className="paper-heading">
              <b>
                {s.index + 1} / {s.ids.length}
              </b>
              <span>{q.answer ? '单选题' : q.subject}</span>
              <span>{q.topic}</span>
            </div>
            {q.review && (
              <div className="caution">
                <TriangleAlert size={17} />
                {q.flags.join('、')} · 仅供核对，不计分。
              </div>
            )}
            <div className="stem">
              <QuestionText text={q.stem} />
            </div>
            {q.parts.map((v, i) => (
              <div key={i} className="part">
                <QuestionText text={v} />
              </div>
            ))}
            {q.images.map((url, i) => (
              <button className="image-wrap" key={i} onClick={() => open({ kind: 'image', url })}>
                <img src={asset(url)} alt={'本题配图 ' + (i + 1)} />
              </button>
            ))}
            {q.answer ? (
              <div className="options">
                {'ABCD'.split('').map((letter) => (
                  <button
                    key={letter}
                    disabled={locked}
                    className={
                      (letter === answer ? 'chosen ' : '') +
                      (locked && letter === q.answer ? 'right' : locked && letter === answer ? 'wrong' : '')
                    }
                    onClick={() => setAnswer(letter)}
                  >
                    <b>{letter}</b>
                    <span>{q.options[letter] || '请参见原题配图'}</span>
                    {locked && letter === q.answer && <Check size={18} />}
                  </button>
                ))}
              </div>
            ) : (
              <div className="writing">
                <div className="between">
                  <strong>我的作答</strong>
                  <span className="sub">{answer.replace(/\s/g, '').length} 字</span>
                </div>
                <textarea
                  rows={q.subject === '论文' ? 16 : 8}
                  readOnly={locked}
                  placeholder={
                    q.subject === '论文'
                      ? '写下真实项目背景、个人职责、技术取舍与效果证据…'
                      : '按小问分点作答，写清方案、依据与代价…'
                  }
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                />
              </div>
            )}
            <div className="between qactions">
              <div className="actions">
                {!!q.answer && (
                  <label className="check">
                    <input
                      type="checkbox"
                      disabled={locked}
                      checked={guess}
                      onChange={() =>
                        patch({
                          guesses: guess ? s.guesses.filter((v) => v !== q.id) : [...s.guesses, q.id],
                        })
                      }
                    />
                    猜的
                  </label>
                )}
                {!timed && !locked && (
                  <button
                    className="link green"
                    onClick={() => open({ kind: 'ai', data: { kind: 'hint', id: q.id } })}
                  >
                    <Sparkles size={16} />
                    AI 提示
                  </button>
                )}
                {locked && !q.answer && (
                  <button
                    className="link green"
                    onClick={() => start('改写 · ' + q.topic, [q.id], { answers: { [q.id]: answer } })}
                  >
                    修改为新版本
                  </button>
                )}
              </div>
              <div className="actions">
                <button className="outline" disabled={!s.index} onClick={() => move(s.index - 1)}>
                  <ChevronLeft />
                  上一题
                </button>
                {locked || timed ? (
                  <button className="primary" onClick={advance}>
                    {timed && last
                      ? '交卷'
                      : !timed && next < 0 && (!s.finished || last)
                        ? '查看总结'
                        : last
                          ? '回到未答题'
                          : '下一题'}
                    <ChevronRight />
                  </button>
                ) : (
                  <button className="primary" disabled={!answer.trim()} onClick={submit}>
                    提交答案
                    <Check />
                  </button>
                )}
              </div>
            </div>
            {locked && (
              <div ref={section}>
                <Reference q={q} answer={answer} />
              </div>
            )}
            {!timed && <Notes q={q} />}
          </section>
        )}
        <aside>
          {sheet}
          {!timed && !summary && (
            <div className="tip">
              <BookOpen size={18} />
              <div>
                <b>复习提示</b>
                <p>
                  {q.answer
                    ? '没有把握也可以标记“猜的”。即使答对，明天也会安排复习。'
                    : '建议先独立作答，再对照要点逐条检查。提交后可保留多个版本。'}
                </p>
              </div>
            </div>
          )}
        </aside>
      </div>
      {confirm && (
        <div className="overlay">
          <div className="panel box">
            <h2>确认交卷</h2>
            <p>还有 {left} 道题未作答。交卷后无法修改，未答单选计为错误。</p>
            <div className="actions">
              <button className="outline" onClick={() => setConfirm(false)}>
                继续考试
              </button>
              <button className="primary" onClick={finish}>
                确认交卷
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
