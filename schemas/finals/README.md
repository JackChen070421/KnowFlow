# 决赛数据接口 · 2.0.0

下游任务 2 见 [诊断接口与运行步骤](diagnosis.md)。在数据核验后运行 `python scripts/diagnose_finals.py`，加 `--verify` 复算核对。

每批一个 data/interim/<dataset_id>/dataset.json。UTF-8、稳定排序、原子发布。finals-public 为开发批，finals-eval 为独立评测批。文件含原始学情，按受限材料管理。六个输入表的相对路径、SHA-256 和逻辑行数随包保存。编号保留完整前缀，所有引用限定在同批次。

仓库内的 `finals-demo` 是只读演示快照，由自编题目、虚构学生和模拟作答直接构造，`sources` 为空。可通过 `finals.load(finals.DEMO)` 加载，兼容现有阶段、作答和评分点字段。演示身份与日志按独立批次存储。详见[快照说明](../../examples/finals-demo/README.md)。

| 集合 | 键 | 用途 |
| --- | --- | --- |
| indicators | indicator_id | 主题、目标、观察指标、课标与教材定位 |
| materials | material_id | 题目、学习卡、教材。indicator_ids 为原有指标，involved_indicator_ids 仅为题级关联。rubric 中的 point_id 是评分点，不能直接推断数学操作 |
| students | student_id | class_id、grade。未覆盖人员保留 |
| nodes | node_id | N01/N02 为 formal，N03 为 supplement。保留日期、教学范围和可用题号 |
| attempts | record_id | 每版作答及审计信息。event_id 最高修订为当前版，旧版保留 superseded_by。source + source_row 定位对应 CSV 的逻辑行，表头为 1，多行过程算一行 |
| quality | formal / supplement | 分开记录输入、事件、状态、隔离、纳入、参与人数、重做数。scored 为最新已评分，含被隔离的已评分记录 |
| sources | path | 原始输入指纹。原文回查与落盘复验使用 |

阶段与过滤分别指定。原始过程保存在 process_raw，process_lines 仅作字符规范和非空行切分，保留序号。行号、评分点、数学步骤之间没有一一对应假设。不从评分推断错因、掌握度或先修关系。

## Python 下游用法

```python
from knowflow.io import finals

data = finals.load()  # 下游只读标准化快照。评测批显式传 finals.EVAL
baseline = finals.records(data)
supplement = finals.records(data, stage="supplement")
updated = finals.records(data, stage="combined")
coverage = finals.records(data, view="latest")
audit = finals.records(data, stage="combined", view="audit")
questions = {m["material_id"]: m for m in data["materials"] if m["kind"] == "question"}
```

- `stage` 取 formal、supplement、combined，和 `view` 独立组合。可指定 `student_id`。返回原记录对象列表，按只读使用。combined 包含正式基线，禁止再拼接 baseline。
- `view="included"` 只取纳入评分统计的当前版。latest 含当前版所有状态，用于检查覆盖和异常。audit 含每版，不能做成绩分母。某人缺记录时，从 students 左连接得到零行，不能补零分。未教学范围根据 nodes 决定。
- `finals.load()` 校验 Schema 并重算引用、决策与汇总。发布前用 `finals.run(verify=True)` 从原件重算，逐字节校验快照。默认公开包还须匹配经审核的 [结果指纹](../../data/manifests/finals-public.expected.json)。合成测试可指定各自的 raw 和 out。真实数据始终使用默认受限目录。
- 官方 CSV 是唯一的作答输入。records 与 supplement 的位置分别见 [FILES](../../src/knowflow/io/finals_input.py)。评分点 point_scores 与 rubric 按 point_id 连接。题目 format 保留官方中文，kind 取 question、card、textbook。教材未给指标时保留空列表。
- 复合主键按 dataset_id 和各集合主键关联。跨批禁止按序号对齐学生。图谱引用 indicator_id、material_id、point_id，原文证据引用 record_id。N03 没有新教学，不能用来计算教学增益。

## 清洗决策

同一 event_id 的学生、题目、节点必须一致，按 revision 数值最大者选当前版。最高版本无效也不能恢复低版本。重复主键、冲突修订、缺列或多列、未知引用、错误批次及非法类型会阻止发布。数值使用整数，空分数为 null。无记录不创建作答。每条作答的 status 与 decision 分离。

| decision | 解释 |
| --- | --- |
| superseded | 旧修订，superseded_by 指向当前记录 |
| quarantined | 当前记录有阻断性异常，留原值，暂不纳入统计 |
| unscored | pending 待评分或 not_attempted 未作答，均不计错 |
| included | 纳入当前阶段的评分统计，仍需检查 flags 才能解释具体步骤 |

隔离标记包括主题冲突 theme_mismatch、节点范围冲突 outside_node、满分不符 max_mismatch、分值越界 out_of_range、评分点缺失或重复 point_set、分项越界 point_range、合计不符 point_total、评分状态冲突 status_conflict。隔离属于团队可复核策略。

提示标记保留官方得分。date_review 表示提交日期与测验日不同，可能是修订。repeat_item 表示补充阶段重复了正式阶段已纳入的同一学生同一道题。answer_review 表示客观题规范化答案与参考相同却扣分，解释前应复核。missing_answer 和 missing_process 分别表示答案或过程缺失，不能补写推理过程。所有标记允许并存。

## 验收与版本管理

变更行为时先增加合成测试，复核公开包输入指纹，使用 `finals.build(raw)` 在内存比较并审阅 `finals.fingerprint(data)`。只有明确接受新口径后才更新公开 expected.json。评测批不套用公开人数与行数，也不生成可共享的结果指纹。破坏性改动另起主版本，旧的十表接口只在 official-v1 使用。
