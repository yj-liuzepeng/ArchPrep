# ArchPrep 本地结构化题库与知识库说明

本目录保存 **高级·系统架构设计师（2009–2026）** 完整本地化题库，整合了本地 104 份原始 PDF（Apple Vision OCR）、网页目录与 CC BY-SA 4.0 开源交叉验证真题/模拟卷/知识库，全部资源已本地化，可完全离线供后续 ArchPrep（FastAPI + Next.js）直接读取。

## 一、资产总览（已校验）

| 指标 | 数量 | 说明 |
| --- | ---: | --- |
| **结构化总题量** | **2,277 道** | 真题/回忆版/补充题 **1,689 道**（`real_exams` 视图）+ 7 套 2026 全真模拟卷 **588 道**（`mocks` 视图，严格分区不混入真题） |
| ├ `paper_web_ocr`（软考真题历年试卷） | 1,348 道 | 2009下–2025上，50 份原 PDF 100% 原页映射 |
| ├ `pdf_supplement`（章节/知识点 PDF 独有题） | 76 道 | 从 22 份章节 + 32 份知识点 PDF 挖掘去重 |
| ├ `open_exam_recall`（2023下–2026下开源补齐） | 265 道 | 源自 `awesome-ruankao`（CC BY-SA 4.0）及 2026 下公开论文回忆，已与软考真题严格去重；另补全原有 9 道无解析主观题 |
| └ `open_mock`（2026 全真模拟卷 1–7） | 588 道 | 7 套完整卷（每套 75 综合 + 5 案例 + 4 论文），独立分区存放 |
| **综合知识（客观题）** | **2,033 道** | **2,033 / 2,033（100%）**含可靠答案，0 答案冲突（真题+回忆 1,508 道 + 模拟 525 道） |
| **案例分析（主观题）** | **137 道** | **136 / 137** 含参考答案与解析（真题+回忆 102 道 + 模拟 35 道） |
| **论文（主观题）** | **107 道** | **107 / 107（100%）**含写作要点/参考解析（真题+回忆 79 道 + 模拟 28 道） |
| **原始 PDF 与 OCR** | **104 份 / 2,214 页** | 全部页面完成本地 OCR（3,071 个段落） |
| **题图与 PDF 精准裁切** | **279 张** | 21 张原始下载图 + 258 张按题裁切的本地 PNG（严格截在答案上方、不泄露答案） |
| **本地知识库与必背卡** | **10 份 Markdown** | 71KB 28 专题三色必背卡 + 案例答题模板/技巧 + 论文万能模板/素材库/3 篇范文（见 `data/knowledge/`） |

## 二、核心文件与目录

- [archprep.sqlite](./archprep.sqlite)：SQLite 主数据库（已通过 `integrity_check` 与 `foreign_key_check`）
- [questions.jsonl](./questions.jsonl) / [passages.jsonl](./passages.jsonl) / [stats.json](./stats.json)
- [three-color-cards.md](../knowledge/three-color-cards.md)：近三年高频红/黄/绿三色必背知识卡
- [case-templates](../knowledge/case-templates)：案例答题模板、解题框架、质量属性分析
- [essay-guides](../knowledge/essay-guides)：论文万能模板、项目素材库、高频主题汇总、范文集
- `output/pdf/资料索引.html` / `output/pdf/章节与考点对照.html`：104 份原始 PDF 离线检索页（本地目录，不随 Git 仓库分发）

## 三、SQLite 表与视图

- 表：`questions`、`passages`、`labels`
- 视图：
  - `real_exams`：历年真题、章节补充与近年回忆版（1,689 道，不含模拟卷）
  - `mocks`：2026 年 7 套全真模拟卷（588 道，独立模考用）
  - `ready_objective`：真题/回忆版可直接刷的客观题（1,499 道）
  - `ready_objective_with_mocks`：含模拟卷的可刷客观题（2,024 道）
  - `supplements`：76 道 PDF 补充题
  - `review`：10 道带核对标记的条目（含 6 道回忆版方向重构题、3 道原卷含“待补充”选项的真题及 1 道回忆版内容较简略案例）
  - `unmatched`：52 条重复/待人工确认的章节段落

## 四、增量导入与重建

后续如从手机「软考真题」App 隔空投送新增 PDF（如 2026 年下半年综合/案例原卷），直接放入 `output/pdf/补充试卷/` 后执行一条命令即可自动 OCR、切图并重建数据库：

```bash
./tools/import_new_pdfs.sh
```
