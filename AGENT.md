# AGENT.md — KnowFlow 协作入口

> 适用：所有参与 KnowFlow 的人与 AI Agent。
> 最后更新：2026-12-18 · 总决赛 M1 / canonical 2.0.0
> 先读下方总决赛入口与首次接手，再按任务查阅对应文件。自动发现入口为 [AGENTS.md](AGENTS.md)。
> Git/GitHub 操作见 [`shortcuts.md`](shortcuts.md)；不要一上来通读全仓。

## 总决赛 M1 · 当前工作入口

1. 先读 [决赛接口](schemas/finals/README.md) 与机器 schema，再看 [本机复现命令](README.md)。下文旧版层次、旧学情产物和命令用于企业赛回归。
2. 只在 io/finals_input.py 解析赛方 CSV。cleaning/finals.py 负责修订、引用、异常和证据质量。io/finals.py 负责契约校验、快照、指纹和公开读取入口。web/finals.py 只投影授权字段。任何原始文本、学生行和账号不得进入日志、Git、模型或外部服务。
3. 后续图谱只取 indicators / materials / nodes。作答模块通过 finals.records 选择视图；默认只读正式有效评分，保存原判断后才能合并 N03。不得按最大日期取正式节点，不得使用旧 ID 偏移或按学生编号写规则。知识与诊断各自在新 schema 下扩展，禁止给数据层反向塞入画像。
4. 先改 schema 和合成回归用例，再改实现。验收运行 check_contracts、check_examples、ruff、pytest 和 Node 测试。持有公开包时另跑 ingest_raw --check、build_canonical、validate_canonical、python -m knowflow.web --finals --prepare-only --no-auth。默认校验会锁定公开结果，不能通过刷新指纹掩盖回归。
5. 评测批完全独立，禁止取公开学生、自动合并本地练习或向评测目录回写答案。入库只允许公开包结构和数据产物聚合指纹。无人工核准不得对外提交。

### 首次接手

- 从 [README 快速自检](README.md) 开始。只装开发依赖即可跑合成测试，CI 不依赖本机赛题包。数据缺失时继续完成合成回归，交接注明真实批次尚未验证。
- 确认分支、已有修改及正在改动的契约。每个任务独立分支，基于远端 main 开始新任务，正在开发的分支先了解上游差异。多人并行时约定各自负责的模块，跨模块变更先说明受影响的消费方。

| 工作内容 | 优先阅读 | 交接要点 |
| --- | --- | --- |
| 数据与复验 | [决赛契约](schemas/finals/README.md)、[合成用例](tests/io/test_finals.py) | 说明质量口径与公开基准是否变化，禁止改原始分数 |
| 图谱与作答分析 | [读取接口](src/knowflow/io/finals.py)、[字段定义](schemas/finals/dataset.schema.json) | 以批次和原生 ID 连接，区分题级指标、评分点与解题过程 |
| 前端与权限 | [按角色投影](src/knowflow/web/finals.py)、[核查页](src/knowflow/web/static/finals.js) | 教师可核查，学生仅见本人，不下发全量快照 |
| 交付与评审 | [变更记录](CHANGELOG.md)、[PR 模板](.github/pull_request_template.md) | 填验证命令、失败与未验证项、兼容性、回退方法 |

决赛使用 `finals-public` 和 `finals-eval`。下文的十表、D 系编号和旧任务命令只适用于 `official-v1`。通用协作和数据安全规则继续生效。

## 0. 企业赛能力总览

KnowFlow 是“智慧学伴”赛道的学情诊断与个性化学习智能体。输入课程材料、题目、学生作答记录，输出：

1. **知识底座**：课标 → 知识点 → 材料 → Q-matrix → 先修/易混关系；
2. **学情画像**：五态证据（含 `pending`）、覆盖度、Beta-Binomial 掌握度、问题清单；
3. **学习建议**：`issue_id` → `material_id` → `reason` → `check` → `seq`。

**一句话：数字由代码算，语言由模型写；所有结论必须能追到 ID。**

学生学习空间扩展：`web/learning.py` 提供两题补测、分页学习卡、真实 AI 变式、错题集与收藏；记录位于 Git 忽略的 `data/learning/`。AI 出题为独立接口，仅发送课程概要和出题要求，禁止学生身份与原始作答；以结构化输出和独立解题请求复核。两题补测标签只表示本次形成性练习，不改正式画像。接口与存储契约见 `schemas/learning.md`；旧浏览器练习与教师 PDF 训练入口仍保留兼容。

当前已实现 **任务1/2/3 基础流程**：canonical 数据落盘、知识底座生成、按节点的五态/覆盖/Beta 与个人/班级画像、`verify-run` 复算、按记录回查本机原文，以及任务3建议（`issue_id → material_id → reason/check → seq`，`verify-recommend` 复算）。LLM 文字层可选接入、默认关闭；`llm.enabled=false` 与调用失败时全流程按模板跑通。

## 1. 八条准则

1. **契约先行**：`schemas/` 是接口；改字段/枚举/ID 先改 schema + `CONTRACT.md`，再改代码。
2. **数字由代码算**：`mastery`、正确率、覆盖度、排名只能由确定性代码产出；LLM 不改数字。
3. **原始数据不出本机**：`data/raw`、`data/interim` 不进 Git、不进 LLM；LLM 只接收 `llm_summary`。
4. **缺失不等于未掌握**：无记录 = `unobserved`（未覆盖），已有评分不足门槛时全对为 `sparse_good`（较好）、有错误或扣分为 `sparse_poor`（较差）；无可用评分的待评分／核验状态保留 `insufficient_evidence`，不把缺失当作答错。
5. **证据链闭合**：结论带 `record_id`/`material_id`/`knowledge_id`；建议带 `issue_id` 与可验证的 `check`。
6. **小步可回滚**：一任务一分支一 PR；不顺手大重构；不 force-push `main`。
7. **先验证后提交**：schema/引用/一致性/隐私检查通过才算完成；没有输出就不说“已完成”。
8. **人类签字**：对外提交物由人复核；Agent 不自行宣布可提交。

## 2. 仓库边界

**只放**：代码、schema、合成样例、契约检查、必要的协作说明（README/AGENT/shortcuts/**CHANGELOG**）。

**不放**：设计方案/PDF/PPT/视频/真实结果包/项目文档/真实学情数据/模型权重/密钥。
这些放仓库外的团队网盘或赛方提交渠道；仓库保持干净，避免污染和误传。

## 3. 分层架构（8 层）

| 层 | 目录/模块 | 作用 | 现状 |
|---|---|---|---|
| **1 契约层** | `schemas/` | 输入 CSV、输出 JSON、LLM 边界；多人接口 | ✅ |
| **2 数据层** | `data/`、`src/knowflow/io/` | `raw → canonical → interim`；隔离官方格式 | ✅ |
| **3 知识层** | `src/knowflow/knowledge/` | 课标/知识点/材料/Q-matrix/先修与易混图 | ✅ 生成/校验与本机标注接入；教学内容需人工复核 |
| **3b 图谱层** | `knowledge/`、`src/knowflow/knowledge/graph.py` | 教材细目图谱：边 ID/类型/来源/审核状态；前端与建议共用；未审核不排序 | ✅ 方向二 |
| **4 诊断层** | `src/knowflow/cleaning/`、`src/knowflow/diagnosis/` | 五态/覆盖度/Beta/问题/个体与班级画像；只读 canonical，不写数据 | ✅ 任务2基础版 |
| **4b 审查层** | `src/knowflow/review/` | 只读 canonical 提出存疑评分线索；本机追加式复核账本；官方/剔除双口径 | ✅ 方向一 |
| **4c 反馈层** | `src/knowflow/feedback/` | 教学调整、学生反馈、补充证据、诊断差异 | ✅ 方向五（本机账本） |
| **5 建议层** | `src/knowflow/recommend/` | 检索/约束/路径依赖/完成条件/probe 评分/validator | ✅ 规则版（模板生成、可复算；`--llm` 只润色文字） |
| **6 LLM 边缘层** | `src/knowflow/llm/`、`schemas/llm/` | 只读摘要，写 `reason`/`check`；意图识别、事实卡、数字/ID/结论锁、按意图兜底 | ✅ 可选，默认关闭 |
| **7 验证层** | `scripts/`、`tests/`、未来 `validation/` | 三检查脚本 + 数据落地 + 契约测试 + 校验报告 | ✅ |
| **8 协作层** | `AGENT/README/shortcuts/.github` | 准则/流程/分支/PR/CI | ✅ |

数据流：`data/raw → io → data/interim → knowledge → diagnosis → recommend → JSON`；LLM 只写文字。

**三条边界**：

- **数据边界**：`raw → canonical → summary` 单向；LLM 只能看 summary。
- **计算边界**：数值只由 `diagnosis`/`recommend` 的纯函数计算。
- **语言边界**：LLM 只填 `reason`/`check`/摘要等文字；ID 与数字来自白名单。

第 3 层已接入知识底座生成/校验与本机核对标注；第 4 层是任务2基础版；第 5 层是任务3规则版（模板生成、validator、可复算）；第 6 层已接入 `llm_summary → llm_response` 的可选文字层，默认关闭，只改 `reason`/`check` 且失败回退模板。按校赛展示需求增加 `src/knowflow/web/` 本机双视角展示层，复用三项任务的成果。启动和口径见 README 的“本机教师页与学生页”；展示产物只写入被忽略的 `artifacts/web/`。旧练习入口使用浏览器记录；新增学习空间使用本机后端 `data/learning/`，按独立契约保存练习、错题与收藏，不自动改写正式画像。报告层与对外交付物目录仍不在仓库内建立。

## 4. 目录（最小）

```text
KnowFlow/
├─ AGENT.md / README.md / shortcuts.md / CHANGELOG.md
├─ .gitignore / .gitattributes / .env.example / pyproject.toml
├─ schemas/                 # input / output / llm + CONTRACT.md
├─ knowledge/               # 正式课程图谱：节点、类型、来源、审核状态（可入库）
├─ examples/synthetic/      # 10 张合成 CSV，可公开、可回归
├─ src/knowflow/            # cli / contracts / config / io / cleaning / knowledge / diagnosis / recommend / web
├─ tests/                   # contract + io + diagnosis（含任务3）+ fixtures
├─ scripts/                 # check_contracts / check_examples / validate_outputs / ingest_raw / build_canonical / validate_canonical / export_digest
├─ data/
│  ├─ raw/<dataset_id>/     # 官方原始数据，原样放，不进 Git
│  ├─ interim/<dataset_id>/ # 适配后 canonical，不进 Git
│  ├─ reviews/<dataset_id>/ # 人工复核账本，不进 Git
│  ├─ progress/<dataset_id>/# 学习路径进度事件，不进 Git
│  ├─ feedback/<dataset_id>/# 教学反馈与补充证据，不进 Git
│  ├─ auth/                 # 本机账号（scrypt 哈希），不进 Git
│  ├─ learning/<dataset_id>/# 学生学习空间记录，不进 Git
│  ├─ training/<dataset_id>/# 变式训练试卷与扫描，不进 Git
│  └─ README.md
└─ .github/                 # CI + PR 模板
```

**数据集放置（必读）**：官方原始数据放 `data/raw/<dataset_id>/`（原样、不改名）；canonical 中间表放 `data/interim/<dataset_id>/`；两者都不进 Git。`examples/synthetic/`、`tests/fixtures/` 只放合成样例，**永远不放真实数据**；下游只读 `interim/`。

> ⚠️ **`git pull` 不会带来数据。** `data/raw/**` 与 `data/interim/**` 都在 `.gitignore` 里，新组员拉下来只有 `README.md` 和两个 `.gitkeep`。所以“数据集放哪”不是口头约定，而是一条**必须执行的命令**。

**复现当前结构（每台新机器、每个新组员都要跑一次）**：

| 步骤 | 命令 | 期望输出 |
|---|---|---|
| 1. 取材料 | 赛题组统一渠道获取 `赛题资料包`，解压到本机任意路径 | 目录内含 `1_赛题规则.pdf` |
| 2. 落地 | `python scripts/ingest_raw.py --dataset-id official-v1 --source "<上一步路径>"` | `INGEST OK dataset_id=official-v1 files=21 bytes=76518706` |
| 3. 自检 | `python scripts/ingest_raw.py --dataset-id official-v1 --check` | `CHECK OK ...` + `compared against .../data/manifests/official-v1.structure.json` |
| 4. 验不进库 | `python scripts/check_contracts.py` | `files under data/raw, data/interim, data/reviews, data/progress and data/feedback are git-ignored` |
| 5. 处理数据 | `python scripts/build_canonical.py --dataset-id official-v1` | `ADAPT OK` + 10 表行数（3/9/65/63/9/40/2/799/806/0） |
| 6. 复检 | `python scripts/validate_canonical.py --dataset-id official-v1` | `VALIDATE OK dataset_id=official-v1 tables=10 records=799` |

- `dataset_id` 固定为 `official-v1`，**不要改名**：文档、审计报告与下游都按这个名字引用。
- **原样复制**：不改名、不改列、不删干扰项（B01–B08 全留；其中只有 B02/B05/B06 对应 T03/T01/T02）。
- **两份指纹，分工不同**：
  - `data/manifests/official-v1.structure.json` —— **入库**。纯指纹（路径 + `sha256` + 字节数 + 行数），不含任何数据内容。第 3 步默认拿它当基准，所以组员不用交换文件就能知道“我这份和主仓是否字节一致”。
  - `data/raw/official-v1/manifest.json` —— **不入库**。本机落地时生成，多带 `received_at`/来源等易变字段，只用于自己复查。
- **官方材料版本变化时**（赛方更新了包）：必须 `--export-structure` 重新钉住指纹，并在 PR 里写明变了几行、为什么。**不要**为了“让检查过”去改这份清单。
- `scripts/ingest_raw.py` **不是 IO 适配层**：它只做“复制 + 指纹”，不做任何列名/ID 映射（映射见 [`schemas/CONTRACT.md`](schemas/CONTRACT.md) §6，实现在 `src/knowflow/io/`）。
- 收尾确认：`git status --porcelain` 应为空；`git ls-files data/` 只应出现 `data/README.md`、`data/manifests/official-v1.structure.json`、`data/manifests/official-v1.expected.json`、`data/raw/.gitkeep`、`data/interim/.gitkeep`。

业务模块（`io/cleaning/knowledge/diagnosis/recommend/llm`）按任务逐个添加，不预先铺空目录。

## 5. 数据契约

六个贯通 ID：

| 实体 | 字段 | 示例 |
|---|---|---|
| 课标条目 | `objective_id` | `OBJ-7M-03` |
| 知识点 | `knowledge_id` | `K-07` |
| 材料/题目 | `material_id` | `M-021` |
| 作答记录 | `record_id` | `R-0031` |
| 学生 | `student_id` | `S012` |
| 问题 | `issue_id` | `IS-012-01` |
| 教材细目 | `node_id`（图谱节点） | `C-004` |
| 图谱关系 | `edge_id` | `GE-0005` |

关键枚举：

| 枚举 | 取值 |
|---|---|
| `evidence_state` | `observed_correct` / `observed_wrong` / `assigned_not_attempted` / `pending` / `unobserved` |
| `status` | 原五类 + `mixed_performance`（中间表现，不是证据不足）/ `not_applicable`（本节点无该知识点可测题目） |
| `issue_type` | 原六类 + `performance_gap`（表现差距、错因未定）/ `score_point_gap`（有官方评分点依据的失分） |
| `material_type` | `reference` / `explain` / `example` / `practice` / `assessment` / `probe` |

字段、CSV 列、输出结构以 [`schemas/CONTRACT.md`](schemas/CONTRACT.md) 与 `schemas/` 为准。

## 6. 角色

| 角色 | 负责 | 主要产物 |
|---|---|---|
| **R1 知识/契约** | 课标/知识点/Q-matrix/图；守 schema | `knowledge_base.json`、schema |
| **R2 数据/诊断** | 适配、清洗、五态、覆盖度、Beta | canonical 表、`student_profile.json` |
| **R3 建议/LLM** | 材料检索、约束、排序、理由、探测小测 | `recommendation.json`、prompt |
| **R4 质量/交付** | 校验、测试、CI、隐私、提交检查 | `validation_report.json`、测试 |

一人可兼多角；**每个产物只有一个最终负责人**。任务写在 GitHub Issue/PR，不另建任务板。

## 7. 工作流

Git/GitHub 的具体命令与自然语言映射见 [`shortcuts.md`](shortcuts.md)。

1. **领任务**：Issue 写清目标、输入、输出、验收；没有 Issue 就先开一个。
2. **开分支**：`feat/r2-diagnosis-beta`、`fix/r1-qmatrix-ref`、`docs/r4-shortcuts`、`test/r4-validator`。
3. **先契约/测试**：改 schema/fixture，再写实现。
4. **跑验证**：`check_contracts` + `check_examples` + `validate_outputs`（有产物时）+ `pytest`（见 §8）。
5. **提 PR**：关联 Issue；贴命令与结果；作者不能自审；合约变更需 R1 + R4 双审。
6. **记变更**：在 [`CHANGELOG.md`](CHANGELOG.md) 顶部加一条（改了什么 / 验证 / 回退），一个可交付单元一条。
7. **合并**：通过检查后合并；删分支；更新 Issue。禁止直接 push `main`、禁止 force-push。

提交信息：Conventional Commits；正文写“改了什么 / 为什么 / 怎么验证 / 未验证项”。

## 8. 质量门

| 门 | 检查 | 现在怎么跑 |
|---|---|---|
| G0 结构/样例 | 必需目录/文件、schema 头、CSV 表头/类型/主键 | `check_contracts` + `check_examples`；`check_contracts` 另验课程图谱结构（节点/边 ID、端点、计数、对称存储、先修无环） |
| G1 Schema | 字段/类型/枚举 | `python scripts/validate_outputs.py --schema ... --data ...` |
| G2 引用 | 所有 ID 存在、无悬空 | 数据层 `validate_canonical`；诊断层 `verify-run`（含补充 `EV-...` 复算）；审查层 `review-scan`；建议层 `verify-recommend` 校验 `plan_item_id`/先修项/边 ID/反馈事件引用 |
| G3 一致性 | `evidence_count`=长度、`mastery` 可复算 | 数据层去重/五态；诊断层 `verify-run`（canonical + 补充证据）；审查层 `review.usable_*`；建议层图关系/完成条件/版本/反馈与差异一致 |
| G4 隐私 | 受限数据未入库（`git check-ignore` 复核）/无密钥/PII | `python scripts/check_contracts.py`；`data/reviews` 与 `data/raw`、`data/interim` 同为受限目录 |
| G5 测试 | 契约/单元/端到端 | `python -m pytest` |

G2/G3 已覆盖 canonical 数据层、任务2诊断层与任务3建议层；任务3 的门禁是 `python -m knowflow.cli verify-recommend`（schema、issue/材料引用、数字锁、probe 未作答、产物哈希）。LLM 文字层已接入并有独立单测（假客户端，不联网）；未运行真实 API 时不得声称模型效果已验证。

## 9. LLM 规则

- 输入只能是 `schemas/llm/llm_summary.schema.json`：计数、比率、状态、错误模式；不含原始作答/姓名/自由文本。
- 输出只能是 `schemas/llm/llm_response.schema.json`：`reason`/`check`/摘要/错因标签。
- **数字锁/ID 锁**：输出中的数字与 ID 必须来自输入白名单；不合规重试 ≤2 后降级模板。
- **决策/语言边界**：材料、完成门槛、排序、诊断结论由代码产出，语言层不得改动。`check` 不交给模型改写；`reason` 只能引用计划已选材料（`llm/contract.py` 的 `material_drift`），越权回退模板。`answer_key` 权限由 `contract.answer_key_visible` 统一判定。
- 行为红线单一来源：`MUST_NOT_INFER` 与 `BOUNDARY_NOTE` 在 `llm/contract.py`，`summary.py`/`prompt.py`/`chat.py` 三处经 `forbidden_text()` 同源注入；推荐摘要带 `audience`（teacher/student），prompt 据此决定语气与是否给答案。
- 稀疏观测不是“证据不足”一个答案：`recommend/rules.py` 用后验概率（`weak_probability/mastered_probability`）与 `state_counts` 子状态，把低于 `min_evidence` 的知识点拆成低置信度巩固 / 轻量复核 / 继续观测 / 布置未做 / 待评分；0 观测知识点用 reviewed 先修 + 同主题表现做层级先验（`_prior_risk`）参与排序。
- `llm.enabled=false` 时全流程必须能跑通（模板/规则），LLM 可关闭。
- 实现位于 `src/knowflow/llm/`：`summary.py` 构造白名单摘要，`guard.py` 做 schema/数字/ID 三重检查，`service.py` 负责重试与回退；`recommend --llm` 与 `explain` 是仅有的调用入口。`run_manifest.json` 的 `llm` 块必须记录实际使用、回退与错误，不得把回退写成“已用模型”。
- 网页「设置」通过 `settings_store.py` 写本机 `.env`（仅回环、要求 `X-KnowFlow-Settings` 头、Key 不回显）；保存等价于手工改配置，不自动重算已有成果。
- 传输层**不依赖第三方 SDK**：`llm/client.py` 用标准库直连 OpenAI 兼容接口。失败必须按 `LLMError.kind`（auth / billing / model / request / rate_limit / server / timeout / network / empty / bad_response）分类并记日志，不得统一写成“调用不通”；只对 timeout / network / 5xx / 429 重试，最多一次。
- 网页对话 `/api/chat` 复用 `llm/chat.py` 的事实卡与白名单（仅回环、要求 `X-KnowFlow-Chat` 头）；上下文只来自已校验快照，不读 `data/raw`。
- 「AI 学伴」的 system prompt 与事实卡一起带一份 **WebUI 地图**（`llm/ui_guide.py`）和当前页面 `context.view`。地图只用于指路（页面 / 分区 / 按钮 / 当前页），不是学情事实，也不得据此推断数据；它明确要求不编造入口、不报页面数量、不写 URL、不替用户操作。地图标签由 `tests/diagnosis/test_ui_guide.py` 与 `web/static/app.js`、`learning.js`、`training.js` 的实际文案逐项对齐：**改界面必须同步改地图并升 `UI_GUIDE_VERSION`**，否则测试失败。界面名里带数字时（如「两个人的共同空闲」）在 `ui_guide.NUMERIC_LABELS` 登记，`audit` 只按整名豁免该处数字，同句其他人数仍要落在事实卡内。
- 对话的输入分两类，规则不同：**学习者数据**（计数、比率、状态、ID、计划）只能是聚合事实；**课程内容**（`objective_text`、学习卡、题面与解析，来自已校验的 `knowledge_base.json`）可以随问题发送，用于讲题。姓名、原始作答、评分明细、`answer_key`（学生端）永不进入 prompt。
- 对话的数字锁按**数字在句中扮演的角色**判定，而不是整句关键词：后面跟“人/名”，或数字附近出现人数、比例、掌握度、覆盖等学习者语境的，必须落在事实卡（含列表长度）内；“10 分钟”“14 道题”“第 12 周”“建议每组 4 人”这类教学/建议数量放行。判定窗口**只看数字附近**——整句判定会把“开场用 10 分钟……把 36 名证据不足的学生先落下来”里的 10 分钟误判成编造数据；“约/不到”也只对邻近的那个数字放宽，`41 人` 不能借用同句的“不到”过关。ID 仍是全快照真实 ID。事实卡还有证据缺口时，“全班都没掌握/都掌握”这类绝对结论会被拒收，带“不能说……”限定语的说法放行。多轮上文由前端带最近 6 轮、后端截断到 2400 字，只接受 `role`/`text`。`POST /api/settings/llm/test` 提供 1 token 连通性探测，设置页据此显示真实可用性。
- 对话先过 `llm/intent.py`（7 类意图 + 复合意图 + 提问形式）；意图只决定“分析重点/回答形态”，不产生任何事实，数据查询类明确要求只答数据本身。`llm/audit.py` 是数字、编号与结论的唯一审计处；`answer_question` 把失败分成模型不可达、数字、编号、越界结论、格式五类，写进 `note` 与 `trace.guard`，便于定位是“模型挂了”还是“模型说了不该说的”。
- 中文数字与阿拉伯数字同权：`audit.parse_chinese_number` 解析后走同一个语境判定（四十三 / 一百零五 / 百分之二十三 / 三分之二 可核对），模糊数量（十几 / 几十 / 百余）与解析失败的“一两”不得作为精确事实，“第一步 / 一方面 / 建议十人一组”不误报。
- 多轮对话里**历史不是事实来源**：上一轮模型回答的数字不进白名单，system 里的 `HISTORY_RULE` 在真实 `complete_messages` 与单轮兜底两条路径同时生效。事实卡的 `dialogue` 块给出指代解析（`referenced`）、用户数字与记录冲突（`conflicts`）、用户补充（`supplement`，独立来源、不算数据库更新）与指代不清（`clarify`）。用户数字只在带“你说的 / 你补充的”归属时放行，没有归属就当编造。
- 缺口口径：每个学生在一个知识点上只有一个状态，`weak + mixed + insufficient + unobserved + mastered + not_applicable == student_count`，所以 `unknown = insufficient + unobserved` 可加；`observed_student_count` 是 `evidence_count > 0`，不是状态桶（官方快照 18 行里有 2 行与桶和不等），不得参与加总。
- prompt 与代码同审；不把真实数据/密钥/姓名放进 prompt 或示例。
- 存疑审查的 `flag_reasons`、`review_note` 与审查产物默认**不进** `llm_summary`：它们是本机审计信息，不是教学摘要。

## 10. 数据安全

- 数据集放置见 §4；`data/raw`、`data/interim`、`data/reviews`、真实 CSV、模型权重、`.env` 永不提交；`examples/` 只放合成数据。
- 官方数据先脱敏再落盘；姓名/学号/联系方式直接丢弃。
- 第三方 API 只接收 `llm_summary`；关闭供应商训练/留存（若可配置）。
- 赛后按要求删除数据；保留 manifest（文件名/哈希/行数）和删除记录，不保留数据副本。
- 发现数据/密钥误入 Git：立即停止推送，按 `shortcuts.md` §5 处理并轮换密钥。

## 11. 常用命令

```powershell
# 契约/隐私
python scripts/check_contracts.py

# 合成 CSV 行级校验
python scripts/check_examples.py

# 数据处理：官方数据 → canonical（需先跑 ingest_raw）
python scripts/build_canonical.py --dataset-id official-v1
python scripts/validate_canonical.py --dataset-id official-v1

# 任务2：canonical → 个人/班级画像（输出只进 artifacts/，gitignore）
$env:PYTHONPATH='src'; python -m knowflow.cli run --dataset official-v1
# verify-run / evidence 省略 --run 时默认最近一次；也可 --run artifacts/run/<实际目录名>
$env:PYTHONPATH='src'; python -m knowflow.cli verify-run
$env:PYTHONPATH='src'; python -m knowflow.cli evidence --record R-0001

# 任务3：任务2画像 + 任务1知识底座 → 个人学习建议（默认最新节点）
$env:PYTHONPATH='src'; python -m knowflow.cli recommend `
  --knowledge artifacts/knowledge/official-v1-frozen/knowledge_base.json
$env:PYTHONPATH='src'; python -m knowflow.cli verify-recommend

# 方向二：带正式课程图谱构建知识底座（可再加 --curation 复核关系）
$env:PYTHONPATH='src'; python -m knowflow.cli knowledge --dataset official-v1 `
  --graph knowledge/curriculum_graph.json

# 方向五：补充证据 → 重新诊断 → 教学调整
$env:PYTHONPATH='src'; python -m knowflow.cli feedback-attempt --student S001 --node N01 `
  --material M-003 --score 1.0
$env:PYTHONPATH='src'; python -m knowflow.cli run --dataset official-v1 --node N01 `
  --supplemental data/feedback/official-v1/events.jsonl --previous artifacts/run/<上一版>

# 方向三：记录一次进度事件并重新规划（不改诊断）
$env:PYTHONPATH='src'; python -m knowflow.cli path-event --student S001 --node N01 `
  --seq 1 --event completed --plan artifacts/recommend/<目录>
$env:PYTHONPATH='src'; python -m knowflow.cli recommend --run latest --node N01 `
  --progress data/progress/official-v1/events.jsonl --previous artifacts/recommend/<上一版>

# 方向一：存疑评分审查（只读扫描 + 本机追加式复核账本）
$env:PYTHONPATH='src'; python -m knowflow.cli review-scan --dataset official-v1
$env:PYTHONPATH='src'; python -m knowflow.cli review-decide --record R-0685 `
  --status dismissed --note "核对原始作答与参考答案：评分无误"
$env:PYTHONPATH='src'; python -m knowflow.cli run --review artifacts/review/<目录> --review-policy official

# 可选：LLM 文字层（只改 reason/check，失败回退模板）
$env:PYTHONPATH='src'; python -m knowflow.cli recommend --llm
$env:PYTHONPATH='src'; python -m knowflow.cli explain --student S001 --knowledge-id K-07

# 测试
python -m pytest

# 校验一个产物
python scripts/validate_outputs.py `
  --schema schemas/output/student_profile.schema.json `
  --data tests/fixtures/student_profile.min.json

# CLI（未安装包时加 PYTHONPATH=src）
$env:PYTHONPATH='src'; python -m knowflow.cli check
```

## 12. 禁止

- ❌ 把 `data/raw`、`data/interim`、真实 CSV、PDF/PPT/视频/设计文档、模型权重、密钥提交到仓库。
- ❌ 把原始记录、姓名、自由文本答案发给第三方 API。
- ❌ 让 LLM 计算/改写 mastery、正确率、排名、覆盖度。
- ❌ 手写/猜测 `material_id`、`issue_id`、`record_id`。
- ❌ 把“未记录”当成“未掌握”或“答错”。
- ❌ 为了跑通放宽 schema/测试；未验证就写“已完成”。
- ❌ 自动改写官方分数，或把 `flagged` 的存疑评分当成确定失分写进结论/建议。
- ❌ 把 `data/reviews` 的人工复核账本提交到 Git，或把原始作答写进审查产物。
- ❌ 把未审核（`draft`/`needs_revision`）的图谱关系用于强制排序或阻断，或把 `related_to` 当先修。
- ❌ 手改 `edge_id`/端点来“修复”图谱关系，或让 LLM 生成先修/易混关系。
- ❌ 把“完成活动”当作答对或掌握，或把完成事件写进诊断/成绩。
- ❌ 声称计算了 IRT/信息量；没有难度与区分度数据时只能输出规则启发式评分。
- ❌ 把教师调整写进分数/掌握度，或把补充证据写进 canonical；补充证据必须标 `source=supplemental` 且未经复核。
- ❌ 直接 push `main`、force-push、合并未经 review 的合约变更。

## 13. 变更记录

> 这里只记**协作文档本身**的版本号。项目事件流（改了什么、怎么验证、怎么回退）记在 [`CHANGELOG.md`](CHANGELOG.md)，两者不重复维护。

| 版本 | 日期 | 变更 |
|---|---|---|
| 决赛 M1 | 2026-12-18 | 清洗与标准化 v2、分批复验、正式与补充证据隔离、只读核查。企业赛归档为 official-v1 |
| v0.35 | 2026-11-27 | AI 学伴拿到 WebUI 地图（`llm/ui_guide.py`）与当前页面 `context.view`：教师/学生两套指路、学生端不含教师工具；`tests/diagnosis/test_ui_guide.py` 与前端标签逐项对齐，界面改动未同步即失败；数字界面名按整名豁免；测试 498 项（497 passed + 1 xfail） |
| v0.34 | 2026-11-26 | 事实审计与多轮隔离：中文数字进审计、历史回答数字不再进白名单、`dialogue`（指代/冲突/补充/clarify）、零记录缺口、结构化验收五类（`scripts/check_acceptance.py`）；测试 440 项 + 1 xfail |
| v0.33 | 2026-11-26 | 学情对话：`llm/intent.py` 意图识别（7 类 + 复合 + 提问形式）、事实卡分 `weak_signal`/`evidence_gap`、`llm/audit.py` 按语境判数字与绝对结论、兜底按意图作答、失败分类写进 `trace.guard`；测试 372 项 |
| v0.32 | 2026-11-26 | 跨域探索补充：`explore-more.mjs` 任务墙（6）/学科联动（8）/数学小史（3），抽屉承载与本机存储；测试 311 项 + 前端 35 项 |
| v0.31 | 2026-11-26 | 学生端跨域探索四实验：`web/static/explore-labs.mjs` 自编内容与纯函数模型、本机探索记录（勾选/自检/迁移任务）、主题 token 化；`server.py` 注册静态资源；测试 311 项 + 前端 29 项 |
| v0.30 | 2026-11-25 | 稀疏观测建议：后验概率接进决策（`_sparse_action`）、子状态区分、层级先验（`_prior_risk`）；巩固项 34→69、补观测 65→41；测试 285 项 |
| v0.29 | 2026-11-25 | 交互契约第二档：行为红线 `MUST_NOT_INFER`/`BOUNDARY_NOTE` 单一来源并三处同源注入、推荐路径补 `audience`；新增契约测试；测试 283 项 |
| v0.28 | 2026-11-25 | 建议语言层第一档：决策/语言边界（`llm/contract.py`）、`check` 确定性、材料白名单收紧、`numbers_used` 移除；回退率 27%→10%、材料漂移归零；测试 278 项 |
| v0.27 | 2026-11-25 | AI 学伴 P1/P2：课程内容检索（课标/学习卡/题面）进事实卡、多轮上文、提示词区分“学习者数据/学科知识”、数字锁改按数据主张判定、证据模式只提醒一次格式、温度 0.6；测试 278 项 |
| v0.26 | 2026-11-24 | AI 学伴传输层：去掉 `openai` SDK 依赖改标准库直连、`LLMError` 失败分类与日志、按 kind 提示并重试一次、`/api/settings/llm/test` 连通性探测、前端 45 s 超时与「重试」；测试 268 项 |
| v0.25 | 2026-11-17 | AI 学伴：窗口拖动/缩放、简洁/证据模式、回答下方“推理依据”（事实卡步骤与证据，不含模型隐藏思维链）；`/api/chat` 增加 `mode`；测试 242 项 |
| v0.24 | 2026-11-16 | 方向五：`data/feedback` 事件账本（补充作答/教师调整/评语/学生反馈）、派生诊断与 `diagnosis_diff`、教师调整重放（锁定/移除/换材料/时间/难度）、`/api/feedback` 与教师/学生界面；契约 v0.10（22 schemas）；测试 239 项 |
| v0.23 | 2026-11-16 | 方向三：学习路径（`plan_item_id`/依赖/完成条件/状态/版本/`history`/`plan_diff`）、probe 启发式评分、`path-event` 进度事件与 `recommend --progress/--previous`；契约 v0.9（21 schemas）；测试 231 项 |
| v0.22 | 2026-11-16 | 方向二：`knowledge/curriculum_graph.json`（21 节点/18 关系，全部 draft）、`knowledge --graph`、curation 图谱复核；建议层 `prerequisite_check`/`relation_notes`/`deferred`；前端去硬编码；契约 v0.8（20 schemas）；测试 217 项 |
| v0.21 | 2026-11-16 | 方向一：审查层 `review/`、`review-scan`/`review-decide`、`run --review`；画像加 `review` 双口径与 `disputed_rubric_evidence`；建议加 `review_context`/`review_required`/`basis_records`；契约 v0.7（19 schemas）；测试 186 项 |
| v0.20 | 2026-11-15 | 放宽对话数字校验：允许四舍五入/百分比换算、0–10 小序数与年份；ID 白名单扩到快照全部真实 ID；首次不合格带反馈重试；测试 156 项 |
| v0.19 | 2026-11-15 | 左下角「AI 学伴」对话：`llm/chat.py` 事实卡 + 数字/ID 锁 + 规则兜底；`POST /api/chat`（回环 + 专用请求头）；前端悬浮按钮/面板/引用跳转；测试 154 项 |
| v0.18 | 2026-11-15 | 网页「设置」：侧栏齿轮 + LLM 开关/厂商/Key，写入本机 `.env`（回环 + 请求头校验、Key 不回显）；错误脱敏与单实例保护；测试 149 项 |
| v0.17 | 2026-11-15 | 接入可选的 LLM 文字层（summary-only、数字/ID 锁、重试 2 次回退模板）；新增 `explain` 与 `recommend --llm`；测试 139 项 |
| v0.16 | 2026-11-15 | 契约检查按 Git 状态判断 `.env`：本地持有合法，被跟踪/未忽略才报错；补回归测试；测试 132 项 |
| v0.15 | 2026-11-15 | 本机双视角展示层、隔离成果目录、课程与学情可视化、本机练习与自编实验；公共契约不变；131 项测试 |
| v0.14 | 2026-11-14 | 任务3规则版落地：`recommend/`、`recommend` / `verify-recommend`、契约 v0.6（`node_id`/`activity_type`/数字锁/probe 未作答）；更新分层状态、质量门与命令；测试 125 项 |
| v0.13 | 2026-11-13 | 同步任务1生成/校验入口、本机标注接入状态与 knowledge 目录；教学关系仍待人工复核 |
| v0.12 | 2026-11-12 | `verify-run` / `evidence` 的 `--run` 可省略（默认最近一次），`latest` 亦可；目录不存在时给可读报错而不是 `[Errno 22]`；文档去掉“照抄 `<目录>`”的坑 |
| v0.11 | 2026-11-12 | 文档同步：脚本/schema/测试/表数计数校正（七脚本、18 schemas、10 表、93 tests）；里程碑与 G2/G3 状态更新；README 增加「跑任务2」；PR 模板加 `verify-run` 检查 |
| v0.10 | 2026-11-12 | 诊断层落地：`diagnosis/`（Beta 纯 Python 实现、个人/班级画像、`run`/`verify-run`/`evidence`），只读 canonical 表，复用 `cleaning/states.py`；不引入 scipy，不进真实数据；测试 93 项 |
| v0.9 | 2026-11-12 | 输出契约升 **v0.5**：诊断层字段（`node_id`/`scope_known`/Beta 区间与概率/`rubric_evidence`/`rubric_patterns`）、两种新状态与两类新问题、`issue_id` 改为知识点序号；输入表仍 canonical v0.4。见 [`schemas/CONTRACT.md`](schemas/CONTRACT.md) §8 |
| v0.8 | 2026-11-12 | 新增证据层 `record_details.csv`（契约 v0.4，10 张表）：原文零加工 + 行号回查 + `kept` 标记；写盘改原子替换；适配错误信息不回显原文；五态记账下沉 `cleaning/states.py` |
| v0.7 | 2026-11-12 | 合成样例补 `nodes.csv`（输入表 8 → 9 张），`records.node_id` 接入节点；`check_examples` 覆盖 9 张表；补记 v0.3 数据层的 CHANGELOG |
| v0.6 | 2026-11-10 | 数据层落地：`src/knowflow/io/`、`build_canonical` / `validate_canonical`；契约 v0.3（nodes、证据字段、nullable）；新增本机 `data/README-processing.md`（gitignore） |
| v0.5 | 2026-11-09 | 引入 [`CHANGELOG.md`](CHANGELOG.md)：阅读顺序、§2 仓库边界、§4 目录、§7 工作流（新增第 6 步「记变更」）同步 |
| v0.4 | 2026-11-09 | 补 `scripts/ingest_raw.py` 与 §4「复现当前结构」四步：解决 `git pull` 不携带数据、新组员无法重建 `data/raw/official-v1/` 的缺口；新增**入库**的纯指纹 `data/manifests/official-v1.structure.json`（路径 + `sha256` + 行数，无数据内容），`--check` 默认以它为基准 |
| v0.3 | 2026-11-09 | M1-a 契约补丁：`evidence_state` 增 `pending`；`state_counts`/`records_by_state` 增 `pending` 记账；写明 `assigned`/`attempted` 判定与 `applicable` 口径；受限目录检查改为 `git check-ignore`；落地 `data/raw/official-v1/` |
| v0.1 | 2026-11-08 | 初版地基 |

2026-11-26 补充：达到证据门槛但未归入掌握或薄弱的知识点，按全对题数与错误或扣分题数比较：对数≥错数为 sparse_good（较好），否则为 sparse_poor（较差）。例如 2 对 1 错、1 对 1 错为较好，1 对 2 错为较差；原有具体失分点和巩固建议继续保留。较好显示橙色、较差显示绿色。mixed_performance 保留用于历史兼容及混合主题汇总。
