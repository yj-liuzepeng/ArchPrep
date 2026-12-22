import { useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  MapPin,
  Megaphone,
  Phone,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import { Heading, Panel, go, request, STATIC_MODE, useSite } from './context'
import { difference } from './study'
import { SearchBox, Tabs } from './Library'

type RegionStatus = 'open' | 'paying' | 'upcoming' | 'closed' | 'unknown'

type RegionWindow = {
  name: string
  registration: string
  payment: string
  status: RegionStatus
}

type OfficialNotice = {
  title: string
  date: string
  category: string
  url: string
  relevant: boolean
}

type ContactItem = {
  agency: string
  phone: string
}

type PortalItem = {
  id: string
  title: string
  desc: string
  url: string
  badge: string
}

type ExamGuide = {
  qualification: string
  frequency: string
  eligibility: string
  passRule: string
  recentExams: { term: string; date: string; detail: string }[]
  subjects: { name: string; type: string; duration: string; score: string; rule: string }[]
  milestones: { stage: string; title: string; desc: string }[]
  checklist: { id: string; title: string; detail: string }[]
}

type ExamInfoPayload = {
  source: 'live' | 'cache' | 'offline'
  fetchedAt: number | null
  warning: string
  batch: string
  batches: { id: string; label: string }[]
  regions: RegionWindow[]
  notices: OfficialNotice[]
  contacts: ContactItem[]
  portals: PortalItem[]
  guide: ExamGuide
}

const STATUS_META: Record<RegionStatus, { label: string; tone: string }> = {
  open: { label: '报名中', tone: 'open' },
  paying: { label: '缴费中', tone: 'paying' },
  upcoming: { label: '即将开始', tone: 'upcoming' },
  closed: { label: '本期已结束', tone: 'closed' },
  unknown: { label: '待公布', tone: 'closed' },
}

const REGION_ALIASES: Record<string, string[]> = {
  深圳: ['广东'],
  厦门: ['福建'],
  青岛: ['山东'],
  兵团: ['新疆生产建设兵团', '兵团'],
  新疆兵团: ['新疆生产建设兵团', '兵团'],
  香港: ['泛亞教育', '香港'],
  澳门: ['澳門生産力', '澳门'],
}

function matchContact(regionName: string, contacts: ContactItem[]) {
  if (!regionName) return null
  const clean = regionName.replace(/[省市自治区]/g, '')
  const direct = contacts.find((c) => c.agency.includes(clean))
  if (direct) return direct
  const aliases = REGION_ALIASES[clean] || []
  for (const kw of aliases) {
    const found = contacts.find((c) => c.agency.includes(kw))
    if (found) return found
  }
  return null
}

function formatDateTime(ts: number | null) {
  if (!ts) return '—'
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function ExamInfo() {
  const { state, setState, today, open, toast } = useSite()
  const [data, setData] = useState<ExamInfoPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('各地报名')
  const [regionQuery, setRegionQuery] = useState('')
  const [onlyActive, setOnlyActive] = useState(false)
  const [noticeQuery, setNoticeQuery] = useState('')
  const [noticeCat, setNoticeCat] = useState('全部')
  const [contactQuery, setContactQuery] = useState('')

  useEffect(() => {
    let alive = true
    setLoading(true)
    request<ExamInfoPayload>('exam-info')
      .then((res) => {
        if (!alive) return
        setData(res)
        setError('')
      })
      .catch((err: Error) => {
        if (!alive) return
        setError(err.message || '加载报考资讯失败')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  async function handleRefresh() {
    setRefreshing(true)
    try {
      const res = await request<ExamInfoPayload>('exam-info/refresh', {})
      setData(res)
      setError('')
      toast(
        STATIC_MODE
          ? '已拉取站点最新同步的官网快照（每日自动更新）'
          : res.source === 'live'
            ? '已同步官网最新报考资讯'
            : '官网暂不可达，已保留本地缓存',
      )
    } catch (err) {
      toast((err as Error).message || '刷新失败，请检查网络')
    } finally {
      setRefreshing(false)
    }
  }

  const selectedRegionName = state.region || data?.regions[0]?.name || '北京'
  const selectedRegion = useMemo(
    () => data?.regions.find((r) => r.name === selectedRegionName) || data?.regions[0] || null,
    [data, selectedRegionName],
  )
  const selectedContact = useMemo(
    () => (data && selectedRegion ? matchContact(selectedRegion.name, data.contacts) : null),
    [data, selectedRegion],
  )

  const activeRegionsCount = useMemo(
    () => (data?.regions || []).filter((r) => ['open', 'paying', 'upcoming'].includes(r.status)).length,
    [data],
  )

  const filteredRegions = useMemo(() => {
    const q = regionQuery.trim().toLowerCase()
    return (data?.regions || []).filter((r) => {
      if (onlyActive && !['open', 'paying', 'upcoming'].includes(r.status)) return false
      if (!q) return true
      return r.name.toLowerCase().includes(q) || r.registration.includes(q) || r.payment.includes(q)
    })
  }, [data, regionQuery, onlyActive])

  const filteredNotices = useMemo(() => {
    const q = noticeQuery.trim().toLowerCase()
    return (data?.notices || []).filter((n) => {
      if (noticeCat === '重点关注' && !n.relevant) return false
      if (noticeCat !== '全部' && noticeCat !== '重点关注' && n.category !== noticeCat) return false
      if (!q) return true
      return n.title.toLowerCase().includes(q) || n.date.includes(q) || n.category.includes(q)
    })
  }, [data, noticeQuery, noticeCat])

  const filteredContacts = useMemo(() => {
    const q = contactQuery.trim().toLowerCase()
    return (data?.contacts || []).filter((c) => {
      if (!q) return true
      return c.agency.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    })
  }, [data, contactQuery])

  const checkedIds = state.examChecks || []
  const remain = difference(state.plan.target, today)

  function selectRegion(name: string) {
    setState((s) => ({ ...s, region: name }))
    toast(`已将「${name}」设为我的考区`)
  }

  function toggleCheck(id: string) {
    setState((s) => {
      const list = s.examChecks || []
      return {
        ...s,
        examChecks: list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
      }
    })
  }

  const syncDesc = !data
    ? '正在加载中国计算机技术职业资格网（ruankao.org.cn）最新报名与考务信息...'
    : STATIC_MODE
      ? `来源：中国计算机技术职业资格网（ruankao.org.cn） · 每日自动同步 · 更新于 ${formatDateTime(data.fetchedAt)}`
      : data.source === 'offline'
        ? `离线基线快照（${formatDateTime(data.fetchedAt)}） · 联网后可点击刷新同步官网动态`
        : `来源：中国计算机技术职业资格网（ruankao.org.cn） · ${data.source === 'live' ? '实时同步' : '本机缓存'}于 ${formatDateTime(data.fetchedAt)}`

  return (
    <div className="exam-info">
      <Heading title="报考资讯" desc={syncDesc}>
        <button className="outline" disabled={loading || refreshing} onClick={handleRefresh}>
          <RefreshCw size={16} className={refreshing ? 'spin' : ''} />
          {refreshing ? '同步中...' : '刷新官网资讯'}
        </button>
        <a
          className="primary"
          href="https://bm.ruankao.org.cn/sign/welcome"
          target="_blank"
          rel="noreferrer"
        >
          前往官网报名
          <ExternalLink size={16} />
        </a>
      </Heading>

      {error && (
        <div className="info-alert error">
          <span>{error}</span>
          <button className="outline" onClick={handleRefresh}>
            重试
          </button>
        </div>
      )}

      {data?.warning && (
        <div className="info-alert">
          <BellRing size={16} />
          <span>{data.warning}</span>
        </div>
      )}

      {loading && !data ? (
        <Panel title="正在加载报考资讯">
          <div className="empty">正在从官网或本地缓存读取最新报名时间、公告与报考指南...</div>
        </Panel>
      ) : data ? (
        <>
          <div className="info-top-grid">
            <Panel
              className="info-region-card"
              title={
                <>
                  <MapPin size={18} />
                  我的考区
                </>
              }
              action={
                <select
                  className="info-region-select"
                  aria-label="选择我的考区"
                  value={selectedRegion?.name || ''}
                  onChange={(e) => selectRegion(e.target.value)}
                >
                  {data.regions.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              }
            >
              {selectedRegion ? (
                <>
                  <div className="info-region-head">
                    <strong>{selectedRegion.name}考区</strong>
                    <span className="badge">{data.batch || '最新批次'}</span>
                    <span className={'info-status ' + STATUS_META[selectedRegion.status].tone}>
                      {STATUS_META[selectedRegion.status].label}
                    </span>
                  </div>
                  <div className="info-kv-list">
                    <div className="info-kv">
                      <span>报名时间</span>
                      <strong>{selectedRegion.registration}</strong>
                    </div>
                    <div className="info-kv">
                      <span>缴费时间</span>
                      <strong>{selectedRegion.payment}</strong>
                    </div>
                    {selectedContact && (
                      <div className="info-kv">
                        <span>当地考办</span>
                        <strong>
                          {selectedContact.agency} · {selectedContact.phone}
                        </strong>
                      </div>
                    )}
                  </div>
                  <p className="sub info-hint">
                    {activeRegionsCount > 0
                      ? `当前全国有 ${activeRegionsCount} 个考区处于报名、缴费或即将开放状态，请留意截止时间。`
                      : '当前展示最近一期官网批次供参考。系统架构设计师通常在每年 3–4 月（上）与 8–9 月（下）报名，官网开启新批次后点击右上角「刷新官网资讯」即可同步。'}
                  </p>
                  <div className="info-card-actions">
                    <button className="outline" onClick={() => open({ kind: 'plan' })}>
                      <SlidersHorizontal size={15} />
                      目标日 {state.plan.target}（{remain >= 0 ? `剩 ${remain} 天` : '已过'}）
                    </button>
                    <a
                      className="link"
                      href="https://bm.ruankao.org.cn/sign/welcome"
                      target="_blank"
                      rel="noreferrer"
                    >
                      去官方平台核对
                      <ArrowUpRight size={15} />
                    </a>
                  </div>
                </>
              ) : (
                <div className="empty">暂无考区报名数据，请点击右上角刷新。</div>
              )}
            </Panel>

            <Panel
              className="info-portals-card"
              title={
                <>
                  <ShieldCheck size={18} />
                  官方服务直达
                </>
              }
              action={<span className="sub">全部直连 ruankao.org.cn</span>}
            >
              <div className="info-portals">
                {data.portals.map((p) => (
                  <a
                    key={p.id}
                    className="info-portal"
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <div className="between">
                      <strong>{p.title}</strong>
                      <span className="badge">{p.badge}</span>
                    </div>
                    <p>{p.desc}</p>
                    <span className="info-portal-go">
                      打开官网
                      <ArrowUpRight size={14} />
                    </span>
                  </a>
                ))}
              </div>
            </Panel>
          </div>

          <Tabs labels={['各地报名', '官方公告', '考试指南', '各地考办']} current={tab} change={setTab} />

          {tab === '各地报名' && (
            <Panel
              title={
                <>
                  全国各省市报名与缴费时间
                  {data.batch && <span className="badge">{data.batch}</span>}
                </>
              }
              action={<span className="sub">共 {filteredRegions.length} 个考区</span>}
            >
              <div className="filters">
                <SearchBox
                  value={regionQuery}
                  onChange={setRegionQuery}
                  placeholder="搜索省市考区，如 北京、上海、广东、浙江..."
                />
                {activeRegionsCount > 0 && (
                  <button
                    className={'chip' + (onlyActive ? ' selected' : '')}
                    onClick={() => setOnlyActive(!onlyActive)}
                  >
                    仅看进行中/即将开始（{activeRegionsCount}）
                  </button>
                )}
              </div>
              {filteredRegions.length ? (
                <div className="info-table">
                  <div className="info-table-head">
                    <span>考区</span>
                    <span>状态</span>
                    <span>报名有效时间</span>
                    <span>缴费时间</span>
                    <span>操作</span>
                  </div>
                  {filteredRegions.map((r) => {
                    const isMine = r.name === selectedRegion?.name
                    const meta = STATUS_META[r.status]
                    return (
                      <div className={'info-table-row' + (isMine ? ' mine' : '')} key={r.name}>
                        <div className="info-cell-name">
                          <strong>{r.name}</strong>
                          {isMine && <span className="badge">我的考区</span>}
                        </div>
                        <div>
                          <span className={'info-status ' + meta.tone}>{meta.label}</span>
                        </div>
                        <div className="info-cell-time">
                          <small>报名</small>
                          {r.registration}
                        </div>
                        <div className="info-cell-time">
                          <small>缴费</small>
                          {r.payment}
                        </div>
                        <div className="info-cell-ops">
                          {!isMine && (
                            <button className="link" onClick={() => selectRegion(r.name)}>
                              设为我的考区
                            </button>
                          )}
                          <a
                            className="link"
                            href="https://bm.ruankao.org.cn/sign/welcome"
                            target="_blank"
                            rel="noreferrer"
                          >
                            报名入口
                            <ArrowUpRight size={14} />
                          </a>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="empty">没有匹配的考区，请调整搜索关键词。</div>
              )}
            </Panel>
          )}

          {tab === '官方公告' && (
            <Panel
              title={
                <>
                  <Megaphone size={18} />
                  软考官网公告与政策动态
                </>
              }
              action={<span className="sub">共 {filteredNotices.length} 条</span>}
            >
              <div className="filters">
                <SearchBox
                  value={noticeQuery}
                  onChange={setNoticeQuery}
                  placeholder="搜索公告关键词，如 架构、批次、成绩、模拟、大纲..."
                />
                <div className="chips">
                  {['全部', '重点关注', '工作动态', '考试安排', '政策法规'].map((cat) => (
                    <button
                      key={cat}
                      className={'chip' + (noticeCat === cat ? ' selected' : '')}
                      onClick={() => setNoticeCat(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
              {filteredNotices.length ? (
                filteredNotices.map((n) => (
                  <a
                    className="listrow info-notice-row"
                    key={n.url}
                    href={n.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span className="info-notice-date">{n.date || '官方'}</span>
                    <div className="info-notice-main">
                      <strong>{n.title}</strong>
                      <div className="meta">
                        <span>{n.category}</span>
                        {n.relevant && (
                          <>
                            <i />
                            <span className="info-relevant">考务重点</span>
                          </>
                        )}
                      </div>
                    </div>
                    <ArrowUpRight size={16} className="sub" />
                  </a>
                ))
              ) : (
                <div className="empty">没有匹配的公告。</div>
              )}
            </Panel>
          )}

          {tab === '考试指南' && (
            <div className="stack">
              <Panel
                title={
                  <>
                    <CalendarClock size={18} />
                    {data.guide.qualification} · 核心报考规则
                  </>
                }
              >
                <div className="info-rules-grid">
                  <div className="info-rule-box">
                    <h4>开考频次</h4>
                    <p>{data.guide.frequency}</p>
                  </div>
                  <div className="info-rule-box">
                    <h4>报考条件</h4>
                    <p>{data.guide.eligibility}</p>
                  </div>
                  <div className="info-rule-box">
                    <h4>合格标准</h4>
                    <p>{data.guide.passRule}</p>
                  </div>
                </div>
                <div className="info-recent-box">
                  <h4>近两期官方开考记录（参考）</h4>
                  <div className="info-recent-list">
                    {data.guide.recentExams.map((e) => (
                      <div className="info-recent-item" key={e.term}>
                        <span className="badge">
                          {e.term} · {e.date}
                        </span>
                        <p>{e.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </Panel>

              <Panel title="三科机考科目、连考时长与交卷规则">
                <div className="info-subjects-grid">
                  {data.guide.subjects.map((sub, idx) => (
                    <div className="info-subject-card" key={sub.name}>
                      <div className="between">
                        <h3>{sub.name}</h3>
                        <span className="badge">{sub.score}</span>
                      </div>
                      <p className="info-subject-type">{sub.type}</p>
                      <div className="info-subject-duration">时长：{sub.duration}</div>
                      <p>{sub.rule}</p>
                      <button
                        type="button"
                        className="link info-subject-go"
                        onClick={() => go('map?view=catalog&subject=' + idx)}
                      >
                        查看分科考点清单
                        <ArrowUpRight size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel title="全年报考与备考关键时间轴">
                <div className="info-timeline">
                  {data.guide.milestones.map((m, i) => (
                    <div className="info-milestone" key={m.title}>
                      <div className="info-milestone-step">{i + 1}</div>
                      <div>
                        <div className="info-milestone-head">
                          <span className="badge">{m.stage}</span>
                          <strong>{m.title}</strong>
                        </div>
                        <p>{m.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel
                title={
                  <>
                    <ClipboardCheck size={18} />
                    报名前核对清单
                  </>
                }
                action={
                  <span className="badge">
                    {checkedIds.length} / {data.guide.checklist.length} 已核对
                  </span>
                }
              >
                <div className="info-checklist">
                  {data.guide.checklist.map((item) => {
                    const done = checkedIds.includes(item.id)
                    return (
                      <button
                        type="button"
                        key={item.id}
                        className={'info-check-item' + (done ? ' done' : '')}
                        onClick={() => toggleCheck(item.id)}
                      >
                        <span className="info-check-box">
                          {done ? <Check size={14} strokeWidth={2.5} /> : <CheckCircle2 size={14} />}
                        </span>
                        <div>
                          <strong>{item.title}</strong>
                          <p>{item.detail}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </Panel>
            </div>
          )}

          {tab === '各地考办' && (
            <Panel
              title={
                <>
                  <Phone size={18} />
                  各省级考试机构联系方式
                </>
              }
              action={<span className="sub">共 {filteredContacts.length} 家机构</span>}
            >
              <div className="filters">
                <SearchBox
                  value={contactQuery}
                  onChange={setContactQuery}
                  placeholder="搜索省份、考试机构名称或电话..."
                />
              </div>
              {filteredContacts.length ? (
                filteredContacts.map((c) => (
                  <div className="listrow info-contact-row" key={c.agency}>
                    <div>
                      <strong>{c.agency}</strong>
                    </div>
                    <span className="info-phone">{c.phone}</span>
                  </div>
                ))
              ) : (
                <div className="empty">没有匹配的省级考办信息。</div>
              )}
            </Panel>
          )}
        </>
      ) : null}
    </div>
  )
}
