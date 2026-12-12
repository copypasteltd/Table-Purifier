# 截图、录屏与 GIF / Screenshots, recordings and GIFs

[中文项目说明](../../README.md) · [English guide](../../README.en.md) · [复现 / Reproduce](../preview/README.md) · [摘要 / Manifest](manifest.json)

**所有媒体均为实际页面源码的浏览器文档预览，资料及模型、报价、付款、生产和清理状态为合成夹具。不是原生设备、真实 Codex、真实资金或 Ubuntu 清理验收。** 所有截图顶部带预览标识，录屏侧栏持续展示真实性边界。金额只作交互展示，不是产品定价。

**All media show a browser adapter rendering actual native page source with synthetic fixtures. They are not native-device captures or live model/payment/Ubuntu-cleanup acceptance.** Screenshots carry a preview label; the recording shows its boundaries throughout. Demo amounts are not service prices.

当前媒体已按 **2026-11-01「词元拾序」与 06 折纸归档**重采；[当前品牌规范](../brand/README.md)。历史 B 原稿、初始源码截图与 2026-10-31 服务器部署截图仍保留旧名称，作为各自时间点的证据。Current source media uses the approved brand; reference/before/deployment evidence remains historical.

## B 方案对照 / B design comparison

![当前三页源码预览 / Current source screens](design-review/after-board.png)

| 页面 / Page | 原稿、修复前、修复后 / Reference, before, after | 支付宝 / Alipay | 抖音 / Douyin |
| --- | --- | --- | --- |
| 首页 / Home | [对照](design-review/comparison-MP01.png) | [375 px](design-review/alipay-MP01.png) | [375 px](design-review/douyin-MP01.png) |
| 推荐规范 / Schema | [对照](design-review/comparison-MP06.png) | [375 px](design-review/alipay-MP06.png) | [375 px](design-review/douyin-MP06.png) |
| 问题详情 / Issue | [对照](design-review/comparison-MP10.png) | [375 px](design-review/alipay-MP10.png) | [375 px](design-review/douyin-MP10.png) |

修复前由初始提交 `a9d9699` 的真实模板、组件、控制器和主题只读构建，采用与修复后相同的合成报价资料。对照仅统一宽度并去掉预览标识/模拟状态栏，保留原稿宽高比，不作为像素评分。另有三张历史源码截图及三张对照图，所有摘要均纳入 manifest。详见 [逐页修复说明与验收](../实施/B方案前端还原与验收.md)。

Before captures use the actual initial source with the same synthetic quotation fixture as the after captures. Reference aspect ratios are preserved; comparisons do not claim pixel equivalence or native-device acceptance. All additional images are included in the media manifest.

## 多笔退款原单位摘要 / Original-unit refund summaries

| 合成场景 / Synthetic state | 支付宝 / Alipay | 抖音 / Douyin |
| --- | --- | --- |
| 部分已退，非整单 / Partial, not full | [原生源码预览](<design-review/MP16-alipay-refund-partial.png>) | [原生源码预览](<design-review/MP16-douyin-refund-partial.png>) |
| 仍有未知占额 / Unresolved original reservation | [原生源码预览](<design-review/MP16-alipay-refund-unknown.png>) | [原生源码预览](<design-review/MP16-douyin-refund-unknown.png>) |
| 记录待核对，不猜余额 / Reconciliation required | [原生源码预览](<design-review/MP16-alipay-refund-unverified.png>) | [原生源码预览](<design-review/MP16-douyin-refund-unverified.png>) |

R021保持原B样式，以原单位和请求条数解释已退／占额／余额，录屏追加三种状态；不是平台真实退款凭证或真机截图。[实现与边界](<../实施/多笔退款汇总与金额守恒.md>) · [最终设计核验](<../实施/验证记录/ui-design-fidelity-2026-12-03-R021.json>)。All original-order amounts, statuses and callbacks shown here are explicit synthetic fixtures.

## 资料另计 / Separate business occurrences

[支付宝资料清单](<design-review/MP02-alipay-independent-event.png>) · [抖音资料清单](<design-review/MP02-douyin-independent-event.png>) · [R024 设计记录](<../实施/验证记录/ui-design-fidelity-2026-12-13-R024.json>)。录屏末段先重复粘贴同一段合成报名内容，再明确确认另一次业务，清单从一份变两份。The final segment demonstrates idempotent reuse followed by an explicitly confirmed second occurrence. No real customer records or devices were used.

## 流程与依据 / Workflow and evidence

![合成流程 GIF / Synthetic workflow](walkthrough.gif)

[完整 MP4 / Full recording](walkthrough.mp4) · [桌面结果总览 / Overview](overview.png) · [规范审阅 / Schema review](schema-desktop.png)

MP4 为无音轨 H.264 / yuv420p / faststart；流程 GIF 加速播放，来源依据 GIF 展示问题定位与后续领取页面。精确尺寸、时长、大小、编码、SHA-256 见 manifest。

MP4 uses H.264 / yuv420p / faststart with no audio. The workflow GIF is accelerated. The evidence GIF shows source tracing and subsequent export navigation. Exact metadata and digests are in the manifest.

![保留的来源依据 / Retained evidence](evidence.gif)

## 关键页面 / Selected pages

<img src="screenshots/alipay/MP01.png" width="215" alt="支付宝首页源码预览 / Alipay source home"> <img src="screenshots/alipay/MP06.png" width="215" alt="推荐规范 / Schema proposal"> <img src="screenshots/douyin/MP08.png" width="215" alt="抖音结果源码预览 / Douyin source results"> <img src="screenshots/douyin/MP12.png" width="215" alt="九文件领取 / Nine-file export">

## 全部 36 页 / All 36 pages

[支付宝 18 页联系表 / Alipay contact sheet](alipay-pages.png) · [抖音 18 页联系表 / Douyin contact sheet](douyin-pages.png)

| 编号 / ID | 页面 / Page | 支付宝 / Alipay | 抖音 / Douyin |
| --- | --- | --- | --- |
| MP01 | 整理首页 / Home | [截图](screenshots/alipay/MP01.png) | [Screenshot](screenshots/douyin/MP01.png) |
| MP02 | 资料清单 / Sources | [截图](screenshots/alipay/MP02.png) | [Screenshot](screenshots/douyin/MP02.png) |
| MP03 | 规范输入 / Schema input | [截图](screenshots/alipay/MP03.png) | [Screenshot](screenshots/douyin/MP03.png) |
| MP04 | 预检与报价 / Plan and quote | [截图](screenshots/alipay/MP04.png) | [Screenshot](screenshots/douyin/MP04.png) |
| MP05 | 处理进度 / Progress | [截图](screenshots/alipay/MP05.png) | [Screenshot](screenshots/douyin/MP05.png) |
| MP06 | 推荐规范 / Schema proposal | [截图](screenshots/alipay/MP06.png) | [Screenshot](screenshots/douyin/MP06.png) |
| MP07 | 字段编辑 / Schema editor | [截图](screenshots/alipay/MP07.png) | [Screenshot](screenshots/douyin/MP07.png) |
| MP08 | 结果概览 / Results | [截图](screenshots/alipay/MP08.png) | [Screenshot](screenshots/douyin/MP08.png) |
| MP09 | 问题列表 / Issues | [截图](screenshots/alipay/MP09.png) | [Screenshot](screenshots/douyin/MP09.png) |
| MP10 | 问题详情 / Issue detail | [截图](screenshots/alipay/MP10.png) | [Screenshot](screenshots/douyin/MP10.png) |
| MP11 | 来源依据 / Evidence | [截图](screenshots/alipay/MP11.png) | [Screenshot](screenshots/douyin/MP11.png) |
| MP12 | 结果领取 / Downloads | [截图](screenshots/alipay/MP12.png) | [Screenshot](screenshots/douyin/MP12.png) |
| MP13 | 任务列表 / Tasks | [截图](screenshots/alipay/MP13.png) | [Screenshot](screenshots/douyin/MP13.png) |
| MP14 | 我的规范 / Private schemas | [截图](screenshots/alipay/MP14.png) | [Screenshot](screenshots/douyin/MP14.png) |
| MP15 | 我的 / Account | [截图](screenshots/alipay/MP15.png) | [Screenshot](screenshots/douyin/MP15.png) |
| MP16 | 订单详情 / Order | [截图](screenshots/alipay/MP16.png) | [Screenshot](screenshots/douyin/MP16.png) |
| MP17 | 隐私管理 / Privacy | [截图](screenshots/alipay/MP17.png) | [Screenshot](screenshots/douyin/MP17.png) |
| MP18 | 帮助售后 / Support | [截图](screenshots/alipay/MP18.png) | [Screenshot](screenshots/douyin/MP18.png) |

每张为 430×920 的源页面视口，长页面可通过本地预览滚动查看；截图不会显示全部滚动内容。源页面文本为当前产品中文，两份 README 和媒体说明均中英提供。

Each capture is a 430×920 viewport; long pages continue below the fold in the local preview. Product UI is Chinese; guides and media explanations are bilingual.

## 来源与验证 / Provenance

- [采集凭据 / Capture receipt](capture-receipt.json)：36 页 + 2 张桌面截图、来源摘要、浏览器资源关闭记录及真实性边界。
- [最终媒体清单 / Final manifest](manifest.json)：包括两张联系表、MP4 和两个 GIF，逐文件大小/摘要与 ffprobe 元数据。
- [验证记录 / Verification](../repository-verification.md)：本轮执行范围；不把预览当作外部验收。

原始 WebM、浏览器二进制和运行日志位于被忽略的项目 runtime，不推送；选定媒体均随源码入 Git。Raw recordings, browser binaries and runtime logs stay ignored; the selected reviewable media are versioned.
