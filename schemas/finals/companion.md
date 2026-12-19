# 学伴历史 v1

读写均需 X-KnowFlow-Companion: 1 及 X-KnowFlow-Viewer（对当前学生编号执行 encodeURIComponent）。两个请求头只用于一致性检查，权限来自服务端会话。explain 的 parentTopic 可选，只允许已有知识点。

只在 finals-public 登录学生端使用。GET /api/finals/companion 返回 revision、active、style、events 和 providers。POST 需同源 JSON、X-KnowFlow-Companion: 1、当前 viewer（仅校验会话切换，归属始终从服务端会话取得）。数据存于 data/learning/finals-public/companion.sqlite3。账号和学生编号共同隔离。

- append 携带 revision、parent（空串为新主线，否则为既有节点 ID）、topic（C-001 至 C-028）、kind、question、answer。节点由服务生成 id、at。ask 追问，alternate 从同一轮换讲法，hint 提示，retry 答错，assisted 参考提示后答对，pass 未点提示答对，done 自述已解决。每条记录指向先前节点，主线和兄弟分支独立。练习由浏览器自测，不作为可信评分。
- focus 选择要继续的节点，style 设置简明 / 举例 / 提问，clear 删除本账号全部记录和偏好。写入带上一版 revision，过期返回 409。所有时间为 UTC 秒。
- explain 单独请求固定教学主题和讲解意图，不接收对话历史。key 仅随本次请求使用。模型只接收白名单抽象摘要。回答作为纯文本补充解释，不能决定诊断和评分。
- 除解释请求外，日志和偏好只在本地使用，均不进入正式数据、评测批、排行榜和模型输入原文。
