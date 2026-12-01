# 原upload回执与逐文件恢复（R008）

## 实现范围

同一文件的接收、完成和关联分别有独立结果；传输返回未知不等于未接收。本轮增加当前owner的原upload回执、受限续传和明确放弃入口，并在生产两端提供逐文件恢复。只有本任务未清理、仍可编辑的Session可继续，不复活CLOSED，不因ACK丢失另建upload或source。

当前是同原upload完整文件重传，不是分块断点或字节Range续传。依然受10个SOURCE、每源20,000,000字节、规范5,000,000字节、当前统一总字节及Session生命周期限制；真实宿主文件选择、iOS/Android存储/后台网络和生产故障验收未关闭。

## Host接收与状态

1. 接收、完成、续传、放弃和回执核对共用原upload advisory transaction lock，取得任务/Session行锁后重新读取upload，避免排队后的旧ISSUED状态覆盖已接收状态。并发传输/完成返回UPLOAD_BUSY；只读核对忙时返回BUSY，不证明失败。
2. 原upload固定owner/task/role/expected bytes/SHA256/MIME。前向0016增加最多3次许可续期、明确abandoned_at以及状态/source不可回退守卫。续期保持原ID和计量，随机nonce轮换token摘要，旧token撤销；同JSON幂等键回放只返回同一次许可，不多消耗续期次数。
3. 传输独立核完整字节数/摘要、multipart单文件封包及30秒传输期限；出错删除本次接收副本。事务回滚后的残留intake只在同upload锁下、确认原ID仍ISSUED后清理再写，不扫删其他任务。已接收/完成不允许重新传输。
4. RECEIVED后原传输token过期仍可在原Session可编辑期限内明确完成；完成时回读intake并核hash，再写本Session独立输入、单个source并原子关联upload。不同complete请求键也只能得到同source；重复完成再次回读原件，不把损坏/丢失文件当完成。
5. 回执独立读取当前intake或source并核大小/hash/角色/会话关联，缺失/篡改为CORRUPT；只返回UUID/角色/计量/MIME/状态/可操作标志，不含文件名、路径、原内容或token。CLOSED不访问已销毁文件，返回不可编辑墓碑。被明确移除的task-source关联记removed，不自动重新加入。
6. 原任务列表完整核对最多11个活动upload（10来源+1规范），超限失败而非截断。接收及读回可能持有任务锁做受限IO；大文件与真实并发延迟仍须性能验收。

## 额度与分析门禁

原件与ISSUED/RECEIVING/RECEIVED预留统一统计角色数量和总字节，并覆盖文件发许可、接收、完成及粘贴文字入口。许可过期不自动释放未放弃预留；否则可重复领过期许可再续传绕过预算。完成时排除本upload预留、转为一份原件计量，不重复统计。

分析前要求每个原upload已明确完成并关联到任务，或已放弃；未收到/仍传输/已收到待完成/完成未关联均阻断UPLOADS_UNRESOLVED。已经明确移除的资料不自动恢复范围。放弃只用于未完成upload，不能删已完成唯一原件；同原upload锁下撤销token、删其intake并保留终态。后续若数据库提交失败不伪报放弃成功，可重新核对。关闭任务仍由可靠清理器销毁Session/intake，并清除完成/续传幂等响应中的token及正文副本。

## 两端队列与明确操作

本地按R007的账号/provider/app/service范围保存队列，固定最多32项。仅有upload/task/session UUID、role、byte/hash/MIME、phase、source UUID和完成/关联/续传/放弃动作键；无文件名、内容、本机路径或上传token。当前界面只投影原upload尾号、角色、字节和固定状态，不将动作键写入页面。存储回读不符阻断传输，不另领许可。

- 请求新许可成功后先可靠登记队列，再清原JSON未知journal；若存储失败或许可ACK丢失，R007先核原动作并从安全upload引用读取原回执。
- multipart ACK未知只留下UNKNOWN。重进/重启后读取原任务upload清单及本机未在活动列表中的原ID；服务器已收不重传，别端已放弃或清理的状态也会核对。
- 收到原文件后明确“完成并加入本次范围”。完成ACK未知查原source，关联ACK未知查当前link，不重复complete或addSource；JSON恢复不重放已提交动作。明确停止尚未提交JSON动作后轮换相应动作键，但upload ID不变。
- 未接收才提供“选择原文件并续传”，用户重新选择且本地完整hash/bytes严格匹配，Host再次核验，最多续期3次。读回原状态或内容不同、BUSY、CORRUPT/关闭、任务切换或账号变化均不自动发送；晚到旧账号回执不影响新账号队列。
- 同摘要再次选择时优先核对原upload而非新申请，已加入项只显示原关联；这不是允许不同业务事件共用一份事实的G18功能。
- SOURCE和TEMPLATE动作均以原角色恢复，不自动换角色。文件/规范入口仍受当前构建能力和获准picker开关限制；本轮未擅自开放通道。

## 已知边界与验证

未登记的文件/SQL孤儿统一GC仍G29，完整断电耐久、所有撤权时刻、跨设备后台任务和真实性能仍待验。完成但CORRUPT不能强行放弃唯一source或覆盖原件，需要关闭/售后处置；不把重选新资料称同一原件恢复。历史无本地队列可由服务端完整列表补回，超过可靠完整预算会明确失败。

[原生上传回归](<../../tests/integration/upload-recovery.test.ts>)覆盖ACK丢失、并发接收/完成、token期限及撤销、预算/角色/文字共享、残留副本、原件篡改、状态/source不可回退和关闭清理；[API回归](<../../tests/integration/api.test.ts>)覆盖回执/续传幂等、R007引用、删除中账号回放阻断、完成token副本清理及分析门禁。[两端生产客户端测试](<../../tests/unit/upload-recovery-client.test.ts>)覆盖三种ACK丢失、重启、存储/账号失败、同ID续传和有界身份域。均为显式合成数据/平台适配，不是实际平台上传资格或设备证据。

[上传恢复设计收据](<验证记录/ui-design-fidelity-2026-12-02-R008.json>)单独保存，R007历史收据不改；[待完成截图](<../media/design-review/MP02-alipay-upload-received.png>)、[待续传截图](<../media/design-review/MP02-douyin-upload-issued.png>)及[录屏](<../media/walkthrough.mp4>)为同源码合成预览，采集器关闭自建浏览器/临时服务。最终结果、限制和源码摘要见[R008证据](<持续构建/R008-verification.json>)、[当前台账](<持续构建/current.json>)。完整目标仍IN_PROGRESS，不部署、不启售。
