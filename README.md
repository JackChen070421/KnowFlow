# KnowFlow

[![ci](https://github.com/JackChen070421/KnowFlow/actions/workflows/ci.yml/badge.svg)](https://github.com/JackChen070421/KnowFlow/actions/workflows/ci.yml)

> **学情诊断与个性化学习智能体** · “智慧学伴”赛道
> 第二届北京市大学生“人工智能+”创新大赛

## 赛后归档 · 特等奖

KnowFlow 将作答证据、数学知识星图、个人学习报告和星伴分支对话接入师生工作台。本仓库是赛事项目的归档版本，短期内暂无功能更新计划。

### 运行完整 Web 演示

在仓库根目录使用 Python 3.11 或更新版本运行。安装 Python 依赖后，师生工作台和星伴本机模式可离线使用，数据已随仓库附带。

```bash
python -m pip install -e .
python -m knowflow.web --demo --open
```

使用 uv 时，可运行 `uv sync --frozen` 按归档锁文件安装，再运行 `uv run --frozen python -m knowflow.web --demo --open`。Windows 双击 `start-dashboard.cmd` 同样可启动已安装依赖的 `.venv`。

浏览器入口为 [本机工作台](http://127.0.0.1:8765)。端口被占用时可用 `--port 8766`。保留启动窗口，结束时按 `Ctrl+C`。

| 账号 | 密码 | 可体验的功能 |
| --- | --- | --- |
| `teacher` | `123456` | 班级学情星图、两班对比、作答核查、证据回放、学生页预览 |
| `DEMO01` 至 `DEMO06` | `123456` | 个体知识星图、学习报告、分步补测、星伴对话 |

首次体验可用 `DEMO02` 打开「学习报告」，在「补充对比」里查看 N03 如何改变不等式方向的诊断判断。教师端可选同一学生追查评分点，再打开学生页预览。

演示读取 [合成决赛快照](examples/finals-demo/README.md)，内含两班六名虚构学生、自编数学题和模拟作答。模型服务为可选功能，默认使用本机规则。赛题原件、官方快照和教材 PDF 按下文在本机复验。只看知识星图时，也可以直接打开 [静态示例](examples/knowledge-map/index.html)。

## 总决赛本机复验与功能说明

第一阶段交付清洗、标准化和双端只读核查。开发批 `finals-public` 为默认，独立评测用 `finals-eval`。旧版知识图谱、画像、推荐和反馈仅用于回放。新数据不参与旧模型计算。

### 独立评测原始导出

本届单独发放的评测包使用 H1、N01、H2、N02 和 13 列、7 列两份模板。按[独立评测接口](schemas/finals/evaluation.md)执行
`python scripts/evaluate_exports.py "<本机评测 ZIP>"`，追加 `--verify` 可复核。与下方六表、八列、N03 流程分开，勿将原始阅卷包交给六表命令。

### 总决赛三项任务联查

在仓库根目录完成公开数据校验后运行以下命令。输出含受限模拟学情，仅供本机核验，不能直接外发。

```powershell
python scripts/diagnose_finals.py
python scripts/diagnose_finals.py --verify
python scripts/check_finals_rubric.py
```

在 `artifacts/diagnosis/finals-public/公开批核验/` 查看三人两班案例、逐条建议及课程要求映射。脚本核查每名学生报告与导出的一致性、候选题干、复盘标记、跨指标路径和补测可用性，不评定教学正确率。详见[字段与复核说明](schemas/finals/diagnosis.md)。诊断版本已升级到 1.2.0，需要重新生成旧产物。

### 教学复核

在本机完成诊断后运行 `python scripts/review_finals_steps.py`，加 `--verify` 可复验。评分点教学复核.csv 位于 `artifacts/diagnosis/finals-public/步骤复核/offline/`。程序按原题和学生自列式分别代回，核分冲突与解题错误分开，缺少独立的末步不追加错因。

`check_finals_rubric.py` 另生成前置关系教学复核表和自编补测题教师核验表。教师端在「全部洞察」点题号看复核理由，在操作证据末页展开教师参考解答与核查要点。自编题解答不进入学生报告、星伴模型或官方八列表。前置关系仍需教师签字。

### 任务 2 学情诊断与复核

完成本机数据校验后，运行 `python scripts/diagnose_finals.py` 生成正式画像、补充对照、逐题核查与操作风险报告。加 `--verify` 可复算核对。运行 `python scripts/review_finals_steps.py` 可离线复核待查评分点。详见[任务 2 说明](schemas/finals/diagnosis.md)。

学生星图与报告共用作答排序和同题重做识别。风险估计和模型复核意见仅供核查，不参与星球点亮、正式诊断或成绩计算。

### 登录时选择数据批次

本机保留公开批。将独立评测原始 ZIP 放到 `data/external/finals-eval/exports.zip`，运行 `python -m knowflow.web --finals --prepare-only` 验证并重启网站。在登录页选择「公开批」或「独立评测批」，按下方提示登录教师或学生账号。退出后可重新选择。未放入 ZIP、使用自定义 `--users` 或关闭登录时保持原入口。评测包校验失败时，准备命令报错，正常启动仍可使用公开批。

默认决赛入口按各批次的完整名单补齐本机演示账号，包括暂无作答的学生。选择批次后，学生用本人学号登录，教师用 `teacher` 登录。新账号的演示密码为 `123456`，仅供本机演示。已绑定学号的账号保留原用户名、密码和设置。需要自行管理账号时使用 `--users`，该模式不自动补齐名单。

评测批独立使用 `data/auth/finals-eval-users.json` 和 `data/learning/finals-eval/`。教师可查看授权范围内的全体学生，学生只能看本人记录。正式成绩和排名取 N01、N02。教师在学生画像切到「含日常练习」，学生在「学习报告」进入「练习对比」，即可加入 H1、H2 复核。评测批的星伴仅用本机规则。详见[评测接口](schemas/finals/evaluation.md)。

### 教师端 · 班级学情星图（M0–M2）

已有赛题包时，运行 `start-dashboard.cmd -Finals` 或 `python -m knowflow.web --finals`，登录所选批次的教师账号后进入 `/teacher`。公开演示同样支持「作答核查」入口 `/teacher?audit=1`。无登录模式不开放教师星图。

1. 点大节点聚焦班级，点小节点选择学生，也可切换列表或按 `/` 搜索。聚焦后其他班级的星球仍可见、可点击，学生列表和班级统计按所选班级显示。右栏展示成绩图表、星伴学情洞察和学习行为摘要。点「全部洞察」查看各次有效作答。没有作答时仍可查看，缺失的观察不能判为薄弱。
2. 点洞察中带下划线的文字追溯证据。点树上的分支切换核查环节，星图同步定位。可播放证据、查看原答或在新标签页打开教材原页。点「返回」或按 Esc 回到上张卡片。点星伴可收起或展开侧栏，保留当前节点和阅读位置。点右上角「×」回到全部班级概览。N01 仅看早期作答，默认正式阶段包含 N01 与 N02。含 N03 时只补充复核，不改写正式成绩。
3. 试问「哪些同学商错但方向正确」「同分异因」「加入 N03 后谁有变化」。顶栏「对照」在全部授权班级下可选「两班错因对照」，查看同一节点和主题下两班的分数、操作频次与讲评提示。也可按共性错因点亮相似学生（多选取并集）、指定学生查找同分异因，或选择两人核对学情和共同题。星伴在本机按条件查找。可在设置中单独启用模型生成核查建议，仅发送预设的操作、判断和行为标签，校验引用失败时回到本机摘要。
4. 学习行为仅显示近 7 或 30 天的本机分类汇总，教师不能查看学生和星伴的聊天。学生清除日志后，重新读取不再包含相应统计。映射和教学建议请教师复核。
5. 选中学生后，点画像顶部「预览学生页」在新标签页查看该生的知识星图、学习报告和作答。预览沿用教师权限，不读取星伴对话，也不保存小测进度。点「结束预览」回到教师页。

班级权限由本机账号记录的 `teacher_classes` 数组指定，空数组拒绝访问。未配置时，预置演示账号 `teacher` 可看当前批次全部班级，其他教师默认无权限。修改后重启。详见[教师接口与隐私边界](schemas/finals/teacher.md)。

### 学生学习报告

登录决赛公开批次的学生账号，点星图顶部「学习报告」。按步骤或按失分题定位问题，展开原题、作答、评分点和前置联系。「补充对比」列出 N03 参与情况、前后判断及建议变化。「学习建议」提供分步提示、补测题和回到原题的条件。独立做对、同一步仍错、提示后完成分别查看下一步，选择结果只在页面显示。以上功能无需启用模型。

Windows 答辩时可单独双击 `start-report-demo.cmd`，依据窗口提示用临时账号登录。脚本校验公开数据，优先选择由待核实转为持续存在的学生。演示仅在本机运行，使用临时学生账号和独立对话记录，按 Ctrl+C 正常结束后自动清理。普通启动入口和账号保持不变。

### 数学知识星图

**查阅教材**　公开批学生在「列表」中点章节名，或在知识点卡片点「教材出处」，可在新标签页直达对应的 PDF 页。讲解末尾的「教材选读」提供更多页码，例如「乘法与分配律」可直接查乘法法则和分配律例题。学习报告的「学习建议」、星伴的「查看教材出处」和教师端的知识点核查也支持跳转。独立评测包或本机缺少对应 PDF 时，仍显示教材位置，按纸质书页码查阅。

**沿连线跳转**　星图中选中知识点后，光点沿可点击的高亮连线向外移动。悬停可查看关系和目标名称，点击即可跳转。箭头表示先修顺序。关闭「星尘动效」后仍可看提示和点击连线。

学生登录 `finals-public` 后默认打开知识星图。点击顶部「使用帮助」左侧的文档图标进入作答核查，核查页可退出登录，或点击「我的知识星图」或「数学知识星图」返回。星图含 4 个主题、28 个知识点和 76 道练习的中文简称，只使用当前账号已能查看的题干。切回作答核查会保留之前的筛选。独立评测包与课程材料校验一致时可使用相同的星图。讲解开头可跳转到先修、后续、易混及相关知识点。星图上的概念关系保留草稿状态。诊断追溯与练习安排另用按题号和步骤限定的指标前置表，仍需教师复核。

学生点击「星球生长」可回看 N01 和正式测验（N01 + N02）的变化。也可从本机服务的 `/login#growth` 登录学生账号直达。默认优先展示有改正记录的知识点。繁盛星球打开时从荒漠开始生长，随后保持繁盛并缓缓自转。关闭再打开可重新观看。关闭动效时直接显示最终状态。有有效补充记录时才出现「含 N03」，该视图只复核判断，不覆盖正式成绩，不据此推断教学效果。选择「在星图中定位」可返回对应的知识点，橙色虚线指向相关题中有直接错误证据的操作。

知识星球的生态按任务 2 的直接操作记录展示。未观察或只有一次记录时保留雾层。持续存在或待核实且多次同错显示荒漠，其他有疑点或偶发错误显示萌芽。两份直接记录未见问题显示绿洲，已改正或至少三份记录未见问题且没有其他未解决的操作时显示繁盛并计为点亮。只按明确映射的操作显示，映射不到的步骤保留在同指标诊断。生态是对已有记录的可视化，不能解释为掌握概率。

星点百分比是关联题的正式得分率。主题行星和班级榜按题目主指标统计，分母为纳入正式评分的总满分，未覆盖显示「—」。班内同分并列，榜单显示前五位同学的名称和正式得分率，另列本人名次和分段人数。未设置名称时使用匿名昵称。前五之外的同学仅参与分段统计和排名。放大知识点后绿色题目卫星表示关联题满分，橙色表示有失分。随堂小测通过只触发临时闪光，记录保留在当前标签页，不改变正式生态、成绩、诊断或排名。企业赛回放沿用原有画像。

点开知识点，有匹配的正式诊断时可查看「同指标诊断」。按任务 2 的根因指标展示本人的判断类别、说明、建议和依据记录编号。多个知识点可能共用一个指标，星点得分与诊断分别展示。可在作答核查页按记录编号回查。补充练习不参与此处的判断。

没有资料包也可直接打开 [离线示例](examples/knowledge-map/index.html)，操作和生成方法见[星图说明](examples/knowledge-map/README.md)。示例保留题目简称与知识关联，不含比赛原题和个人记录。

### 星伴 · 学生的分支对话和本机学习记忆

使用本分支的决赛服务登录公开批次学生账号，点击右下角可拖动的小宇航员。教师和未登录模式不提供个人日志。正式作答保持只读。无需 API Key 即可使用以下功能。

1. 点「我该先学什么」，先看建议和一道小题，按需点「看提示」「看解法」或展开「查看测验依据和教材出处」。按正式测验中的判断类别和直接错误次数排序，优先练仍有困难的步骤。已改正的步骤只做一次检查，没有直接错误时不推断薄弱项。
2. 选「解一元一次不等式」并点「讲讲这一步」。点击回答中虚线标注的概念会自动提问并移动星图。点「同层发散」转到关联概念，点「重新回答」保留原答并另开一种讲法。侧边树中点击圆点切卡，横线代表同层，虚线代表重答。卡内 × 收起该分支，顶栏 × 收起窗口。
3. 点「试一道题」，可先看提示。自测采用配套的 28 道合成练习，按知识点记录是否点过提示或重试。点「继续学」回到上一知识点，主线下保留分支入口。「我已弄懂」仅记为自述。自测由浏览器判断，不影响正式诊断、成绩、星球或班级榜。
4. 刷新或下次登录恢复当前路径。时钟按钮查看历史记录，输入「上次学了什么」找回最近可续学的分支。加号另开主线。右上角「设置」里可选简明、举例或提问，展开「学习记录与隐私」可清空本人记录，窗口底部可退出登录。学习记录保存在本机 SQLite，按登录账号与学生编号隔离，不能跨设备同步，数据库未做额外加密。

题库右侧的人像入口打开个人画像，按主题和测验查看得分率，查看按知识点汇总的长期记忆。点记录恢复原路径，包括之前关闭的卡片。记忆来自本机日志，自测和自述独立于正式证据。

**AI 个性化建议**　点击星图右上角「使用帮助」右侧的齿轮进入「设置」，选择 DeepSeek、通义千问或 OpenAI，填写模型名和个人 API Key，点击「启用 AI 讲解与个性化建议」。试问“我今天只有 10 分钟，该先学什么？”或“结合我的作答记录和长期记忆，帮我安排这周的复习”。模型自行选择重点、解释依据、安排练法和自检。可继续问“为什么呢？”或指定某个知识点。展开卡片查看学习依据和教材出处。模型不可用或回复未通过校验时会标明本机兜底。

**发送范围**　建议请求仅发送去标识的主题得分率、前后两次正式测验的步骤统计、按知识点汇总的提问与自测记录、目标、可用时间和讲解偏好。知识点讲解只发送预设教学信息。账号、题号、原始作答、聊天原文留在本机。个人 Key 只在本页使用，刷新或退出后重填，不读写教师的 .env。模型调用可能收费，短暂失败或输出无效时最多重试一次。选择「仅用本机」可随时关闭。

**当前边界**　按知识点、关键词和最近事件召回。优先选取正式证据较稳定的相邻概念辅助讲解，关联关系仍待教师复核。可问「负数除法怎么判断符号」「我该先学什么」「在哪里看星图」。复杂自由问答、任意公式批改、向量记忆、完整任务三学习路线与教师调整尚未接入。自动识别不准时手动选择知识点。正式建议以经过核对的任务成果为准。多页面同时修改时，旧页面需刷新。

接口详见[学伴日志说明](schemas/finals/companion.md)。运行 `python -m pytest tests/diagnosis/test_companion.py` 与 `node --test tests/web/companion.test.mjs` 进行合成回归。

#### 组员接力提示词

> 在 KnowFlow 的 feat/finals-companion 分支基础上另开分支。先读 AGENTS.md、README 的「星伴」、schemas/finals/companion.md 和 diagnosis.md。任务二保持只读。请优先将任务三正式推荐计划接入星伴，按同一错因合并，显示前置材料、提示、补测分支及回到原题型的条件。用同分异因和 N03 前后变化做验收，不按学生编号硬编码。然后完善分支摘要、可续学问题清单、单条记忆纠错与删除。沿用 companion.mjs、companion-core.mjs、web/companion.py 和星图的风格。区分自述、提示后完成、独立作答、正式测验与 N03，禁止用聊天或自测覆盖正式判断。模型仅用受控摘要，禁止发出学生行、原始作答、聊天原文和账号。覆盖跨账号隔离、旧分支恢复、不同补测结果、断网降级和手机布局。补充合成测试，跑契约、样例、Ruff、pytest、Node 与浏览器验收，更新 README 和 CHANGELOG，列出未验证项。勿提交密钥、学生数据或本机数据库。

### 快速自检（新成员与 AI，无需赛题包）

打开 [AGENTS.md](AGENTS.md) 和 [AGENT.md](AGENT.md) 确认任务边界。在仓库根目录使用 Python 3.11–3.13。首次可用 `uv sync --frozen --extra dev` 创建环境，或使用已有虚拟环境执行 `python -m pip install -e ".[dev]"`。下方命令使用已激活的项目环境，未激活时可把 `python` 换成 `uv run --frozen --extra dev python`。

```powershell
git status -sb
python scripts/check_contracts.py
python scripts/check_examples.py
python -m pytest -q tests/io/test_finals.py
```

预期契约和合成样例检查通过，决赛用例全部通过。提交前再跑 `python -m ruff check .` 和 `python -m pytest`。前端改动同时跑 `node --test tests/web/*.test.mjs`。不需要模型密钥。

### 本机复验（已有赛题包）

只在首次落地时执行第一行。已落地直接从第二行开始，不要覆盖原包。

```powershell
python scripts/ingest_raw.py --source "<总决赛赛题资料包>"
python scripts/ingest_raw.py --check
python scripts/build_canonical.py
python scripts/validate_canonical.py
python scripts/check_contracts.py
python -m pytest tests/io/test_finals.py
```

运行 `start-dashboard.cmd -Finals` 或 `python -m knowflow.web --finals` 可打开决赛核查页。该模式启动时会重算并逐字节比对，数据不一致时拒绝展示。教师可按学生、题号、记录编号、处理结果和节点筛选，学生只看本人最新版本。公开批账号保存在 `data/auth/finals-users.json`，登录方式见[登录时选择数据批次](#登录时选择数据批次)。

- 当前接口见 [决赛契约](schemas/finals/README.md)，唯一标准化产物为 `data/interim/<dataset_id>/dataset.json`。Git 仅跟踪公开包指纹和聚合基准。
- 独立评测包按相同目录结构接入，上述前四个命令各追加 `--dataset-id finals-eval`。只在本机验证，网页不开放该批次。实际目录及表头以发放为准。
- 回放企业赛可运行 `start-dashboard.cmd -Legacy`，原 Python Web 命令不加 `--finals` 仍走企业赛。两套数据、账号及结果分开存放。
- 下列既有功能说明归于企业赛。决赛星图与正式诊断的入口见上方「数学知识星图」。

## 企业赛架构与功能归档

KnowFlow 把课程材料、题目、学生作答记录，变成三样可核对的东西：

1. **知识底座**：课标 → 知识点 → 材料 → Q-matrix → 先修/易混关系；
2. **学情画像**：五态证据（含 `pending`）、覆盖度、Beta-Binomial 掌握度、问题清单；
3. **学习建议**：`issue_id` → `material_id` → `reason` → `check` → `seq`。

> 企业赛归档状态：**任务1/2/3 的基础流程都已实现**。可在本机完成 canonical 数据适配、知识底座生成、按节点的个人/班级画像、规则版学习建议，以及三层的复算与证据回查；LLM 文字层已接入但**默认关闭**，只改写 `reason`/`check` 的文字，关闭或调用失败时自动回退模板。
> 入口：[`AGENT.md`](AGENT.md) · 数据契约：[`schemas/CONTRACT.md`](schemas/CONTRACT.md) · Git 操作：[`shortcuts.md`](shortcuts.md)

---

## 本机教师页与学生页

### 学生学习空间

学生「学习总览 → 学习建议」汇总当前测验的前三项优先安排，展示知识点概况、作答依据、学习顺序、材料与复核条件；展开后可查看课程要求、完整推荐理由及原始作答。摘要复用已有推荐和评分结果，不另行生成诊断或调用模型。

学生登录后进入侧栏「学习空间」，在学习卡、错题集、收藏夹之间切换。卡片按屏幕大小分页；进入卡片后一次只显示一个学习步骤，解析默认折叠。

- 未覆盖/待观察知识点先做两题补测：首次答对 0–1 题进入巩固卡，2 题通过基础检查。结果标明「本次补测」，不覆盖正式测验成绩或诊断阈值。
- 学习卡按「知识概要 → 题库练习 → AI 变式」推进，支持回看。关联图谱会定位到当前节点，教材链接打开对应 PDF 页码。
- 题库推荐 1–2 题；AI 每次生成 2 道新选择题，使用真实配置的模型 API，并以不含候选答案的独立请求复核；格式或答案复核失败时重试一次，仍失败则明确提示。可继续生成下一组，不把模板回退伪装为 AI 成功。
- 错题集包含历史失分题与新练习错题，可查看解析、重做和标记订正；练习题可收藏。记录保存在本机后端 `data/learning/`，刷新仍保留，按学生隔离且不进 Git。
- 选择题与支持的数学表达式由代码判分；无法可靠判断的作答标记待核对，不算错误，也不据此推断掌握。AI 自动复核不等同于教师复核。

配置：教师设置页选择 DeepSeek，填写本机 Key 并启用；可用「测试连接」检查。Key 仅存 `.env`，浏览器不接收 Key。生成器只发送知识概要与出题要求，不发送学生身份或原始作答。修改代码后重启服务并刷新浏览器。

实现：`src/knowflow/web/learning.py` / `learning_math.py` / `learning_probes.py`，界面 `static/learning.js` / `learning.css`；契约见 `schemas/learning.md` 和 `schemas/output/learning_state.schema.json`。

### 启动与已有功能

启动方式见 [`scripts/start_dashboard.ps1`](scripts/start_dashboard.ps1) 与「快速开始」；以下按模块说明当前已经实现的功能与操作入口。

### 个人地图与变式训练

回放模式与决赛入口共用星图组件。回放沿用 `official-v1` 的 3 个主题、21 个知识点和原有学情数据。地图、课程要求与材料出处可在顶部切换。

星图全览时悬停显示知识点名称。点击主题或知识点平滑放大，其他节点保持原位。左键旋转，右键平移，滚轮缩放。工具栏可切换「星图」「逻辑图」「列表」。讲解面板保留图解、教材位置及「学情与材料」入口，支持调整宽度。自编图解由 `src/knowflow/web/static/course-stories.mjs` 提供，待教师复核。

试卷在训练窗口点击「预览题卷」查看 HTML 试卷，教师可查看「答案与解析」。
点击「打印 / 保存 PDF」进入独立打印页，在浏览器打印窗口选择另存为 PDF。
预览与输出采用 A4 打印样式，不依赖 Python PDF 库；扫描上传功能依赖保持不变。

训练窗口的「生成全体 Demo 卷」无需 API：按当前测验全体学生的薄弱／较差人数排序，
先覆盖知识指标，再给优先项追加题目。待评分／核验、未覆盖和较好不计入优先巩固人数。演示题为本地数学模板，
明确标注模拟来源；题卷与答案 PDF 可下载，教师可查看汇总出题依据并复核发布。

学生页「我的知识地图」的星点按当前学生和测验着色。点击星点可查看各知识指标状态、证据量以及已复核的补充训练成绩。
未覆盖和证据不足单列，不当作零分。教师可通过 `/student?student=S003` 预览对应学生。

安装 `python -m pip install -e ".[dev,llm,training]"` 后重启服务。右下角「变式训练 · PDF 与扫描回录」：

1. 教师选择个人训练或统一训练、题数，调用设置中的 LLM API 生成。个人训练优先薄弱知识点，统一训练发送知识状态人数汇总；不发送原始题目、作答、学生 ID 或姓名。
2. 教师核对题目、答案和解析后发布；下载 A4 题卷 PDF，答案另存为教师专用 PDF。未配置 API 或生成不合格会明确报错。
3. 学生或教师上传拍照图片/扫描 PDF，选择纸面对应的试卷和学生；支持多页预览。
4. 教师对照扫描逐题输入得分比例（0—1），确认后持久化入库。同一扫描和已复核记录不能重复入库。刷新个人地图可查看补充训练成绩。

扫描回录是**本机扫描存档与人工核分**，当前不含手写 OCR 或自动判卷。补充成绩与原始诊断分开，
不自动覆盖正式掌握度。所有试卷、答案、扫描与评分存于 Git 忽略的 `data/training/<dataset>/`，
重启保留。学生仅能看本人或已发布的统一卷，不能获取答案或给自己评分。

存储规则见 `schemas/training.md`；生成内容仍须由教师检查数学正确性。

### 当前掌握程度与配色

| 展示 | 判据 | 配色 | 学习行动 |
|---|---|---|---|
| 掌握 | 达到证据门槛且满足原有掌握判据 | 深橙 | 保持与迁移 |
| 较好（好） | 门槛以下全对；门槛以上未判掌握/薄弱且对数≥错数 | 浅橙 | 轻量复核，具体失分仍可巩固 |
| 较差（差） | 门槛以下有错误或扣分；门槛以上未判掌握/薄弱且错数>对数 | 浅绿 | 针对失分练习 |
| 薄弱（弱） | 达到证据门槛且满足原有薄弱判据 | 深绿 | 优先巩固 |

部分得分计为未全对；无评分单列未覆盖、待评分／核验、本节点不适用，不能判好坏。
热力图、状态条、个人画像、知识地图共用展示口径。设置页显示当前已生成的分类，保存阈值后重算；模型估计不是原始正确率。
主题包含多种状态时可显示“知识点表现不一”，只说明下属知识点不同，不表示成绩随时间波动。旧产物与旧试卷保留其生成时口径，更新代码后重建画像与建议。

### 启动与其他功能

已增加独立展示层 `src/knowflow/web/`，复用任务 1/2/3，不修改公共 schema。**企业赛回放运行 `start-dashboard.cmd -Legacy`**，等待启动窗口出现地址后，浏览器会自动打开**登录页** `/login`。运行时保留启动窗口；结束后按 `Ctrl+C`。

登录采用本机账号：首次启动会生成 `data/auth/users.json`（Git 忽略，密码为 scrypt 哈希）。默认账号为教师 `teacher` 与学生 `S001`，初始密码都是 `123456`；登录成功后，教师进入 `/teacher`，学生进入 `/student` 并锁定为本人数据。会话保存在进程内存中（HttpOnly + SameSite 严格），关闭启动窗口即失效；学生快照在服务端裁剪，只下发本人画像、作答与建议以及班级聚合，原始作答证据与教师设置接口对学生账号返回 403。忘记账号时删除 `data/auth/users.json` 后重新启动即可重建。

```powershell
Set-Location 'D:\桌面\KnowFlow'
.\.venv\Scripts\python.exe -m knowflow.web --open
```

- 登录页：`http://127.0.0.1:8765/login`；教师页：`/teacher`；学生页：`/student`（教师打开 `/student?student=S003` 可预览单个学生）。
- 班级学情按统计用途拆为六个子页面：**成绩分布、作答与覆盖、知识诊断、主题与班级、测验记录、学生热力图**。点击顶部入口切换，测验和班级筛选保持一致；统计说明通过弹窗阅读。支持直接链接（例如 `/teacher?report=history`）、刷新和浏览器后退。
- 统计页面按常用电脑视口安排为一屏；热力图与知识明细使用分页，每页数量随窗口高度调整。窄屏一次展示一张图，使用图表名称按钮切换，长表保留分页与横向阅读；极窄或低于 720px 高的窗口允许自然滚动，避免压小文字或截断内容。
- 「数据与证据」页卡片默认收起，只显示标题；点击展开审计流程、五态分布、判断边界、源文件指纹与质量发现。
- 学生列表支持分页、ID 搜索、得分率 / 覆盖率排序；点击学生进入独立画像，可返回原列表。画像分为“表现分析、知识明细、作答明细、作答与历史、学习建议”，教师另有“教学反馈”。知识与作答明细分页保留全部记录，模型估计与置信区间单独查看；学习建议与反馈表单随内容自然展开。教师端「学习建议」沿用学生端同一张汇总卡（前三项优先安排、作答依据、材料与复核条件），另显示学生反馈与锁定状态，页底按钮切到「教学反馈」做调整。
- 教师画像可比较个人与本班主题表现；学生账号只展示本人的主题得分率，不以裁剪后的个人明细冒充班级统计。图表仍使用原有确定性统计口径，未修改公共契约与诊断算法。
- 教师端「数据与证据」页底部「存疑数据」入口：列出复核线索、官方分与评分点、审查状态与复核备注，可回查原始作答并下载审核清单（清单不含原始作答）。
- 学习建议汇总卡不重复展示已完成项；教师视角在建议下方提示“另有 N 项已完成，本轮只重排未开始项”，需要调整时到「教学反馈」处理。
- 教师端“教学调整与反馈闭环”：锁定/移除/换材料/调用时/调难度/写评语；学生留下的“太难/没看懂/需要更多例题”反馈在教师端学习建议卡上显示。调整不改分数与掌握度。
- 课程地图支持点击知识点查看课程要求、材料出处、评分依据和对应建议；切换“课程要求清单”可阅读目标与课标定位。课程地图直接读正式图谱 `knowledge/curriculum_graph.json`（经知识底座进入快照），未人工核对的关系标“待核验”，不补造。
- 学生账号登录后查看本人的知识状态、练习与学习建议；教师可从学生列表查看任意学生，或用 `/student?student=S003` 预览单个学生。另有四个明确标识为自编的跨域实验：数轴镜像（K-07）、活动预算（K-09）、共享充电宝的分段计费（K-04/K-06）、两人的共同空闲（K-08）。页面顶部是四个椭圆选项，选中后下方以实验本体为主，解析 / 模型 / 任务 / 自检按需展开；记录只存本机浏览器，完成判定只看两道自检，不计入诊断。
- 实验下方另有「数学在哪里」三个不做实验的入口：真实任务墙（6 个跨学科任务，含交付物与三条自评量规，方案存本机）、学科联动（8 门学科各一条「学什么—用到什么—小心什么」）、数学小史（3 篇微阅读，带思考题）。
- 侧栏底部齿轮「设置」（教师与学生都有）按顺序分四个分区：**个人信息**（用户名可改、姓名、头像、身份、当前学期如 `2026-2027秋`、任教班级与科目、弹窗修改密码需再次输入用户名）、**教学与 AI 偏好**（学习建议语气、报告长度、数据不足时直接提示或自动摸底，含 LLM 文字层配置）、**显示**（白天 / 黑夜 / 护眼三套主题 + 默认首页）、**数据分析**（覆盖度与掌握度阈值；保存后按新阈值重建诊断，覆盖缺失线只影响覆盖标注，诊断证据门槛独立设置）。学生账号只看到个人信息与显示。账号资料与偏好保存在本机 `data/auth/users.json`（Git 忽略）；头像与主题存在浏览器本地。保存即写入本机 `.env`，等同于手工改后端配置；Key 不回显、不进入页面快照。保存后对之后生成的建议生效，已有成果需重建。
- 左下角「AI 学伴」：对话窗口按当前页面 / 节点 / 班级 / 学生回答。**学情数字**只来自聚合事实卡；**课程内容**（课标原文、学习卡、题面与解析）会一并发送，所以它能讲题、能解释知识点，而不只是复述统计。与事实卡同时发送的还有一份 WebUI 地图（`llm/ui_guide.py`）：页面、分区、按钮与当前所在页，让“在哪里看 / 怎么操作”按真实界面指路，不编造入口，也不替用户点击。支持连着追问（带最近 6 轮上文），回答里的 `S001` / `K-07` / `M-021` 可点开对应依据。未配置或连续校验失败会回退本地规则回答，并说明具体原因（Key 鉴权 / 超时 / 网络 / 模型名 / 限流），气泡下方可一键「重试这次提问」。`?chat=1` 可直接展开。界面改动时同步更新这份地图；`tests/diagnosis/test_ui_guide.py` 会核对 `app.js` / `learning.js` / `training.js` 的实际标签。
- AI 学伴窗口可拖动标题栏移动、拖拽边缘 / 四角缩放；输入框旁可选「简洁 / 证据」：简洁少列数字、聚焦现状与下一步，证据按“结论 / 依据”分点。每条回答下方「查看推理依据」可展开事实卡步骤与证据（展示可核对依据，不暴露模型隐藏思维链）。
- 新练习提交保存在同一浏览器的 `localStorage`，教师页可查看，标记为“待评阅”。没有新提交时显示“未记录”，不会自动改写历史成绩或画像。练习记录仍属于当前浏览器，尚未跨设备同步。
- 图表口径：已评分得分率保留部分分；观测覆盖以节点可测题为分母；历史作答完成以有明确布置记录的题为分母。两个节点题目范围不同，折线只比较已评分记录量，不表示成绩增长。
- 分布口径：直方图区间左闭右开，最后一组包含 100%；无评分与范围未知的学生单列，不按零处理。首页平均得分率 / 中位数以学生为单位；主题和班级对比按已评分题目总分加权，题目关联多个知识点时不重复计分。个人与班级题目范围可能不同，不能据此作能力排名。折线标签自动避让，图表按卡片宽度绘制，窄屏不缩小文字。

首次启动需要已安装项目依赖、并已按数据说明放入 `data/raw/official-v1`。程序在 **Git 忽略的 `artifacts/web/<时间>/`** 中独立生成 canonical、知识底座、两个节点的画像与建议，经过校验后展示；不会覆盖原有 `data/interim` 和其他成果。后续启动复用缓存；数据或 Python/schema 变化会重建。**启动窗口必须保持打开**：关闭它等于停掉后端，页面保存设置或读取证据都会失败。强制刷新用 `python -m knowflow.web --refresh`，端口占用时用 `--port 8766`；**同一端口只允许一个启动进程**，重复双击会直接报“端口已被占用”，不会让旧进程随机接管请求。想让页面里的建议文字走 LLM，用 `python -m knowflow.web --refresh --llm`（之后普通启动沿用该模式，要关掉用 `--no-llm --refresh`；未配置 Key 或调用失败会自动回退模板，页面照常显示）。也可用 `--run artifacts/web/<时间>` 复用某次已生成成果；该目录中的知识底座、画像和建议必须是同一版本，启动时会复核。

新电脑安装：`python -m venv .venv`，然后 `.\.venv\Scripts\python.exe -m pip install -e ".[dev]"`。默认只连接本机，不需要 Node/npm、云服务器或模型密钥；只有 `--llm` 才需要 Key。LLM 走 Python 标准库直连，**不需要额外安装 `openai` SDK**。官方数据不会随 Git 下载；请先按下面的数据落地步骤准备。

新增代码入口：`web/data.py` 连接三项任务并整理图表数据，`web/server.py` 提供本机页面与受限资料接口，`web/static/app.js` 实现双视角交互，`web/static/charts.js` 绘制图表，`web/static/styles.css` 保留基础视图样式，`web/static/workspace.css` 统一配色、文字层级、组件和统计子页面布局。`scripts/start_dashboard.ps1` 是 Windows 启动脚本。回归测试位于 `tests/diagnosis/test_web.py`，只用合成数据。

展示层统计与标签布局位于 `web/static/analytics.mjs`，不改公共契约和诊断算法。可选前端回归检查：`node --test tests/web/dashboard.test.mjs`（开发测试使用 Node，不影响页面启动，无需 npm 安装）。覆盖区间边界、缺失排除、均值 / 中位数、题目去重与标签避让。

答辩建议顺序：班级学情 → 点击 K-07 → 选择学生查看原始证据 → 查看学习材料与验证标准 → 切换学生页演示一次提交 → 跨域探索 → 数据与证据页。截图或下载的本机摘要含模拟学情成果，请勿加入公开 Git 仓库。

---

## 一句话原则

**数字由代码算，语言由模型写；所有结论必须能追到 ID。**

- 掌握度、正确率、覆盖度、排名：确定性代码计算，可复算。
- LLM：只做措辞/错因归类，不碰分数；原始数据不进模型。
- 缺失：`unobserved`（有题但一条评分都没有）/ `insufficient_evidence`（待评分／核验），都不推断成“未掌握”。

---

## 三项任务

| 任务 | 产物 | 关键点 |
|---|---|---|
| **任务 1** 知识底座 | `knowledge_base.json` | 课标原文 + 出处；知识点树；Q-matrix；先修/易混图 |
| **任务 2** 学情画像 | `student_profile.json` / `class_profile.json` | 五态、覆盖度、Beta 后验、问题识别 |
| **任务 3** 学习建议 | `recommendation.json` | 材料真实、理由可追、顺序合理、检查可验证 |

完整字段/枚举见 [`schemas/CONTRACT.md`](schemas/CONTRACT.md)。

---

## 分层架构（8 层）

| 层 | 目录/模块 | 作用 | 现状 |
|---|---|---|---|
| **1 契约层** | `schemas/` | 定义输入 CSV、输出 JSON、LLM 边界；多人协作的接口 | ✅ 24 schemas |
| **2 数据层** | `data/`、`src/knowflow/io/` | `raw → canonical → interim`；隔离官方格式，原始数据不出本机 | ✅ 适配层 + 10 张 canonical 表 |
| **3 知识层** | `src/knowflow/knowledge/` | 课标/知识点/材料/Q-matrix/先修与易混图 → `knowledge_base.json` | ✅ 生成与校验、本机课标/关系标注接入；教学内容需人工复核 |
| **3b 图谱层** | `knowledge/`、`src/knowflow/knowledge/graph.py` | 教材细目图谱：稳定边 ID、类型、来源、审核状态；前端与建议共用 | ✅ 方向二；18 条关系待人工复核 |
| **4 诊断层** | `src/knowflow/cleaning/`、`src/knowflow/diagnosis/` | 五态、覆盖度、Beta-Binomial、问题识别、个体/班级画像 | ✅ 任务2基础版；只读 canonical，不写数据 |
| **4b 审查层** | `src/knowflow/review/` | 只读 canonical 提出存疑评分线索；本机追加式复核账本；双口径隔离 | ✅ 方向一 |
| **4c 反馈层** | `src/knowflow/feedback/` | 教学调整、学生反馈、补充证据、重新诊断差异 | ✅ 方向五（本机事件账本） |
| **5 建议层** | `src/knowflow/recommend/` | 材料检索、先修约束、学习路径、完成条件、可解释 probe 评分、validator | ✅ 规则版（模板生成、可复算；`--llm` 只润色 `reason`/`check`） |
| **6 LLM 边缘层** | `src/knowflow/llm/`、`schemas/llm/` | 只读 `llm_summary`，写 `reason`/`check`/摘要；数字锁、ID 锁、重试 2 次降级模板 | ✅ 可选，默认关闭 |
| **7 验证层** | `scripts/`、`tests/`、`src/knowflow/diagnosis/validation.py`、`src/knowflow/recommend/validation.py`、`src/knowflow/llm/guard.py` | 格式检查 + 数据复检 + 契约测试 + 诊断/建议复算 → `validation_report` | ✅ 核心检查脚本 + 513 Python 测试 + 73 项前端测试 |
| **8 协作层** | `AGENT.md`、`README.md`、`shortcuts.md`、`.github/` | 准则、分工、分支/PR、CI、事故处理 | ✅ |

**数据流**：

```text
data/raw → 适配层(io) → data/interim → knowledge → diagnosis → recommend → 输出 JSON
                                                              ↘ LLM 只写文字，不改数字
```

**三条边界**：

- **数据边界**：`raw → canonical → summary` 单向；LLM 只能看 summary。
- **计算边界**：数值只由代码计算，LLM 不改数字。
- **语言边界**：LLM 只填 `reason`/`check`/摘要；ID 与数字来自白名单。

当前已实现第 1、2、3、4、5、6、7、8 层：契约、canonical 数据层、知识底座、任务2诊断（按节点的五态/覆盖/Beta、个人与班级画像、复算与证据回查）、任务3建议（`issue_id → material_id → reason/check → seq`），以及可选的 LLM 文字层。第 5 层默认用规则+模板保证可复算；第 6 层只在显式 `--llm` 时改写 `reason`/`check`，数字与 ID 仍来自白名单，校验失败或调用失败会回退规则文本并记录在 `run_manifest.json` 的 `llm` 块里。

三个格式检查：`check_contracts`（结构/契约/隐私）、`check_examples`（10 张合成 CSV）、`validate_outputs`（单份 JSON 对 schema）。数据层另有四个脚本：`ingest_raw`（官方包原样落地 + 指纹，**不是** IO 适配层）、`build_canonical`（官方 CSV → 10 张 canonical 表 + 质量报告）、`validate_canonical`（canonical 复检）、`export_digest`（产物指纹互证）；知识底座走 CLI 的 `knowledge`；诊断走 CLI 的 `run` / `verify-run` / `evidence`；建议走 CLI 的 `recommend` / `verify-recommend`。自然语言映射见 [`shortcuts.md`](shortcuts.md)。

| 脚本 | 作用 | 成功标志 |
|---|---|---|
| `scripts/check_contracts.py` | 必需目录/文件、schema 解析与 `$id` 唯一、受限目录（raw/interim/reviews/progress/feedback/auth/learning/training）下的文件**必须被 Git 忽略**、`.gitignore` 规则 | `OK (27 schemas)` |
| `scripts/check_examples.py` | `examples/synthetic/input/` 10 张 CSV 的表头、必填、类型、主键、逐行 schema | `OK (10 tables)` |
| `scripts/validate_outputs.py` | 一份 JSON 对一份 schema | `OK (0 errors)` |
| `scripts/ingest_raw.py` | 官方材料落地 + `sha256`/行数指纹；`--check` 对照入库的 `data/manifests/*.structure.json` 自检；`--export-structure` 重新钉指纹 | `INGEST OK` / `CHECK OK` |
| `scripts/build_canonical.py` | 官方 CSV → `data/interim/<dataset_id>/` 10 张表 + `data_quality_report.json` | `ADAPT OK` + 10 表行数 |
| `scripts/validate_canonical.py` | G2 引用 + G3 一致性，并与磁盘产物逐字节比对 | `VALIDATE OK` |
| `scripts/export_digest.py` | 产物指纹（每张表行数 + sha256 + 聚合计数，不含内容）；`--check` 证明多人构建一致 | `DIGEST OK` |

---

## 仓库结构

```text
KnowFlow/
├─ AGENT.md / README.md / shortcuts.md / CHANGELOG.md
├─ schemas/                 # input / output / llm + CONTRACT.md
├─ examples/synthetic/      # 10 张合成 CSV，可公开、可回归
├─ src/knowflow/            # cli / contracts / config / io / cleaning / knowledge / diagnosis / recommend / review
├─ knowledge/               # 正式课程图谱（可入库的教学资产，不含学生数据）
├─ tests/                   # contract + io + diagnosis + review + fixtures
├─ scripts/                 # check_contracts / check_examples / validate_outputs / ingest_raw / build_canonical / validate_canonical / export_digest
├─ data/raw/<dataset_id>/   # 官方原始数据，原样放，gitignore
├─ data/manifests/          # 纯指纹（路径/哈希/行数），可入库
├─ data/interim/<dataset_id>/ # 适配后 canonical，gitignore
├─ data/reviews/<dataset_id>/ # 本机人工复核账本，gitignore
├─ data/progress/<dataset_id>/ # 本机学习路径进度事件，gitignore
├─ data/feedback/<dataset_id>/ # 本机教学反馈与补充证据，gitignore
├─ data/auth/                # 本机账号（scrypt 哈希），gitignore
├─ data/learning/<dataset_id>/ # 学生学习空间记录，gitignore
├─ data/training/<dataset_id>/ # 变式训练试卷与扫描，gitignore
└─ .github/                 # CI + PR 模板
```

**仓库不放**：设计方案、PDF、PPT、视频、真实结果包、真实学情数据、模型权重、密钥。
这些放仓库外的团队网盘或赛方提交渠道；仓库保持干净，避免污染和误传。

---

## 快速开始

要求：Python 3.11+、Git。

推荐用 [uv](https://docs.astral.sh/uv/)：它按 `uv.lock` 装出与其他人**完全一致**的依赖树，并自动使用 `.python-version` 指定的解释器。

```powershell
cd KnowFlow
uv sync --extra dev
uv run python scripts/check_contracts.py
uv run python scripts/check_examples.py
uv run python -m pytest
```

不用 uv 也可以用 pip，但装到的是当天最新版本，可能与 `uv.lock` 有差异：

```powershell
cd KnowFlow
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"

python scripts/check_contracts.py
python scripts/check_examples.py
python -m pytest

# 数据处理（先按「官方数据存放位置」落地官方数据）
python scripts/build_canonical.py --dataset-id official-v1
python scripts/validate_canonical.py --dataset-id official-v1
python scripts/export_digest.py --check   # 与仓库里的产物指纹比对，证明"我和你算的一样"

# 任务2：canonical → 个人/班级画像 + 复算（输出只进 artifacts/，gitignore）
python -m knowflow.cli run --dataset official-v1
python -m knowflow.cli verify-run --run artifacts/run/<目录>
python -m knowflow.cli evidence --run artifacts/run/<目录> --record R-0001
```

任务2不需要 scipy：Beta 分布的分位数与尾概率在 `src/knowflow/diagnosis/beta.py` 里用纯 Python 实现，CI 与本地 `uv sync --extra dev` 即可跑全量测试。

### 跑任务1（知识底座）

```powershell
uv run python -m knowflow.cli knowledge --dataset official-v1 `
  --graph knowledge/curriculum_graph.json
# 无本机数据时，用合成样例验证：
uv run python -m knowflow.cli knowledge --dataset synthetic --input examples/synthetic/input
```

读取 canonical 的 objectives / knowledge / materials / qmatrix / edges 五张表，输出到
`artifacts/knowledge/<dataset>-<时间戳>/knowledge_base.json`；可用 `--output` 指定新 JSON 文件。
保留课标原文、出处、知识点父子关系、Q-matrix 与已有先修/易混边，不更改输入表。
写出前验证 schema、主键、引用、计数、测评覆盖及包含/先修图无环；已有输出文件不会覆盖。
`--graph` 把正式课程图谱（`knowledge/curriculum_graph.json`）合并进知识底座，前端与建议层读同一份。
可通过 `--curation <本机标注.json>` 接入经核对的课标原文、知识点说明和补充关系；图谱复核补丁写在
`curriculum_graph.edges`（只改审核状态/出处/理由/证据等级/版本，不能改端点或类型）。
标注包含 `dataset_id`、五张 CSV 的 `source_sha256`、`objectives`/`knowledge` 补丁数组和 `edges` 新增数组；
只允许更新课标原文/出处/备注、知识点 description 和有依据说明的边，禁止改变诊断 ID 或 Q-matrix。
输入哈希变化时拒绝套用旧标注，需重新复核；真实标注与成果不进 Git。
先修与易混关系来自 `edges.csv` 或正式图谱，没有证据时不自动生成；原始课标解析由已有 IO 适配层负责，
课标出处的真实性与关系的教学合理性仍需人工核对。输出仅在本机，默认目录不进 Git。

### 跑任务2（学情画像）

前置：`data/interim/official-v1/` 已有 10 张 canonical 表（先跑 `build_canonical`，见上一段）。

```powershell
# 1) 生成：默认跑全部节点；也可 --node latest 或 --node N02
uv run python -m knowflow.cli run --dataset official-v1
#    输出目录形如 artifacts/run/official-v1-<时间戳>/

# 2) 复核：重算五态/覆盖/Beta/班级汇总，并比对产物 sha256
#    不写 --run 就是"最近一次"；也可 --run artifacts/run/<实际目录名>
uv run python -m knowflow.cli verify-run

# 3) 证据回查：把某条记录的原始作答导出到本机（默认 gitignore）
uv run python -m knowflow.cli evidence --record R-0001
```

> `<目录>` 是占位符，要替换成 `dir artifacts/run` 里看到的真实名字（Windows 文件名不能含 `<` `>`）；`--run` 省略或写 `latest` 时自动用最新一次运行。

期望结果：`run` 打印 `student_profiles 80 / class_profiles 6 / gate pass`；`verify-run` 打印 `gate pass`；`evidence` 打印 `LOCAL EVIDENCE …/evidence/R-0001.json`。

产物（都在 `artifacts/`，gitignore）：

```text
artifacts/run/<目录>/
├─ nodes/<节点>/students/Sxxx.json    # 个人画像
├─ nodes/<节点>/classes/G1|G2|ALL.json # 班级画像
├─ diagnosis_input.json               # 本 run 的输入快照（不含原文）
├─ data_quality_report.json           # 逐行清洗决策 + 五态记账
├─ coverage_matrix.csv                # 学生×知识点的覆盖/掌握度总表
├─ case_candidates.json               # 规则选出的展示候选（需人工核对）
├─ run_manifest.json                  # 产物与源文件哈希、配置
├─ validation_report.json             # 复算门结果
└─ 运行说明.md                        # 一页纸说明，可直接贴进报告
```

失败时先看 `validation_report.json` 的 `checks[]`；`gate=fail` 表示复算与产物不一致，不要照样品提交。

### 跑任务3（学习建议）

前置：已有任务1的 `knowledge_base.json`（推荐用冻结版 `artifacts/knowledge/official-v1-frozen/`）和一次完成的任务2 run。

```powershell
# 1) 生成：默认只给最新节点（N02）出建议；--node all 可两次考试各出一份
uv run python -m knowflow.cli recommend `
  --run latest `
  --knowledge artifacts/knowledge/official-v1-frozen/knowledge_base.json `
  --node latest
#    输出目录形如 artifacts/recommend/official-v1-<时间戳>/

# 2) 复核：schema、issue/材料引用、数字锁、probe 未作答、产物 sha256
uv run python -m knowflow.cli verify-recommend
```

官方 `official-v1` 的期望结果：`students 40 / plan_items 99 / probe_needed_students 39 / gate pass`（数字随任务2 run 与阈值变化，不是写死值）。

产物（都在 `artifacts/`，gitignore）：

```text
artifacts/recommend/<目录>/
├─ nodes/<节点>/students/Sxxx.json    # 个人建议
├─ index.json                          # 学生/计划索引
├─ knowledge_base.json                 # 本次使用的任务1知识底座
├─ inputs/                             # 画像与诊断输入快照（用于复核）
├─ validation_report.json              # 门禁结果
├─ run_manifest.json                   # 哈希与策略
└─ 运行说明.md                         # 一页纸说明
```

规则版的三条硬约束：

- 每个学生最多 3 条计划；先处理薄弱/评分点失分，再处理证据不足；表现较好不强行加练。
- `probe_plan.items` 只用该生在该节点**未作答、未评分、非 pending、非存疑**的测评题；`needed` 必须等于 `items` 非空。
- 每个计划项带 `plan_item_id`、`plan_version`、`status`、`prerequisite_item_ids` 与结构化 `completion_condition`；`probe_plan.scoring` 给出候选题的分量、权重和总分，可逐项复算。
- `difficulty`/`est_minutes` 是**规则推算值**：官方材料没有这两个字段，按题型/认知类型估算，运行说明里已声明，不能当作官方难度或精确用时。

### 跑方向一：存疑评分审查

目标：把「有官方分数」和「评分可信」分开。规则只提出**复核线索**，人工结论作为**独立事件**追加，官方分数永远不改。

```powershell
# 1) 扫描：只读 canonical，产出复核线索（不改官方分数、不含原始作答）
uv run python -m knowflow.cli review-scan --dataset official-v1
#    输出目录形如 artifacts/review/official-v1-<时间戳>/

# 2) 人工复核：每个结论追加一行到本机账本 data/reviews/（Git 忽略）
uv run python -m knowflow.cli review-decide --record R-0685 `
  --status dismissed --note "核对原始作答与参考答案：评分无误" `
  --source "原始 CSV 第 686 行 + 评分点记录"

# 3) 诊断与建议带上审查口径
uv run python -m knowflow.cli run --review artifacts/review/<目录> --review-policy official
uv run python -m knowflow.cli recommend --run latest --node all
```

- `--review-policy official`（默认）保留官方账本做顶层数字，同时在画像里给出 `review.usable_*`（剔除存疑后的口径）；`exclude_flagged` 让顶层数字也改用剔除后的口径。两套口径都可复算，`run_manifest.review` 记录策略、报告哈希与计数。
- 被标记记录不进入 `issues[].rubric_evidence`，改列 `disputed_rubric_evidence`；建议项只列 `basis_records`，并在 `review_required` 中交回人工，不据此安排巩固。
- 账本绑定三张 canonical 表的 SHA-256：数据重建后旧结论会被拒绝套用，必须重新扫描复核。
- 规则（`review-rules-1`）：作答与参考答案字面一致却未满分（单值题；解答题仅限 0 分）、官方得分与评分点合计不一致；「得分超满分已截断」只作审计线索；「作答≠参考答案却满分」默认关闭（写法差异会全线误报）。

官方 `official-v1` 的实测：799 条保留记录中 4 条线索（R-0685、R-0133 参与隔离；R-0361、R-0535 仅审计），排除后 2 个「学生 × 知识点」的数值变化、**没有状态翻转**。

产物（都在 `artifacts/`，gitignore）：

```text
artifacts/review/<目录>/
├─ review_report.json   # 候选、官方分快照、回查行号、人工结论历史
├─ run_manifest.json    # 源表哈希、规则版本、账本哈希
└─ 运行说明.md
```

### 跑方向二：正式课程图谱

目标：前端、诊断、建议读**同一份**受 Schema 约束的图谱；每条关系有稳定 `edge_id`、类型、来源、理由和审核状态；只有 `reviewed` 的先修关系参与排序。

```powershell
# 1) 带图谱构建知识底座（前端与建议都读这一份）
uv run python -m knowflow.cli knowledge --dataset official-v1 `
  --graph knowledge/curriculum_graph.json

# 2) 复核关系：用本机标注文件把某条边标为 reviewed，必须给出可核对出处
#    详见 knowledge/README.md 的 curation 示例
uv run python -m knowflow.cli knowledge --dataset official-v1 `
  --graph knowledge/curriculum_graph.json --curation <本机标注.json>

# 3) 重新出建议并复核
uv run python -m knowflow.cli recommend --run latest --node all
uv run python -m knowflow.cli verify-recommend
```

- 图谱：21 个教材细目、18 条关系（16 先修 + 1 易混 + 1 相关），**当前全部是 `draft`**，逐条带 `source_reference` 与 `rationale`。
- 关系语义：`prerequisite` 有向；`confusable_with` / `related_to` 对称，按 `source_node_id < target_node_id` 存储一次；`related_to` 不是先修。
- 建议层：`prerequisite_check` 输出 `reviewed_edges` / `draft_edges` / `pending_knowledge_ids`；未审核关系只提示“关系待核验”，不排序、不阻断。
- 易混：只有 reviewed 且有同时映射两个知识点的材料时才加对比练习；否则只给教师补充观察提示，不虚构对比题，也不据此判定学生混淆。
- 超出 3 项预算的 issue 写入 `deferred[]` 并给理由（先修优先 / 无可用材料）。
- 官方底座目前没有任何 **K 级** 先修边，所以正式数据的计划顺序不会因图谱改变；排序逻辑由合成数据测试覆盖（`tests/diagnosis/test_graph_planning.py`），人工复核并补 K 级边后即生效。

### 跑方向三：学习路径与主动补充观测

目标：把平面建议升级为有依赖、有完成条件、可调整版本的学习路径，并把 probe 从“按材料编号取前 3”改为可解释的启发式评分。

```powershell
# 1) 生成带路径的计划（每个学生一份）
uv run python -m knowflow.cli recommend --run latest --node all
#    每条计划项含 plan_item_id / prerequisite_item_ids / completion_condition / status

# 2) 记录一次“开始/完成”（本机事件，不改诊断、不代表答对）
uv run python -m knowflow.cli path-event --student S001 --node N01 --seq 1 `
  --event completed --plan artifacts/recommend/<目录>
#    默认写入 data/progress/official-v1/events.jsonl（Git 忽略）

# 3) 基于进度重新规划：保留已完成项，只重排未开始项
uv run python -m knowflow.cli recommend --run latest --node N01 `
  --progress data/progress/official-v1/events.jsonl `
  --previous artifacts/recommend/<上一版目录>
uv run python -m knowflow.cli verify-recommend
```

- 计划项：`plan_item_id`（`PL-<学生>-<节点>-v<版本>-<知识点>`）、`prerequisite_item_ids`（只能指向更早项）、`prerequisite_knowledge_ids`、`completion_condition`（`probe_evidence` / `full_credit`）。
- 版本：`plan_id` / `plan_version`；`history[]` 永久保留已完成项（不计入本轮 3 项预算）；`plan_diff` 记录上一版、本版的新增/删除/保留/完成与原因。
- Probe：候选必须是本节点未作答、未评分、非 pending、非存疑的测评题；分量 `issue_relevance / coverage_gain / prerequisite_value / material_quality / redundancy_penalty`，`total = Σ 权重×分量`，权重写入 `probe_plan.scoring.weights` 与 `run_manifest.policy.probe_weights`。
- 权重可用 `--probe-weights weights.json` 覆盖（五个分量名），实际权重同时写入 `probe_plan.scoring.weights` 与 `run_manifest.policy.probe_weights`。
- **边界**：官方没有题目难度/区分度/响应模型，这里给的是规则启发式，不是 IRT 信息量；进度事件不携带分数、不改诊断。“新证据→重新诊断”的完整闭环见方向五。

### 跑方向五：教学反馈与补充证据闭环

目标：把教师调整、学生反馈和补充作答串成可追溯闭环；**官方分数与 canonical 不改**。

```powershell
# 1) 录入一次补充作答（派生证据 EV-...，不写 canonical）
uv run python -m knowflow.cli feedback-attempt --student S001 --node N01 `
  --material M-003 --score 1.0 --max-score 1.0

# 2) 重新诊断，并与上一版对比
uv run python -m knowflow.cli run --dataset official-v1 --node N01 `
  --supplemental data/feedback/official-v1/events.jsonl `
  --previous artifacts/run/<上一版> --output artifacts/run/<新版>
uv run python -m knowflow.cli verify-run --run artifacts/run/<新版>
#    diagnosis_diff.json：逐学生状态/掌握度/issue 变化

# 3) 教师调整计划（锁定/移除/换材料/调时间/调难度）
uv run python -m knowflow.cli feedback-adjust --student S001 --node N01 `
  --plan artifacts/recommend/<目录> --seq 1 --action lock `
  --reason "课堂统一讲" 
uv run python -m knowflow.cli recommend --run artifacts/run/<新版> --node N01 `
  --previous artifacts/recommend/<上一版>
uv run python -m knowflow.cli verify-recommend

# 4) 界面：教师端“教学调整与反馈闭环”；教师学习建议卡显示学生反馈
uv run python -m knowflow.web
```

- 账本：`data/feedback/<dataset>/events.jsonl`（追加式、Git 忽略）；事件类型 `supplemental_attempt` / `teacher_adjustment` / `teacher_comment` / `student_feedback`。
- 补充证据：转成 `EV-...` 记录，仅进入派生 run 的 `supplemental_input.json`；`diagnosis_input.json` 仍是 canonical。
- 教师调整：只改计划；锁定项重排时保留，移除项进入 `deferred`，`restore` 可逆；按 `issue_id` 跨版本回退匹配。
- **边界**：本机单用户演示，无账号/权限；补充证据未经人工复核，不能当官方成绩；教师调整不改诊断与分数。

### 可选：接入 LLM 文字层

默认关闭。打开后用于任务3的 `reason`/`check` 改写与「AI 学伴」对话，不碰任何数字、ID 或诊断结论。**不需要安装额外依赖**（标准库直连 OpenAI 兼容接口）。两种打开方式等价：

- **网页**：左下角齿轮「设置」→ 打开「LLM 模式」→ 选厂商、填 API Key → 保存（写入本机 `.env`）→ 点「测试连接」确认真的通。
- **命令行**：编辑 `.env`，或使用下面的命令。

```powershell
# 1) 在 .env 填写 KEY（.env 已被 Git 忽略）；不需要装 openai
#    KNOWFLOW_LLM_ENABLED=true
#    KNOWFLOW_LLM_API_KEY=...

# 2) 批量：任务3 生成时润色，逐条失败自动回退模板
uv run python -m knowflow.cli recommend --knowledge artifacts/knowledge/official-v1-frozen/knowledge_base.json --llm

# 3) 单题解释：只发一份聚合摘要，同时落盘输入与输出
uv run python -m knowflow.cli explain --student S001 --knowledge-id K-07
```

- 调用失败会按原因分类（鉴权 / 余额 / 模型名 / 请求 / 限流 / 服务端 / 超时 / 网络 / 空响应），只对超时、网络、5xx、429 重试一次，并写入启动窗口日志；页面上的提示会带上这个原因。

- 输入边界：学情部分仍是 `llm_summary` 级别的聚合事实（计数、比率、状态、ID、计划措辞），不含原始作答、姓名或评分明细；对话另带课程内容（课标原文、学习卡、题面与解析），属于课程资料而非学生数据，教师端才附参考答案。
- 输出必须通过 `schemas/llm/llm_response.schema.json` 与 `src/knowflow/llm/guard.py`：schema、数字锁、ID 锁、必须引用 `issue_id` 与至少一个材料。对话的三重校验在 `src/knowflow/llm/audit.py`：按数字在句中的**角色**判定——学习者数据（人数、比例、掌握度、覆盖）必须对得上事实卡；教学与建议数量（“做 14 道题”“第 12 周”“建议每组 4 人”）放行；事实卡仍有证据缺口时，拒收“全班都没掌握 / 都掌握”这类绝对结论。判定窗口只看数字附近，避免整句关键词误伤（“开场用 10 分钟……把 36 名证据不足的学生落下来”里的 10 分钟不算学情数字）。中文数字同权：`四十三` / `百分之二十三` / `三分之二` 会被解析后走同一套规则，`十几` / `几十` 这类模糊量不能当精确事实，“第一步”“一方面”“建议十人一组”不误报。
- 多轮对话里历史只作语境：上一轮模型回答的数字**不进入**当前白名单，system 的 `HISTORY_RULE` 同时作用于真实多轮请求与单轮兜底；用户自己补的信息作为独立来源（可带“你补充的”引用，但不是数据库更新）；用户引用的数字与记录冲突时，回答先纠正再问来源（`facts.dialogue.conflicts`）。
- 结构化验收与数字锁分开：`python scripts/check_acceptance.py` 按“数据提取 / 统计口径 / 表达 / 数字审计 / 实体引用”五类输出通过数，失败会带类别，便于区分是事实卡错、口径错还是模型说错。
- 每项最多 3 次（首次 + 重试 2 次），仍不合格就回退模板；`run_manifest.json` 的 `llm` 块记录 `items_used` / `items_fallback` / `attempts` / `errors`。
- `explain` 把 `llm_summary.json` 与 `explain.json` 写到 `artifacts/explain/`（Git 忽略），可直接作为答辩证据。

按层装可选依赖（core 只有校验与配置，其余按需）：

| extra | 内容 | 何时需要 |
|---|---|---|
| `io` | pandas | 可选：当前 io 层用标准库 `csv`，不依赖 pandas |
| `stats` | numpy, scipy | 可选统计库；**当前诊断不依赖**（Beta 用纯 Python 实现） |
| `llm` | 无第三方 SDK | 已弃用的空 extra；`llm/client.py` 用标准库直连 OpenAI 兼容接口 |
| `training` | reportlab, pillow, pymupdf | 变式试卷导出 PDF、扫描入库与预览（缺失时相关接口报错，不影响其他页面） |
| `app` | streamlit, plotly | 历史预留的旧版仪表盘依赖，当前 Web 界面不依赖 |
| `dev` | pytest, ruff, mypy, pre-commit | 开发与 CI |

Linux / macOS：

```bash
source .venv/bin/activate
python scripts/check_contracts.py
python scripts/check_examples.py
pytest
```

校验一个产物：

```powershell
python scripts/validate_outputs.py `
  --schema schemas/output/student_profile.schema.json `
  --data tests/fixtures/student_profile.min.json
```

> 任务2 的业务入口是 `knowflow run` / `verify-run` / `evidence`；任务3 是 `knowflow recommend` / `verify-recommend`（见上）；`check` / `validate` / `config` / `version` 仍在。数据处理仍由脚本完成（`build_canonical` / `validate_canonical` / `export_digest`）。

---

## 官方数据存放位置（本机复验）

真实数据只放本机，不进 Git。第一次接数据的组员照下面做：

```text
KnowFlow/data/
├─ raw/<dataset_id>/          # 官方原始文件，原样放，不改名
│  ├─ 原始 CSV / Excel / JSON
│  ├─ 数据字典 / 说明
│  └─ manifest.json           # 文件名、哈希、行数、来源
└─ interim/<dataset_id>/      # 适配后的 canonical，下游只读这里
```

| 数据类型 | 放哪 | 进 Git？ |
|---|---|---|
| 官方原始数据 | `data/raw/<dataset_id>/` | ❌ |
| 适配后 canonical | `data/interim/<dataset_id>/` | ❌ |
| 合成样例 | `examples/synthetic/`、`tests/fixtures/` | ✅ 仅合成 |
| 数据字典 / 本机 manifest | 跟原始数据放一起 | ❌ |
| **纯指纹清单** | `data/manifests/<dataset_id>.structure.json` | ✅ 只有路径/哈希/行数，无数据内容 |

`<dataset_id>` 用短英文/数字，例如 `dev-2026-11`、`eval-holdout`。

当前赛题数据集已落地为 **`official-v1`**：`data/raw/official-v1/`（21 文件 / 73 MB，目录结构与文件名原样保留），指纹清单入库为 `data/manifests/official-v1.structure.json`，组员一条 `--check` 就能确认自己那份是否字节一致。`data/raw` 仍全封闭，`check_contracts` 会用 `git check-ignore` 复核。详见 [`data/README.md`](data/README.md) §0 与 [`AGENT.md`](AGENT.md) §4。

**接数据 5 步**：

1. 原样放：`python scripts/ingest_raw.py --dataset-id official-v1 --source "<赛题资料包路径>"`，一步完成复制 + 指纹，不改列名。
2. 留字典：数据字典/字段说明随包一起放（脚本按原结构复制，`字段说明.csv` 已在包内）。
3. 记 manifest：脚本自动写 `data/raw/<dataset_id>/manifest.json`（`sha256` + 行数 + 字节数）。
4. 写适配：在 `src/knowflow/io/` 把官方列名映射到 canonical，输出到 `data/interim/<dataset_id>/`。
5. 跑检查：`ingest_raw --check` + `check_contracts` + `check_examples` + `validate_outputs` + `pytest`。

> ⚠️ **`git pull` 不会带来任何数据。** 新组员必须自己跑第 1 步，否则 `data/raw/` 是空的——这是有意设计，不是故障。

**三条硬规则**：

- `examples/synthetic/` 和 `tests/fixtures/` 是**合成样例**，永远不要放真实数据。
- `data/raw/` 和 `data/interim/` 被 `.gitignore` 忽略；公开仓库里没有真实数据。
- 下游只读 `data/interim/`，不直接读官方列名；原始数据不出本机、不进 LLM。

确认文件没被 Git 跟踪：

```powershell
git check-ignore -v data/raw/<dataset_id>/records.csv
```

详细的数据分级、manifest、赛后删除规则见 [`data/README.md`](data/README.md)。

---

## 数据与隐私

- `data/raw/`、`data/interim/` 被 `.gitignore` 忽略；真实 CSV/模型权重/密钥永不提交。
- 网页设置写入的 API Key 只在仓库根目录 `.env`（`.gitignore` 第 8 行）；不要 `git add -f .env`，也不要直接打包整个项目目录提交（`.gitignore` 不会作用于 zip）。录屏/截图前把 Key 输入框留空或先关闭 LLM。
- 公开仓只放 `examples/` 下的**合成样例**；真实数据只在本地处理。
- 送进 LLM 的只有 `llm_summary`（计数/比率/状态/错误模式），不含原始作答、姓名、自由文本。
- 赛后按要求删除数据，保留 manifest（文件名/哈希/行数）与删除记录，不保留数据副本。

---

## 协作

- 角色：R1 知识/契约、R2 数据/诊断、R3 建议/LLM、R4 质量/交付；一人可兼多角。
- 流程：Issue → 分支 → 先契约/测试 → 实现 → 跑检查 → PR → 非作者 review → 合并。
- 提交前跑：`check_contracts` + `check_examples` + `validate_outputs`（有产物时）+ `pytest`，全绿再提 PR；自然语言映射见 `shortcuts.md`。
- 分支：`feat/r2-diagnosis-beta`、`fix/r1-qmatrix-ref`、`docs/r4-shortcuts`、`test/r4-validator`。
- **Git/GitHub 的具体命令与自然语言映射**：见 [`shortcuts.md`](shortcuts.md)。
- 一任务一 PR；不直接 push `main`；不 force-push；合约变更需 R1 + R4 双审。

---

## 路线图

| 阶段 | 内容 | 状态 |
|---|---|---|
| **M0 地基** | 最小目录、契约、合成样例、契约检查 | ✅ |
| **M1 知识底座** | 适配器、knowledge/Q-matrix/图 | 🟡 生成/校验入口与本机标注已接入；先修/易混关系待人工复核，官方内容成果本机保存 |
| **M2 诊断** | 五态、覆盖度、Beta、画像 | ✅ 基础版（按节点、可复算、证据可回查） |
| **M3 建议** | 检索、约束、规则理由、validator；可选 LLM 润色 | ✅ 规则版 + 可选 LLM 文字层 |
| **M4 交付** | 演示与提交（仓库外） | ⬜ |

每步只加当前需要的模块；不预先铺空目录。

---

## 文档

| 想知道 | 读 |
|---|---|
| 协作准则、角色、质量门 | [`AGENT.md`](AGENT.md) |
| **最近改了什么、怎么验证、怎么回退** | [`CHANGELOG.md`](CHANGELOG.md) |
| 字段、ID、枚举、CSV/JSON 结构 | [`schemas/CONTRACT.md`](schemas/CONTRACT.md) |
| Schema 怎么用/怎么改 | [`schemas/README.md`](schemas/README.md) |
| Git/GitHub 操作 | [`shortcuts.md`](shortcuts.md) |
| 合成样例 | [`examples/synthetic/README.md`](examples/synthetic/README.md) |
| 数据存放与删除 | [`data/README.md`](data/README.md) |

---

## 声明

- 代码许可证待团队确认；第三方组件/课程材料的来源与许可证在仓库外登记。
- 赛题数据、课程材料、学生记录不随本仓库分发；`examples/` 均为自行构造的合成样例。
