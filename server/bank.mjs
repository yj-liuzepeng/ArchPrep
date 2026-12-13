import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename } from 'node:path'
import { sample } from './sample.mjs'

const read = (path) => readFileSync(path, 'utf8')
const markdown = read('data/knowledge/three-color-cards.md')
export const cards = [...markdown.matchAll(/^## (\d+)\. (.+)\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)].map(
  ([, n, title, body]) => ({
    id: Number(n),
    title: title.replace(/（核心重点）/, '').trim(),
    body: body.trim(),
    group: '知识专题',
  }),
)
for (const [path, group] of [
  ['case-templates', '案例模板'],
  ['essay-guides', '论文指南'],
  ['essay-guides/samples', '论文范文'],
]) {
  const folder = 'data/knowledge/' + path
  for (const file of readdirSync(folder)
    .filter((f) => f.endsWith('.md'))
    .sort()) {
    cards.push({
      id: cards.length + 1,
      title: basename(file, '.md'),
      body: read(folder + '/' + file),
      group,
    })
  }
}
cards.push({
  id: cards.length + 1,
  title: '来源与授权',
  group: '资料说明',
  body: read('data/knowledge/ATTRIBUTION.md') + '\n\n' + read('data/knowledge/LICENSE'),
})

cards.push({
  id: 39,
  title: '专业英语 · 架构词汇',
  group: '补充讲义',
  body: `### 架构与质量
- Availability 可用性，关注服务能否在需要时提供。
- Reliability 可靠性，关注给定条件和时间内能否无故障运行。
- Scalability 可伸缩性，关注增加资源后能否支撑更大负载。
- Maintainability 可维护性，关注定位、修改和验证变更的成本。
- Interoperability 互操作性，关注不同系统交换并使用信息的能力。
- Throughput 吞吐量，关注单位时间完成的请求数。
- Latency 延迟，关注请求到响应之间的时间。

### 设计与开发
- Coupling 耦合，指模块之间的依赖程度。Cohesion 内聚，指模块内部各部分的联系程度。
- Encapsulation 封装，对外提供接口，隐藏实现细节。
- Abstraction 抽象，保留关键特性，忽略不相关细节。
- Inheritance 继承，允许派生类沿用基类特性。
- Polymorphism 多态，相同接口可对应多种具体实现。
- Requirement 需求，Constraint 约束，Trade-off 权衡。
- Stakeholder 利益相关者，Artifact 制品，Component 构件，Connector 连接件。
- Deployment 部署，Integration 集成，Verification 验证，Validation 确认。
- Fault tolerance 容错，Redundancy 冗余，Failover 故障转移，Recovery 恢复。

### 阅读方法
先标出填空位置和限制条件，特别留意 not、except、least 和 most。再根据上下文确定词性，最后把候选词代回原句，检查技术含义是否成立。

ArchPrep 原创补充讲义。`,
})

// This is a retrieval index, separate from the original source's chapter numbers.
const rules = [
  [19, /CQRS|事件溯源|秒杀|主从复制/i],
  [6, /Redis|RDBMS|自然连接|关系R[（(]|实体集|Elasticsearch/i],
  [9, /IEEE802|连续时间信号|编码方式|数据传输规范|CRC（/i],
  [10, /国家秘密|非授权泄密|数据安全|个人信息保护|出境安全|AI系统中/],
  [13, /约束条件下|数字里|1000之间|吨贵金属|总共有 100|定义域|两人合作|排队系统|关键字序列|哈夫曼/],
  [15, /Transformer|推荐|多模态|信息模态|世界模型|知识图谱|联邦学习|向量检索|Prompt Engineering/i],
  [1, /REST和GraphQL|C\/S结构|事件驱动|Web服务|SOAP协议|WSDL/i],
  [7, /RAID|芯片|GPU/i],
  [25, /COM支持/],
  [18, /企业信息集成/],
  [20, /McCabe/i],
  [5, /用例|CMMI|结构化分析|遗留系统|系统工程|配置项|每名学生/],
  [2, /操作效率|性能评估|吞吐量/],
  [2, /质量属性|质量场景|质量需求|ATAM|SAAM|敏感点|权衡点|效用树|架构评估|可修改性|可用性战术|架构评价/i],
  [3, /设计模式|工厂方法|观察者模式|适配器模式|单例模式|创建型模式|行为型模式/],
  [4, /UML|统一建模|用例图|类图|序列图|状态图|活动图|协作图|时序图/i],
  [27, /数据流图|DFD\b/i],
  [19, /CAP理论|分布式事务|分布式一致性|Raft|Paxos|两阶段提交|最终一致性/i],
  [6, /数据库|SQL|关系代数|元组|关系模式|范式|函数依赖|事务隔离|数据仓库|关系演算|主键|数据模型|数据挖掘/i],
  [23, /嵌入式|实时调度|实时操作系统/],
  [22, /面向方面|AOP\b|面向切面/i],
  [21, /架构描述语言|ADL\b/i],
  [11, /可靠性|MTBF|容错|失效率|MTTR|故障率|平均无故障|冗余系统/i],
  [14, /著作权|知识产权|专利|商标|标准化|产权人|侵权|保护期限/],
  [
    10,
    /信息安全|安全架构|加密|解密|网络安全|数字签名|数字证书|攻击|安全协议|防火墙|身份认证|密钥|访问控制|安全性|密码学|摘要算法|安全策略/,
  ],
  [
    9,
    /计算机网络|TCP|路由|以太网|子网|七层模型|OSI\b|IP地址|IPv[46]|信道|交换机|网络协议|局域网|数据链路|网络拓扑|通信协议|传输层|HTTP\b|DNS\b/i,
  ],
  [
    8,
    /操作系统|进程|信号量|死锁|PV操作|磁盘调度|文件管理|文件系统|页面置换|存储管理|线程|虚拟存储|页表|位示图/i,
  ],
  [
    7,
    /计算机组成|硬件|流水线|指令|寄存器|CPU|总线|Cache|高速缓存|存储器|内存|磁盘|海明码|计算机体系|处理器|浮点数|主存|校验码/i,
  ],
  [
    12,
    /项目管理|关键路径|项目时间|成本管理|工程项目|进度管理|挣值|风险管理|配置管理|项目计划|项目经理|项目成本/,
  ],
  [13, /线性规划|数学基础|决策论|最短路|时间复杂度|排序算法|运筹|图论|算法|二叉树|概率|抽样|队列|矩阵/],
  [26, /DevOps|持续集成|持续交付|持续部署|CI\/CD/i],
  [20, /内聚|耦合度|软件度量/],
  [24, /中间件|消息总线|CORBA|J2EE|EJB\b|JMS\b/i],
  [25, /构件|COM\+|组件模型|组装模型/],
  [
    18,
    /企业架构|企业信息化|信息系统|企业应用集成|电子政务|电子商务|TOGAF|Zachman|ERP\b|CRM\b|企业资源|信息化规划|业务流程/i,
  ],
  [
    15,
    /新技术|人工智能|大数据|云计算|物联网|区块链|容器|云原生|边缘计算|数字孪生|机器学习|虚拟化|深度学习|大模型|机器人|微服务|Hadoop|Spark\b/i,
  ],
  [1, /架构|体系结构|管道|黑板|解释器|过滤器|软件风格|DSSA|ABSD|SOA\b|层次式|面向服务|设计风格/i],
  [5, /软件工程|需求|测试|开发|设计|生命周期|逆向工程|面向对象|软件维护|软件过程|敏捷|程序|软件|瀑布|文档/],
]
const topics = {
  7: '计算机组成与体系结构',
  15: '新技术与微服务',
  18: '企业架构与信息化',
  23: '嵌入式系统',
  39: '专业英语',
  40: '综合考点',
}
function classify(q) {
  const stem = q.stem.replace(/【考友回忆版】/g, '')
  if (
    q.chapters?.some((c) => c.includes('英语')) ||
    (stem.replace(/[^a-zA-Z]/g, '').length > 85 && (stem.match(/[\u4e00-\u9fff]/g)?.length || 0) < 12) ||
    /Read the following|英文段落|^Which of the/i.test(stem)
  )
    return 39
  const label = q.topics?.[0] || ''
  if (label.includes('软件架构风格')) return 1
  if (label.includes('性能指标')) return 2
  if (label.includes('其他杂项')) return /中间件/.test(stem) ? 24 : 1
  if (label.includes('质量属性') && /可靠性|MTBF|冗余系统/i.test(stem) && !/质量属性|架构评估/.test(stem))
    return 11
  const contents = [
    label.includes('硬件、指令') ? '' : label,
    stem.slice(0, 220),
    q.chapters?.join(' '),
    Object.values(q.options).join(' '),
    q.explanation?.slice(0, 200),
  ]
  for (const s of contents) {
    const hit = s && rules.find(([, re]) => re.test(s))
    if (hit) return hit[0]
  }
  return 40
}
// A few shared passages are stored only once, or just above the first
// numbered item in the upstream Markdown. Preserve every original bank id.
const imported = read('data/bank/questions.jsonl')
  .trim()
  .split('\n')
  .map((row) => JSON.parse(row))
function attachPassages() {
  for (const [year, first] of [
    [2024, 79],
    [2025, 15],
  ]) {
    const paper = year + '年 下半年 综合知识'
    const group = imported.filter(
      (q) =>
        q.paper === paper &&
        q.source_type === 'open_exam_recall' &&
        q.number >= first &&
        q.number < first + 5,
    )
    const source = read('data/open_sources/awesome-ruankao/exams/' + year + '年下半年/综合知识.md')
    const passage = source
      .split('\n')
      .find(
        (line) =>
          (line.includes('（71）') && line.includes('（75）')) ||
          (line.includes('(71)') && line.includes('(75)')),
      )
    if (!passage) continue
    for (const q of group) {
      const blank = 71 + q.number - first
      q.stem = '请填写第 ' + blank + ' 空。\n\n' + passage
      q.explanation = q.explanation?.split(/\n---\s*\n## 数据来源/)[0].trim()
    }
  }
  for (const n of [1, 3, 7]) {
    const group = imported.filter((q) => q.paper === '2026-模拟卷' + n + ' 综合知识' && q.number >= 71)
    const sample = group.find((q) => q.number === 71)?.stem
    if (!sample) continue
    for (const q of group) {
      if (n === 1) q.stem = '请填写第 ' + q.number + ' 空。\n\n' + q.stem
      else if (q.stem.length < 500 && q.stem.includes('passage')) {
        const prefix = sample.split('\n\nAccording to the passage,')[0]
        q.stem = prefix + '\n\n' + q.stem
      }
    }
  }
}
attachPassages()
export const questions = [...sample, ...imported].map((q) => {
  const card = classify(q)
  const type =
    q.source_type === 'paper_web_ocr' && /回忆/.test(q.stem.slice(0, 15))
      ? 'open_exam_recall'
      : q.source_type
  const images = [...q.images, ...q.crop_images].map((m) => m.path).filter(Boolean)
  return {
    id: q.id,
    type,
    source: q.source,
    paper: q.paper,
    number: q.number,
    subject: q.subject,
    stem: q.stem,
    options: q.options,
    parts: q.subquestions.filter((p) => p && !p.includes('请在答题卡上作答')),
    answer: q.answer,
    explanation: q.explanation,
    flags: q.review_flags,
    review: q.status === 'needs_review',
    images,
    refs: q.references.map((r) => ({ file: r.file, page: r.page_start })),
    card: card === 40 ? 0 : card,
    topic: topics[card] || cards[card - 1].title,
    fp: q.fingerprint || q.id,
  }
})
export const files = existsSync('output/pdf')
  ? readdirSync('output/pdf', { recursive: true })
      .filter((p) => p.endsWith('.pdf'))
      .sort()
  : []
export const bank = new Map(questions.map((q) => [q.id, q]))
