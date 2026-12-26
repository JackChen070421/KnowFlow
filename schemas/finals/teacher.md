# 教师学情星图 v1 · M0–M2

仅限已登录的公开批或独立评测包教师。授权使用本机账号文件中独立字段 teacher_classes（班级编号数组），显式空数组禁止访问。未配置时只有预置 teacher 账号可看本批全部班级。修改后重启生效。个人偏好 classes 不参与授权。旧核查 /api/finals 同步过滤。无登录准备模式不提供此工作区。评测批关闭在线模型和公开批教材文件。

/api/finals/teacher/bootstrap 用 GET，返回 dataset_id、授权班级、学生编号及展示名、正式作答量与得分率、可用模型预设与可用教材编号 books。其余用 POST 同源 JSON 和 X-KnowFlow-Teacher: 1，参数见 teacher.schema.json。first 仅 N01，formal 默认 N01+N02，combined 在公开批另列 N03，在独立评测包另列 H1 和 H2，成绩仍取正式。无数据保留学生。

- student 按 student、stage、days 返回各主题统计、操作判断及引用、正确与错误观察、顺序、变更和行为聚合。行为只含最近 7 或 30 天主题和事件类型次数，按当前账号与学生双键读取，清空后下次读取即失效。无聊天、时间线、会话、逐条事件与自述文本。
- preview 按 student 返回与该学生登录后 /api/finals 相同的星图、报告和个人作答。预览页用 X-KnowFlow-Dataset 指明批次，沿用教师班级授权，不创建学生会话，不读取星伴日志。
- student.issues 中使用自编补测的条目另有 probe_guide。solution 和 check 仅供教师查看，不进入学生报告或模型摘要。
- evidence 按 student、stage、record 返回该范围内的有效题干、原答、规范过程行、评分点、直接与连带失分和待核步骤。review_notes 按评分点给出本机复算、教材依据及核查动作，字段与 step_review.finding 相同。
- groups 按 classroom、stage 返回 groups 数组，每项含 skill、label、ids。仅统计至少两名授权学生出现过相同直接操作错误且当前未判为已改正的组。多选取并集。
- GET /api/finals/teacher/books/{教材编号} 仅向授权教师提供本批目录内登记的教材 PDF，页码取自公开课程图谱。
- classrooms 按授权范围、班级筛选和阶段返回 comparisons。每项按 node、theme 对比两班，gap 为得分率差的绝对值。sides 仅含班级编号、总分、满分、得分率、操作统计和讲评提示。affected / students 是出错人数与可观察人数，errors / opportunities 是错误次数与可观察次数。含 N03 时仍只对比正式测验。
- compare 按 student、peer、stage 返回两人同测验同题的记录引用及按选人顺序排列的 summaries（得分率、有效记录数、至多两项含直接错误的操作判断），可选 topic 仅在两人匹配同分近分候选时返回。node、theme、score、possible、cause 对应同一节点同主题的分数和主要错因，独立于跨主题总得分率与当前个人判断。
- ask 按 question、选中对象和范围返回本地查询结果、引用目标或两人对照。可选 provider、model、key 仅随请求使用，模型根据本机预设的匿名操作、判断和行为类别选择摘要要点并给出一句核查建议。模型提示不含提问原文、作答、学生身份、聊天或密钥。服务校验结构、引用范围与建议文本，失败回退本机。

无会话 401，越权 403，参数错误 400，记录不存在或不属于当前范围 404。所有响应 no-store，不改写诊断与成绩。知识定位为教学映射，未明确定位的项只提供记录核对。
