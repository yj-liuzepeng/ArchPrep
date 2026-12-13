import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import {
  computeRegionStatus,
  examInfoService,
  parseContactsPage,
  parseNoticeList,
  parseRegistrationPage,
  safeOfficialUrl,
} from '../server/exam-info.mjs'

test('报名状态计算准确区分报名中、缴费中、即将开始与已结束', () => {
  const reg = '2027-03-10 09:00 ~ 2027-03-20 17:00'
  const pay = '2027-03-10 09:00 ~ 2027-03-22 23:59'
  assert.equal(computeRegionStatus(reg, pay, Date.parse('2027-03-01T10:00:00+08:00')), 'upcoming')
  assert.equal(computeRegionStatus(reg, pay, Date.parse('2027-03-15T10:00:00+08:00')), 'open')
  assert.equal(computeRegionStatus(reg, pay, Date.parse('2027-03-21T10:00:00+08:00')), 'paying')
  assert.equal(computeRegionStatus(reg, pay, Date.parse('2027-03-25T10:00:00+08:00')), 'closed')
})

test('官网报名页、公告页、考办页解析与外链域名校验', () => {
  assert.equal(safeOfficialUrl('https://www.ruankao.org.cn/exam/plan.html'), 'https://www.ruankao.org.cn/exam/plan.html')
  assert.equal(safeOfficialUrl('https://bm.ruankao.org.cn/sign/welcome'), 'https://bm.ruankao.org.cn/sign/welcome')
  assert.equal(safeOfficialUrl('https://evil.example.com/article/content/1.html'), null)
  assert.equal(safeOfficialUrl('javascript:alert(1)'), null)

  const regHtml = `
    <select name="taskid" id="taskid">
      <option selected="selected" value="2703">2027年上半年软考</option>
      <option value="2607">2026年下半年软考</option>
    </select>
    <div class="layui-row listCont selectorg"><div class="layui-col-md3 col1">北京</div><div class="layui-col-md4 col2 timeW">2027-03-10 09:00 ~ 2027-03-20 17:00</div><div class="layui-col-md4 col2 timeW">2027-03-10 09:00 ~ 2027-03-22 17:00</div><div class="layui-col-md1 col2"><a href="javascript:;">进入</a></div></div>
    <div class="layui-row listCont selectorg"><div class="layui-col-md3 col1">上海</div><div class="layui-col-md4 col2 timeW">2027-03-15 10:00 ~ 2027-03-25 16:00</div><div class="layui-col-md4 col2 timeW">2027-03-15 10:00 ~ 2027-03-25 23:59</div><div class="layui-col-md1 col2"><a href="javascript:;">进入</a></div></div>
  `
  const parsed = parseRegistrationPage(regHtml, Date.parse('2027-03-12T12:00:00+08:00'))
  assert.equal(parsed.batch, '2027年上半年软考')
  assert.equal(parsed.batches.length, 2)
  assert.equal(parsed.regions.length, 2)
  assert.equal(parsed.regions[0].status, 'open')
  assert.equal(parsed.regions[1].status, 'upcoming')

  const noticeHtml = `
    <ul>
      <li><span>[2027-02-10]</span><a href="https://www.ruankao.org.cn/article/content/270210.html">2027年度计算机软件资格考试工作安排</a></li>
      <li><span>[2027-02-10]</span><a href="https://www.ruankao.org.cn/article/content/270210.html">重复链接应去重</a></li>
      <li><span>[2027-02-08]</span><a href="https://evil.example.com/article/content/999.html">非法外链应忽略</a></li>
    </ul>
  `
  const notices = parseNoticeList(noticeHtml, '考试安排')
  assert.equal(notices.length, 1)
  assert.equal(notices[0].relevant, true)
  assert.equal(notices[0].date, '2027-02-10')

  const contactHtml = `
    <table>
      <tr><th>单位名称</th><th>服务电话</th></tr>
      <tr><td>北京市人事考评办公室</td><td>010-12333</td></tr>
      <tr><td>上海市职业能力考试院</td><td>021-12333</td></tr>
    </table>
  `
  const contacts = parseContactsPage(contactHtml)
  assert.equal(contacts.length, 2)
  assert.equal(contacts[0].phone, '010-12333')
})

test('报考资讯服务支持 SQLite 缓存、强制刷新与断网兜底', async () => {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE kv(key TEXT PRIMARY KEY, value TEXT NOT NULL)')
  let calls = 0
  const okHtml = (url) => {
    if (url.includes('bm.ruankao.org.cn')) {
      return `<select id="taskid"><option selected value="1">2027年上半年软考</option></select>
      <div class="layui-row listCont selectorg"><div class="col1">广东</div><div class="col2">2027-03-10 09:00 ~ 2027-03-20 17:00</div><div class="col2">2027-03-10 09:00 ~ 2027-03-21 17:00</div><div class="col2">进入</div></div>`
    }
    if (url.includes('contact.html')) {
      return `<table><tr><td>广东省人事考试局</td><td>020-12333-9</td></tr></table>`
    }
    return `<ul><li>2027-02-12 <a href="https://www.ruankao.org.cn/article/content/270212.html">关于2027年上半年批次安排的通告</a></li></ul>`
  }
  const svc = examInfoService(db, async (url) => {
    calls++
    return { ok: true, status: 200, text: async () => okHtml(url) }
  })

  const t0 = Date.parse('2027-03-15T10:00:00+08:00')
  const live = await svc.get({ now: t0 })
  assert.equal(live.source, 'live')
  assert.equal(live.batch, '2027年上半年软考')
  assert.equal(live.regions[0].status, 'open')
  assert.equal(calls, 5)

  // Within cache TTL: zero new network calls, status still dynamically updated
  const cached = await svc.get({ now: t0 + 60 * 1000 })
  assert.equal(cached.source, 'cache')
  assert.equal(calls, 5)

  // Offline fallback when network fails on a fresh DB
  const db2 = new DatabaseSync(':memory:')
  db2.exec('CREATE TABLE kv(key TEXT PRIMARY KEY, value TEXT NOT NULL)')
  const offlineSvc = examInfoService(db2, async () => {
    throw new Error('network down')
  })
  const fallback = await offlineSvc.get({ now: t0 })
  assert.equal(fallback.source, 'offline')
  assert.ok(fallback.warning.length > 0)
  assert.ok(fallback.regions.length >= 30)
  assert.ok(fallback.notices.length >= 15)
  assert.ok(fallback.contacts.length >= 30)
  assert.ok(fallback.portals.length >= 6)
  assert.equal(fallback.guide.subjects.length, 3)
})
