# B 方案前端还原与验收 / B design fidelity

> 2026-11-01 品牌更新：当前源码采用用户定稿 **「词元拾序」+ 06 折纸归档**，通过独立品牌版本叠加在 B1.0.0 上；原始冻结设计及下述 2026-10-28 还原记录不改写。当前[验收记录](验证记录/ui-design-fidelity-2026-11-01.json)与[品牌规范](../brand/README.md)单列。The approved name/logo is a later source overlay; the original fidelity decision below remains historical.

本轮解决初始源码布局与选定稿偏离的问题。视觉目标仍是冻结的 **P07-DS-B1.0.0 青绿资料夹**，没有重做品牌或替换设计方向。业务继续采用七步流程和 v3.2 生命周期。

This revision brings the initial frontend closer to the retained B design. It preserves the frozen visual direction and the seven-step v3.2 lifecycle.

[三页更新总览](../media/design-review/after-board.png) · [首页对照](../media/design-review/comparison-MP01.png) · [规范对照](../media/design-review/comparison-MP06.png) · [问题对照](../media/design-review/comparison-MP10.png) · [机器验收记录](验证记录/ui-design-fidelity-2026-10-28.json)

## 2026-12-02 R007恢复状态更新 / Recovery-state update

在原B组件和布局中补未知提交/授权失效提示，隐藏业务写按钮，提供明确查询、停止未提交原请求和核对后重读入口。MP10再加工准备由隐式刷新改明确按钮，仍不代选用户决定。最新[设计收据](<验证记录/ui-design-fidelity-2026-12-02.json>)覆盖174布局场景/26交互；新增[未知提交](<../media/design-review/MP02-alipay-recovery-unknown.png>)与[授权失效](<../media/design-review/MP02-douyin-recovery-auth_required.png>)截图、流程MP4/GIF及清单已重采。原始还原和历史收据保留，不把合成预览称真机或像素一致率。

## 2026-12-02 R008逐文件恢复 / Per-file recovery

沿用B组件，首页/资料/规范页增加原upload状态卡：明确核对回执、选择同摘要原文件续传、完成并加入范围、放弃未完成上传。已接收不重传、BUSY不当失败、损坏已完成原件不提供放弃动作。最新[独立设计收据](<验证记录/ui-design-fidelity-2026-12-02-R008.json>)覆盖190布局场景/44交互，[待完成](<../media/design-review/MP02-alipay-upload-received.png>)与[待续传](<../media/design-review/MP02-douyin-upload-issued.png>)截图、录屏/GIF和媒体清单已更新；R007与冻结设计历史证据不改写。所有演示均为合成资料预览，不代表真实平台文件权限或设备网络验收。

## 2026-12-02 R009当前收银准入 / Current checkout admission

MP04/MP16基于服务端当前CHECKOUT提示与重新读取的原单显示收银入口，撤证/到期时展示B能力提示，保留查询原单、退款/售后，不引导跨平台收费。初次设计检查定位并修复MP04沿用旧订单动作，未放宽检查。[独立R009收据](<验证记录/ui-design-fidelity-2026-12-02-R009.json>)覆盖198布局场景/52交互，[支付宝撤证](<../media/design-review/MP16-alipay-trade-revoked.png>)、[抖音撤证](<../media/design-review/MP16-douyin-trade-revoked.png>)截图及录屏/GIF和清单均重采。预览仍是合成资格与订单，不代表平台资金或实际撤销验收；先前收据和冻结原稿不改写。

## 2026-12-02 R010有界文本格式 / Bounded text formats

MP07在原字段B组件中增加整值格式和长度预算，未设/已有/长格式均可阅读；折叠保留草稿，切换非文本前须明确清除，不静默丢约束。[R010设计收据](<验证记录/ui-design-fidelity-2026-12-02-R010.json>)覆盖204布局场景/62交互，[支付宝编辑](<../media/design-review/MP07-alipay-text-format.png>)与[抖音编辑](<../media/design-review/MP07-douyin-text-format.png>)截图、录屏/GIF与清单已更新。初次新夹具在真实页面完成加载前取draft报错，修正有界等待而非绕过控制器；历史收据不改。所有媒体为明确合成预览，不称模型、真机输入或性能验收。

## 2026-12-02 R011批准计算 / Approved calculations

MP06在采用前完整展示派生／条件默认、批准说明与舍入；MP07折叠表单明确选择依赖、运算、条件、常量、完整缺失摘录和理由，收起保留草稿；替换／移除需确认，删除被依赖字段或切换已有规则目标类型不静默丢定义。[R011设计收据](<验证记录/ui-design-fidelity-2026-12-02-R011.json>)覆盖210布局场景／70交互，新增[支付宝批准](<../media/design-review/MP06-alipay-calculation-approval.png>)、[支付宝派生](<../media/design-review/MP07-alipay-calculation-derive.png>)、[抖音默认](<../media/design-review/MP07-douyin-calculation-default.png>)与录屏/GIF，媒体总计74项。首次启动导航超时未测到场景，保留失败；后续截图复查发现未注册规则组件，原210／70仅检查内存投影不足以证明实际展示。现改用已注册B组件，构建／预览拒绝未知组件，原生模板回归检查每个组件注册，最终设计回归核对DOM中的两条完整规则正文与批准说明后复验通过。合成预览不作模型、真机、键盘或最大规模性能证据，旧收据不改。

## 2026-12-02 R012规范差异 / Full definition comparisons

MP06用原B组件展示完整字段／全局前后定义，明确原／新用途、样本／预计条数和未知全量影响；默认禁用采用，主动确认当前差异后才可提交，刷新新摘要重置确认。MP07明确用途调整与字段草稿分开，取消／版本冲突保留输入。新[设计收据](<验证记录/ui-design-fidelity-2026-12-02-R012.json>)含222布局／86交互，覆盖标准／长字段／空样本和展开定义；检查实际DOM完整文字，不只检查内存。新增[支付宝差异](<../media/design-review/MP06-alipay-schema-change.png>)／[抖音差异](<../media/design-review/MP06-douyin-schema-change.png>)、录屏/GIF／76项媒体保持合成边界。不是原生输入法、最大规模或真实业务验收，旧收据和冻结原稿保留。

## 2026-12-02 R013原单过期 / Original-order expiry

MP04／MP16分别展示7类原单恢复状态、报价／环境期限、未知只查与晚付解释；只有服务端当前许可显示明确重确认入口，取消／冲突不丢原确认。支付返回后只按原查单RUN动作刷新生产入口，客户端success不授权。新[设计收据](<验证记录/ui-design-fidelity-2026-12-02-R013.json>)250布局／114交互核验实际正文、控件和无新收银；[支付宝可恢复](<../media/design-review/MP16-alipay-order-expiry-reconfirm_available.png>)／[抖音只查原单](<../media/design-review/MP16-douyin-order-expiry-query_original.png>)等6张新状态图与录屏为合成源码预览。初次媒体因canRun刷新缺口未完成，修复并补实际动作回归后重新采集；不将合成平台状态当真实付款／退款、关单或真机验收，旧收据不改。

## 2026-12-02 R014私有规范历史 / Private schema history

MP14分页历史、指定旧版完整字段／全局规则、独立副本名称与明确复制；MP03先选版再分别同意／应用到本次任务，未就绪须明确新建完整会话，重开读取已应用快照；MP17单列未来复用同意撤回。停止复用与主动隐私删除分别提示。首版截图满屏JSON／中段滚动，改为完整可读定义并重新定位采集，未删规则或将样本当事实。

[本轮设计收据](<验证记录/ui-design-fidelity-2026-12-02-R014.json>)270布局／150交互实际核对每字段／全局定义、明确应用、独立复制；[支付宝](<../media/design-review/MP14-alipay-private-history.png>)／[抖音](<../media/design-review/MP14-douyin-private-history.png>)为同源码合成预览，真机、输入法、屏幕阅读器和实际模型适用性仍待验，旧收据不改。

## 2026-12-03 R016记录搜索与选列 / Record search and explicit columns

MP08增加字面搜索、独立搜索字段／记录状态草稿、明确应用及可取消选列；匹配数、已显示数与原批次总数分别呈现，隐藏列不缩小搜索。页码／结果／账号改变不混旧回执，问题详情按精确record直达，不加载1000条原图。

[最终收据](<验证记录/ui-design-fidelity-2026-12-03-R016.json>)284布局／170交互核实际匹配计数、草稿翻页、选列取消、全部分页无重复。新增[搜索结果](<../media/design-review/MP08-alipay-record-query-search.png>)、[明确选列](<../media/design-review/MP08-douyin-record-query-columns.png>)等6张双端图及录屏仅为同源码合成预览；原生输入法、真机／辅助功能、完整规模和批量决定仍待验，旧收据不改。

## 2026-12-03 R017完整范围批量决定 / Whole-query bulk decisions

MP08按已应用查询打开同类问题面板：明确选字段／问题与补值或保留待确认，先完整准备新会话，再看匹配／可处理／例外条数和样本边界。例外承认与原生确认分别操作，零可处理不可提交，取消不发决定；改筛选／选列／补值或hide清旧批准。确认只安排新七步流程，不直接生产或改原结果。

[最终设计收据](<验证记录/ui-design-fidelity-2026-12-03-R017.json>)300布局／192交互，实际核对等待初始化、未确认／已确认例外、零资格、取消与新流程跳转。新增[支付宝完整影响](<../media/design-review/MP08-alipay-bulk-standard.png>)、[抖音明确承认](<../media/design-review/MP08-douyin-bulk-acknowledged.png>)等6图及录屏属合成源码预览；真机／输入法／辅助功能、真实再加工和完整规模接受仍待验，不改旧收据。

## 2026-12-03 R018范围问题复核 / Fieldless scope recheck

MP09原无字段问题增加“提出范围复核”，MP10区分规则、同键组与整批条数：完整影响数与最多5条样本分开，原规则可完整展开，复核说明不预填。新会话完整就绪后预览，明确承认原问题开放／原结果不变，再原生确认新分析。改说明、hide／版本／账号变化失效；恢复仍先用原规范，不直接改事实／删行／放宽规则。

[最终收据](<验证记录/ui-design-fidelity-2026-12-03-R018.json>)344布局／242交互涵盖三类入口、完整影响、规则展开、等待就绪、取消和新流程跳转，新增[规则复核](<../media/design-review/MP10-alipay-review-record_rule.png>)、[整批复核](<../media/design-review/MP10-douyin-review-batch_count.png>)等6张图与媒体仅为同源码合成预览。真机／输入法／辅助功能、真实再加工及全规模接受仍待验，旧收据保持。

## 2026-12-13 R024 资料另计 / Independent occurrences

MP02 沿用 B-C06 白底逐项列表。原资料下面的“另计一次”先展示份数变化和费用影响，“取消”不写入，“确认另计”才提交。新项标出原资料序号。窄屏核对确认区与分析按钮，375 px 核对另计后列表。两端在浏览器适配层通过 362 个布局场景和 266 项交互检查，含重贴、预览、取消、确认和单项移除。[支付宝](<../media/design-review/MP02-alipay-independent-event.png>) · [抖音](<../media/design-review/MP02-douyin-independent-event.png>) · [设计收据](<验证记录/ui-design-fidelity-2026-12-13-R024.json>)。仅合成资料，真机未验。

## 2026-12-03 R021多笔退款汇总 / Multi-refund overview

MP16在原B组件中增加独立原单位退款摘要：已退／未决占额／剩余可退与各请求状态条数分开，部分success不标整单完成，未知仍保留占额；未实付显示待实付核对，矛盾显示待对账不猜余额。退款按钮服从原服务端action与合法摘要，刷新失败清旧许可，明确确认／取消仍分别处理。

[最终设计收据](<验证记录/ui-design-fidelity-2026-12-03-R021.json>)覆盖358布局／256交互，新增[部分已退](<../media/design-review/MP16-alipay-refund-partial.png>)、[未知占额](<../media/design-review/MP16-douyin-refund-unknown.png>)和[待核对](<../media/design-review/MP16-alipay-refund-unverified.png>)等6张图，截图／录屏／GIF按最终源码重采。旧收据保留历史，不改B原稿，不把合成平台／订单／退款展示称真实资金或真机验收。The actual native template/controller uses an additive refund summary with exact amounts and per-request counts; synthetic source captures are not live refund or native-device acceptance.

## 设计依据与取舍 / Reference and decisions

- 原图：[B-selected-board.png](../../assets/design/b-jade-folders/v1.0.0/reference/B-selected-board.png)，以及 MP01 / MP06 / MP10 三张裁片。
- 尺度、颜色、布局与状态：[视觉规范](../设计定型/B-青绿资料夹-v1.0.0/01-视觉规范与设计变量.md)、[组件规范](../设计定型/B-青绿资料夹-v1.0.0/02-组件与交互状态.md)、[页面规范](../设计定型/B-青绿资料夹-v1.0.0/03-18页面定型规格.md)。这些文件及原稿均保持原字节；不以更新历史哈希消除差异。
- 原图为生成式设计参照，设备比例、示例内容与当前业务状态不完全相同。遵循定型后的 16 px 内容边距、24/34 主标题、18/26 章节标题、16/24 正文、12/18 注释、48 px 最小触控与 52 px 常用按钮；不通过整体缩放挤小文字与触控。
- 保留白色阅读区、淡青绿背景、主色 `#17745E`、无文字资料夹页签、细边框与统一图标。来源链接使用定型规范的绿色。导航栏与宿主胶囊仍由原生平台负责，预览中的系统栏只是文档外壳。
- 对原稿的必要交互修正：Session 就绪后才显示输入；问题决定初始不预选；先预览修改影响再确认；状态和已读范围来自数据；不存在的信息不编造时间、字段或百分比。

Reference images are illustrative rather than pixel goldens. The frozen logical scale and accessibility limits take precedence over stretching images into another viewport. Native chrome, device fonts and keyboards require later device verification. The original image's preselected decision is intentionally replaced by explicit user choice.

## 已修复的主要差异 / Main corrections

| 区域 / Area | 原问题 / Before | 当前行为 / After |
| --- | --- | --- |
| 资料夹 | 标题放进绿色页签，间距大 | 页签仅装饰，标题在正文，单页最多一个主资料夹 |
| 首页 | 两行标题、大状态块，目标输入易被底栏遮住 | 单行标题、紧凑说明、三份资料卡、两种规范选择、用途输入、固定检查按钮 |
| 文件卡 | 平铺文字，无图标 | 独立圆角边框、文件图标、名称与真实大小/状态；清空需确认并按最新版本逐项移除 |
| 推荐规范 | 所有字段平铺，缺少真正表头 | 规范摘要、三种代表字段卡、全部字段入口、有表头的四列表格与待补色块 |
| 问题详情 | 只显示问题文本、原始字段 ID 与纵向按钮 | 实际记录身份、问题字段、关键事实、来源卡、明确选项、分阶段固定操作 |
| 底部 | 文本导航、选中顶线，操作在正文中 | 同套图标与文字；首页操作及导航组成同一个固定容器，随内容高度排列 |
| 字段编辑 | 全部表单长铺 | 字段卡按需展开；收起保留未提交草稿；输入增加可访问名称 |
| 结果与领取 | 所有字段/九文件同时长铺 | 记录先显示五个关键字段，可展开全部；三个常用文件优先，其余六个可展开 |
| 跨页输入 | 首页用途、规范模式可能丢失 | 仅内存保存草稿，建立任务时传递，清理草稿时清空，不把正文放进设备存储 |
| 查看来源后返回 | 预览返回首页；刷新会重置决定 | 文档预览模拟原生页面栈；产品控制器刷新同一问题时保留用户选择 |

## 18 页覆盖 / Page coverage

| 页面 | 本轮落点 / Changes |
| --- | --- |
| MP01 首页 | 主标题、文件资料夹、两种模式、用途、合并固定底栏 |
| MP02 资料清单 | 文件卡与图标、输入标签、能力说明、原有移除/提交门禁 |
| MP03 规范输入 | 白色规范卡、字段层级、受限文件能力与已有规范入口 |
| MP04 预检报价 | 统一范围、报价、确认和告知卡；整数原单位、实付门禁保留 |
| MP05 进度 | 阶段卡与实际状态；不增加虚假百分比 |
| MP06 推荐规范 | 紧凑资料夹、字段示例、表头、小样、双按钮固定栏 |
| MP07 字段编辑 | 可收起字段、规则区、紧凑按钮组、保留草稿 |
| MP08 结果概览 | 记录卡、关键字段与全部字段展开、去向统计与问题入口 |
| MP09 问题列表 | 筛选、状态卡、问题卡、明确处理入口 |
| MP10 问题详情 | 真实记录上下文、保留依据、初始未选择、固定分阶段操作 |
| MP11 来源依据 | 完整摘录、定位与原件已清理说明 |
| MP12 结果领取 | 三个常用文件、其余六项展开、逐文件领取与规范另存 |
| MP13 任务列表 | 可继续的任务卡和统一图标导航 |
| MP14 我的规范 | 目录卡、搜索标签、版本与私有状态 |
| MP15 我的 | 订单卡、隐私/售后入口、图标导航 |
| MP16 订单详情 | 付款/履约/退款层级、原单位金额、原因标签 |
| MP17 隐私管理 | 用途、处理方、保存与删除卡；危险动作保持独立 |
| MP18 帮助售后 | 问题表单、明确标签、默认关闭的内容访问授权 |

两端由同一组件、模板、控制器生成，仍为每端 18 页、32 个注册组件。32 个组件均通过共享主题更新：C01 框架；C02 资料夹；C03 标题；C04–05 按钮/图标操作；C06–08 资料/模式/输入；C09–10 报价/进度；C11–15 规范/字段/编辑/记录/表格；C16–18 状态/依据/决定；C19–20 操作/导航；C21–24 任务/模板/文件/订单；C25–28 确认/反馈/隐私/消息；C29–32 筛选/来源预览/能力/版本警告。

## 源码和资产 / Source and assets

| 入口 | 职责 |
| --- | --- |
| `miniapp/src/theme.css` | 冻结色值、字号、间距、白色卡片、布局、固定栏与安全区 |
| `miniapp/src/components.js` | 32 个原生组件；可点击字段卡、资料夹和依据结构 |
| `miniapp/src/presentation.js` | 只读显示模型、类型/大小说明、真实记录身份；不回写规范事实 |
| `miniapp/src/navigation.js` | 两端构建和文档预览共用图标导航与标题映射 |
| `miniapp/src/assets/icons` | 19 个原创同系列图标，SVG 原稿及 4 倍 PNG；PNG 用于未实测的宿主 SVG 兼容性 |
| `scripts/build-miniapps.ts` | 生成原生工程、图标与逐文件摘要；不部署 |
| `docs/preview` | 同一源码的浏览器文档适配，仅使用合成资料 |

图标统一采用 24 单位画布、1.75 线宽、圆角线帽；底部选中态采用同系列实心版。没有外部图标 CDN 或新增框架。Taro 迁移不属于本次范围。

## 验收与复现 / Verification and reproduction

```bash
npm run build:miniapps
npm run design:audit
npm run docs:capture
npm run docs:media
npm run docs:verify
```

`design:audit` 覆盖两端 × 18 页 × 320/375/390/430 四种宽度，并补充三页报价场景、135% 文字模拟、横屏、长文件名、长字段及错误展示。检查整页溢出、48 px 触控、图标读取、主资料夹数量、16 px 边距、操作/导航重叠、页末控件可达及首页关键输入遮挡。

交互回归另检查用途/模式跨页、问题不代选、来源返回保留选择、字段收起保留草稿、九文件全部可达、记录全部字段可达及较短视口下用途输入可聚焦。每次运行自动关闭自己的页面、上下文、浏览器和临时服务，包括失败路径。

`design:before` 从 Git 初始提交 `a9d9699` 只读构建旧前端，使用与当前相同的合成报价场景采集三页，保存到媒体目录；不切换工作区。对照图保留参照图宽高比，仅对预览去掉文档标识/模拟状态栏以对齐原生导航起点，不拉伸、不计算虚假的像素一致率。普通媒体重建直接使用已版本化的修复前截图，无需历史构建。

These are source-layout and fixture interaction checks. The report identifies each viewport and scenario and records source hashes. It is **not** native Alipay/Douyin, real keyboard, system Dynamic Type, dark-theme, live Codex/payment or Ubuntu acceptance. The B light theme is the current target. Device fonts, native component isolation, actual safe areas, image compatibility and keyboard avoidance remain NOT_RUN until the dedicated platform credentials/devices are available. No deployment, Docker or WSL is performed.
