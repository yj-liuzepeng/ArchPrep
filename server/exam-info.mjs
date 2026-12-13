import { existsSync, readFileSync } from 'node:fs'

const OFFICIAL_HOSTS = new Set(['www.ruankao.org.cn', 'bm.ruankao.org.cn'])
const CACHE_KEY = 'exam_info'
const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 8500
const FALLBACK_PATH = 'data/exam-info-fallback.json'

const SOURCES = {
  registration: 'https://bm.ruankao.org.cn/sign/welcome',
  work: 'https://www.ruankao.org.cn/index/work.html',
  plan: 'https://www.ruankao.org.cn/exam/plan.html',
  policy: 'https://www.ruankao.org.cn/exam/policy.html',
  contact: 'https://www.ruankao.org.cn/exam/contact.html',
}

export const PORTALS = [
  {
    id: 'register',
    title: '全国网上报名入口',
    desc: '选择考区完成实名登录、填报与网上缴费',
    url: 'https://bm.ruankao.org.cn/sign/welcome',
    badge: '报名/缴费',
  },
  {
    id: 'official',
    title: '软考官方网站',
    desc: '中国计算机技术职业资格网（年度计划与通告）',
    url: 'https://www.ruankao.org.cn/',
    badge: '权威公告',
  },
  {
    id: 'card',
    title: '准考证打印入口',
    desc: '通常于考前 5–7 天按考区陆续开放打印',
    url: 'https://bm.ruankao.org.cn/shortCut/searchCard',
    badge: '考前必备',
  },
  {
    id: 'score',
    title: '成绩查询入口',
    desc: '一般于考后约 1 个月开通，三科均 ≥ 45 分通过',
    url: 'https://bm.ruankao.org.cn/index.php/query/score',
    badge: '查分入口',
  },
  {
    id: 'cert',
    title: '合格证书查询',
    desc: '查询软考电子合格证明与纸质证书进度',
    url: 'https://bm.ruankao.org.cn/index.php/query/certificate',
    badge: '证书核验',
  },
  {
    id: 'vexam',
    title: '官方机考模拟平台',
    desc: '考前演练机考作答、画图工具与论文输入',
    url: 'https://bm.ruankao.org.cn/sign/in?type=query&s=vexam/download/main',
    badge: '机考演练',
  },
  {
    id: 'books',
    title: '官方指定教材与大纲',
    desc: '清华大学出版社官方购书渠道（系统架构设计师教程第2版）',
    url: 'https://www.ruankao.org.cn/book/main.html',
    badge: '官方教材',
  },
]

export const EXAM_GUIDE = {
  qualification: '系统架构设计师（软考高级）',
  frequency: '通常一年两次（上半年 5 月下旬、下半年 10 月下旬），以当年官方工作安排为准',
  eligibility: '不限学历、专业、年龄与工作年限；实行属地化管理，按户籍、居住证、社保或学籍所在考区就近报考',
  passRule:
    '实行相对固定合格标准，三科满分均为 75 分、各科 45 分及格；需在同一次考试中全部通过，单科成绩不滚动保留（部分乡村振兴重点帮扶县适用单独划线）',
  recentExams: [
    {
      term: '2026 年上半年',
      date: '2026-05-23',
      detail: '上午 08:30–12:30 综合知识+案例分析连考；下午 14:30–16:30 论文；6 月 29 日开放查分',
    },
    {
      term: '2026 年下半年',
      date: '2026-10-24',
      detail: '上午 08:30–12:30 综合知识+案例分析连考；下午 14:30–16:30 论文；11 月 26 日开放查分',
    },
  ],
  subjects: [
    {
      name: '综合知识',
      type: '客观单选题（75 题）',
      duration: '120–150 分钟（与案例连考，总计 240 分钟）',
      score: '满分 75 / 合格 45',
      rule: '满 120 分钟可交卷进入案例分析；未用完的时间自动顺延给案例分析科目使用',
    },
    {
      name: '案例分析',
      type: '主观简答题（5 选 3：第 1 题必答 + 后 4 题任选 2 题）',
      duration: '90–120 分钟（含综合知识节余时间）',
      score: '满分 75 / 合格 45',
      rule: '紧接综合知识连考，支持机考在线画图与编辑；考试结束前 60 分钟可交卷离场',
    },
    {
      name: '论文写作',
      type: '命题项目论述（多题选 1，约 2000–2500 字）',
      duration: '120 分钟（下午独立场次）',
      score: '满分 75 / 合格 45',
      rule: '全程闭卷机考打字作答，须结合真实项目经验论述，本科目不得提前交卷离场',
    },
  ],
  milestones: [
    {
      stage: '1–2 月',
      title: '年度工作计划发布',
      desc: '人社部与软考办公布全年开考资格及日期，确认系统架构设计师上/下半年排期。',
    },
    {
      stage: '3–4 月 / 8–9 月',
      title: '各省市分批报名缴费',
      desc: '各省开放时间不同（窗口通常仅 7–20 天），需完成国家网络身份认证与属地审核并及时缴费。',
    },
    {
      stage: '考前 1–2 周',
      title: '机考模拟与打印准考证',
      desc: '下载官方机考模拟系统熟悉连考切换与画图工具，并在考前一周打印纸质准考证。',
    },
    {
      stage: '5 月下旬 / 10 月下旬',
      title: '全国统一机考',
      desc: '上午综合+案例 4 小时连考，下午论文 2 小时；注意携带有效身份证件与准考证。',
    },
    {
      stage: '考后约 1 个月',
      title: '成绩查询与电子证书',
      desc: '在软考官网查询三科成绩，合格后按当地人事考试网通知申领电子合格证明或纸质证书。',
    },
  ],
  checklist: [
    {
      id: 'auth',
      title: '完成「国家网络身份认证」实名核验',
      detail: '全国软考报名平台已接入国家网络身份认证，提前完成 APP 注册与人脸识别可避免报名高峰期卡顿。',
    },
    {
      id: 'locality',
      title: '确认报考地属地证明要求',
      detail: '部分省市在报名审核时要求提供当地社保记录、居住证、户籍或在校学籍证明，需查看本省当年考务公告。',
    },
    {
      id: 'photo',
      title: '准备白底免冠证件照',
      detail: '报名系统通常需使用官方照片验证工具处理后的白底电子证件照（JPG 格式），将用于准考证与证书。',
    },
    {
      id: 'payment',
      title: '盯紧缴费截止时间',
      detail: '信息提交与审核通过后必须按时完成网上缴费，逾期未缴费视为自动放弃报名。',
    },
    {
      id: 'vexam',
      title: '考前实操官方机考模拟系统',
      detail: '提前练习机考界面内的流程图/架构图绘制、计算器调用与论文长文打字排版，减少考场时间损耗。',
    },
    {
      id: 'book',
      title: '核对官方大纲与第 2 版教材',
      detail: '以《系统架构设计师教程（第 2 版）》及最新考试大纲为准，结合 ArchPrep 知识卡与真题针对性复习。',
    },
  ],
}

export function decodeEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n)
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ''
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16)
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ''
    })
}

export function stripHtml(str) {
  return decodeEntities(String(str || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

export function safeOfficialUrl(raw, base = 'https://www.ruankao.org.cn/') {
  if (!raw) return null
  try {
    const u = new URL(decodeEntities(String(raw).trim()), base)
    if (u.protocol !== 'https:' || !OFFICIAL_HOSTS.has(u.hostname)) return null
    return u.toString()
  } catch {
    return null
  }
}

export function parseChinaTimestamp(text) {
  const m = String(text || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})/)
  if (!m) return null
  const [, y, mo, d, h, mi] = m
  const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}T${h.padStart(2, '0')}:${mi}:00+08:00`
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? ms : null
}

function splitRange(rangeStr) {
  const parts = String(rangeStr || '').split(/\s*[~～—至]+\s*/)
  return {
    start: parseChinaTimestamp(parts[0]),
    end: parseChinaTimestamp(parts[1]),
  }
}

export function computeRegionStatus(registration, payment, now = Date.now()) {
  const reg = splitRange(registration)
  const pay = splitRange(payment)
  if (reg.start && reg.end && now >= reg.start && now <= reg.end) return 'open'
  if (pay.start && pay.end && now >= pay.start && now <= pay.end) return 'paying'
  if (reg.start && now < reg.start) return 'upcoming'
  if (reg.end && now > reg.end) return 'closed'
  return 'unknown'
}

export function parseRegistrationPage(html, now = Date.now()) {
  const batches = []
  let activeBatch = ''
  const selectMatch = html.match(/<select[^>]*id=["']taskid["'][^>]*>([\s\S]*?)<\/select>/i)
  if (selectMatch) {
    for (const m of selectMatch[1].matchAll(/<option([^>]*)>([\s\S]*?)<\/option>/gi)) {
      const attrs = m[1]
      const label = stripHtml(m[2])
      if (!label) continue
      const valMatch = attrs.match(/value=["']([^"']+)["']/i)
      const selected = /selected/i.test(attrs)
      if (selected && !activeBatch) activeBatch = label
      batches.push({ id: valMatch ? valMatch[1] : label, label })
    }
  }
  if (!activeBatch && batches.length) activeBatch = batches[0].label

  const regions = []
  const rowRe = /<div class="layui-row listCont selectorg">([\s\S]*?)<\/div>\s*<\/div>/gi
  for (const m of html.matchAll(rowRe)) {
    const inner = m[1]
    const cols = [...inner.matchAll(/<div[^>]*>([\s\S]*?)<\/div>/gi)].map((c) => stripHtml(c[1]))
    if (cols.length < 3) continue
    const [name, registration, payment] = cols
    if (!name || name === '机构名称') continue
    regions.push({
      name,
      registration,
      payment,
      status: computeRegionStatus(registration, payment, now),
    })
  }
  return { batch: activeBatch, batches: batches.slice(0, 8), regions }
}

const HIGHLIGHT_RE = /架构|高级|批次|工作安排|工作计划|成绩|模拟练习|单独划线|合格标准|考试大纲/

export function parseNoticeList(html, category, base = 'https://www.ruankao.org.cn/') {
  const items = []
  const seen = new Set()
  for (const m of html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
    const li = m[1]
    if (!li.includes('/article/content/')) continue
    const linkMatch = li.match(/<a[^>]*href=["']([^"']+\/article\/content\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i)
    if (!linkMatch) continue
    const url = safeOfficialUrl(linkMatch[1], base)
    if (!url || seen.has(url)) continue
    seen.add(url)
    const title = stripHtml(linkMatch[2])
    const dateMatch = stripHtml(li).match(/(\d{4}-\d{2}-\d{2})/)
    const date = dateMatch ? dateMatch[1] : ''
    if (!title) continue
    items.push({
      title,
      date,
      category,
      url,
      relevant: HIGHLIGHT_RE.test(title),
    })
  }
  return items
}

export function parseContactsPage(html) {
  const contacts = []
  for (const m of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => stripHtml(c[1]))
    if (cells.length < 2) continue
    const [agency, phone] = cells
    if (!agency || agency === '单位名称' || agency.includes('服务电话')) continue
    contacts.push({ agency, phone: phone || '见当地考务通知' })
  }
  return contacts
}

function loadFallback() {
  if (!existsSync(FALLBACK_PATH)) {
    return {
      fetchedAt: null,
      batch: '',
      batches: [],
      regions: [],
      notices: [],
      contacts: [],
    }
  }
  try {
    return JSON.parse(readFileSync(FALLBACK_PATH, 'utf8'))
  } catch {
    return { fetchedAt: null, batch: '', batches: [], regions: [], notices: [], contacts: [] }
  }
}

function hydrate(data, source, now, warning = '') {
  const regions = (data.regions || []).map((r) => ({
    ...r,
    status: computeRegionStatus(r.registration, r.payment, now),
  }))
  const notices = (data.notices || [])
    .filter((n) => safeOfficialUrl(n.url))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  return {
    source,
    fetchedAt: data.fetchedAt || null,
    warning,
    batch: data.batch || '',
    batches: data.batches || [],
    regions,
    notices,
    contacts: data.contacts || [],
    portals: PORTALS,
    guide: EXAM_GUIDE,
  }
}

export function examInfoService(db, fetcher = fetch) {
  const readCache = db.prepare(`SELECT value FROM kv WHERE key='${CACHE_KEY}'`)
  const writeCache = db.prepare(`INSERT OR REPLACE INTO kv VALUES ('${CACHE_KEY}',?)`)

  async function fetchText(url) {
    const res = await fetcher(url, {
      headers: {
        'User-Agent': 'ArchPrep/1.0 (+https://github.com/yj-liuzepeng/ArchPrep)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.text()
  }

  function stored() {
    const raw = readCache.get()?.value
    if (!raw) return null
    try {
      return JSON.parse(raw)
    } catch {
      return null
    }
  }

  async function refresh(now = Date.now()) {
    const base = stored() || loadFallback()
    const [regRes, workRes, planRes, policyRes, contactRes] = await Promise.allSettled([
      fetchText(SOURCES.registration),
      fetchText(SOURCES.work),
      fetchText(SOURCES.plan),
      fetchText(SOURCES.policy),
      fetchText(SOURCES.contact),
    ])

    let succeeded = 0
    let batch = base.batch || ''
    let batches = base.batches || []
    let regions = base.regions || []
    if (regRes.status === 'fulfilled') {
      const parsed = parseRegistrationPage(regRes.value, now)
      if (parsed.regions.length) {
        batch = parsed.batch
        batches = parsed.batches
        regions = parsed.regions
        succeeded++
      }
    }

    const noticesByUrl = new Map()
    const fetchedNotices = []
    if (workRes.status === 'fulfilled') {
      const items = parseNoticeList(workRes.value, '工作动态')
      if (items.length) {
        fetchedNotices.push(...items)
        succeeded++
      }
    }
    if (planRes.status === 'fulfilled') {
      const items = parseNoticeList(planRes.value, '考试安排')
      if (items.length) {
        fetchedNotices.push(...items)
        succeeded++
      }
    }
    if (policyRes.status === 'fulfilled') {
      const items = parseNoticeList(policyRes.value, '政策法规')
      if (items.length) {
        fetchedNotices.push(...items)
        succeeded++
      }
    }
    for (const item of fetchedNotices.length ? fetchedNotices : base.notices || []) {
      if (!noticesByUrl.has(item.url)) noticesByUrl.set(item.url, item)
    }
    const notices = [...noticesByUrl.values()].sort((a, b) => (b.date || '').localeCompare(a.date || ''))

    let contacts = base.contacts || []
    if (contactRes.status === 'fulfilled') {
      const parsedContacts = parseContactsPage(contactRes.value)
      if (parsedContacts.length) {
        contacts = parsedContacts
        succeeded++
      }
    }

    if (succeeded === 0) {
      const fallbackSource = stored() ? 'cache' : 'offline'
      return hydrate(
        base,
        fallbackSource,
        now,
        '暂时无法连接中国计算机技术职业资格网，当前展示本地缓存/基线信息，联网后可点击刷新。',
      )
    }

    const next = {
      fetchedAt: now,
      batch,
      batches,
      regions,
      notices,
      contacts,
    }
    writeCache.run(JSON.stringify(next))
    const warning =
      succeeded < 5 ? '部分官网栏目加载超时，已保留其余栏目最新数据与本地缓存。' : ''
    return hydrate(next, 'live', now, warning)
  }

  async function get({ force = false, now = Date.now() } = {}) {
    const cached = stored()
    if (!force && cached && cached.fetchedAt && now - cached.fetchedAt < CACHE_TTL_MS) {
      return hydrate(cached, 'cache', now)
    }
    return refresh(now)
  }

  return { get, refresh }
}
