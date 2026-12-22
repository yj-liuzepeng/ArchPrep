import { isDaily, isScored, shift, weekday, type Question, type Study, type report } from './study.ts'

export type SyllabusSubject = '综合知识' | '案例分析' | '论文'

export type SyllabusItem = {
  index: number
  id: string
  name: string
  short: string
  stage: number
  subject: SyllabusSubject
  subjectIndex: 0 | 1 | 2
  bookChapter: number
  bookRef: string
  outlineRef: string
  desc: string
  goal: string
  flow: [string, string, string]
  flowLabels?: [string, string, string]
  selfCheck: { q: string; a: string }
  cards: number[]
  focusCard: number
  matchCards: number[]
  matchRegex?: RegExp
  featuredIds?: string[]
}

export type SyllabusStage = {
  id: number
  title: string
  note: string
  detail: string
  goal: string
  items: number[]
}

export const SUBJECT_LABELS = ['综合知识', '案例分析', '论文写作'] as const
export const SUBJECT_HINTS = ['辨概念 · 会计算', '读材料 · 画图作答', '审题 · 论证决策'] as const
export const TOPOLOGY_LINKS: [number, number][] = [
  [1, 3],
  [2, 3],
  [3, 4],
  [3, 5],
  [4, 6],
  [5, 6],
  [6, 7],
]

export const STAGES: SyllabusStage[] = [
  {
    id: 1,
    title: '系统基础',
    note: '软硬件 · 网络',
    detail: '计算机 · 网络 · 信息系统',
    goal: '画出一次业务请求的路径，说明性能瓶颈和方案约束',
    items: [0, 1, 13],
  },
  {
    id: 2,
    title: '工程与数据',
    note: '建模 · 数据库',
    detail: '需求 · 建模 · 数据库',
    goal: '从需求画出模型，解释实体、约束、接口和测试设计',
    items: [3, 4, 22],
  },
  {
    id: 3,
    title: '架构设计',
    note: '风格 · 分层',
    detail: '风格 · 企业架构 · 分层',
    goal: '给出两个候选方案，用业务约束解释取舍',
    items: [5, 14, 15, 23],
  },
  {
    id: 4,
    title: '质量与演化',
    note: '评估 · 可靠性',
    detail: '评估 · 可靠性 · 维护',
    goal: '拆解场景，识别敏感点和权衡点，给出验证方法',
    items: [6, 7, 8, 25],
  },
  {
    id: 5,
    title: '安全设计',
    note: '权限 · 防护',
    detail: '权限 · 防护 · 安全评估',
    goal: '标明信任边界，为风险匹配控制措施和验证证据',
    items: [2, 20, 26],
  },
  {
    id: 6,
    title: '专项架构',
    note: '云原生 · 服务',
    detail: '云原生 · 服务 · 大数据',
    goal: '按场景画出架构，说明约束、备选方案、代价及验证方法',
    items: [9, 16, 17, 18, 19, 21, 24],
  },
  {
    id: 7,
    title: '三科实战',
    note: '综合 · 案例 · 论文',
    detail: '限时练习 · 分科复盘',
    goal: '分科复盘错答、猜答和遗漏，返回具体考点再练',
    items: [],
  },
  {
    id: 8,
    title: '全程穿插',
    note: '标准 · 数学 · 英语',
    detail: '标准 · 数学 · 专业英语',
    goal: '轮换练习规则辨析、计算建模和技术短文，每周回看未涉及的组',
    items: [10, 11, 12],
  },
]

export const QUALITY_SIX_ELEMENTS = [
  { key: '刺激源', value: '检索用户（发起检索请求的内部/外部角色）', status: '明确' },
  { key: '刺激', value: '主检索服务超时（触发系统响应的事件）', status: '明确' },
  { key: '环境', value: '正常负载下', status: '明确' },
  { key: '受刺激对象', value: '企业知识库检索服务（或整个检索子系统）', status: '明确' },
  { key: '响应', value: '切换到只读缓存，并标注数据更新时间', status: '明确' },
  { key: '响应度量', value: '检测到超时后 2 秒内返回降级结果（缓存陈旧上限待按业务补充）', status: '部分待补充' },
]

export const SYLLABUS_ITEMS: SyllabusItem[] = [
  {
    index: 0,
    id: 'k01',
    name: '计算机系统',
    short: '计算机系统',
    stage: 1,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 2,
    bookRef: '教程第 2 章',
    outlineRef: '综合 1 · 计算机系统基础',
    desc: '硬件与存储、操作系统与中间件、网络与协议、语言与多媒体、嵌入式、系统工程与性能',
    goal: '能拆解一次请求的硬件、操作系统与网络链路耗时，定位真实瓶颈',
    flow: ['分解请求', '测量耗时', '定位瓶颈'],
    selfCheck: {
      q: '想定位一次请求的性能瓶颈，先看什么？',
      a: '先拆出网络、排队、执行与存储耗时，再按占比和资源利用率验证瓶颈。不要只看 CPU 利用率。',
    },
    cards: [7, 8, 9, 24],
    focusCard: 7,
    matchCards: [7, 8, 9, 24],
  },
  {
    index: 1,
    id: 'k02',
    name: '信息系统',
    short: '信息系统',
    stage: 1,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 3,
    bookRef: '教程第 3 章',
    outlineRef: '综合 2 · 信息系统基础',
    desc: '系统生命周期、业务处理、管理信息、决策支持、专家系统、办公自动化、ERP 与行业应用',
    goal: '区分 TPS、MIS、DSS 等信息系统类型及适用业务目标',
    flow: ['记录订单', '汇总报表', '辅助决策'],
    selfCheck: {
      q: '收银、月报和销售预测各侧重哪类系统？',
      a: '收银侧重交易处理，月报侧重管理信息，预测和方案比较侧重决策支持。同一产品可以包含三类功能。',
    },
    cards: [18],
    focusCard: 18,
    matchCards: [18],
  },
  {
    index: 2,
    id: 'k03',
    name: '信息安全基础',
    short: '安全基础',
    stage: 5,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 4,
    bookRef: '教程第 4 章',
    outlineRef: '综合 3 · 信息安全技术',
    desc: '安全目标、信任与身份、访问控制、数据保护、密钥管理、数字签名、安全保障与评估',
    goal: '辨析对称/非对称加密、数字签名、PKI 与常见访问控制模型',
    flow: ['确认身份', '判断权限', '记录操作'],
    selfCheck: {
      q: '用户登录成功，为什么还要检查订单归属？',
      a: '登录只确认身份。读取订单时还要用当前用户、订单归属和操作类型检查访问权限。',
    },
    cards: [10],
    focusCard: 10,
    matchCards: [10],
  },
  {
    index: 3,
    id: 'k04',
    name: '软件工程与项目管理',
    short: '软件工程',
    stage: 2,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 5,
    bookRef: '教程第 5 章',
    outlineRef: '综合 4 · 软件工程基础',
    desc: '过程模型、需求工程、DFD 与 UML、设计模式、测试、净室与构件开发、进度与风险、配置与质量管理',
    goal: '熟练区分开发模型、UML/DFD 视图、设计模式意图、耦合内聚与关键路径',
    flow: ['澄清需求', '建立模型', '设计测试'],
    selfCheck: {
      q: '用什么图表达角色目标和对象之间的消息先后？',
      a: '用例图表达角色与系统功能的关系，顺序图表达参与者之间按时间发生的消息。',
    },
    cards: [5, 3, 4, 27, 12, 20, 25, 26],
    focusCard: 5,
    matchCards: [5, 3, 4, 27, 12, 20, 25, 26],
  },
  {
    index: 4,
    id: 'k05',
    name: '数据库设计',
    short: '数据库',
    stage: 2,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 6,
    bookRef: '教程第 6 章',
    outlineRef: '综合 5 · 数据库设计基础',
    desc: '关系代数、函数依赖与范式、ER 模型、SQL、索引、事务与并发、数据访问接口、NoSQL',
    goal: '能做范式分解、ER 转关系模式、并发隔离判断与缓存一致性分析',
    flow: ['识别实体', '设计关系', '选择索引'],
    selfCheck: {
      q: '学生与课程是多对多，怎样转换成关系表？',
      a: '增加选课表，引用学生和课程的主键。若允许跨学期重复选课，唯一性约束还需考虑学期或开课实例。',
    },
    cards: [6, 19],
    focusCard: 6,
    matchCards: [6],
  },
  {
    index: 5,
    id: 'k06',
    name: '架构风格与设计方法',
    short: '架构方法',
    stage: 3,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 7,
    bookRef: '教程第 7 章',
    outlineRef: '综合 6 · 系统架构设计基础',
    desc: '构件与连接件、4+1 视图、ADL、基于架构的开发、风格与复用、特定领域架构',
    goal: '结合约束对比常见架构风格，掌握 ABSD、DSSA、ADL 与 4+1 视图',
    flow: ['抽取约束', '比较风格', '记录决策'],
    selfCheck: {
      q: '多段独立数据转换需要自由组合，先考虑什么风格？',
      a: '可先比较管道与过滤器风格。每个过滤器独立转换数据，前后阶段约定输入输出格式，还要评估格式转换的代价。',
    },
    cards: [1, 21, 22, 25],
    focusCard: 1,
    matchCards: [1, 21, 22],
  },
  {
    index: 6,
    id: 'k07',
    name: '质量属性与架构评估',
    short: '质量属性',
    stage: 4,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 8,
    bookRef: '教程 8.1.3、8.2、8.3',
    outlineRef: '综合 7.1.3 · 质量属性与评估',
    desc: '质量属性场景六要素、架构策略、效用树、敏感点与权衡点、风险识别、ATAM 评估',
    goal: '精准拆解质量属性场景六要素，识别敏感点与权衡点并完成 ATAM 评估',
    flow: ['主检索超时', '切换只读缓存', '2 秒内返回'],
    flowLabels: ['刺激', '响应', '响应度量'],
    selfCheck: {
      q: '延长缓存有效期会带来什么取舍？',
      a: '降级时更容易命中缓存，也更可能返回旧数据。评估时同时观察可用性和数据新鲜度。',
    },
    cards: [2, 31, 37],
    focusCard: 2,
    matchCards: [2],
    featuredIds: ['ap-scenario-1', 'ap-scenario-2', 'ap-scenario-3', 'ap-scenario-4', 'ap-scenario-5'],
  },
  {
    index: 7,
    id: 'k08',
    name: '软件可靠性',
    short: '可靠性',
    stage: 4,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 9,
    bookRef: '教程第 9 章',
    outlineRef: '综合 8 · 系统可靠性基础',
    desc: '故障与失效、可靠性模型、冗余与容错、可靠性管理、测试与评价',
    goal: '掌握串/并联可靠度计算、MTBF/MTTR 指标、容错与冗余设计原则',
    flow: ['描述失效', '配置冗余', '验证恢复'],
    selfCheck: {
      q: '两台服务器共用一个电源，还能直接按独立并联系统计算吗？',
      a: '不能直接套用独立失效假设。电源属于共同故障点，应单独建模，并检查切换机制。',
    },
    cards: [11],
    focusCard: 11,
    matchCards: [11],
  },
  {
    index: 8,
    id: 'k09',
    name: '架构演化与维护',
    short: '架构演化',
    stage: 4,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 10,
    bookRef: '教程第 10 章',
    outlineRef: '综合 9 · 软件架构演化与维护',
    desc: '演化动因与分类、演化过程、可持续演化、变更评估、迁移、维护与回退',
    goal: '识别架构演化阶段与评估方法，设计可兼容、可回退的平滑迁移步骤',
    flow: ['分析影响', '分步迁移', '验证切换'],
    selfCheck: {
      q: '旧接口要改名，怎样让旧客户端继续工作？',
      a: '保留兼容接口，通过适配层转发，观察旧调用量与错误率。确认迁移完成并预留回退路径后再下线。',
    },
    cards: [1, 5, 26],
    focusCard: 1,
    matchCards: [1, 5, 26],
    matchRegex: /演化|遗留系统|逆向工程|再工程|维护|重构|迁移|持续交付|灰度|蓝绿/,
  },
  {
    index: 9,
    id: 'k10',
    name: '新技术及其应用',
    short: '新技术',
    stage: 6,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 11,
    bookRef: '教程第 11 章',
    outlineRef: '综合 10 · 未来信息综合技术',
    desc: '信息物理系统、人工智能、机器人、边缘计算、数字孪生、云计算与大数据',
    goal: '理解云、边、AI、数字孪生与物联网等新技术的边界与典型落地场景',
    flow: ['端侧采集', '边缘处理', '云端汇总'],
    selfCheck: {
      q: '工厂设备在断网时仍需快速告警，处理逻辑放在哪？',
      a: '可在设备或现场边缘节点完成实时判断，网络恢复后再同步记录。另需考虑本地资源、故障与模型更新。',
    },
    cards: [15],
    focusCard: 15,
    matchCards: [15],
  },
  {
    index: 10,
    id: 'k11',
    name: '标准化与知识产权',
    short: '标准与产权',
    stage: 8,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 0,
    bookRef: '大纲专项',
    outlineRef: '综合 11 · 标准化与知识产权',
    desc: '标准类别、制定机构与生命周期、软件文档规范、著作权与专利、许可范围',
    goal: '准确区分职务作品权属、著作权/专利保护期、商标与常见开源许可',
    flow: ['辨别对象', '确认权属', '核对许可'],
    selfCheck: {
      q: '复用第三方软件，准备一份怎样的检查表？',
      a: '列明组件及版本、来源、许可文本、使用及分发方式、需保留的声明和待核查义务。题目有条件时先逐项对应。',
    },
    cards: [14],
    focusCard: 14,
    matchCards: [14],
  },
  {
    index: 11,
    id: 'k12',
    name: '应用数学与算法',
    short: '应用数学',
    stage: 8,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 0,
    bookRef: '大纲专项',
    outlineRef: '综合 12 · 应用数学与算法',
    desc: '概率统计、图论、组合分析、算法选择、运筹与网络计划、数学建模',
    goal: '掌握线性规划、最短路、最小生成树、动态规划与排序复杂度计算',
    flow: ['明确目标', '建立模型', '检查结果'],
    selfCheck: {
      q: '从一个点送到另一个点，与连通所有站点的最低总成本，模型一样吗？',
      a: '前者可建成最短路径问题。后者在无向连通图且边成本固定等条件下可用最小生成树。',
    },
    cards: [13],
    focusCard: 13,
    matchCards: [13],
  },
  {
    index: 12,
    id: 'k13',
    name: '专业英语',
    short: '专业英语',
    stage: 8,
    subject: '综合知识',
    subjectIndex: 0,
    bookChapter: 0,
    bookRef: '大纲专项',
    outlineRef: '综合 13 · 专业英语阅读',
    desc: '架构与工程术语、上下文推断、句间逻辑、技术短文阅读',
    goal: '熟悉高频架构英文术语，快速抓上下文主干完成 5 空完形填空',
    flow: ['找主干', '看逻辑', '核术语'],
    selfCheck: {
      q: '如何区分 latency 与 throughput？',
      a: 'latency 关注一次操作的延迟，throughput 关注单位时间完成的工作量。结合题干中的时间或速率单位判断。',
    },
    cards: [39],
    focusCard: 39,
    matchCards: [39],
  },
  {
    index: 13,
    id: 'k14',
    name: '系统规划与选型',
    short: '系统规划',
    stage: 1,
    subject: '案例分析',
    subjectIndex: 1,
    bookChapter: 0,
    bookRef: '大纲专项',
    outlineRef: '案例 1 · 系统规划与可行性分析',
    desc: '可行性、成本与约束、现状分析、新旧方案比较、资源复用与实施风险',
    goal: '结合材料约束完成现状诊断、方案对比与可行性论证',
    flow: ['梳理现状', '比较方案', '论证可行'],
    selfCheck: {
      q: '题目要求保留原有设备，方案比较要写什么？',
      a: '列出现有设备能力、兼容条件、改造和维护成本，并说明选用方案及验证方法。',
    },
    cards: [16, 29, 30, 18],
    focusCard: 18,
    matchCards: [18, 5, 12],
    matchRegex: /规划|可行性|选型|需求|现状|改造|遗留|评估|风险|成本/,
  },
  {
    index: 14,
    id: 'k15',
    name: '信息系统架构',
    short: '企业架构',
    stage: 3,
    subject: '案例分析',
    subjectIndex: 1,
    bookChapter: 12,
    bookRef: '教程第 12 章',
    outlineRef: '案例 2 · 信息系统架构设计',
    desc: '业务与技术目标、企业架构、架构开发方法 ADM、现状与目标架构、迁移路线',
    goal: '用业务/数据/应用/技术四层视图梳理企业集成与迁移路线',
    flow: ['业务目标', '架构差距', '迁移计划'],
    selfCheck: {
      q: '怎样把消除重复录入转成一项架构改进？',
      a: '找出重复维护的数据和责任系统，明确主数据归属、共享接口、同步机制和迁移顺序。',
    },
    cards: [18, 16, 29, 30],
    focusCard: 18,
    matchCards: [18, 1, 2],
  },
  {
    index: 15,
    id: 'k16',
    name: '分层与物联网架构',
    short: '分层设计',
    stage: 3,
    subject: '案例分析',
    subjectIndex: 1,
    bookChapter: 13,
    bookRef: '教程第 13 章',
    outlineRef: '案例 3 · 层次式架构设计',
    desc: '表现层、中间层、数据访问层、数据规划、物联网分层与跨层依赖',
    goal: '合理划分表现、业务、数据与持久化边界，避免跨层紧耦合',
    flow: ['界面接入', '业务规则', '数据访问'],
    selfCheck: {
      q: '多端下单的库存校验应该放在哪一层？',
      a: '业务规则集中在服务端业务层，数据层负责保证并发更新的正确性。界面校验只能辅助提示。',
    },
    cards: [1, 6, 16, 30],
    focusCard: 1,
    matchCards: [1, 6, 4],
  },
  {
    index: 16,
    id: 'k17',
    name: '云原生与微服务',
    short: '云原生',
    stage: 6,
    subject: '案例分析',
    subjectIndex: 1,
    bookChapter: 14,
    bookRef: '教程第 14 章',
    outlineRef: '案例 4 · 云原生架构设计',
    desc: '服务边界、容器与编排、服务治理、弹性伸缩、持续交付与可观测性',
    goal: '设计高并发、可弹性伸缩且具备容错与可观测性的云原生方案',
    flow: ['监测负载', '调整副本', '验证效果'],
    selfCheck: {
      q: '应用扩容后延迟仍很高，要补查哪些线索？',
      a: '结合调用链、队列积压和数据库负载排查共享瓶颈，再判断继续扩容是否有效。',
    },
    cards: [15, 19, 26, 29],
    focusCard: 15,
    matchCards: [15, 19, 2, 1],
    matchRegex: /微服务|云原生|容器|Kubernetes|弹性|降级|缓存|熔断|分布式|高并发|网关|消息队列/i,
  },
  {
    index: 17,
    id: 'k18',
    name: '面向服务架构',
    short: 'SOA',
    stage: 6,
    subject: '案例分析',
    subjectIndex: 1,
    bookChapter: 15,
    bookRef: '教程第 15 章',
    outlineRef: '案例 5 · 面向服务架构设计',
    desc: '服务契约、松耦合、服务组合、集成协议、治理与 SOA 落地步骤',
    goal: '掌握 ESB、服务注册/编排、契约兼容与 SOA/微服务差异辨析',
    flow: ['定义契约', '组合服务', '治理版本'],
    selfCheck: {
      q: '旧系统接口差异很大，怎样减少调用方重复适配？',
      a: '明确统一契约，用适配器转换格式及协议，约定版本兼容规则，并评估额外延迟和维护成本。',
    },
    cards: [1, 24, 35],
    focusCard: 1,
    matchCards: [1, 18, 24],
    matchRegex: /SOA|ESB|服务总线|Web服务|服务组合|面向服务|契约|集成|适配器/i,
  },
  {
    index: 18,
    id: 'k19',
    name: '嵌入式与实时系统',
    short: '嵌入式',
    stage: 6,
    subject: '案例分析',
    subjectIndex: 1,
    bookChapter: 16,
    bookRef: '教程第 16 章',
    outlineRef: '案例 6 · 嵌入式系统架构设计',
    desc: '实时约束、资源预算、任务调度、软硬件分工、可靠性与实时架构设计',
    goal: '分析硬/软实时约束、RTOS 调度条件（RMS/EDF）与软硬件协同设计',
    flow: ['提取时限', '安排任务', '验证最坏值'],
    selfCheck: {
      q: '平均响应时间很短，能证明硬实时任务达标吗？',
      a: '不能。需要考虑最坏执行时间、阻塞与抢占，并验证在给定调度条件下是否满足截止期。',
    },
    cards: [23, 7, 8],
    focusCard: 23,
    matchCards: [23, 7, 8],
  },
  {
    index: 19,
    id: 'k20',
    name: '通信系统架构',
    short: '通信系统',
    stage: 6,
    subject: '案例分析',
    subjectIndex: 1,
    bookChapter: 17,
    bookRef: '教程第 17 章',
    outlineRef: '案例 7 · 通信系统架构设计',
    desc: '通信网络结构、组网与链路规划、容量、网络可靠性、隔离与安全',
    goal: '规划网络拓扑、带宽冗余、故障域隔离与切换验证方案',
    flow: ['估算流量', '设计拓扑', '验证切换'],
    selfCheck: {
      q: '两条专线为何可能同时中断？',
      a: '排查是否共用管道、出口设备或供电，说明如何分离故障域，并给出切换验证方法。',
    },
    cards: [9],
    focusCard: 9,
    matchCards: [9],
  },
  {
    index: 20,
    id: 'k21',
    name: '安全架构',
    short: '安全架构',
    stage: 5,
    subject: '案例分析',
    subjectIndex: 1,
    bookChapter: 18,
    bookRef: '教程第 18 章',
    outlineRef: '案例 8 · 安全架构设计',
    desc: '安全模型、体系规划、WPDRRC、网络与数据库保护、风险分析和恢复验证',
    goal: '识别攻击面与信任边界，匹配安全控制、脱敏审计与灾备验证',
    flow: ['划分边界', '设计控制', '检查证据'],
    selfCheck: {
      q: '多租户报表系统如何验证数据隔离？',
      a: '明确租户身份来源，检查查询、缓存和导出环节的授权与隔离，并通过跨租户访问的拒绝记录验证。',
    },
    cards: [10, 29, 30],
    focusCard: 10,
    matchCards: [10],
  },
  {
    index: 21,
    id: 'k22',
    name: '大数据架构',
    short: '大数据',
    stage: 6,
    subject: '案例分析',
    subjectIndex: 1,
    bookChapter: 19,
    bookRef: '教程第 19 章',
    outlineRef: '案例 9 · 大数据架构设计',
    desc: '数据采集与存储、批处理和流处理、Lambda 与 Kappa、重算、时效与成本',
    goal: '对比 Lambda 与 Kappa 架构，结合实时性、重算与成本选型数据链路',
    flow: ['采集事件', '处理数据', '提供查询'],
    selfCheck: {
      q: '如何比较两种架构在历史数据重算上的差别？',
      a: 'Lambda 常以批处理层重算，另有实时路径。Kappa 主要通过重放事件复用流处理逻辑，需要足够的日志留存与处理能力。',
    },
    cards: [15, 6, 19],
    focusCard: 15,
    matchCards: [15, 6, 19],
    matchRegex: /大数据|Lambda|Kappa|批处理|流处理|数据仓库|数仓|Hadoop|Spark|Flink|Kafka|Redis|NoSQL|分库分表/i,
  },
  {
    index: 22,
    id: 'k23',
    name: '系统建模',
    short: '论文建模',
    stage: 2,
    subject: '论文',
    subjectIndex: 2,
    bookChapter: 20,
    bookRef: '写作方法见第 20 章',
    outlineRef: '论文 1 · 系统建模方向',
    desc: '问题抽象、结构化与面向对象建模、数据库建模、可靠性与评估模型',
    goal: '结合真实项目写出模型如何揭示业务矛盾并直接指导架构落地',
    flow: ['明确问题', '选择模型', '指导决策'],
    selfCheck: {
      q: '如何避免写成图形符号介绍？',
      a: '选一处模型揭示的实际矛盾，交代参与角色、修改前后的关系和对设计决策的影响。',
    },
    cards: [4, 5, 6, 32, 33, 34],
    focusCard: 5,
    matchCards: [4, 5, 6, 3],
  },
  {
    index: 23,
    id: 'k24',
    name: '软件架构设计',
    short: '架构论文',
    stage: 3,
    subject: '论文',
    subjectIndex: 2,
    bookChapter: 20,
    bookRef: '写作方法见第 20 章',
    outlineRef: '论文 2 · 软件架构设计方向',
    desc: '风格选择、特定领域架构、属性驱动设计、实时系统、架构演化、评估与风险',
    goal: '围绕真实项目写清个人职责、备选方案取舍、代价与验证数据',
    flow: ['项目约束', '方案取舍', '效果证据'],
    selfCheck: {
      q: '一段架构决策至少要讲清什么？',
      a: '写清本人职责、关键约束、被放弃的备选方案、决策原因、落地代价及真实验证结果。',
    },
    cards: [1, 2, 17, 32, 33, 34, 35, 37],
    focusCard: 1,
    matchCards: [1, 2, 18, 25],
    featuredIds: ['ap-scenario-5'],
  },
  {
    index: 24,
    id: 'k25',
    name: '系统设计',
    short: '设计论文',
    stage: 6,
    subject: '论文',
    subjectIndex: 2,
    bookChapter: 20,
    bookRef: '写作方法见第 20 章',
    outlineRef: '论文 3 · 系统总体与专项设计方向',
    desc: '系统总体设计、分布式与服务、大数据、交互、嵌入式、存储与数据库、网络环境、性能与安全、中间件和构件',
    goal: '沿真实业务链路写清模块边界、接口协作与专项技术落地效果',
    flow: ['划分边界', '描述协作', '回应题意'],
    selfCheck: {
      q: '如何把总体设计写得具体？',
      a: '沿一个真实业务请求说明模块责任、接口和数据流，再论证关键设计怎样回应题目要求。',
    },
    cards: [15, 19, 17, 32, 33, 34, 36],
    focusCard: 15,
    matchCards: [15, 19, 6, 9, 12, 13, 20, 22],
  },
  {
    index: 25,
    id: 'k26',
    name: '可靠性分析与设计',
    short: '可靠性论文',
    stage: 4,
    subject: '论文',
    subjectIndex: 2,
    bookChapter: 20,
    bookRef: '写作方法见第 20 章',
    outlineRef: '论文 4 · 可靠性与高可用方向',
    desc: '故障与可靠性模型、容错、备份恢复、可靠性预测与评估',
    goal: '写清故障模型、检测切换条件、容错/恢复演练与真实可用性观测',
    flow: ['定位故障', '明确目标', '验证恢复'],
    selfCheck: {
      q: '写完主备部署后还缺什么？',
      a: '说明故障检测、切换条件、数据恢复和演练结果，区分预期目标与实际观测，记录未解决的问题。',
    },
    cards: [11, 2, 32, 33, 37],
    focusCard: 11,
    matchCards: [11, 2],
  },
  {
    index: 26,
    id: 'k27',
    name: '安全与保密设计',
    short: '安全论文',
    stage: 5,
    subject: '论文',
    subjectIndex: 2,
    bookChapter: 20,
    bookRef: '写作方法见第 20 章',
    outlineRef: '论文 5 · 安全与保密设计方向',
    desc: '访问控制、完整性、数据保护、通信安全、安全评估与认证',
    goal: '结合真实角色边界说明授权、数据保护与安全审计/测试证据',
    flow: ['识别风险', '落实控制', '验证边界'],
    selfCheck: {
      q: '怎样说明权限方案确实有效？',
      a: '选真实角色与业务边界，说明授权、变更和撤销流程，并给出脱敏测试记录或审计结论。',
    },
    cards: [10, 32, 33, 34],
    focusCard: 10,
    matchCards: [10],
  },
]

export const TEXTBOOK_CHAPTERS: { chapter: number; title: string; itemIndex: number }[] = [
  { chapter: 1, title: '架构师的职责与能力', itemIndex: 5 },
  { chapter: 2, title: '计算机系统与性能', itemIndex: 0 },
  { chapter: 3, title: '业务与信息系统', itemIndex: 1 },
  { chapter: 4, title: '信息安全技术', itemIndex: 2 },
  { chapter: 5, title: '软件工程与管理', itemIndex: 3 },
  { chapter: 6, title: '数据库建模与设计', itemIndex: 4 },
  { chapter: 7, title: '软件架构方法', itemIndex: 5 },
  { chapter: 8, title: '质量属性与评估', itemIndex: 6 },
  { chapter: 9, title: '软件可靠性', itemIndex: 7 },
  { chapter: 10, title: '架构演化与维护', itemIndex: 8 },
  { chapter: 11, title: '新技术与应用', itemIndex: 9 },
  { chapter: 12, title: '信息系统架构', itemIndex: 14 },
  { chapter: 13, title: '分层设计', itemIndex: 15 },
  { chapter: 14, title: '云原生', itemIndex: 16 },
  { chapter: 15, title: '面向服务', itemIndex: 17 },
  { chapter: 16, title: '嵌入式系统', itemIndex: 18 },
  { chapter: 17, title: '通信系统', itemIndex: 19 },
  { chapter: 18, title: '安全架构', itemIndex: 20 },
  { chapter: 19, title: '大数据架构', itemIndex: 21 },
  { chapter: 20, title: '论文写作与审题', itemIndex: 23 },
]

export const OUTLINE_ONLY_INDICES = [13, 10, 11, 12]

export function matchQuestionsForItem(item: SyllabusItem, questions: Question[]) {
  const featured = new Set(item.featuredIds || [])
  const matched: Question[] = []
  const seen = new Set<string>()
  for (const id of item.featuredIds || []) {
    const found = questions.find((q) => q.id === id)
    if (found && !seen.has(found.id)) {
      seen.add(found.id)
      matched.push(found)
    }
  }
  for (const q of questions) {
    if (seen.has(q.id)) continue
    if (q.subject !== item.subject) continue
    const cardHit = item.matchCards.includes(q.card)
    if (item.matchRegex) {
      const text = q.stem + ' ' + q.topic + ' ' + (q.explanation || '').slice(0, 180)
      if (!item.matchRegex.test(text)) continue
      if (!cardHit && q.card !== 0) continue
    } else if (!cardHit) {
      continue
    }
    seen.add(q.id)
    matched.push(q)
  }
  const verified = matched.filter((q) => isDaily(q) || featured.has(q.id))
  return { all: matched, verified }
}

export function itemsForQuestion(q: Question): SyllabusItem[] {
  const featured = SYLLABUS_ITEMS.filter((it) => it.featuredIds?.includes(q.id))
  const direct = SYLLABUS_ITEMS.filter((it) => {
    if (featured.includes(it)) return false
    if (it.subject !== q.subject) return false
    if (!it.matchCards.includes(q.card)) return false
    if (it.matchRegex) {
      const text = q.stem + ' ' + q.topic + ' ' + (q.explanation || '').slice(0, 180)
      return it.matchRegex.test(text)
    }
    return true
  })
  const combined = [...featured, ...direct]
  if (combined.length) return combined
  return SYLLABUS_ITEMS.filter((it) => it.cards.includes(q.card)).slice(0, 2)
}

export function itemsForCard(cardId: number): SyllabusItem[] {
  return SYLLABUS_ITEMS.filter((it) => it.cards.includes(cardId))
}

export type ItemProgress = {
  total: number
  verified: number
  practiced: number
  scoredTotal: number
  scoredRight: number
  unsure: number
  subjectivePracticed: number
  dueIds: string[]
  reviewCount: number
  status: 'unstarted' | 'need_review' | 'low_sample' | 'practicing' | 'solid'
  diagnosis: string
}

export function itemProgress(
  item: SyllabusItem,
  questions: Question[],
  stats: ReturnType<typeof report>,
): ItemProgress {
  const { all, verified } = matchQuestionsForItem(item, questions)
  const practicedList = all.filter((q) => stats.latest.has(q.id))
  const dueSet = new Set(stats.due.map((a) => a.id))
  const reviewSet = new Set(stats.review.map((a) => a.id))
  const dueIds = all.filter((q) => dueSet.has(q.id)).map((q) => q.id)
  const reviewCount = all.filter((q) => reviewSet.has(q.id)).length

  let scoredTotal = 0
  let scoredRight = 0
  let unsure = 0
  let subjectivePracticed = 0

  for (const q of practicedList) {
    const attempt = stats.latest.get(q.id)!
    if (isScored(q)) {
      scoredTotal++
      if (attempt.correct) scoredRight++
      if (attempt.guess) unsure++
    } else if (!q.answer) {
      subjectivePracticed++
    }
  }

  if (item.subject !== '综合知识') {
    const status =
      subjectivePracticed === 0 ? 'unstarted' : subjectivePracticed < 2 ? 'low_sample' : 'practicing'
    const diagnosis =
      subjectivePracticed === 0
        ? `尚未练习本方向${item.subject}题，建议先读图解和自测，再练 1 道代表题并对照要点。`
        : `已作答 ${subjectivePracticed} 道${item.subject}题。写过不等于掌握，请对照评分要点与 AI 点评核对遗漏。`
    return {
      total: all.length,
      verified: verified.length,
      practiced: practicedList.length,
      scoredTotal,
      scoredRight,
      unsure,
      subjectivePracticed,
      dueIds,
      reviewCount,
      status,
      diagnosis,
    }
  }

  if (scoredTotal === 0) {
    return {
      total: all.length,
      verified: verified.length,
      practiced: practicedList.length,
      scoredTotal,
      scoredRight,
      unsure,
      subjectivePracticed,
      dueIds,
      reviewCount,
      status: 'unstarted',
      diagnosis:
        verified.length > 0
          ? '尚无有效计分记录，建议先做 5 道诊断题建立基线，再判断薄弱点。'
          : '当前暂无已核对计分题，可先学习关联知识卡并完成自测。',
    }
  }

  if (dueIds.length > 0) {
    return {
      total: all.length,
      verified: verified.length,
      practiced: practicedList.length,
      scoredTotal,
      scoredRight,
      unsure,
      subjectivePracticed,
      dueIds,
      reviewCount,
      status: 'need_review',
      diagnosis: `有 ${dueIds.length} 道错题或猜答题已到期（累计计分 ${scoredRight}/${scoredTotal} 正确，猜答 ${unsure} 道），建议先重做再练新题。`,
    }
  }

  if (scoredTotal < 5) {
    return {
      total: all.length,
      verified: verified.length,
      practiced: practicedList.length,
      scoredTotal,
      scoredRight,
      unsure,
      subjectivePracticed,
      dueIds,
      reviewCount,
      status: 'low_sample',
      diagnosis: `仅作答 ${scoredTotal} 道计分题（正确 ${scoredRight} 道、猜答 ${unsure} 道），样本偏少，暂缓判断掌握程度，建议继续练 3–5 题。`,
    }
  }

  const acc = scoredRight / scoredTotal
  const solid = acc >= 0.8 && unsure === 0 && reviewCount === 0
  return {
    total: all.length,
    verified: verified.length,
    practiced: practicedList.length,
    scoredTotal,
    scoredRight,
    unsure,
    subjectivePracticed,
    dueIds,
    reviewCount,
    status: solid ? 'solid' : 'practicing',
    diagnosis: solid
      ? `计分题正确率 ${Math.round(acc * 100)}%（${scoredRight}/${scoredTotal}），暂无到期复习，可继续下一学习组。`
      : `计分题答对 ${scoredRight}/${scoredTotal} 道，猜答 ${unsure} 道，待复习 ${reviewCount} 道。建议优先复盘错因并回看知识卡。`,
  }
}

export type PlanJoinPreview = {
  item: SyllabusItem
  alreadyPlanned: boolean
  targetDate: string
  minutes: number
  dueCount: number
  isRestToday: boolean
  slotLabel: string
  impactNote: string
  canFit: boolean
}

export function planPreviewForItem(
  item: SyllabusItem,
  state: Study,
  stats: ReturnType<typeof report>,
  today: string,
): PlanJoinPreview {
  const p = state.plan
  const planned = state.plannedItems || []
  const existing = planned.find((x) => x.itemId === item.index)
  let targetDate = today
  let found = false
  for (let i = 0; i < 14; i++) {
    const candidate = shift(today, i)
    if (candidate > p.target) break
    if (p.week.includes(weekday(candidate))) {
      targetDate = candidate
      found = true
      break
    }
  }
  const isObjective = item.subject === '综合知识'
  const minutes = isObjective ? Math.round(p.minutes / 2) : p.minutes - Math.round(p.minutes / 6) - Math.round(p.minutes / 2)
  const slotLabel = isObjective ? '每日专项刷题时段' : `每日${item.subject}写作时段`
  const impactNote = isObjective
    ? `确认后会将学习计划的专项重点设为「${item.short}」（关联 K${item.focusCard}），保留今日到期复习（${stats.due.length} 题）、休息日与每日 ${p.minutes} 分钟总时长。`
    : `确认后会将主观题安排切为「${item.subject}」并优先关联「${item.short}」，保留今日到期复习（${stats.due.length} 题）、休息日与每日 ${p.minutes} 分钟总时长。`

  return {
    item,
    alreadyPlanned: !!existing || (isObjective && p.focus === item.focusCard),
    targetDate: existing?.targetDate || targetDate,
    minutes: Math.max(5, minutes),
    dueCount: stats.due.length,
    isRestToday: !p.week.includes(weekday(today)),
    slotLabel,
    impactNote,
    canFit: found,
  }
}
