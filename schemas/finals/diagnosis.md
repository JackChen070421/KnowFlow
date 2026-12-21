# 任务 2 · 学情诊断与班级分析 1.2.0

消费 [决赛标准数据](README.md) 2.0.0。机器契约见 [diagnosis.schema.json](diagnosis.schema.json)。仅在本机运行，无需密钥。所有结果含学情及记录编号，放在 Git 已忽略的目录内，禁止提交到公开仓库。

## 运行和复核

在仓库根目录使用已安装项目依赖的 Python。先完成 M1 导入、构建和校验。有快照后运行以下命令。

```powershell
python scripts/diagnose_finals.py
python scripts/diagnose_finals.py --verify
python scripts/check_finals_rubric.py  # 仅公开批，生成队内核验附件
python scripts/check_finals_steps.py
```

默认批次为 `finals-public`。本次原始阅卷包请直接按[独立评测接口](evaluation.md)执行，不能按 N03 六表运行。仅在另有同构六表时，才在 M1 导入、构建、验证和通用诊断命令中加 `--dataset-id finals-eval`。程序先从该批原件重算并逐字节核对 M1 快照，没有对应批次时报错，不借用其他批的学生。若评测包目录或字段变化，先复核输入契约。

产物位于 `artifacts/diagnosis/<dataset_id>/`。重复构建会替换同名文件，人工修订应另存并登记。复验只读，不覆盖修改。合成测试命令为 `python -m pytest tests/diagnosis/test_finals_diagnosis.py tests/diagnosis/test_finals_audit.py tests/diagnosis/test_finals_risk.py`。

| 文件 | 内容 |
| --- | --- |
| 指标前置与步骤.json | 队内编制的指标依赖、适用题号、教材依据及综合题评分点映射 |
| formal.json | 仅 N01、N02。个人和班级画像、逐事件证据、班级比较、同分或近分候选 |
| combined.json | 正式记录加 N03，补充练习仅用于核查原判断。比较候选仍取正式节点 |
| changes.json | 一人一类问题一项。包括原判、后判、新增和完整依据、建议动作及候选材料编号 |
| 诊断结果表.csv | 官方八列顺序，UTF-8 BOM，编号用顿号分隔。无补充者后判列为空 |
| 诊断核查摘要.md | 数据质量、同分异因候选、两班同题比较、改判、个人索引和需回查的评分点 |
| 逐题核查.csv | 每个题号、操作和阶段一行，列出满分次数和操作覆盖情况，题级失分总数只在该题第一行出现 |
| 待复核明细.csv | 以记录编号定位未归因和间接疑点，不含作答原文 |

校验脚本在内存中替换步骤编号、结论引导词、运算同义词、乘号和全角符号，每次只改一种形式，按作答比较完整步骤证据。输出的 affected 为改写涉及的作答数，changed 为改写后步骤证据变化的作答数。检验只覆盖这些等价写法，不能据此估计诊断准确率。

## 第二阶段 · 错误风险与分类敏感性

同一组构建与复验命令会同时处理以下附加产物。第一阶段的七份文件、五类判断、原始分数和官方八列不变。输出仅限队内。先按 dataset_id、stage 取对应批次和阶段，再按 student_id、skill 关联。前端展示风险时必须同时标明观察量、题量和阶段。

| 文件 | 用途 |
| --- | --- |
| formal_risk.json、combined_risk.json | [风险契约](risk.schema.json) 1.0.0。estimates 含同类证据、分节点和累计估计、权重对照与敏感性。in_diagnosis 区分原问题与仅有正确证据的操作 |
| 操作风险对照.csv | 按官方表格的问题并集对照正式与补充后结果，显示原始次数、同题次数、权重和区间。空白表示不适用 |
| 重做权重对照.csv | 含重做的问题逐项对照默认配置与五种重做权重，保留重做证据编号 |
| 阈值敏感性.csv | 两阶段各 18 组条件的原始分类分布与改判数量 |
| 第二阶段评估.md | 风险解释、需优先复核的判断、权重影响及按测验节点回测 |

### 计算及验证

1. 只取第一阶段按学生、作答、操作去重的 correct 和 error。间接疑点、待核验、背景、对照和连带失分不单独计入。如果后续操作在学生自己的上一步基础上做对，保留该操作本身的正确证据。没有直接观察时两种估计均为 null，不向学生显示先验均值。分节点估计仅用本节点证据，是否同题重做仍从该次作答之前的有效历史确定。
2. 对可观察的同类操作，令 p 为错误概率，先验为 Beta(1,1)。每次有效作答首次见该题权重 1，与上次同题在不同测验时取 0.5，同测验取 0.25。权重只作用于统计估计。设 W 为权重之和，E 为错误权重之和。weighted 为 Beta(1+E,1+W−E) 的幂似然近似，equal 使用原始整数次数。两者均给出均值、等尾 90% 可信区间和 P(p>0.5)，后者不能解释为诊断正确率。题目难度、学习变化及证据选择都可能影响估计。权重为实验设定，repeat_sweep 按 0、0.25、0.5、0.75、1 统一调整所有重做，依次给出后验均值。
3. 阈值分析保持原始整数口径，最低观察量取 2、3、4，持续错误比例严格超过 50%、60%、70%，最近连续出错取 1、2 次。默认 3、50%、1，须重现第一阶段标签。原有“已改正”规则优先且固定。没有观察、没有明确错误、只有一次观察和已改正的项目不参加一致率计算，避免把证据不足误读为稳定。agreement 是其余项目在 18 种设定下与原判相同的比例。汇总表的分布包含全部诊断，改判率分母只含参与测试的项目。
4. backtest 以 N01 预测 N02，以 N01 和 N02 预测 N03，后者仅在合并阶段生成。每个目标节点开始前冻结历史，按学生和操作匹配，只评估有历史的明确正误。用目标节点每条去重证据的均方概率误差（Brier 分数，越小越好）对比历史错误率、等权后验均值、加权后验均值。另列预测前已见重做的子集。无可评估样本时分数为空。此检验依赖程序识别的正误和公开题目的选择，不能验证真实教学效果或替代独立人工标注。

5. 探索性对照在数据批内按同一操作汇总目标节点之前的历史，排除被预测学生本人。设其他人已观察 n 次、出错 e 次，平滑参考率 q=(e+1)/(n+2)。peer_only 直接使用 q，peer_equal 与 peer_weighted 以 Beta(2q, 2−2q) 为先验，再更新个人历史。没有他人可用历史时回退至 Beta(1,1)。peer_covered 为有同操作参考样本的目标观察量。该对照是在查看统一先验的初步结果后增加的，未用目标节点选择参数，仅用于探索，须由独立数据复验。

### 读取示例

下例在本机读取正式阶段的单项风险。使用前先按当前账户的授权范围筛选。区间与均值均介于 0 和 1 之间。不要向学生端发送整班文件。

```python
import json
from pathlib import Path


def formal_operation(student_id, skill):
    path = Path("artifacts/diagnosis/finals-public/formal_risk.json")
    view = json.loads(path.read_bytes())
    return next(
        (row for row in view["estimates"]
         if row["student_id"] == student_id and row["skill"] == skill),
        None,
    )
```

未找到条目表示该阶段没有此项记录。已找到的条目中，`summary.weighted` 为 null 表示暂无可估计的明确操作。`sensitivity.agreement` 为 null 表示当前诊断不适用本组试验，原因见 `sensitivity.status`。权重不改变 `summary.opportunities` 与 `summary.errors`。

## 第一阶段核查口径

- 每题的候选操作见 `src/knowflow/diagnosis/finals/catalog.py`。候选项只用于检查覆盖，不能按题号增加观察。逐条作答的 `operations` 区分正确、错误、间接疑点、无法定位、未观察到。未观察到可能是跳步、解法不同或规则未识别，不能据此说学生没学过。只有结果的综合题保留题级评分，不能反推中间过程。
- `observations[].basis` 标记 process（可定位过程）、result（能直接核对的单项结果）、hypothesis（疑似模式）、unknown（证据不足）。只有 correct / error 进入整数统计。商的数值绝对值一致且符号相反，可直接核对商符号，不能推断学生的心理原因。复合运算、漏乘及减负数等有多种解释时保留疑点。冲突记录单独复核。
- 同一评分点可以既有正确子步骤又有错误。按学生、有效作答、操作去重，错误优先。按时间记录该学生上次有效同题作答 `repeat_of`，保留 M1 的 quality.formal.repeats 与 quality.supplement.repeats，诊断层用 quality.repeat_counts 按节点单列同题重做。每次实际作答计一次，独立题量 `distinct_items` 单列，不引入权重。重做正确不证明新题迁移。
- 个人问题新增 correct_ids、hint_ids、context_ids、repeat_ids。重复记录是有效观察的子集，support_ids 为对照，不参与该项计数。changes.json 的 counts 按 formal、supplement、combined 列出观察和错误次数。无新增同类操作与新增后全部正确分开表述。CSV 仍为官方八列。
- 复核时同时检查 `逐题核查.csv`（每题每种候选操作的覆盖、疑点及失分分解）和 `待复核明细.csv`（人工复核入口），两份均为队内附件，不属于正式八列表。

## 如何复算

1. 用 `finals.records` 的 included 视图取最高修订中有效的评分。旧版、待评分、未作答和被隔离记录只进入质量审计，不填零。保留未作答学生。检查 `quality.audit` 的原表逻辑行、标记及替代版本。
2. 正式阶段先独立计算。用批次、记录编号关联 dataset.json 的 attempts。按题目主指标计成绩，按 point_id 关联评分点。学生的过程行号、解题操作和评分点可以是多对多，不能简单按行对齐。
3. 根据赛方固定题库识别步骤。负号展开按括号内两项检查，线性变形用有理数系数比较相邻式子的解，负系数求解除数、商的符号、反向分别核对，区间用学生自己的边界求交集。建模、消元和解释类使用题型规则及关键表达式。单项运算题可提供直接证据，复杂题仅有最终答案时不推定中间操作。
4. 每个失分点被分入 direct（实际错误）、carried（能核查为连带失分）、review（证据不足或有矛盾）之一。多个错误可在同一评分点并存。observations.line 从 1 开始指向 process_lines，缺少行级依据为 null。review 不算作独立错误。仅有最终结果异常的 indirect 和无法定位的 unresolved 均不进入实际操作错误分子。
5. 同一学生、同次有效作答、同类操作只计一次，出现多个证据时优先明确错误。按节点、提交时间和记录编号排序。同题重做保留并标记，不视为不同题目的迁移。按操作而非题号跨主题合并。未知错因的暂按题目及首个待核实评分点单列，根因指标作为待核查目标。对反向、交集和负号去括号额外检查是否具备观察机会。
6. 将 N03 合入后重新计算。两阶段取问题并集，一直无问题的指标不输出。补充后新发现或排除用“未发现问题”标识相应阶段。新增证据仅指该操作的补充记录，不将其他题目当作确认。N03 期间没有新教学，不据此估算教学效果。
7. 班级与个人得分率等于已纳入得分之和除以对应满分之和，零分母为空。by_node 按节点、主指标细分。班级 causes 分别记录遇到次数、错误次数、涉及人数及错误人数。共同题表的分母为本班该题有效答题人数。近分候选限定同节点、同主题且得分率相差不超过 5 个百分点，优先题号和逐题得分均相同且涉及前置操作的组合。

## 五类判断口径

| 类别 | 本队实现的判据 |
| --- | --- |
| 已改正 | 某较早节点至少错 2 次，最近有该操作的节点至少观察 2 次且全对，优先于其他错误判断 |
| 持续存在 | 可观察至少 3 次，错误超过半数且最近一次仍错 |
| 偶发 | 可观察至少 3 次，累计仅错 1 次 |
| 待核实 | 有实际错误但尚不满足上述条件，或有其他正确记录且疑点仍不足以排除 |
| 无法判断 | 需要核查但无可观察步骤，如仅有复合题答案或没有遇到指定操作 |

只有正确证据且无疑点时不列为问题。仅有疑点后，在更晚节点获得至少两次该操作正确证据且无明确错误时可撤销疑点。以上门槛为队内可复核的实现选择，非赛方规定的唯一阈值。

## 模块对接与复核边界

- 个人主键为批次和 student_id。issues 中的 skill 是错因键，root_indicator 是单一根因指标，loss_indicators 是失分题的主指标集合。evidence_ids 提供同类记录，support_ids 用于检查其他解释。paths 标注从根因到失分处的指标顺序、题目、评分点和关系来源。
- [指标依赖表](../../knowledge/finals_curriculum.json)对接[机器契约](curriculum.schema.json)。edges 中 source 是前置，target 是目标，questions 限定适用题号，basis 是教材定位，reason 说明操作依赖。steps 按综合题评分点列可能用到的指标，包含可行的替代解法。scope 区分步骤依赖、方法迁移和条件应用。review_status=pending_teacher 表示未获教师签字。关系按具体步骤解释，不表示全章必须按该顺序学。
- 只有实际错误会形成 paths。跨指标时在同一题可用的边中查最短路径，综合题还须通过评分点根因校验。edge_ids 对应每一跳。未找到依据时只保留待查线索，不用来排序。正式、补充分开选题，已接触范围保守地含该阶段未评分和隔离记录，后两者仍不作为判断证据。
- changes 的 plan_before 和 plan 分别取两阶段操作主线，缺少该阶段问题时可为空。plan.route 是学习顺序，return_to 是要回看的原题，无原题可为空。reason 是选题依据，hints 是逐步提示，reused 只作复盘。probe 是可选的团队自编题，含 id、prompt、source、basis。教师解答与核验要点不随学生报告发送。branches.independent、repeat_error、uncertain 指独立完成、再错、证据不足的安排。学生自选分支不会改分。官方八列保持赛方材料编号，自编题通过同一行号在核验表单列。
- 仅公开批运行 check_finals_rubric.py，先核验已有导出，再写入 公开批核验/。学习要求与指标前置.json 的 indicators 含目标及课标、教材定位，questions 含题目主指标和涉及指标。个性化建议核验.csv 按官方表逻辑行连接，表头为 1。前置关系教学复核.csv 逐条列出适用要求、教材页、题号和两阶段使用次数。自编补测题教师核验表.csv 来自[团队题库](../../knowledge/finals_probes.json)，按 [probes.schema.json](probes.schema.json) 校验，包含专供教师的参考解答和核查要点。两阶段使用次数的分母不同，不可相加。三人两班证据索引.md 取同题同分且含前置的候选、从不确定转持续的第三人和同主题近分班级。当前演示条件缺失会停止生成，不能据此判定其他批次是否达标。
- 推荐层可按批次、学生、skill 关联 changes.json。materials 是同批题库中的候选题或教材，action 是建议强度，与 plan 的补测、提示和后续安排合用。偶发及已改正只保留复核材料，不自动布置专项作业。
- 规则面向本赛题固定题目和已识别的解法，不是通用数学批改器。不同书写、等价解法、只有答案的题和评分矛盾须逐条复核。报告和 CSV 均需队内审核后提交。不要将全班快照直接返回给学生端。

## 第三阶段 · 规则与模型协同复核

[步骤复核契约](step_review.schema.json) 1.1.0 独立于正式表和风险估计。脚本先从原始批次重建 M1，核对当前 14 份任务 2 文件。没有对应批次或核验失败时停止。使用已生成的本机诊断，在项目根目录运行。

```powershell
python scripts/review_finals_steps.py
python scripts/review_finals_steps.py --verify
python scripts/review_finals_steps.py --llm
python scripts/review_finals_steps.py --llm --verify
```

第一条只做本机分流和可执行的代数复算。第三条显式使用项目 Settings 中已启用的模型，可能产生费用。两个带 `--verify` 的命令只读本机缓存，不需要联网或密钥。评测批各命令均加 `--dataset-id finals-eval`。合成测试使用 `python -m pytest tests/diagnosis/test_finals_review.py`。

- 文件放在 `artifacts/diagnosis/<dataset_id>/步骤复核/offline` 或 `model` 下。step_review.json 含模式标签、提示词摘要、模型名与逐项证据定位。步骤复核.csv 用于排查，教师独立复核模板.csv 隐去模型意见。第三阶段评估.md 为本次运行的汇总。教师标注须另存，重新构建会替换同名文件。回退时停用此附加脚本即可。
- 每条记录对应一个原有的 review 失分点。以 dataset_id、record_id、point_id 连接，stage 为 formal 或 supplement，补充记录单列。原始记录按 source_row 查相应 CSV 逻辑行，lines 是 process_lines 的一基闭区间。whole 仅指全文待查，不能用来宣称某一行已错。无过程、评分冲突、歧义、超出模式范围直接分流。已判的正确、直接错误与连带失分点不进入这张表。
- 对相邻两行完整的一元式，用有理数核对系数、变量、方向、边界和移项。对核验与解释类评分点检查评分要求、前序失误及说明标志。仅允许 [固定模式](../../src/knowflow/diagnosis/finals/review_model.py)，不会把模型用作开放式阅卷。crosscheck 只在本机算。question 代回原方程，written 代回学生所列方程，simplification 检查两式恒等性。passed 按原方程顺序存布尔值，无法严格解析时为 null。自列方程成立不能证明列式符合题意。
- 外发的 llm_summary 使用固定的模式说明和通用占位引用，计数只指一种抽象模式，个人统计不填写真实值。每种模式最多一次请求。输入没有学生行、原文、公式、分数、行号、题号或真实人数。输出符合 llm_response.issue_labeling，额外限制引用、字段、操作、位置、原因和把握等级。只保存通过核查的枚举和失败状态。原始响应不落盘，人工提示由本机模板生成。复验可重建每项证据与派生文件，不能证明模型判断正确。
- finding 记录数学核查结果，未可靠匹配时为空。status 为 score_conflict（答案与参考一致并代回成立，原评分待核）、prior_dependency（前错影响后续说明或检验）、model_mismatch（自列式成立但不符合题意）、calculation_mismatch（列式符合题意但求解值不满足条件）。conditions 按题意条件顺序记录代回结果，简式等价性见 crosscheck。basis 为教材 PDF 页码。评分点教学复核.csv 仅收录有 finding 的条目。无论是否存在 finding，保留原分和未独立观察的末步。
- candidate 也须教师确认。仅此状态可查同一学生、同操作、严格早于当前节点的加权风险。low 只显示待查方向，skill 和风险保持空值。abstain、invalid、unavailable 分别代表拒答、拦截或接口异常。缺少本地配置时脚本会提示改用离线命令。全流程不会把模型意见当成新增作答或分数，不改正式分类。
