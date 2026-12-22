import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarPlus,
  Check,
  Info,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import { browse, go, useSite } from './context'
import {
  OUTLINE_ONLY_INDICES,
  QUALITY_SIX_ELEMENTS,
  STAGES,
  SUBJECT_HINTS,
  SUBJECT_LABELS,
  SYLLABUS_ITEMS,
  TEXTBOOK_CHAPTERS,
  TOPOLOGY_LINKS,
  itemProgress,
  matchQuestionsForItem,
  planPreviewForItem,
  type SyllabusItem,
} from './syllabus'

type ViewMode = 'map' | 'catalog' | 'book' | 'detail'
type CatalogFilter = 'all' | 'review' | 'unstarted' | 'practiced'

const num = (n: number) => String(n).padStart(2, '0')
const stageLabel = (n: number) => (n === 8 ? '全程穿插' : `第 ${num(n)} 步`)

function StageIcon({ id }: { id: number }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {id === 1 ? (
        <>
          <path fill="currentColor" fillOpacity=".12" d="M6 4h36v28H6z" />
          <rect x="5" y="5" width="38" height="28" rx="4" />
          <path d="M6 26h36M20 33l-2 8m10-8 2 8M13 41h22M19 12l-5 4 5 4m10-8 5 4-5 4m-4-9-2 10" />
        </>
      ) : id === 2 ? (
        <>
          <path fill="currentColor" fillOpacity=".14" d="M8 11v25a16 7 0 0 0 32 0V11" />
          <ellipse cx="24" cy="11" rx="16" ry="7" fill="currentColor" fillOpacity=".17" />
          <path d="M8 23c0 10 32 10 32 0M15 23l2 .6M15 35l2 .6" />
        </>
      ) : id === 3 ? (
        <>
          <path fill="currentColor" fillOpacity=".2" d="M24 4 45 15 24 26 3 15Z" />
          <path
            d="M12 20 3 25 24 36 45 25l-9-5M12 30l-9 5 21 10 21-10-9-5"
            fill="currentColor"
            fillOpacity=".1"
          />
        </>
      ) : id === 4 ? (
        <>
          <path d="M5 40h38M9 33V22h6v11M21 33V16h6v17m6 0V9h6v24" fill="currentColor" fillOpacity=".17" />
          <path d="M5 15l9-8 5 3 9-7M23 3h5v5" />
        </>
      ) : id === 5 ? (
        <>
          <path
            d="M24 3c6 5 12 7 18 8 0 19-6 27-18 34C12 38 6 30 6 11c6-1 12-3 18-8Z"
            fill="currentColor"
            fillOpacity=".14"
          />
          <path d="m16 23 6 6 11-12" strokeWidth="3" />
        </>
      ) : id === 6 ? (
        <>
          <path
            d="M13 29H10a8 8 0 0 1-1-16 11 11 0 0 1 21-1 9 9 0 0 1 5 17h-1"
            fill="currentColor"
            fillOpacity=".14"
          />
          <path d="M24 26v14M9 38v-5h30v5" />
          <rect x="20" y="18" width="8" height="8" rx="2" />
          <path d="M6 38h6v6H6zm15 0h6v6h-6zm15 0h6v6h-6z" fill="currentColor" fillOpacity=".2" />
        </>
      ) : (
        <>
          <path
            d="M11 42V5m0 3c10-10 17 7 30-1v20c-12 8-20-9-30 1"
            fill="currentColor"
            fillOpacity=".16"
          />
          <path d="M5 42h14m1-26 4 4 7-7" />
        </>
      )}
    </svg>
  )
}

function FlowDiagram({
  cells,
  labels,
}: {
  cells: [string, string, string]
  labels?: [string, string, string]
}) {
  return (
    <div className="em-flow">
      {cells.map((cell, i) => (
        <div className="em-flow-step" key={cell + i}>
          <div className={'em-box tone-' + i}>
            {labels && <small>{labels[i]}</small>}
            {cell}
          </div>
          {i < cells.length - 1 && (
            <span className="em-arr" aria-hidden="true">
              →
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

type EdgeGeom = {
  from: number
  to: number
  d: string
  cx: number
  cy: number
  tip: string
}

function PlanJoinModal({
  item,
  onClose,
}: {
  item: SyllabusItem
  onClose: () => void
}) {
  const { state, setState, stats, today, toast } = useSite()
  const preview = useMemo(() => planPreviewForItem(item, state, stats, today), [item, state, stats, today])
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = dialogRef.current
    if (!el) return
    el.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = ''
    }
  }, [])

  function confirmJoin() {
    setState((s) => {
      const existing = (s.plannedItems || []).filter((x) => x.itemId !== item.index)
      const nextPlan = { ...s.plan }
      if (item.subject === '综合知识') {
        nextPlan.focus = item.focusCard
      } else {
        nextPlan.writing = item.subject
      }
      return {
        ...s,
        plan: nextPlan,
        plannedItems: [
          { itemId: item.index, addedAt: Date.now(), targetDate: preview.targetDate },
          ...existing,
        ].slice(0, 20),
      }
    })
    toast(`已将「${item.short}」加入学习计划（${preview.targetDate}）`)
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose()
      }}
    >
      <div>
        <div className="modal-title">
          <h2>
            <CalendarPlus size={20} />
            加入学习计划
          </h2>
          <button className="icon" aria-label="关闭" onClick={onClose}>
            <X size={21} />
          </button>
        </div>
        <div className="modal-body">
          <div className="em-plan-preview">
            <div className="between">
              <strong>{item.name}</strong>
              <span className="badge">{item.subject}</span>
            </div>
            <div className="em-plan-grid">
              <div>
                <span>预计安排日期</span>
                <strong>{preview.canFit ? preview.targetDate : '当前目标日前无空闲学习日'}</strong>
              </div>
              <div>
                <span>放入时段</span>
                <strong>
                  {preview.slotLabel} · 约 {preview.minutes} 分钟
                </strong>
              </div>
              <div>
                <span>到期错题复习</span>
                <strong>完整保留（当前 {preview.dueCount} 道到期）</strong>
              </div>
            </div>
            {preview.alreadyPlanned && (
              <div className="em-note">
                该考点已在当前计划中（安排于 {preview.targetDate}），你可以直接去学习计划查看或更新安排。
              </div>
            )}
            <p className="sub">{preview.impactNote}</p>
            <div className="actions">
              {preview.alreadyPlanned && (
                <button
                  className="outline"
                  onClick={() => {
                    onClose()
                    go('plan')
                  }}
                >
                  查看学习计划
                  <ArrowRight size={15} />
                </button>
              )}
              <button className="primary" onClick={confirmJoin}>
                <Check size={16} />
                {preview.alreadyPlanned ? '更新为优先安排' : '确认加入计划'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}

export function ExamMap({ params }: { params: URLSearchParams }) {
  const { questions, cards, state, setState, stats, start, open, toast } = useSite()

  const initView = ((): ViewMode => {
    if (params.has('item') || params.has('stage')) return 'detail'
    const v = params.get('view')
    if (v === 'catalog' || v === 'book') return v
    return 'map'
  })()
  const initItem = (() => {
    const raw = Number(params.get('item'))
    return Number.isInteger(raw) && raw >= 0 && raw < SYLLABUS_ITEMS.length ? raw : 0
  })()
  const initStage = (() => {
    const raw = Number(params.get('stage'))
    if (Number.isInteger(raw) && raw >= 1 && raw <= 8) return raw
    if (params.has('item')) return SYLLABUS_ITEMS[initItem].stage
    return 1
  })()
  const initSubject = (() => {
    const raw = Number(params.get('subject'))
    return raw === 0 || raw === 1 || raw === 2 ? raw : 0
  })()

  const [mode, setMode] = useState<ViewMode>(initView)
  const [originView, setOriginView] = useState<'map' | 'catalog' | 'book'>(
    initView === 'detail' ? 'map' : initView,
  )
  const [stage, setStage] = useState<number>(initStage)
  const [pick, setPick] = useState<number>(initItem)
  const [subject, setSubject] = useState<0 | 1 | 2>(initSubject)
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('all')
  const [showSources, setShowSources] = useState(false)
  const [hoveredStage, setHoveredStage] = useState<number | null>(null)
  const [edges, setEdges] = useState<EdgeGeom[]>([])
  const [joinTarget, setJoinTarget] = useState<SyllabusItem | null>(null)

  const networkRef = useRef<HTMLDivElement>(null)
  const stopRefs = useRef<Record<number, HTMLButtonElement | null>>({})

  // Record last viewed syllabus item ONLY when viewing a specific learning group (never marks learned or alters plan)
  const rememberItem = useCallback(
    (index: number) => {
      setState((s) => (s.lastMapItem === index ? s : { ...s, lastMapItem: index }))
    },
    [setState],
  )

  useEffect(() => {
    if (mode === 'detail' && stage !== 7) rememberItem(pick)
  }, [mode, stage, pick, rememberItem])

  // Compute progress for all 27 learning groups
  const progressMap = useMemo(() => {
    return SYLLABUS_ITEMS.map((item) => itemProgress(item, questions, stats))
  }, [questions, stats])

  // Aggregate per-stage status for subtle topology badges
  const stageStats = useMemo(() => {
    return STAGES.map((st) => {
      if (st.id === 7) {
        return {
          practicedItems: stats.all.length ? 1 : 0,
          totalItems: 1,
          dueCount: stats.due.length,
        }
      }
      const list = st.items.map((idx) => progressMap[idx])
      return {
        practicedItems: list.filter((p) => p.practiced > 0).length,
        totalItems: list.length,
        dueCount: list.reduce((sum, p) => sum + p.dueIds.length, 0),
      }
    })
  }, [progressMap, stats])

  // Recompute SVG Bezier connectors dynamically for desktop horizontal & mobile vertical topology
  const recomputeEdges = useCallback(() => {
    const graph = networkRef.current
    if (!graph) return
    const narrow = window.matchMedia('(max-width: 690px)').matches
    const area = graph.getBoundingClientRect()
    if (!area.width || !area.height) return
    const point = (along: number, cross: number) => (narrow ? `${cross},${along}` : `${along},${cross}`)
    const center = (r: DOMRect) =>
      narrow ? r.left - area.left + r.width / 2 : r.top - area.top + r.height / 2

    const next: EdgeGeom[] = []
    for (const [from, to] of TOPOLOGY_LINKS) {
      const aEl = stopRefs.current[from]
      const bEl = stopRefs.current[to]
      if (!aEl || !bEl) continue
      const a = aEl.getBoundingClientRect()
      const b = bEl.getBoundingClientRect()
      const s = narrow ? a.bottom - area.top : a.right - area.left
      const t = narrow ? b.top - area.top : b.left - area.left
      const sign = Math.sign(center(b) - center(a))
      const offset = narrow ? 26 : 19
      const u = center(a) + (from === 3 ? sign * offset : 0)
      const v = center(b) - ([3, 6].includes(to) ? sign * offset : 0)
      const mid = (s + t - 6) / 2
      const d = `M${point(s, u)} C${point(mid, u)} ${point(mid, v)} ${point(t - 6, v)}`
      const tip = [point(t - 7, v - 3.6), point(t, v), point(t - 7, v + 3.6)].join(' ')
      next.push({
        from,
        to,
        d,
        cx: narrow ? u : s,
        cy: narrow ? s : u,
        tip,
      })
    }
    setEdges(next)
  }, [])

  useEffect(() => {
    if (mode !== 'map') return
    const graph = networkRef.current
    if (!graph) return
    recomputeEdges()
    const observer = new ResizeObserver(recomputeEdges)
    observer.observe(graph)
    const mq = window.matchMedia('(max-width: 690px)')
    mq.addEventListener('change', recomputeEdges)
    return () => {
      observer.disconnect()
      mq.removeEventListener('change', recomputeEdges)
    }
  }, [mode, recomputeEdges])

  function openStage(stageId: number) {
    if (mode !== 'detail') setOriginView(mode)
    setStage(stageId)
    const st = STAGES[stageId - 1]
    if (st.items.length) setPick(st.items[0])
    setMode('detail')
    window.scrollTo(0, 0)
  }

  function openItem(itemIndex: number) {
    if (mode !== 'detail') setOriginView(mode)
    const item = SYLLABUS_ITEMS[itemIndex]
    setPick(itemIndex)
    setStage(item.stage)
    setMode('detail')
    window.scrollTo(0, 0)
  }

  function startItemPractice(item: SyllabusItem, onlyDue = false) {
    const { all, verified } = matchQuestionsForItem(item, questions)
    const prog = progressMap[item.index]
    if (onlyDue && prog.dueIds.length) {
      start(`${item.short} · 到期复习`, prog.dueIds.slice(0, 15))
      return
    }
    const pool = verified.length ? verified : all
    if (!pool.length) {
      toast('当前暂无配套题，可先查看关联知识卡或完成自测')
      return
    }
    const featured = new Set(item.featuredIds || [])
    const sorted = [...pool].sort((a, b) => {
      const fa = featured.has(a.id) ? 0 : 1
      const fb = featured.has(b.id) ? 0 : 1
      if (fa !== fb) return fa - fb
      const ua = stats.latest.has(a.id) ? 1 : 0
      const ub = stats.latest.has(b.id) ? 1 : 0
      if (ua !== ub) return ua - ub
      return (stats.latest.get(a.id)?.at || 0) - (stats.latest.get(b.id)?.at || 0)
    })
    const takeCount = item.subject === '综合知识' ? 10 : item.subject === '案例分析' ? 3 : 2
    start(item.name, sorted.slice(0, takeCount).map((q) => q.id))
  }

  function openItemAi(item: SyllabusItem) {
    const prog = progressMap[item.index]
    const evidence =
      item.subject === '综合知识'
        ? `考点「${item.name}」（${item.bookRef} / ${item.outlineRef}）。范围：${item.desc}。学习目标：${item.goal}。当前计分记录：答对 ${prog.scoredRight}/${prog.scoredTotal} 道，猜答 ${prog.unsure} 道，到期复习 ${prog.dueIds.length} 道。${prog.diagnosis}`
        : `考点「${item.name}」（${item.subject}，${item.bookRef} / ${item.outlineRef}）。范围：${item.desc}。学习目标：${item.goal}。当前已练习 ${prog.subjectivePracticed} 道。${prog.diagnosis}`
    const focusId = matchQuestionsForItem(item, questions)
      .all.find((q) => {
        const a = stats.latest.get(q.id)
        return a && (a.correct === false || a.guess)
      })?.id
    open({
      kind: 'ai',
      data: {
        kind: 'report',
        summary: evidence,
        card: item.cards[0] || item.focusCard,
        ...(focusId ? { id: focusId } : {}),
      },
    })
  }

  const activeTab = mode === 'detail' ? originView : mode
  const currentItem = SYLLABUS_ITEMS[pick]
  const currentStage = STAGES[stage - 1]
  const currentProgress = progressMap[pick]
  const currentMatched = useMemo(
    () => matchQuestionsForItem(currentItem, questions),
    [currentItem, questions],
  )
  const nearStages = useMemo(() => {
    const set = new Set<number>()
    if (hoveredStage == null) return set
    set.add(hoveredStage)
    for (const [f, t] of TOPOLOGY_LINKS) {
      if (f === hoveredStage) set.add(t)
      if (t === hoveredStage) set.add(f)
    }
    return set
  }, [hoveredStage])

  const catalogItems = useMemo(() => {
    return SYLLABUS_ITEMS.filter((it) => {
      if (it.subjectIndex !== subject) return false
      const p = progressMap[it.index]
      if (catalogFilter === 'review') return p.dueIds.length > 0 || p.reviewCount > 0
      if (catalogFilter === 'unstarted') return p.practiced === 0
      if (catalogFilter === 'practiced') return p.practiced > 0
      return true
    })
  }, [subject, catalogFilter, progressMap])

  const isPlanned = (state.plannedItems || []).some((x) => x.itemId === currentItem.index)

  return (
    <div className="exam-map">
      <div className="em-heading">
        <div className="em-heading-left">
          <h1>
            考试内容
            <button
              type="button"
              className="em-info-btn"
              aria-label="资料依据"
              title="资料依据"
              aria-expanded={showSources}
              onClick={() => setShowSources(!showSources)}
            >
              <Info size={13} />
            </button>
          </h1>
          <p className="sub">按拓扑路径看清系统架构设计师考什么、先学什么、学完去哪练</p>
        </div>
        <div className="em-modes" role="tablist" aria-label="考点视图切换">
          {(
            [
              ['map', '考点拓扑图'],
              ['catalog', '分科清单'],
              ['book', '教材索引'],
            ] as const
          ).map(([v, label]) => (
            <button
              type="button"
              key={v}
              aria-pressed={activeTab === v}
              onClick={() => {
                setMode(v)
                setOriginView(v)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {showSources && (
        <div className="em-sources">
          范围参考{' '}
          <a href="https://www.tup.com.cn/booksCenter/book_09190401.html" target="_blank" rel="noreferrer">
            2022 审定版考试大纲出版信息
          </a>
          、
          <a
            href="https://www.tup.tsinghua.edu.cn/bookscenter/bookcatalog?id=09190101"
            target="_blank"
            rel="noreferrer"
          >
            《系统架构设计师教程（第 2 版）》目录
          </a>{' '}
          与公开分科整理稿。拓扑箭头表示推荐知识衔接路径，编号给出建议复习顺序；27 个学习组为备考归纳结构，不作为官方考点总数，配套题量不代表考分权重。浏览地图不会修改学习计划或标记已学。
        </div>
      )}

      {mode === 'map' && (
        <section className="panel em-map-panel">
          <div
            ref={networkRef}
            className="em-network"
            role="group"
            aria-label="推荐路线。系统基础和工程与数据汇合到架构设计，分为质量与演化、安全设计，再汇合到专项架构，最后三科实战。"
          >
            <svg className="em-connectors" aria-hidden="true">
              {edges.map((e) => {
                const lit = hoveredStage === e.from || hoveredStage === e.to
                const dim = hoveredStage != null && !lit
                return (
                  <g key={`${e.from}-${e.to}`} className={'em-edge' + (lit ? ' lit' : dim ? ' dim' : '')}>
                    <path d={e.d} />
                    <circle cx={e.cx} cy={e.cy} r="2.7" />
                    <polygon points={e.tip} />
                  </g>
                )
              })}
            </svg>
            {STAGES.slice(0, 7).map((st) => {
              const stStat = stageStats[st.id - 1]
              const isNear = hoveredStage != null && nearStages.has(st.id)
              return (
                <button
                  type="button"
                  key={st.id}
                  ref={(el) => {
                    stopRefs.current[st.id] = el
                  }}
                  className={`em-stop n${st.id}` + (isNear ? ' near' : '')}
                  onMouseEnter={() => setHoveredStage(st.id)}
                  onMouseLeave={() => setHoveredStage(null)}
                  onFocus={() => setHoveredStage(st.id)}
                  onBlur={() => setHoveredStage(null)}
                  onClick={() => openStage(st.id)}
                >
                  <span className="em-idx">{num(st.id)}</span>
                  {stStat.dueCount > 0 ? (
                    <span className="em-stop-dot due" title={`${stStat.dueCount} 道待复习`} />
                  ) : stStat.practicedItems > 0 ? (
                    <span
                      className="em-stop-dot done"
                      title={`已涉猎 ${stStat.practicedItems}/${stStat.totalItems} 组`}
                    />
                  ) : null}
                  <StageIcon id={st.id} />
                  <b>{st.title}</b>
                  <small>{st.note}</small>
                </button>
              )
            })}
          </div>

          <div className="em-parallel">
            <b>
              <span aria-hidden="true">∞</span>全程穿插
            </b>
            {[10, 11, 12].map((idx, i) => {
              const it = SYLLABUS_ITEMS[idx]
              const p = progressMap[idx]
              return (
                <span className="em-parallel-item" key={it.id}>
                  {i > 0 && <i aria-hidden="true" />}
                  <button type="button" onClick={() => openItem(idx)}>
                    {it.short}
                    {p.dueIds.length > 0 && <em className="em-mini-due">{p.dueIds.length}</em>}
                  </button>
                </span>
              )
            })}
          </div>
          <p className="em-map-foot">
            悬停或聚焦节点可高亮关联路径；点击任一节点展开对应科目考点、图解、自测与真题训练。
          </p>
        </section>
      )}

      {mode === 'catalog' && (
        <section className="panel">
          <div className="em-switch">
            {SUBJECT_LABELS.map((name, i) => {
              const count = SYLLABUS_ITEMS.filter((it) => it.subjectIndex === i).length
              return (
                <button
                  type="button"
                  key={name}
                  aria-pressed={subject === i}
                  onClick={() => setSubject(i as 0 | 1 | 2)}
                >
                  {name} {count}
                  <small>{SUBJECT_HINTS[i]}</small>
                </button>
              )
            })}
          </div>
          <div className="em-catalog-bar">
            <div className="chips">
              {(
                [
                  ['all', '全部'],
                  ['review', '有待复习'],
                  ['unstarted', '尚未练习'],
                  ['practiced', '已有记录'],
                ] as const
              ).map(([k, label]) => (
                <button
                  type="button"
                  key={k}
                  className={'chip' + (catalogFilter === k ? ' selected' : '')}
                  onClick={() => setCatalogFilter(k)}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="sub">共 {catalogItems.length} 组</span>
          </div>
          {catalogItems.length ? (
            <div className="em-catalog">
              {catalogItems.map((it, idx) => {
                const p = progressMap[it.index]
                return (
                  <button
                    type="button"
                    key={it.id}
                    className="em-item"
                    onClick={() => openItem(it.index)}
                  >
                    <div className="between">
                      <span>
                        <b>{num(idx + 1)}</b>
                        {it.name}
                      </span>
                      <small>{stageLabel(it.stage)} ↗</small>
                    </div>
                    <div className="em-item-meta">
                      <span>{it.bookRef}</span>
                      <span>·</span>
                      <span>已核对 {p.verified} 题</span>
                      {p.practiced > 0 && (
                        <>
                          <span>·</span>
                          <span className="green">
                            {it.subject === '综合知识'
                              ? `已练 ${p.scoredRight}/${p.scoredTotal}`
                              : `已练 ${p.subjectivePracticed} 题`}
                          </span>
                        </>
                      )}
                      {p.dueIds.length > 0 && <span className="badge amber">到期 {p.dueIds.length}</span>}
                    </div>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="empty">当前筛选条件下暂无学习组。</div>
          )}
        </section>
      )}

      {mode === 'book' && (
        <section className="panel">
          <p className="sub em-book-hint">
            按《系统架构设计师教程（第 2 版）》第 1 至 20 章顺序概括主题。点击任意章节定位到对应考点、讲义与配套训练。
          </p>
          <div className="em-catalog">
            {TEXTBOOK_CHAPTERS.map((ch) => {
              const it = SYLLABUS_ITEMS[ch.itemIndex]
              const p = progressMap[ch.itemIndex]
              return (
                <button
                  type="button"
                  key={ch.chapter}
                  className="em-item"
                  onClick={() => openItem(ch.itemIndex)}
                >
                  <div className="between">
                    <span>
                      <b>{num(ch.chapter)}</b>第 {ch.chapter} 章 · {ch.title}
                    </span>
                    <small>{stageLabel(it.stage)} ↗</small>
                  </div>
                  <div className="em-item-meta">
                    <span>对应学习组：{it.name}</span>
                    <span>·</span>
                    <span>已核对 {p.verified} 题</span>
                    {p.dueIds.length > 0 && <span className="badge amber">到期 {p.dueIds.length}</span>}
                  </div>
                </button>
              )
            })}
          </div>
          <p className="em-footline">
            另按考试大纲单独核对：
            {OUTLINE_ONLY_INDICES.map((idx, i) => (
              <span key={idx}>
                {i > 0 && '、'}
                <button type="button" className="em-inline-link" onClick={() => openItem(idx)}>
                  {SYLLABUS_ITEMS[idx].name}
                </button>
              </span>
            ))}
            。
          </p>
        </section>
      )}

      {mode === 'detail' && (
        <div className="em-detail">
          <div className="em-back">
            <button type="button" className="link" onClick={() => setMode(originView)}>
              <ArrowLeft size={15} />
              返回{originView === 'map' ? '拓扑图' : originView === 'catalog' ? '分科清单' : '教材索引'}
            </button>
            <div className="em-ref-pills">
              {stage === 7 ? (
                <span className="badge">限时训练 · 三科复盘</span>
              ) : (
                <>
                  <span className="badge">{currentItem.subject}</span>
                  <span className="sub">{currentItem.bookRef}</span>
                  <span className="sub">· {currentItem.outlineRef}</span>
                </>
              )}
            </div>
          </div>

          <section className="panel em-detail-panel">
            {stage === 7 ? (
              <>
                <h2>07 · 三科实战</h2>
                <p className="em-brief">{currentStage.goal}</p>
                <FlowDiagram cells={['限时作答', '归纳错因', '回到考点']} />
                <div className="em-accordions">
                  <details open>
                    <summary>
                      <b>综合</b>
                      <span>标出错答、猜答和用时过长的题。</span>
                    </summary>
                    <p>
                      无提示重做，说明每个干扰项错在哪里。记录错因是概念混淆、计算问题，还是读题遗漏。
                    </p>
                  </details>
                  <details>
                    <summary>
                      <b>案例</b>
                      <span>逐问核对材料依据、方案与代价。</span>
                    </summary>
                    <p>
                      对照题干补齐遗漏条件，画图题检查方向、边界和标注，再提出验证方法。
                    </p>
                  </details>
                  <details>
                    <summary>
                      <b>论文</b>
                      <span>按子问题检查论证与项目证据。</span>
                    </summary>
                    <p>
                      逐段检查是否正面回答题目、有无个人决策和真实效果。重写最空泛的一段。
                    </p>
                  </details>
                </div>
                <div className="em-detail-actions">
                  <button className="primary" onClick={() => go('mocks')}>
                    <Play size={16} />
                    进入模拟考试（7 套）
                  </button>
                  <button className="outline" onClick={() => go('review')}>
                    <RotateCcw size={16} />
                    复盘错题本{stats.due.length ? `（${stats.due.length} 道到期）` : ''}
                  </button>
                  <button
                    className="outline"
                    onClick={() => {
                      setMode('catalog')
                      setOriginView('catalog')
                    }}
                  >
                    按科查漏
                  </button>
                  <button className="link" onClick={() => openStage(1)}>
                    从头梳理 →
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="em-topics">
                  <div className="em-topic-title">
                    <small>{stage === 8 ? '∞' : num(stage)}</small>
                    {currentStage.title}
                  </div>
                  <div className="em-topic-tree">
                    {SUBJECT_LABELS.map((subTitle, subIdx) => {
                      const members = currentStage.items.filter(
                        (id) => SYLLABUS_ITEMS[id].subjectIndex === subIdx,
                      )
                      if (!members.length) return null
                      const hasActive = members.includes(pick)
                      return (
                        <div className={'em-branch' + (hasActive ? ' active' : '')} key={subTitle}>
                          <small>{subTitle}</small>
                          <div className="em-branch-chips">
                            {members.map((id) => {
                              const p = progressMap[id]
                              return (
                                <button
                                  type="button"
                                  key={id}
                                  aria-pressed={id === pick}
                                  onClick={() => setPick(id)}
                                >
                                  {SYLLABUS_ITEMS[id].short}
                                  {p.dueIds.length > 0 && <em className="em-mini-due">{p.dueIds.length}</em>}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="em-title-row">
                  <h2>{currentItem.name}</h2>
                  {isPlanned && <span className="badge">已加入计划</span>}
                </div>
                <p className="em-brief">{currentItem.desc}</p>
                <p className="em-goal">学习目标：{currentItem.goal}</p>

                {currentItem.index === 6 && (
                  <div className="em-kicker">
                    检索降级示范场景<small>质量属性场景六要素先看这三项</small>
                  </div>
                )}

                <FlowDiagram cells={currentItem.flow} labels={currentItem.flowLabels} />

                {currentItem.index === 6 ? (
                  <div className="em-accordions">
                    <details>
                      <summary>
                        <b>六要素</b>
                        <span>展开完整质量属性场景六要素（教程 8.1.3 / 大纲 7.1.3）</span>
                      </summary>
                      <div className="em-six-grid">
                        {QUALITY_SIX_ELEMENTS.map((el) => (
                          <div className="em-six-card" key={el.key}>
                            <div className="between">
                              <strong>{el.key}</strong>
                              <span className={'badge' + (el.status !== '明确' ? ' amber' : '')}>
                                {el.status}
                              </span>
                            </div>
                            <p>{el.value}</p>
                          </div>
                        ))}
                      </div>
                    </details>
                    <details open>
                      <summary>
                        <b>综合</b>
                        <span>延长缓存有效期，权衡的是什么？（配套原创题 ap-scenario-1 至 3）</span>
                      </summary>
                      <p>{currentItem.selfCheck.a}</p>
                      <button
                        type="button"
                        className="link em-try-btn"
                        onClick={() =>
                          start('检索降级 · 综合知识（3 题）', [
                            'ap-scenario-1',
                            'ap-scenario-2',
                            'ap-scenario-3',
                          ])
                        }
                      >
                        立即练这 3 道原创综合题
                        <ArrowRight size={14} />
                      </button>
                    </details>
                    <details>
                      <summary>
                        <b>案例</b>
                        <span>哪些请求适合降级？如何验证？（配套原创案例 ap-scenario-4）</span>
                      </summary>
                      <p>
                        只读且容许短时陈旧的请求可考虑缓存。设定数据时效上限并复核权限。模拟主服务超时，测量降级耗时与陈旧结果比例。
                      </p>
                      <button
                        type="button"
                        className="link em-try-btn"
                        onClick={() => start('检索降级 · 案例分析', ['ap-scenario-4'])}
                      >
                        立即练这道原创案例题
                        <ArrowRight size={14} />
                      </button>
                    </details>
                    <details>
                      <summary>
                        <b>论文</b>
                        <span>用自己的项目写一段架构取舍。（配套原创论文 ap-scenario-5）</span>
                      </summary>
                      <p>
                        交代你的职责、约束、备选方案、选择依据与真实验证结果。这里的检索示例只用来练思路，不把示例写成个人经历。
                      </p>
                      <button
                        type="button"
                        className="link em-try-btn"
                        onClick={() => start('检索降级 · 论文写作', ['ap-scenario-5'])}
                      >
                        立即练这道原创论文题
                        <ArrowRight size={14} />
                      </button>
                    </details>
                  </div>
                ) : (
                  <div className="em-accordions">
                    <details>
                      <summary>
                        <b>自测</b>
                        <span>{currentItem.selfCheck.q}</span>
                      </summary>
                      <p>{currentItem.selfCheck.a}</p>
                    </details>
                  </div>
                )}

                <div className="em-progress-box">
                  <div className="em-progress-cols">
                    <div>
                      <span>配套题库</span>
                      <strong>
                        {currentProgress.verified > 0
                          ? `已核对 ${currentProgress.verified} 题`
                          : '暂无已核对配套题'}
                      </strong>
                      <small>共关联 {currentProgress.total} 题（含回忆/模拟）</small>
                    </div>
                    <div>
                      <span>本人已练</span>
                      <strong>
                        {currentItem.subject === '综合知识'
                          ? currentProgress.scoredTotal > 0
                            ? `计分 ${currentProgress.scoredRight}/${currentProgress.scoredTotal}`
                            : '暂未计分作答'
                          : currentProgress.subjectivePracticed > 0
                            ? `已练 ${currentProgress.subjectivePracticed} 题`
                            : '暂未练习'}
                      </strong>
                      <small>
                        {currentItem.subject === '综合知识'
                          ? `猜答 ${currentProgress.unsure} 道 · 排除回忆与待核对`
                          : '写过不等于掌握，请对照要点'}
                      </small>
                    </div>
                    <div>
                      <span>需复习</span>
                      <strong className={currentProgress.dueIds.length ? 'amber-text' : ''}>
                        {currentProgress.dueIds.length} 道到期
                      </strong>
                      <small>队列共 {currentProgress.reviewCount} 道</small>
                    </div>
                  </div>
                  <p className="em-diagnosis">{currentProgress.diagnosis}</p>
                </div>

                <div className="em-detail-actions">
                  <button
                    className="primary"
                    disabled={!currentMatched.all.length}
                    onClick={() => startItemPractice(currentItem)}
                  >
                    <Play size={16} />
                    {currentMatched.verified.length
                      ? `练相关题（${Math.min(
                          currentMatched.verified.length,
                          currentItem.subject === '综合知识' ? 10 : currentItem.subject === '案例分析' ? 3 : 2,
                        )} 题）`
                      : currentMatched.all.length
                        ? '练参考题'
                        : '暂无已核对配套题'}
                  </button>
                  {currentProgress.dueIds.length > 0 && (
                    <button className="outline" onClick={() => startItemPractice(currentItem, true)}>
                      <RotateCcw size={15} />
                      先复习 {currentProgress.dueIds.length} 道到期题
                    </button>
                  )}
                  <button
                    className="outline"
                    onClick={() => open({ kind: 'card', id: currentItem.cards[0] })}
                  >
                    <BookOpen size={15} />
                    看讲义 K{currentItem.cards[0]}
                  </button>
                  <button className="outline" onClick={() => openItemAi(currentItem)}>
                    <Sparkles size={15} />
                    AI 考点讲解
                  </button>
                  <button className="outline" onClick={() => setJoinTarget(currentItem)}>
                    <CalendarPlus size={15} />
                    {isPlanned ? '计划已加入' : '加入计划'}
                  </button>
                </div>

                {currentItem.cards.length > 1 && (
                  <div className="em-card-links">
                    <span className="sub">关联知识卡：</span>
                    {currentItem.cards.map((cid) => {
                      const c = cards.find((x) => x.id === cid)
                      if (!c) return null
                      return (
                        <button
                          type="button"
                          key={cid}
                          className="chip"
                          onClick={() => open({ kind: 'card', id: cid })}
                        >
                          K{cid} · {c.title}
                        </button>
                      )
                    })}
                  </div>
                )}

                <div className="em-next-bar">
                  <div className="actions">
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        setSubject(currentItem.subjectIndex)
                        setMode('catalog')
                        setOriginView('catalog')
                      }}
                    >
                      查看{SUBJECT_LABELS[currentItem.subjectIndex]}清单
                    </button>
                    <button
                      type="button"
                      className="link"
                      onClick={() =>
                        browse({
                          subject: currentItem.subject,
                          ...(currentMatched.all[0] ? { topic: currentMatched.all[0].topic } : {}),
                        })
                      }
                    >
                      在题库中筛选
                    </button>
                  </div>
                  {(() => {
                    const ids = currentStage.items
                    const nextIdx = ids[ids.indexOf(pick) + 1]
                    if (nextIdx != null) {
                      return (
                        <button
                          type="button"
                          className="primary"
                          onClick={() => setPick(nextIdx)}
                        >
                          下一组 · {SYLLABUS_ITEMS[nextIdx].short}
                          <ArrowRight size={15} />
                        </button>
                      )
                    }
                    if (stage === 8) {
                      return (
                        <button
                          type="button"
                          className="primary"
                          onClick={() => {
                            setMode('catalog')
                            setOriginView('catalog')
                          }}
                        >
                          按科查漏
                          <ArrowRight size={15} />
                        </button>
                      )
                    }
                    const nextStage = STAGES[stage]
                    return (
                      <button
                        type="button"
                        className="primary"
                        onClick={() => openStage(stage + 1)}
                      >
                        下一步 · {nextStage.title}
                        <ArrowRight size={15} />
                      </button>
                    )
                  })()}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {joinTarget && <PlanJoinModal item={joinTarget} onClose={() => setJoinTarget(null)} />}
    </div>
  )
}
