# 学伴历史 v1.2

## 个性化建议

登录公开批次的学生启用个人 API 后，POST 的 advise 操作只收 viewer、revision、provider、model、key 和 goal、focus、time、minutes、preference、rethink 等受限字段。minutes 仅允许 1 至 180 的整数或空值。服务端按会话取本人正式测验、步骤诊断及同账号学习日志。与 append 分开，生成期间不锁日志，版本冲突时禁止覆盖。

- 模型仅接收 llm_summary 中的 adviceFacts。themes 为正式主题得分率和有效份数，early 与 recent 为 N01、N02 的直接观察和错误次数。memory 按知识点汇总提问、分支、最近需要、提示、重试、独立与帮助后答对次数、最近自测、自述、上次建议的步骤及当前分支。原始问题、作答行、记录号、账号、排名、日期、补充练习和评测批均不外发。
- 返回 llm_response 的 student_summary，cited_ids 指向可选知识点和可选的操作。模型决定建议重点、解释、练法及自检。只接受已校验的引用和文字，失败时使用本机建议。生成的建议不会改变诊断、画像和排名。没有启用个人 API 时全程在本机完成。


读写均需 X-KnowFlow-Companion: 1 及 X-KnowFlow-Viewer（对当前学生编号执行 encodeURIComponent）。两个请求头只用于一致性检查，权限来自服务端会话。explain 的 parentTopic 可选，只允许已有知识点。

仅用于公开批和独立评测包的登录学生端。独立评测包禁用 explain 和 advise 的在线调用。GET /api/finals/companion 返回 revision、active、style、events 和 providers。POST 需同源 JSON、X-KnowFlow-Companion: 1、当前 viewer（仅校验会话切换，归属始终从服务端会话取得）。数据存于 data/learning/<dataset_id>/companion.sqlite3。账号和学生编号共同隔离。

- append 携带 revision、parent（空串为新主线，否则为既有节点 ID）、topic（C-001 至 C-028）、kind、question、answer。可选 adviceSource（ai、local、fallback）与 skill（同一知识点的步骤）只供展示和续学，不作为正式证据。节点由服务生成 id、at。ask 追问，alternate 从同一轮换讲法，hint 提示，retry 答错，assisted 参考提示后答对，pass 未点提示答对，done 自述已解决。每条记录指向先前节点，主线和兄弟分支独立。练习由浏览器自测，不作为可信评分。
- focus 选择要继续的节点，style 设置简明 / 举例 / 提问，clear 删除本账号全部记录和偏好。写入带上一版 revision，过期返回 409。所有时间为 UTC 秒。
- close 的 parent 指向要收起的对话，closed 返回已收起的节点 ID。该节点及其后代从可见树消失，日志仍保留。focus 或追加记录会展开所选路径。clear 一并清除收起状态。兼容旧事件，ask 表示深入，diverge 表示从来源卡同层发散，retake 表示从来源卡重答，parent 均记录实际来源。重答不覆盖原回答。
- 画像按授权的本人作答分节点聚合，正式分主题使用已有 ranks。长期记忆按知识点合并事件，展示原记录与最近自测，不写回正式画像。
- explain 可选 bridgeTopic（从图谱相邻知识点中优选正式证据较稳定者，服务端仅接受目录内 ID）、focusHint（预设讲解侧重）、retake（布尔）。不传掌握状态、学生分数、日志原文。兼容旧客户端的 plan 参数。个性化建议独立调用 advise。配套练习、提示和解法在本机按需展开。
- explain 单独请求固定教学主题和讲解意图，不接收对话历史。key 仅随本次请求使用。模型只接收白名单抽象摘要。回答作为纯文本补充解释，不能决定诊断和评分。
- 本机按正式测验中的操作类别匹配练习。来源编号和教材位置在界面按需展开，不追加到新回答。关闭或展开提示不更改自测状态。历史原文保留。
- 除解释请求外，日志和偏好只在本地使用，均不进入正式数据、评测批、排行榜和模型输入原文。

## 个人学习报告

学生的 `star_progress.books` 提供[可用教材编号列表](teacher.schema.json#/$defs/books)，只含当前批次已登记且本机可读的教材编号。星图、学习建议和星伴按课程节点的 `textbook` 和 `pdf_page` 打开 `GET /api/finals/books/{教材编号}#page={起始页}`。服务端按会话校验在册学生或有班级权限的教师。独立评测包不读取公开批教材，列表为空时沿用文字出处。教材路径、链接和文件内容不进入对话或模型请求。

仅公开批和独立评测包的学生会话在 GET /api/finals 中得到 student_report。服务端从当前会话选取本人 included 记录。每次读取按正式记录与合并记录分别计算，复用任务 2 的 diagnose 和 transitions，与官方表使用同一套判据。补充作答的参与、有效条数分别标注。未纳入的补充记录不产生改判。

- items 按操作键 skill 合并正式判断与补充后判断。before、after、change、counts、added_ids、action_before、action_after、materials_before、materials 沿用任务 2 字段。未参加补充作答时 after 为空。label 指待查操作，不能直接当作已发生错误。
- evidence 按记录提供实际观察类型、对应评分点与解题行号。paths 标明前置路径依据。context_ids 仅是背景，support_ids 仅用于排除其他解释。trace 按记录提供关联评分项目和连带失分点。原题及个人原文仍由已有授权的 questions / attempts 在本机连接。trace 中的 review_notes 仅包含本人待查评分点的核查理由。报告不返回标准答案、其他学生记录或完整班级诊断。
- practice_questions 为本人的当前候选题号到题干与选项的映射，只用于报告。原 questions 权限不变。plan_before 与 plan 分别为原计划及最新计划。自编题使用独立 KF- 编号，分支选择仅在当前页面显示，不回写。
- 学习建议以最近有证据的判断匹配材料、操作自测和复核条件。星图正式得分、排行及原 AI 建议仍用正式口径。星伴的错题、补充变化和后续追问在本地解析，仅展示可核查的教学依据。报告与个人原文不传入第三方模型。
