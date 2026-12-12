# 更新说明 / Changelog

产品源码版本与需求/设计冻结版本分别记录。Source releases and frozen specification versions are tracked separately.

## 2026-11-01 — 小程序简介与描述 / Mini-program listing copy

- 为「词元拾序」编写支付宝、抖音共用的 16 字简介与 300 字描述（含标点），提供文档及可直接复制的纯文本，覆盖两种规范模式、确认估费、付费批量与结果保留。
  Added shared Chinese listing copy: a 16-character summary and 300-character description, with copyable text sources covering both schema modes, confirmation, estimation, paid production and retained results.
- 同步品牌入口、文档导航及中英 README，核对字数与源文案一致性；未修改界面、部署服务或提交小程序后台。
  Updated brand/documentation navigation and both READMEs, validating length and source consistency without UI changes, deployment or platform submission.

## 2026-11-01 — 词元拾序品牌定稿 / Approved 词元拾序 identity

- 用户选定正式中文名称「词元拾序」与 06「折纸归档」，新增独立品牌 V1.0.0 和单一身份入口；保留选定原图与全部探索素材，未再次请求图像生成。
  Recorded the user-approved Chinese name and concept 06 as brand V1.0.0, preserving original artwork and historical candidates without a new image request.
- 提供六尺寸透明图形、横竖字标组合、单色/反白、深浅头像、分享封面、favicon、正式展示和可重现 ZIP；记录原图摘要和派生边界，不分发字体。
  Added transparent sizes, Chinese lockups, monochrome/reverse symbols, avatars, share cover, favicon, presentation and reproducible ZIP with provenance.
- 更新支付宝/抖音共用品牌、首页和原生标题/工程显示名，重建源码与预览截图、录屏、GIF；更新双语 README、品牌规则、维护约定与校验。
  Updated shared/native branding, home, navigation/project titles, screenshots, recording and GIFs; refreshed bilingual guides and integrity checks.
- 冻结 B 原稿、旧证据及需求合同保持原字节；本轮不更新服务器运行版本，不改变仓库/路径/服务标识，不声明真实平台发布或验收。
  Preserved frozen references/contracts and historical evidence. No server update, technical identifier rename or native-platform release/acceptance is included.

## 2026-11-01 — 10 款 Logo 候选 / Ten logo directions

- 使用用户指定的 Sub2 图像技能与 `gpt-image-2.5` 实际生成 10 个独立方向：资料夹、瑞士网格、负形汇流、TP 连字、清泉、折纸、朱印、极光、小格伙伴和手作秩序。未替换模型。
  Generated ten distinct candidates through the requested Sub2 skill and model, without provider/model substitution.
- 保存 10 张 RGBA 原图、60 张标准尺寸透明 PNG、10 张中英品牌展示和 1 张总览；留存提示词、透明度/尺寸实测和原始摘要，排版不分发字体或密钥。
  Retained ten originals, sixty transparent size exports, ten brand presentations, one overview, prompts and sanitized provenance; no credentials or font files distributed.
- 新增双语选型说明、素材说明与本地 ZIP 生成流程，更新中英 README 与文档导航。所有方案等待用户选定，冻结 B 设计、当前小程序及服务器品牌没有替换。
  Added bilingual selection guidance, asset documentation and local ZIP packaging; updated both READMEs. Selection remains pending, with the frozen B design and deployed product assets preserved.

## 2026-10-31 — 内网 HTTP 部署 / LAN HTTP deployment

- 按用户授权在 Ubuntu 22.04 主机 `192.168.31.20` 原生部署，HTTP 入口 `18707`；API `18708` 和独立 PostgreSQL 集群 `18709` 仅监听环回，配置系统服务和开机启动。
  Deployed natively on the authorized Ubuntu 22.04 host with HTTP port 18707, loopback-only API/database ports, system services and boot startup.
- 安装本项目独立 Node 24.22.2、Python 固定依赖及中英文 OCR。新增可复现部署脚本、专用 cgroup 层级、非 root 进程隔离、独立数据库角色和十二项迁移；不调用 Docker/WSL，不配置 HTTPS。
  Added a dedicated Node runtime, pinned Python tools, OCR, deployment scripts, project-only cgroup hierarchy, non-root isolation, separate database roles and twelve migrations. No Docker/WSL or HTTPS setup.
- 增加生产 HTTP 显式开关和配置回归；HTTP 地址不发送 HSTS 或强制升级指令。默认生产配置仍须 HTTPS 或明确选择 HTTP。
  Added explicit production HTTP opt-in and regression checks; HTTP addresses emit neither HSTS nor insecure-request upgrades. Production retains its default transport guard.
- 用户名、随机密码和运行密钥明文保存在服务器 `/root/cfg/table-purifier/`，仅 root 可读，Git 不含真实值。提供双语部署/维护、穿透地址、配置和缺失凭据说明。
  Saved plaintext credentials root-only under the requested server configuration path and excluded real values from Git; added bilingual installation, maintenance and forwarding instructions.
- 实测 HTTP、迁移就绪、数据库运行角色、原生 canary、运行中子进程树清理及服务重启恢复；浏览器仍为合成资料预览，专用模型、真实平台和支付未配置。
  Checked HTTP, migration readiness, runtime roles, native canaries, live synthetic process-tree cleanup and service restart recovery; previews remain synthetic and dedicated model/platform/payment credentials are still unconfigured.

[部署说明 / Deployment guide](docs/deployment/README.md) · [核验记录 / Verification](docs/deployment/verification-2026-10-31.json)

## 0.1.0 — 2026-12-03 正式源码与构建Release / Formal source and build release

- 按用户明确要求发布v0.1.0，新增标签触发的完整检查／双端构建／安全打包与正式Release流程，GitHub Actions固定Action提交、构建和发布权限分开。
  Publishes v0.1.0 at the user’s explicit request with tag-triggered full verification/native builds, bounded packaging and formal release publication. Actions are commit-pinned and build/publish permissions are separated.
- 四类下载包绑定同一Git提交，包内逐文件摘要和全附件SHA-256校验；先核对全部资产后从草稿转正式，不包含运行数据／私有配置／依赖目录。
  Four asset packages bind one commit with per-file manifests and full SHA-256 checksums; all uploaded assets are verified before the release becomes public. Runtime data, private configuration and dependency directories are excluded.
- 本地全量52文件／698测试与全部构建通过；首次数据库表数断言67→70不符的失败保留，精确更新并核新增表RLS后重跑通过。11项Python、2383项冻结资料和2904项文档／媒体校验通过。
  Full local validation passes 698 tests across 52 files and all builds. The earlier 67-versus-70 table inventory failure remains recorded; the exact count and new evidence-table RLS checks were verified before rerunning. Python/frozen/document checks pass.
- 详细安装、实际验证及已知缺口见[版本说明](<docs/releases/v0.1.0.md>)。本次不恢复功能开发、不部署、不提审或启售，历史R023暂停证据和未完成外部验收保持原状态。
  Setup, actual validation and gaps are documented in the release notes. Functional development remains paused; no deployment, platform submission or sales are authorized, and historical checkpoint evidence remains unchanged.

## Unreleased / 待发布

### 2026-12-13 — R024 同内容资料与独立事件 / Identical sources and independent events

- 主分支恢复开发。重贴相同资料复用原项，重选文件先核对原回执。MP02 显示数量变化并等待明确确认，模板、原单纠错和已移除项不能用来新增事件。
  Development resumes on main. Identical submissions reuse the original. Both native clients check the receipt on reselection and show the count before confirmation. Templates, removed sources and original-order corrections cannot add occurrences.
- API06 扩展和迁移 0028 固定关联。原确认失效后重新分析，交付前对每次业务单独核字段证据。更新两端工程、浏览器合成截图、录屏、GIF 和[验证说明](<docs/实施/同内容资料与独立事件.md>)。原 v0.1.0 标签不变，未部署、提审或启售。
  API06 and migration 0028 bind the relationship to the submitted scope. The Host checks per-occurrence evidence before delivery. Native builds and synthetic media were refreshed. No release-tag changes, deployment, platform submission or sales.

### 2026-12-03 — R023暂停阶段快照 / Paused work checkpoint

- 按用户要求暂停功能修改与自动续做，推送当前不可变报告、差异队列及非资金追加跟进阶段代码；保留原报告，来源未验真，不执行资金补偿。
  Pauses functional edits and automatic continuation at the user’s request, checkpointing immutable report/discrepancy and nonfinancial follow-up work without certifying source authority or compensating funds.
- 类型、后端构建及16项专项（12数据库＋4策略）通过；本轮全量回归、最终双端构建与安全／隐私保留审阅未完成，最近完整核验仍为R022的682测试。
  Type checking, backend build and 16 focused cases pass; full R023 regression, final native build and security/privacy-retention review remain pending. R022’s 682 tests remain the last full verification.
- 当前完整37项代码／15项外部缺口及42功能／66任务边界见[暂停清单](<docs/实施/持续构建/R023-checkpoint.md>)，不把阶段快照标为生产验收，不部署、提审或启售。
  The paused gap list preserves all 37 code and 15 external items, plus 42-requirement/66-task scope; this checkpoint is not production acceptance or deployment.

### 2026-12-03 — R022归一化账单只读比较 / Read-only normalized statement comparison

- 新增独立运营Bearer下的有界owner／App／渠道／原单位／上海营业日比较入口，strict只接明确SUCCEEDED付款／退款行，来源hash与完整性仅声明。冻结56业务接口／旧迁移、原资金和权益逻辑不改。
  Adds an independent-operator, bounded owner/app/channel/original-unit/Shanghai-day comparison route. Strict input accepts only explicitly SUCCEEDED payment/refund rows; source digest and completeness are declarations, not verified authority. Frozen 56 business operations/old migrations and original funds/rights remain unchanged.
- READ ONLY事务内单SQL／MVCC快照核数据库owner与账号存在性，读当日原账本／输入关联及已选原单的跨日付款。超过500账单行／1000账本／1500原单／2000退款请求拒绝，不截断成“无差异”。
  A READ ONLY transaction and one SQL/MVCC snapshot check database owner/account existence and inspect day facts, referenced originals and selected orders' cross-day payments. Over-limit statements/local scopes fail rather than yielding partial no-difference claims.
- 固定差异码列fact重复、同原单多收费、缺项、金额／单位／日期／原状态与退款终态矛盾；BigInt分别算付款／退款十进制合计，错渠道单位只列差异不混算。strict响应永远是未验真只读预览，不收付／补偿、不落“对账成功”表或存输入正文。
  Fixed codes distinguish duplicate facts/original charges, omissions, amount/unit/day/original-status differences and refund contradictions. BigInt totals remain separate decimal strings; wrong-channel/unit rows are not mixed. Strict responses remain unverified read-only previews, without charging/refunding/compensating or persisting statements/reconciled status.
- 14项原生数据库与13项策略测试通过，涵盖普通用户拒绝、RLS、只读事务、日界／闰日、跨日重复、零资金／权益／队列写和精确大数。初版测试可空断言type错误与refined Zod pick加载失败保留，修明确断言及独立strict scope，不放宽输入或时限。
  Fourteen native-database and thirteen policy cases pass, covering independent authentication, RLS/read-only transactions, day/leap boundaries, cross-day duplicates, zero financial/rights/queue writes and large exact totals. Initial nullable assertion type errors and refined-Zod pick module-load failures remain recorded and were fixed without relaxing input checks/deadlines.
- 本轮后台改动保留R021 UI／108项媒体及设计收据原字节，只核身份。授权平台账单获取／验签／完整性、全渠道每日编排、持久运营审计与补偿、真实资金／设备和全故障／容量仍待做；最终整轮结果见R022记录，无部署、定时任务、提审或启售。
  Backend-only work preserves R021 UI/media/design bytes with identity checks. Authorized platform retrieval/signatures/completeness, whole-channel daily orchestration, durable operational auditing/compensation, live funds/devices and exhaustive faults/capacity remain open; final checks are in R022, with no deployment, scheduled task, submission or sales.

### 2026-12-03 — R021多笔退款汇总与金额守恒 / Multi-refund overview and exact accounting

- Order附加独立版本refund_summary，单SQL快照读取全部原请求／退款账本／订单计数；逐状态与金额分开，最后成功不会隐藏其他UNKNOWN／处理中请求。0026只增查询索引，冻结合同、旧迁移与历史证据不改。
  Order gains an additive versioned refund_summary from one SQL snapshot of all original requests, refund ledger and order counters. Status and amount progress are distinct; last success cannot hide unknown/processing work. Migration 0026 adds indexes only, preserving frozen contracts, old migrations and evidence.
- Host按原单位BigInt核成功请求＝ledger＝已退、未决＝占额及总额边界；不守恒只待对账／撤权，不补猜金额。新退款、首次submit、终态结算、收银／新生产重核；未实付报价不显示可退余额。
  Host uses exact original-unit BigInt checks for successful requests = ledger = refunded, unresolved requests = occupancy and original amount bounds. Inconsistency requires reconciliation/revocation without inventing money; new refund/submit/settlement/checkout/new production recheck. Unverified quotations are not refundable balances.
- 双端订单页展示原单位已退／未决占额／可退余额及各请求状态条数，部分与整单退款明确区分；非法摘要或刷新失败不沿旧许可发退款，仍需原服务端action与明确原生确认。
  Both native order pages show exact refunded/reserved/available amounts and request counts, distinguishing partial from full original refund. Invalid summaries or refresh failure cannot reuse stale refund permissions; original server action and explicit native confirmation remain required.
- 本地新增12项原生DB、14项双端、5项有限域策略测试，原退款回归通过。一次真实占额损坏测试发现拒首次submit后未存待对账，已修且金额不动；夹具adapter缺方法type错误、编辑定位／搜索错误和源码变更后的设计重跑如实留证。
  Local evidence adds 12 native-database, 14 native-client and five finite-domain policy cases alongside original-refund regressions. A corrupt-occupancy test found a missing durable reconciliation flag after safely refusing first submit; fixed without changing funds. Fixture adapter type failures, edit/search mistakes and source-matched design reruns remain recorded.
- 358布局／256交互、截图／录屏／GIF与摘要按最终源码更新，仅为合成预览。整轮退出码见R021记录；每日账单、运营补偿、FAILED后新正事实、真实通道／真机和全故障／长稳仍未完成，无部署、定时任务、提审或启售。
  Final-source 358-layout/256-interaction evidence and screenshots/video/GIF digests remain synthetic previews only. Full checks and exit codes are in R021; daily bills, operator compensation, new positives after FAILED, live channels/devices and exhaustive faults/stability remain open, without deployment, scheduled tasks, submission or sales.

### 2026-12-03 — R020原退款查询退避与终态保护 / Durable original-refund polling and terminal protection

- 前向0025增加不可变原退款请求身份／金额／单位与首次submit标记，refund查询代次／inflight／next_at／固定错误码／有限失败数。模糊提交后只query原merchant_ref，旧作业重领也不再外写退款。
  Forward migration 0025 adds immutable original request identity/amount/unit and first-submit marker, plus query generations/in-flight/next times and bounded fixed-code failures. Uncertain submission and lease recovery query only the original merchant reference, never resubmit the refund.
- 原退款最早due最多20，事务重核原owner／状态／活动job、派发与预约原子；失败最长6小时／计数16但不停未知查询。结果／失败退避与原job DONE同提交，查询错误或错金额／单位／引用均保留占额。
  Original refund discovery is earliest-due/bounded to 20, with owner/state/active-job transactional rechecks and atomic dispatch reservations. Backoff caps at six hours/count 16 without abandoning unknowns. Outcomes or failures commit with original-job completion; transport and mismatched facts retain occupancy.
- 首次外发重核原实付、占额、无活跃生产／无待对账。部分退款精确原单位入账一次，成功终态不受旧负观察／错误回退；旧正事实晚于FAILED或与账本／占额矛盾留摘要并锁待对账，不能重复释放或再次提交。
  First submission rechecks original paid rights, occupancy and no active production/reconciliation block. Partial refunds settle once in the original unit; stale negatives/errors cannot regress success. Late positives after FAILED or ledger/occupancy contradictions retain digest evidence and block for reconciliation without double release or another submit.
- 19项原生退款DB＋4项独立有限策略测试及原支付／过期回归通过；最初lock helper重命名漏声明的type错误及24小时边界候选fixture的1失败留证。最终整轮测试、构建、源码／保留媒体与资源核对见R020记录。
  Local evidence includes 19 native-refund database and four independent finite-policy cases plus original payment/expiry regressions. Initial renamed-lock declaration errors and a candidate fixture at the exact 24-hour boundary remain recorded; full checks/builds, source/retained-media and resource results are in the R020 receipt.
- 后台改动不改双端UI、冻结合同／Skill／旧迁移或R018媒体收据；每日账单、已FAILED后主动发现正事实、人工矛盾处置／补偿、完整故障／长稳及真实平台资金继续待验，无部署、定时任务、提审或启售。
  Backend-only changes preserve native UI, frozen contracts/Skill/old migrations and R018 media. Daily bills, active discovery of positives after FAILED, audited contradiction resolution/compensation, exhaustive faults/long stability and live platform funds remain open; no deployment, scheduled task, submission or sales.

### 2026-12-03 — R019原单查询公平调度与持久退避 / Fair original-payment polling and durable backoff

- 前向0024为原payment_attempt增加query代次、显式inflight、开始／完成／next_at、封顶失败数和固定错误code；付款事实、原金额／单位、权益与原商户引用不混入调度状态。
  Forward migration 0024 adds query generations, explicit in-flight state, start/finish/next times, capped failures and fixed error categories to original attempts, separate from funds, units, sold rights and merchant references.
- Worker-only候选按最新原attempt最早到期排序，支付／退款各最多20；支付owner事务锁重核due／同单活动job，入队与预约同提交，退款发现按last observation并排除既有原REFUND／QUERY。失败不再凭旧updated_at反复占额。
  Worker-only discovery selects latest-attempt/earliest-due originals, at most 20 per payment/refund kind. Owner-scoped transactional due/active-job rechecks dedupe payment dispatch; refund discovery uses last observation and excludes active original refund work instead of repeatedly selecting old updated rows.
- 原查询基础30秒／历史1小时，失败有界翻倍至6小时／计数16但不放弃未知款；query facts或失败调度与原job DONE原子。inflight避免同毫秒误判，代次／version拒旧负观察，fence在外查前及写回重核；晚到实付仍验证并保留，旧失败只结束自身。
  Query intervals start at 30 seconds or one hour for historical orders; bounded exponential failures cap at six hours/count 16 without declaring unpaid. Facts or failure schedules commit with original-job completion. Explicit in-flight state prevents timestamp collisions, generations/versions fence stale negatives, and job fences guard external lookup/writeback. Verified late positives survive; old failures end only their own job.
- 13项原生DB与4项有限域／独立策略表测试及原单／交易41项回归通过。一次2失败为跨用例合成未决单干扰全局candidate／claim，仅隔离夹具而不改生产排序／限时。最终整轮测试、构建、源码／保留媒体与资源身份见R019机器记录。
  Local evidence covers 13 native-database and four finite-domain/independent policy-table cases plus 41 original expiry/admission regressions. Two earlier failures came from synthetic unresolved orders leaking across tests; only fixture isolation changed, not production ordering or deadlines. Full checks/builds and source/retained-media identities are in the R019 receipt.
- 本轮后台改动不改双端UI或冻结接口／Skill／旧迁移，现有R018媒体与设计证据不重写。每日账单、完整退款查询退避、运营工作台、持续高负载及真实资金／平台／设备接受仍未完成，无部署、定时任务、提审或启售。
  This backend round changes no native UI, frozen interfaces/Skill or old migrations; R018 media/design bytes remain intact. Daily bills, complete refund-query backoff, operations, continuous-load and live funds/platform/device acceptance remain open, with no deployment, scheduled task, submission or sales.

### 2026-12-03 — R018范围问题复核与新分析 / Fieldless issue recheck and original-schema reanalysis

- 为无字段的跨字段规则、重复识别键和整批条数问题提供独立范围复核：Host重编原规则、枚举完整同键组／全批，最多5条样本不冒充范围，原问题继续OPEN。
  Added fieldless record-rule, duplicate-identity and batch-count recheck. Host re-evaluates the original rule or complete group/batch; at most five samples never replace the full scope and original issues remain OPEN.
- 0023前向迁移增加不可变review快照与定向清理。明确说明／上下文／原版本／新Session的15分钟预览，提交重算范围和资格；旧预览取代、撤同意、权限／会话到期均拒绝，确认不改原结果／规则、不收款或生产。
  Forward migration 0023 adds immutable temporary review snapshots and scoped purge. Fifteen-minute previews bind instruction/context/version/new session, with rechecks on confirm and stale/revoked/expired guards; confirmation changes no original rules/results and starts neither payment nor production.
- 双端支持三类问题入口、完整规则展开、影响／样本分计、空说明拒绝、独立承认和原生确认；改说明／hide撤旧批准，旧HTTP撤权不清新草稿。原动作恢复不存正文，新会话恢复仍强制PROVIDED；Worker收到精确批准说明，首轮分析核原schema，后续编辑仍需差异采用与独立验收。
  Native clients show all three scopes, full rules and honest impact samples, requiring explicit text, acknowledgement and native confirmation. Changed/hidden drafts invalidate approval; stale HTTP errors cannot erase newer drafts. Content-free original-action recovery restores PROVIDED mode. Worker consumes the exact approved instruction while initial analysis retains the original schema; later edits still require explicit diff/adoption and independent validation.
- 9项原生DB复核、18项双端与既有端侧及golden阻断专项通过；344布局／242交互、更新媒体仅合成源码预览。初始Rule类型名、设计变量重名与编辑定位错误保留，不扩大白名单、不放宽JSON／时限；最终全量、源码／媒体身份与退出码见R018记录。
  Local evidence includes 9 native-database and 18 native-client review cases plus existing native/golden blocker regressions. The 344-layout/242-interaction media remains synthetic source preview. Initial rule-type, audit variable and edit-location failures remain recorded without broadening generic permissions or relaxing JSON/deadlines; full checks and identities are in the R018 receipt.
- G21仅完成三类范围复核新分析的本地子集；直接拆合／排除、任意语义问题、真实模型／设备／平台和全规模接受继续待做。冻结规格／Skill／旧迁移保持，无部署、提审或启售。
  This is the local three-scope reanalysis subset only. Direct split/merge/exclusion, arbitrary semantic issues and real model/device/platform/full-scale acceptance remain open. Frozen specifications/Skill/old migrations stay intact, with no deployment, submission or sales.

### 2026-12-03 — R017完整范围批量决定 / Whole-query batch decision snapshots

- 增加单字段／同问题类型的USER_VALUE或KEEP_UNRESOLVED批量预览，枚举精确结果版本完整literal查询范围而非当前页，逐条资格、例外和最多5条定位样本分开；原结果不直接改写。
  Added same-field/same-issue-type USER_VALUE or KEEP_UNRESOLVED preview over the complete exact-version literal query, not its loaded page, separating eligibility, exceptions and at most five locating samples without editing the original result.
- 0022前向迁移约束临时scope／facts摘要和不可变预览；15分钟绑定完整查询、动作与新会话。新预览含零资格使旧批准失效，提交重算范围／资格／同意，已知值不能被保留待确认清空，计算输出不能直接补值覆盖。
  Forward migration 0022 adds immutable temporary scope/fact snapshots. Fifteen-minute previews bind query/action/session; a newer or zero-eligible preview supersedes old approval. Confirmation rechecks scope, eligibility and consent; keeping unresolved cannot erase known values or override calculated output.
- 双端明确选类型／动作、新会话完整就绪、影响预览、例外承认和原生确认；取消不提交，改筛选／值／hide失效。幂等／未知原动作恢复只存UUID／摘要，不重发正文；预览恢复保留原任务，确认恢复仅进入新七步流程。cleanup／隐私purge清正文，摘要保留。
  Both native clients require explicit type/action, a fully ready new session, impact preview, exception acknowledgement and native confirmation. Cancel never submits, changed filters/values/hide invalidate approval, and unknown writes recover original references without content replay. Preview recovery preserves the parent; confirmation recovery opens only the new seven-step flow. Cleanup/purge removes bodies, retaining necessary digests.
- 11项原生DB批量与16项双端批量、既有75项端侧查询／journal及单条／计算流程专项通过；300布局／192交互和更新媒体属合成源码预览。fixture列／必填状态／跨VM JSON错误与超时及恢复引用缺口留证，不放宽生产约束或测试时限。整轮556项测试通过后的声明构建TS4058仅加显式返回类型修复，运行JS摘要不变，构建已通过；失败退出码不改写，最终结果见R017机器记录。
  Local suites cover 11 native-database bulk and 16 native-client bulk cases alongside 75 existing query/journal and original single/calculation workflows. The 300-layout/192-interaction media is synthetic source preview. Fixture column/status/VM-JSON failures, timeouts and missing recovery references remain recorded without relaxing production guards or deadlines. All 556 tests passed before declaration build TS4058; an explicit return type fixed it with identical runtime JS, successful final builds and 27 affected-case retests. The initial failed exit remains recorded in the R017 receipt.
- G20仅关闭已选同类动作的本地子集；批量证据选择、任意多字段范围、真实模型／设备／平台和完整规模接受仍待做。冻结规格／Skill／旧迁移不改，未部署、提审或启售。
  This closes only the local homogeneous-action subset: bulk evidence choice, arbitrary multi-field scopes, real model/device/platform and full-scale acceptance stay open. Frozen specifications/Skill/old migrations are unchanged, with no deployment, submission or sales.

### 2026-12-03 — R016记录搜索与明确选列 / Literal record search and explicit column selection

- 新增认证只读记录查询，固定结果版本、规范摘要与owner权限，完整批次计数和匹配数分开；原值／typed标量逐字区分大小写搜索，%、_、反斜线等都作文字。搜索文本放正文，不入URL、写请求journal或后台作业。
  An authenticated read-only query pins result version, schema digest and owner permissions, returning separate batch/match counts. Raw/typed scalar matching is exact and case-sensitive; wildcard-looking characters remain literal data. Search stays in the request body, not URLs, write journals or background jobs.
- fields只控制显示，默认仍搜索全字段；明确单字段／状态筛选和exact record读取，规范order投影，签名游标绑定原账号／结果／所有条件／匹配数且15分钟到期。问题详情直接查询原记录，不逐页扫描全部结果。
  Selected fields affect projection only; all-field search remains the default. Explicit field/disposition/exact-record filters, schema-ordered columns and 15-minute signed cursors preserve account/result/filter/match scope. Issue details read exact records instead of scanning every page.
- 双端搜索草稿与已应用范围分开，选列可取消，翻页沿原范围；核回执摘要、去重／顺序和计数。hide／账号／版本变化拒绝旧回执，旧撤权错误不清新范围，当前权限丢失清显示正文。精确问题缓存只在成功后写入，失败可重试。
  Native drafts are separate from applied scope; columns can be canceled and paging retains the applied query. Digests/order/counts reject mixed pages. Hidden/account/version changes discard late responses, stale revocations do not erase newer results, and current access loss clears displayed content. Exact-issue lookups cache only success and remain retryable.
- 6项原生数据库查询专项与18项双端查询回归通过，既有57项journal回归亦通过；284布局／170交互及更新媒体属合成源码预览。夹具导入／只读依赖注入／请求类型及新增回归类型错误保留，未放宽生产合同或时限。最终全量验证见R016机器记录。
  Local evidence includes 6 native-database and 18 native-client query cases plus 57 existing journal tests. The 284-layout/170-interaction media remains synthetic source preview. Fixture import/injection/request types and targeted-test type failures remain recorded without relaxing production contracts or timeouts; full checks are in the R016 receipt.
- G20搜索／选列本地子集接通；批量决定范围／影响预览／并发提交、真实设备／输入法／辅助功能和完整规模接受仍待做。冻结规格／Skill／旧迁移不改，无部署、提审或启售。
  G20 search/projection is locally connected; bulk decision scopes/impact/concurrent submit, devices/IME/accessibility and full-scale acceptance remain open. Frozen specifications/Skill/migrations stay intact, without deployment, submission or sales.

### 2026-12-02 — R015账本归属对象回收 / Reclamation of ledger-owned storage objects

- 新增仅worker可调用的有限候选发现，每类最多20项；完成上传接收副本在原上传锁／task→session→upload锁下重新核原件归属、长度和摘要后删除。坏原件、活动传输和仍可完成的RECEIVED上传继续保留，令牌到期不当放弃。
  Worker-only bounded discovery returns at most 20 candidates per kind. Completed intake copies require the original upload lock and exact source ownership/size/hash readback. Corrupt sources, active transfers and recoverable RECEIVED uploads remain intact; token expiry is not abandonment.
- 原清理器和残留回收共用发布预留检查，活动Run、结果版本／产物集合／文件引用阻止删除半包。关闭会话残留先停原进程树再清；缺清理作业的终态会话仅排队原清理，已发布九文件摘要回读保持。
  Normal cleanup and residue reclamation share publication-reservation checks. Active Runs and result/artifact/file references protect half-packages. Closed-session residue cleanup first stops original processes; terminal sessions missing cleanup only queue the ordinary cleanup. Published nine-file readbacks stay byte-identical.
- 前向0021保留不可撤接收回收标记、检查时间和固定错误码；无正文审计记录对象ID／实际删除数。存储删除先完整有界扫描，再复核精确文件／祖先目录身份，不跟随链接，不递归清空整个runtime。探针归入session-owned staging并在失败路径回收。
  Forward migration 0021 adds immutable intake-reclamation markers and content-free observations. Removal inventories the exact object within bounds, rechecks file/ancestor identities, follows no links and never clears the whole runtime. Probes live under session-owned staging and clean up on failure paths.
- 9项回收数据库专项、12项发布／修复回归和8项存储反例通过；首轮仅夹具SQL参数UUID/text推断冲突，修正夹具且保留失败，未放宽生产门禁。最终全量与构建见R015机器记录；本轮后台变更无新界面，核对沿用的双端源／媒体摘要。
  Nine native-database reclamation cases, twelve publication/repair cases and eight storage boundary cases pass. An initial fixture UUID/text parameter mismatch remains recorded; production gates were unchanged. Final full checks/builds are in the R015 receipt. This backend-only change preserves native UI/media with verified identities.
- 未知／旧版无归属目录、完整孤儿清单／保留策略、规模公平性、生产隔离／故障恢复与备份演练仍待做。冻结合同／Skill／旧迁移／历史记录不改，无部署、提审或启售。
  Unknown/legacy unowned directories, comprehensive orphan inventories/retention, scale/fairness, production isolation/fault recovery and backup drills remain open. Frozen contracts/Skill/migrations/evidence remain intact, without deployment, submission or sales.

### 2026-12-02 — R014私有规范历史与精确复用 / Private schema history and exact-version reuse

- 增加本人私有规范的分页历史、指定完整旧版读取和独立复制运输接口；签名游标固定owner／规范／历史快照，新版追加不挤掉旧页。前向0020拒绝改写版本、错误头指针和停用复活，明确隐私PURGING例外只清所选正文与名称。
  Owner-scoped history, complete version reads and independent copies use snapshot-bound signed cursors. Forward migration 0020 protects immutable versions/head pointers and permanent disablement; explicit privacy purging removes only selected content and saved names.
- 保存／复制与本次复用分开同意：精确version ID／摘要与15分钟REUSE_PRIVATE_TEMPLATE grant首次应用绑定task／version／hash；withdraw／删除串行核对，旧缓存不能绕过当前权限。任务独立保存已应用输入引用，重开不把停用模板当新授权。
  Saving/copying and reuse consent are distinct. Exact version/digest plus a 15-minute reuse grant binds one task/version/hash, with ordered withdrawal/deletion and current-permission checks before cached responses. Applied task snapshots restore without reauthorizing disabled templates.
- 双端先查看完整可读字段／全局规则，再明确选择、独立复制或应用；未就绪须主动新建完整会话，旧确认只在应用成功后清除，未知提交只查原动作。停止复用、撤回同意与主动删除分别提示，跨账号清空规则与草稿。
  Native clients show complete readable definitions before deliberate selection/copy/use. Fresh sessions preload before input; success clears old confirmations, unknown writes query original actions, and disable/withdraw/delete have distinct effects with account-isolated drafts.
- 8项原生数据库专项和57项双端journal回归通过；270布局／150交互核实际定义／控件，38张页面采集与84项媒体／110.24秒录屏仅为合成源码预览。保留迁移CASE、夹具token／版本／错误码／上传清单、恢复引用覆盖及首版不可读截图等失败，最终全量结果见R014机器记录。
  Local evidence covers 8 native-database cases and 57 native-client journal tests; 270 layouts/150 interactions verify rendered definitions/controls. The 38-page capture and 84 media items/110.24-second recording remain synthetic preview. Migration, fixture, recovery-reference and presentation failures are retained; final full checks are in the R014 receipt.
- 冻结规格／Skill／旧迁移和历史证据不改。真实模型适用性、真机、完整隐私恢复及其余编号继续待做；无部署、提审或启售。
  Frozen specifications/Skill/migrations and prior evidence remain intact; live-model suitability, native devices, full privacy recovery and remaining numbered work stay open, without deployment, submission or sales.

### 2026-12-02 — R013原单过期恢复与晚付处置 / Original-order expiry recovery and late-money settlement

- 新增版本化原单恢复凭据及明确重确认，严格核owner／原平台／原版本；报价到期不当未付，仅从未提交或近期明确未付关单才允许旧单永久停止新收银、原额度内重新分析／采用／确认新费用。当前真实适配器不声明明确未付关单，也不自动远程关单。
  Versioned original-order receipts and deliberate reconfirmation verify owner/origin/versions. Expiry never proves nonpayment: only never-submitted or explicitly verified recent unpaid closure permits permanent old-cashier retirement and reanalysis/adoption/repricing within original limits. Current adapters assert neither unpaid-closure proof nor automatic remote close.
- 正向晚付保留原金额／原单位ledger，不复活已清环境或穿透新合同；清理／闲置／重复通知共用一次原退款引用。响应未知只查原退款，成功／失败均不自动另建退款；活动Run／已交付结果受保护。
  Verified late money remains in its original-unit ledger without reviving destroyed runtimes or crossing contracts. Cleanup/idle expiry/repeated observations share one original refund reference; unknown acknowledgements query it, and success/failure never silently creates another refund. Active production and durable results are protected.
- 历史UNKNOWN原单不因超过24小时消失，按成功查询退避；双端只依据服务端恢复／RUN许可，取消／冲突／丢ACK不重付，收银返回查单后刷新动作。非冻结恢复路由纳入精确原请求journal白名单和owner隔离，0019增加不可撤收银／退款围栏。
  Old unresolved orders retain bounded backoff polling. Native recovery/production actions read server permissions; cancellation/conflict/lost acknowledgements never repay, and cashier-return queries refresh controls. Exact recovery/journal routes preserve owner isolation; forward migration 0019 adds immutable retirement/refund fences.
- 17项原生数据库退款／并发／恢复API专项、9项规则与4608条件组合、45项双端journal回归已通过，250布局／114交互及更新媒体是合成源码预览。保留原状态转移、缺路由白名单、夹具队列串扰和媒体动作刷新失败历史；最终全量验证见R013机器记录。
  Local evidence includes 17 native-PostgreSQL refund/concurrency/recovery-API cases, 9 rule tests/4,608 eligibility combinations and 45 native-client journal cases; 250-layout/114-interaction media is synthetic source preview only. Failed transitions, route allowlists, queue fixtures and action refresh remain recorded; final full checks are in the R013 receipt.
- 实际Node22.14 Windows环境暴露路径lstat.dev=0与文件句柄卷号不一致，首轮32项失败保留；检查点改为BigInt精确身份，并在dev缺失时用独立第二句柄／非链接路径核验，不移除卷号、链接或篡改检查，专项复验通过。
  The active Node22.14 Windows runtime reports path dev=0 but a real volume for fstat. The 32-failure run is preserved; checkpoints now use exact BigInt identities plus an independent second handle/non-link path check when path volume is unavailable, retaining volume/link/tamper gates.
- 冻结API／Skill／旧迁移与历史证据不改；真实关单／付款退款、完整运营对账、真机／规模故障和完整产品准入仍未关闭，无部署或启售。
  Frozen API/Skill/migrations and prior evidence remain intact; live close/pay/refund, complete operational reconciliation, native/scale/fault and product admission remain open, with no deployment or sales.

### 2026-12-02 — R012完整规范差异与明确采用 / Complete schema differences and explicit adoption

- Host以版本化SchemaChange比较全部字段／全局定义，保留前后值、缺属性／null／0／false差异和字段顺序；样本影响固定BEFORE_PREVIEW_SAMPLE_ONLY，预计条数与未知全量范围单列，不推断语义身份或拆合。
  Host's versioned SchemaChange compares every field/global definition with full before/after values, missing/null/zero/false distinctions and sequence. Impact is explicitly sample-only; estimates and unknown all-record scope remain separate without semantic identity/merge/split inference.
- Request19明确用途与乐观版本、原草案／资料／patch私有快照绑定作业摘要；Worker运行前校验，旧方案／确认／未付报价失效。Request20须当前差异摘要，Host采用／确认时独立重算全部投影，0018数据库约束保留精确关联与确认。
  Explicit goal/version edits and original private proposal/source/patch snapshots bind job digests before Worker execution, invalidating old plans/confirmations/unpaid quotes. Adoption submits the current diff hash; Host recomputes the complete projection, and forward migration 0018 enforces scoped acknowledgement.
- 双端展示完整定义／样本／未知范围，主动确认后启用采用；新摘要重置确认，用途修改与字段草稿分别提交，取消／冲突保留输入。补预算耗尽、篡改、并发和旧报价失效正反例；222布局／86交互和新媒体仅为合成源码预览。
  Native views render full differences/sample/unknown scope, enable adoption only after deliberate acknowledgement, reset it on new hashes and separate goal edits from unsent field drafts. Budget/tamper/concurrency/stale-quote tests accompany the 222-layout/86-interaction synthetic source audit and updated media.
- 冻结API／Skill／旧迁移和历史证据不改。完整全量语义影响、真实模型／设备／规模故障与完整收费准入仍待验，无部署或启售。
  Frozen API/Skill/migrations and historical evidence remain unchanged. Full semantic record impact, live-model/device/scale/fault and commercial acceptance remain open; no deployment or sales.

### 2026-12-02 — R011批准派生与条件默认 / Approved derivations and conditional defaults

- 非冻结字段value_rule与SET_ROUNDING补丁绑定现有采用/确认合同。Host以有界BigInt有理数独立复算同记录表达式，严格单位与显式目标精度，舍入不发生在中间节点；无eval、浮点货币或补造依赖。
  The additive value_rule contract and explicit SET_ROUNDING patch bind existing adoption/confirmation hashes. Host recomputes bounded same-record expressions with exact rational BigInt arithmetic, strict units and explicit target precision; no intermediate rounding, eval, floating money or fabricated dependencies.
- DEFAULT须可靠原输入明确缺失、完整可读范围、可信条件及批准missing_text与证据完整摘录逐字一致；原值0/false先复制。状态/版本/证据并集/上游完整链须一致，失败原值保留待核，计算输出不能直接人工覆盖。
  Defaults require verified missing originals, fully readable scope, reliable conditions and an exact approved absence excerpt. Zero/false remain facts. Status/version/evidence union and full upstream paths must agree; failures preserve candidates for review and direct calculated-output overrides are refused.
- MP06采用前展示全部计算和舍入，MP07明确编辑/清除/替换与依赖保护；九文件/数据库/私有规范保留规则与推导链。修复私有规则布尔结构误判正文，保留说明/常量泄漏检查。
  MP06 shows every rule and rounding before adoption; MP07 edits/removes/replaces explicitly with dependency guards. Nine-file delivery, database and private schemas preserve rules/lineage. Private-schema screening excludes boolean syntax false positives without allowing facts in narrative/constants.
- 独立有限算术oracle核对3714组合，精确缺失依据、篡改、预算、实付发布清理与双端回归通过；210布局/70交互及新截图/录屏/GIF仅为合成源码预览。早期测试类型、隐私误判和设计初载超时保留失败；截图复查发现未注册组件导致规则正文未渲染，现以注册组件、构建/预览硬门禁及实际DOM文字检查修复。整轮最终结果另见R011验证记录。
  A bounded independent arithmetic oracle checks 3,714 combinations alongside absence-proof/tamper/budget/native paid-lifecycle/client tests. The 210-layout/70-interaction audit and refreshed screenshots/video/GIF are synthetic source previews only; early type/privacy/navigation failures remain recorded. Visual review exposed an unregistered component hiding rule text; registered components, hard build/preview gates and actual DOM-text checks now prevent it. Final full-round checks are reported separately.
- 冻结API/Skill/旧迁移原字节不改；真实模型、业务适合性、设备/最大规模性能与完整G06/G30验收未关闭，无部署或启售。
  Sealed API/Skill/migrations remain unchanged; live-model, semantic fitness, native/performance and complete G06/G30 acceptance remain open, with no deployment or sales.

### 2026-12-02 — R010有界文本格式与规范守恒 / Bounded text formats and schema conservation

- 非冻结现行合同新增版本化SchemaField.text_format，运行Ajv与生成类型同源叠加，冻结DEV3/Skill/旧迁移不改。TEXT/ENUM整值Unicode-scalar DP匹配不执行用户正则，受语法、原子、长度及单次/整批工作预算限制；不支持表达式在采用/确认前拒绝。
  An explicit implementation extension adds versioned SchemaField.text_format to runtime validation and generated types while preserving sealed DEV3/Skill/migrations. TEXT/ENUM full-value Unicode-scalar DP never executes user regex and enforces syntax, atom, length and per-value/result work limits; unsupported expressions are rejected before adoption/confirmation.
- Host不改原值、补零或排除失败记录；格式不符为BLOCKER/NEEDS_REVIEW，预算耗尽停止不跳行。同码模型警告不得压低Host阻断。规范hash、JSON/Excel协议、result内schema和私有规范白名单完整保留格式，交付回读拒删除约束后重算manifest。
  Host preserves original facts and rows; mismatches are blockers/review items and budget exhaustion never skips checks. Candidate warnings cannot downgrade Host failures. Schema hashes, JSON/Excel protocols, embedded result schemas and private-schema projections retain formats; delivery readback rejects stripped constraints despite recalculated manifests.
- 原生生命周期回归发现首次私有规范保存循环外键失败，改同事务头→首版→当前指针，不移除/延后约束；旧私有版本不覆盖。MP07显式设置/清除格式并保留草稿，非文本切换不得静默丢约束。
  Native lifecycle tests exposed first-save circular foreign-key ordering; saving now inserts the head, first version and current pointer in one transaction without weakening constraints. Old versions remain unchanged. MP07 explicitly edits/clears formats, preserves drafts and forbids implicit removal on non-text type changes.
- 独立有界语言oracle核对27621次匹配，补语法拒绝/预算/事实守恒/反篡改与双端patch回归；204布局/62交互通过，格式编辑截图/录屏/GIF/媒体清单更新。复杂表达式、实际业务适用性/模型和真机性能仍待验，不部署或启售。
  An independent finite-language oracle checks 27,621 matches alongside syntax/budget/conservation/tamper and native patch regressions. The 204-layout/62-interaction synthetic audit passes with refreshed screenshots, video/GIFs and media. Complex expressions, business fitness/live-model and native performance acceptance remain open; no deployment or sales.

### 2026-12-02 — R009当前交易准入与原单权益 / Current trade admission and original-order rights

- 前向0017新增报价原环境与准入摘要，不猜补历史宿主/SDK；原报价不可变。新订单/收银创建/旧参数回放重核精确原release/SKU/原单位/证据/实际价格，默认配置价格也须审批，畸形flags不授权。
  Forward migration 0017 adds original-environment and admission digests to immutable quotes, without guessing historical host/SDK facts. New orders, checkout creation and parameter replay recheck exact release/SKU/unit/evidence/effective-price approval; malformed flags never grant permissions.
- 原release范围锁串行交易观察与运营撤销；外部创建前落原商户引用/UNKNOWN和可靠查单任务，未知不重create。已发送后失证只返query_required，保留原平台引用；过时负向查单不覆盖较新状态或已CONFIRMED。
  Release-scope locks serialize trade observations with revocation. Original merchant references and query outbox persist before external creation; unknown creates are never blindly retried. Evidence lost during an already-sent call yields query-only output while retaining the reference; stale negative queries cannot overwrite newer or confirmed facts.
- 停止新收费不删除原单查询、退款与PAID生产权益。两端MP04/MP16重读能力/原单动作，付款前再GET原单；撤证保留查询售后、无跨平台付款引导。设计检查修复了方案页沿用旧动作提示的真实缺陷。
  Stopping new trade preserves original queries, refunds and paid production rights. Both clients refresh capability/order actions and reread before checkout; revoked views keep query/support access without cross-platform payment guidance. Design checks found and fixed stale order actions on the plan page.
- 原生DB/生产证据解析/双端回归覆盖四环境、撤证/到期/实际价格、参数回放、创建/查询竞态与原权益；198布局/52交互的合成预览与媒体更新。真实通道资格/宿主来源证明、资金设备及生产竞态仍待验，不部署启售。
  Native-DB, production-evidence-parser and client regressions cover four environments, revoked/expired/effective-price evidence, parameter replay, create/query races and original rights. Updated 198-layout/52-interaction synthetic previews and media; live qualification/host attestation, funds/devices and production race acceptance remain open. No deployment or sales.

### 2026-12-02 — R008原upload回执与逐文件恢复 / Original-upload receipts and per-file recovery

- 前向0016固定upload身份/角色/计量/source及单调状态，接收/完成/续传/放弃使用原upload锁并锁后重读；原ACK丢失可独立核原文件hash，完成重试只得到同source且损坏不能假报完成。
  Forward migration 0016 fixes upload identity, role, measurements, source binding and monotone state. Transfer/finalization/resume/abandon operations lock and reread the original upload; independent file hashes recover missing acknowledgements and completion retries never create another source or accept corruption.
- 上传token期限不释放未放弃额度；原件与待上传跨角色/文字统一预算，未核对关联文件阻断分析。最多三次同ID续期轮换token，删除中/关闭/撤权不恢复；许可响应随原Session清理。
  Expired transfer tokens do not release pending reservations. Existing inputs and pending files share role/count/byte budgets with text; unresolved uploads block analysis. Up to three same-ID renewals rotate tokens; deleted/closed/revoked contexts cannot resume, and grant responses are purged with the Session.
- 两端无正文逐文件队列保留原ID/计量/阶段/动作键，不存文件名/路径/token。三种ACK丢失先核原upload，已收不重传，完成/关联不重复；跨端放弃与账号切换核对，续传须明确选择同hash原文件。
  Native clients persist content-free per-file metadata, not filenames, paths or tokens. Lost transfer/completion/association acknowledgements query the original upload, never retransmit received bytes or duplicate source links. Cross-client abandonment/account changes are reconciled; retransmission requires explicit selection of the exact original file.
- 增加原生DB与双端生产客户端故障/并发/预算/状态/source防改/原件损坏回归，190布局场景/44交互通过；上传状态截图、录屏/GIF及清单重采。真实picker、四设备网络、生产断电/孤儿GC仍OPEN，不部署或启售。
  Added native-DB and production-client fault, concurrency, quota, state/source integrity and corruption tests. The 190-layout/44-interaction synthetic audit passes with refreshed screenshots, recordings/GIFs and manifests. Live pickers, four-device networking, production power loss and orphan GC remain open; no deployment or sales.

### 2026-12-02 — R007原请求恢复与账号重授权 / Original-request recovery and account reauthorization

- 前向0015增加安全恢复引用与不可变取消墓碑；原动作查询不回放正文，明确停止与迟到原请求同锁，已提交不撤销、BUSY/NOT_OBSERVED不当失败。收银仅找原订单引用，不自动重付。
  Forward migration 0015 adds safe recovery references and immutable cancellation facts. Lookup never replays bodies; explicit cancellation shares the original write lock. Committed actions are not revoked and absent/busy receipts never authorize replay. Checkout recovery returns only the original order reference.
- 双端生产客户端发送前持久无正文journal，账号/平台/app/服务范围隔离，过期需明确授权，重启与迟到旧响应不重放；当前引用可靠回读，未知时阻断新写。版本冲突保留页面草稿，不自动覆盖。
  Both native clients persist content-free intent metadata before sending, isolate it by account/platform/app/service, explicitly reauthorize expired logins and reject stale responses. Unknown writes block new writes; current references are read back and version conflicts preserve in-page drafts.
- MP10改明确准备调整会话，刷新只读；恢复界面沿用B组件。两端恢复/授权截图、38页采集、录屏/GIF及摘要清单更新，174布局场景/26交互通过；均为合成源码预览，不是真机/付款证据。
  Rework preparation is explicit and refresh is read-only. Existing B components render recovery controls. Updated recovery screenshots, 38 captures, video/GIFs and manifests; 174 layout and 26 interaction checks pass as synthetic source previews, not device/payment evidence.
- 生产客户端恢复与原生DB测试覆盖未知写/重启、明确授权、账号与迟到响应隔离、存储失败、收银冲突、版本草稿、BUSY、取消竞态和原凭据。上传ACK队列、字段级比较及真实授权/设备仍未闭合；整体目标继续，不部署或启售。
  Production-client and native-DB regressions cover lost acknowledgements/restart, explicit authorization, account/stale-response isolation, storage failures, checkout conflicts, draft versions, busy receipts and cancellation races. Upload acknowledgement queues, field-level comparison and live authorization/devices remain open; no deployment or sales.

### 2026-12-02 — R006一次受限修复与独立复验 / One bounded repair and independent revalidation

- 前向0014新增Worker专用强制RLS修复意图；每Run最多一次，原候选/反馈先封存回读，身份/摘要不可变、终态不回退、清理后不复活。反馈仅包含有限问题代码和原候选字段标识，不存资料值。
  Forward migration 0014 adds worker-only RLS repair intents: one per Run, immutable identity/digests, sealed private input files, monotone terminal states and no post-purge revival. Feedback includes bounded codes and original field identifiers rather than source values.
- 仅对机械证据/规范化元数据问题修复，保留原规范、记录ID/条数/去向、raw/typed事实、非目标字段、原证据/范围及用户决定。Host再次独立核规则/证据/转换，失败不继续循环、不发布结果，沿用原单失败/退款。
  Only mechanical evidence/normalization metadata is repairable. Original schema, records, facts, untouched fields, evidence/scope and confirmed decisions are conserved. Host independently revalidates; failed repairs never loop or publish and use original-order failure/refund handling.
- REPAIR沿用原线程、实付权益和剩余累计预算；Host阶段按Run递增编号避免跨job冲突。完成修复的检查点恢复只重用原结果，不进行第三次模型调用；普通清理销毁反馈/候选并清除引用。
  Repair reuses the original thread, verified paid rights and remaining cumulative budget. Host stage numbers increase per Run, avoiding cross-job collisions. Completed repair checkpoint recovery reuses results without a third model call; normal cleanup purges files and references.
- 新增修复守恒/Unicode有界性质与原生数据库成功、恶意删改、未修好、撤权、预算耗尽、反馈损坏及发布前故障恢复测试；补按标识索引的证据守恒与发布事务内原权益/到期/待对账加锁复核；真实模型/语义质量/生产隔离与设备证据仍OPEN，整体继续，不部署或启售。
  Added bounded conservation/string properties and native-DB success, malicious mutation, no-fix, revoked-rights, exhausted-budget, damaged-feedback and publication-fault tests. Added indexed evidence conservation and locked publication-time rights/expiry/reconciliation rechecks. Live model/semantic quality, production isolation and device evidence remain open; no deployment or sales activation.

### 2026-12-01 — R005双检查点与原预算恢复 / Dual checkpoints and original-budget recovery

- 已完成turn封存线程文件、工作区/代码/原候选、原件及输入/运行版本；受检文件有数量、深度和字节预算，拒绝链接/特殊文件/硬链接和篡改。先同步文件、再以原job/fence登记DB；正常续作前核原线程/文件，同作业恢复只复用原结果，不重调模型或重复模型结算。
  Seal completed turns with exact thread/workspace/source inventories and original scope/runtime identities. Bounded scans reject links, unsupported files and tampering. Durable files precede fenced DB registration; normal continuation verifies the original thread/files, while same-job recovery reuses the original result without another model call or duplicate model settlement.
- Host封存、独立验收、恢复和发布单独计入原累计预算；原子转移预留、发布事务内核预算/结算，失联旧Host阶段仅更高fence接管后保守wall上界估算并标LOST/estimated，额度不重置。完整检查点后的明确临时错误最多自动恢复一次，诊断回调异常不阻断失败落库/清理。
  Host sealing, validation, recovery and publication consume the original cumulative budget. Reservations transfer atomically and settlement gates publication; fenced abandoned stages use conservative estimated wall-time bounds, never a reset. One automatic retry is allowed only after a committed complete checkpoint; diagnostic callbacks cannot suppress durable failure handling.
- 10项文件专项与原生DB覆盖发布前中断接管、同一模型turn、正常初始化/分析/调整、缺检查点拒绝、预算耗尽/幂等/失联结算和清理；早期源码类型/测试SQL夹具失败保留，不放宽约束。
  File-boundary cases and native-DB regressions cover pre-publication interruption, one model turn, normal bootstrap/analysis/adjustment, missing-checkpoint refusal, budget exhaustion/idempotency/lost-stage settlement and cleanup. Early type/SQL-fixture failures remain recorded without weaker constraints.
- G12仍为已完成turn恢复的本地验证子集；G11修复循环、真实Codex线程布局/Linux cgroup/fsync/硬停止及完整故障验收未关闭。前端未改，未部署、启售或调用真实模型/资金。
  G12 remains a locally verified completed-turn subset. G11 repair, live Codex layout, Linux cgroup/fsync/hard-stop and full fault acceptance remain open. No frontend change, deployment, sales activation, live model or real funds.

### 2026-12-01 — R004脱敏元记录与安全错误投影 / Content-free execution observations

- 受控工具先持久RUNNING再调用并记录终态，仅每turn私有HMAC摘要/大小/耗时；原job/fence与turn锁保护进度事件、最小开始/结束审计，元记录失败或调用/大小超限阻断最终交付。中断和清理保留UNKNOWN，不自动重放工具。
  Persisted start/terminal tool metadata and bounded progress under original job/fence and turn locks. Per-turn keyed digests omit bodies and secrets. Persistence failure and budget violations prevent final delivery; interrupted tools remain UNKNOWN without automatic replay.
- 新增同owner/活跃账号进度分页、固定代码白名单过滤；后端错误保留具体部分当前版本/UUID操作引用与固定字段提示，不透传正文/SQL/任意details。独立实现合同与生成器不修改冻结56接口。
  Added owner-scoped progress pagination and fixed-code filtering; safe errors retain partial versions and UUID operation references without raw diagnostic/body leakage. Additive schemas do not rewrite the frozen 56-operation API.
- 新增工具记录/错误合同专项及DB重放、终态、跨账号、事件上限反例；两次新增夹具错误（字段名及必填job/attempt/fence）修正并留档，不放宽业务断言/数据库约束。
  Added tool/error cases and native-DB replay, terminal, owner-isolation and event-budget regressions. Two new-fixture errors were corrected and retained, without weakening assertions or database constraints.
- 当前G14/G23仅后端子集，前端持久原意图、显式比较、完整客服访问审计/告警与真实模型/资金/设备验收仍OPEN；整体目标不标完成，不部署或启售。
  G14/G23 cover backend subsets only. Persistent frontend intent recovery, explicit comparison, full operator audits/alerts and live model/payment/device acceptance remain open; the overall goal stays active without deployment or sales.

### 2026-12-01 — R003原运行版本与预算快照 / Original execution and budget snapshots

- 前向0013增加不可变运行快照：会话初始化、确认合同、报价/新收银/生产与Worker分别核对SDK/CLI/隔离/Host/Skill、模型ID/网关及阶段上限；历史旧单不猜填版本，旧001—012不改字节。
  Forward migration 0013 binds immutable session/contract runtime identities and phase limits across confirmation, trade and execution. Historical versions are not guessed; migrations 001–012 remain unchanged.
- 原实付纠错、累计预算预留/消费和展示按原预算根合同取值，不读取当前配置替代旧单；新增安装字节、变更拒绝、敏感字段拒绝、缺历史快照及预算性质回归。
  Paid corrections, reservations, consumption and displayed limits use the original budget root rather than current configuration. Added identity, metadata, missing-history and bounded-budget regressions.
- 类型、17文件/120测试、后端与双小程序源码构建退出0；模型/支付仍为显式合成夹具，未部署或启售。远端同名模型/完整工具依赖、检查点和故障恢复继续待验，整体目标进行中。
  Types, 120 cases across 17 files, server and both native-source builds exit successfully. Models/payment remain explicit fixtures; no deployment or sales activation. Remote behavior, full environment, checkpoint and recovery acceptance remain open.

### 2026-12-01 — R002来源账本与交付v2 / Field lineage and artifacts v2

- 新增实现清单v2，冻结v1保留；九文件名称、旧三份数据页及规范JSON协议不改，补空白主表、稳定记录/行/字段状态映射及来源/问题/排除审计附表。独立回读拒绝附表、字段来源、分数坐标与六维报告篡改及新版降级；旧版仅显式兼容读取。
  Added an implementation v2 manifest while preserving frozen v1, the nine filenames, existing data sheets and schema protocol. Empty templates, stable row/field state mapping and audit sheets are independently checked, including geometry, source metadata, report tampering and downgrade rejection.
- 发布事务写已有SOURCE_TO_RECORD关系与机械采用去向，主动删除清除新增投影；有限关系预算超限拒绝而非截断。六维报告明确语义适合性尚未独立评估，不伪造拆合关系或真实召回结论。
  Persisted mechanical source-to-record and usage relationships with privacy purging and bounded fanout; semantic fitness/recall remain explicitly unassessed rather than falsely certified.
- 为Windows一次性原生测试集群使用项目内pg_ctl和确切data目录，客户端关闭后immediate stop避免遗留I/O worker，initdb只跳过初始同步，运行中fsync和原断言/限时不变。此前快关闭检查点超过30秒、全量初始化120秒超时分别保留失败；临时集群不作为生产耐久/恢复证据。
  Windows disposable test clusters now use owned-directory pg_ctl and immediate stop after clients close; bootstrap alone skips initial sync. Runtime fsync and existing assertions/deadlines remain unchanged. Earlier shutdown and initialization failures are retained, not reclassified as passes or production durability evidence.
- G08/G09/G10/G31继续按已实现/本地验证/真实验收分层，整体目标仍进行中；没有真实模型、资金、真机、部署或收费开关变更。
  G08/G09/G10/G31 retain separate code/local/real-acceptance states. The overall goal remains active with no live model, money, device, deployment or charging change.

### 2026-12-01 — R001可信验收边界 / Trusted validation boundaries

- 校验实际Unicode字符区间、可信来源坐标与摘录；对有限版本化规范化规则独立重算，未知或错值转待核，数值直接提取也核对原文字。
  Validate Unicode-codepoint ranges and trusted coordinates; independently recompute finite normalization and verify direct numeric extraction. Unknown or changed facts require review.
- 保留未批准排除记录；合法可选缺失不一律阻断，必填且可空需明确顶层条件，未知条件不放行。Host发送新版验收合同，导出标记验证器v2；冻结基线不改。
  Retain unapproved exclusions; allow legitimate optional missing fields while requiring explicit conditions for nullable required fields. The Host sends a v2 validation contract; frozen baselines are preserved.
- 新增17项边界回归与有界Unicode/数值性质检查；97单元及独立类型/后端/双端构建通过。早期105项混合回归报告通过但命令未正常收尾，停止所属作业树并记录限制，不升为完整PASS。
  Added 17 boundary cases and bounded Unicode/numeric properties. 97 unit cases and independent type/server/native-source builds pass. An earlier 105-case mixed run reported passes but failed to settle; its owned tree was stopped and the full command is not marked PASS.
- 持续构建目标保持进行中；未进行真实模型/付款/真机或部署，G03完整批准排除流程及其余台账继续开放。
  Continuous implementation remains in progress; live models, payments, devices and deployment are not accepted. Full approved exclusion and all remaining ledger items stay open.

### 2026-12-01 — 未完成内容与代码缺口盘点 / Open-work inventory

- 新增42项功能及66项原开发任务的独立现状映射，整理37项源码/合同缺口、15项真实接入/验收待办、责任岗位、完成条件和依赖顺序；保留冻结历史清单。
  Added a dated mapping of all 42 functional requirements and 66 original tasks, with 37 source/contract gaps, 15 external/acceptance items, role owners, exit criteria and dependencies; frozen history is unchanged.
- 以五个合成纯函数样例留存验证器边界观察，并提供只读重放脚本；没有业务修复、真实模型/支付、数据库/浏览器测试、部署或收费开关变更。
  Retained five synthetic pure-function observations and a read-only replay script. No business fixes, live model/payment, database/browser test, deployment or charging-gate change is included.
- 同步双语README与文档导航；报告明确历史89测试与240计划不能直接等价，不声称穷尽所有潜在缺陷或完成独立安全审查。
  Updated bilingual READMEs and navigation, distinguishing 89 historical scoped tests from 240 planned cases without claiming exhaustive defect discovery or an independent security audit.

- 按 B1.0.0 原稿修复共享前端：资料夹正文标题、独立文件/字段卡、真实表头、统一 19 图标、固定操作和图标导航；保留两端 18 页 / 32 组件。
  Aligned the shared frontend with B1.0.0: folder body titles, file/field cards, real table headers, 19 consistent icons, fixed actions and icon navigation; retained 18 pages / 32 components per provider.
- 首页用途和模式跨页保留；同一问题刷新或查看来源返回后保留明确选择；字段表单按需展开保留草稿；结果和领取支持展开全部字段与九文件。
  Preserved in-memory goal/mode across navigation and explicit decisions on refresh/evidence return; added draft-preserving field collapse and expandable complete records/artifacts.
- 新增两端 164 个布局组合与 14 项交互回归、同组报价资料的原稿/修复前/修复后对照；更新 36 页截图、联系表、MP4、GIF、双语说明和来源摘要。
  Added 164 layout cases, 14 interaction regressions and reference/before/after comparisons using the same synthetic quotation fixture; refreshed 36 page captures, contact sheets, MP4/GIFs, bilingual guides and source hashes.
- 检查仍区分源码、夹具、浏览器与真实平台验收；未部署，未调用 Docker/WSL，未改动冻结原稿或历史哈希。
  Kept source/fixture/browser checks separate from native/live acceptance. No deployment, Docker/WSL, frozen-reference edits or historical hash rewrites.

[还原与验收说明 / Fidelity record](docs/实施/B方案前端还原与验收.md)

## 0.1.0 — 2026-10-28

### 源码 / Source

- 交付支付宝、抖音各 18 页、32 组件及共享原生源码、TypeScript API / Worker、官方 Codex SDK Agent、文档工具、Ubuntu 原生隔离启动器、12 个 SQL 迁移与测试。
  Delivered shared native source and 18 pages / 32 components per platform, TypeScript API / Worker, official Codex SDK Agent, document tools, native Ubuntu launcher, twelve migrations and tests.
- 固定“先会话完整预载 → 提交 → Agent → 用户确认 → 估费 → 实付批量 → 保存结果后销毁任务环境”；结果持续保留，关闭环境不复活。
  Enforced full session preload before input, Agent analysis, user confirmation, quotation, verified paid production and runtime destruction after durable results; results persist and closed runtimes never resume.
- 两种规范模式、独立证据验收、九文件结果、订单/退款、再加工、原单纠错、私有规范、授权和主动删除均具有源码实现与夹具验证；外部真实集成仍待验收。
  Implemented both schema modes, independent evidence validation, nine-file results, orders/refunds, rework, original-order correction, private schemas, consent and deletion with fixture validation; live integrations remain unverified.

### 仓库与展示 / Repository and presentation

- 新建指定 Git 仓库，补齐中英 README、文档导航、技术决策、贡献规则、持续同步规则和本轮验证记录。
  Initialized the requested Git repository with bilingual READMEs, documentation navigation, decisions, contribution and synchronization rules, and handoff evidence.
- 保留 B 定型稿和全部冻结基线，原 README / AGENTS 按原字节归档；基线核验只对这两个入口解析历史快照，不改写旧清单。
  Preserved B design assets and frozen baselines; archived original README / AGENTS bytes and resolved those two baseline entries through their snapshots without rewriting historical manifests.
- 基于真实页面模板、组件和控制器制作两端 36 页截图、桌面总览、联系表、MP4、流程及来源依据 GIF，并提供复现脚本和 SHA-256 清单。
  Captured 36 source-page screenshots, desktop overviews, contact sheets, MP4 and workflow/evidence GIFs with reproducible scripts and SHA-256 manifests.
- 所有展示标识合成资料与模拟状态；没有真实模型、支付、真机或 Ubuntu 清理验收，不进行部署，不调用 Docker / WSL。
  Labeled all media as synthetic source previews; no live model, payments, native devices or Ubuntu cleanup acceptance, no deployment and no Docker / WSL use.

详细检查与边界见 [仓库验证](docs/repository-verification.md) 及 [源码交付记录](docs/实施/验证与交付记录.md)。See the verification records for executed checks and limits.
