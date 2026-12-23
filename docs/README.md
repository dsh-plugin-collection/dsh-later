# 文档索引

本目录是 `dsh-later` 的文档索引。按「你现在要做什么」查找，不按文件编号。

用户向的安装、用法、配置在仓库根的 [`README.md`](../README.md) / [`README.en.md`](../README.en.md)。

## 我要知道它现在支持什么、验证到什么程度

| 文档 | 内容 |
|---|---|
| [verification.md](./verification.md) | 验证状态与验收对照：跨内核代次结论、逐条证据、剩余边界。**这是「支持 / 不支持」的唯一真相源** |
| [notes/ui-matrix.md](./notes/ui-matrix.md) | UI 面跨内核代次截图矩阵：每代怎么起真 GUI、判什么 |

## 我要改代码

| 文档 | 内容 |
|---|---|
| [architecture.md](./architecture.md) | 总体架构、数据流、调度器、目录结构（树由 `tests/docs-architecture-tree.test.ts` 与 `src/` 双向对齐） |
| [technical/01-architecture-overview.md](./technical/01-architecture-overview.md) | 技术架构总览：包结构、依赖关系、加载顺序、性能预算 |
| [technical/02-data-model.md](./technical/02-data-model.md) | 数据模型：事件日志 Schema + sidecar 存储（路径/格式 v1-v3）+ 投影 `stateVersion: 5` 契约 |
| [technical/03-api-reference.md](./technical/03-api-reference.md) | API 参考：工具 schema、内部函数、时间工具、错误码、跨插件导出面与 facet |
| [design-decisions.md](./design-decisions.md) | 关键设计决策与取舍（source 字段、slash 通道、fork 隔离、注入防护、facet 归属） |
| [notes/dock-stack-contract.md](./notes/dock-stack-contract.md) | dock 栈位置契约：为什么不借邻居私有钩子 |
| [upgrade-0.1.7-runbook.md](./upgrade-0.1.7-runbook.md) | 内核 0.1.5-rc.3 → 0.1.7-rc.2 的升级执行手册（历史 runbook） |

## 我要改界面

| 文档 | 内容 |
|---|---|
| [ui/01-component-specs.md](./ui/01-component-specs.md) | 组件规格 |
| [ui/06-design-tokens.md](./ui/06-design-tokens.md) | Design Tokens 现状（宿主主题变量映射） |
| [ui/08-microcopy.md](./ui/08-microcopy.md) | 微文案 |
| [ui/09-session-presence.md](./ui/09-session-presence.md) | 会话定时状态显示（侧栏 badge 与悬浮卡片） |
| [ui/37-official-style-contract.md](./ui/37-official-style-contract.md) | 官方风格覆盖契约（**规范**：控件选型、圆角/颜色/focus 环/胶囊的 token 兜底规则、可保留偏离清单、可落成测试的验收断言） |

### 编号演示页（设计过程预览）

`docs/ui/` 下编号 09–41 的 HTML 页是设计过程的对照预览，浏览器直接打开即可；
CHANGELOG 与契约按编号引用它们（如 `docs/ui/38`、`docs/ui/41`）。按主题分组，
**新增编号页必须登记到对应分组**（`tests/docs-ui-index.test.ts` 双向守卫）：

- **会话状态与暂停表达**：[09 设计稿](./ui/09-session-presence-mockup.html) · [10 暂停按钮](./ui/10-pause-reminder-demo.html) · [11 悬浮卡片状态行](./ui/11-hover-card-status-demo.html) · [12 暂停斜纹](./ui/12-pause-hatch-styles.html) · [13 斜纹叠加](./ui/13-pause-hatch-overlay-demo.html) · [14 阻塞头与冰封](./ui/14-pause-blocker-and-ice.html) · [15 换一条通道](./ui/15-pause-expression-channels.html) · [16 活着/静止](./ui/16-motion-alive-vs-still.html)
- **插话投递**：[17 schema 与 UI 草案](./ui/17-steer-delivery-settings.html) · [18 实机验收](./ui/18-steer-delivery-verification.html)
- **时钟与状态图标**：[19 双版本](./ui/19-status-icons-dual-version.html) · [20 新旧对比](./ui/20-clock-icon-redesign.html) · [21 官方风格重设计](./ui/21-clock-icon-official-redesign.html) · [22 三态](./ui/22-clock-icon-three-states.html) · [23 三态还原动画](./ui/23-clock-icon-three-states-final.html) · [24 双版本预览](./ui/24-clock-icon-both-versions-preview.html) · [41 侧栏时钟官方重制](./ui/41-sidebar-clock-official-redesign.html)
- **面板与延迟输入**：[25 改版对照](./ui/25-sched-panel-redesign.html) · [26 四条路线](./ui/26-sched-panel-alternatives.html) · [30 优化方案](./ui/30-sched-panel-optimize.html) · [31 延迟四种入口](./ui/31-delay-input.html) · [32 拖拽时间轴](./ui/32-drag-timeline.html) · [33 官方皮肤四方案](./ui/33-official-skin.html) · [34 拖拽官方皮肤](./ui/34-drag-official.html) · [35 窄面板翻页](./ui/35-narrow-paged.html) · [36 滑杆粗细](./ui/36-rail-thickness.html)
- **/later 气泡、原生选项与 README 排版**：[27 气泡定时标记](./ui/27-later-bubble-clock.html) · [28 实现定稿](./ui/28-later-bubble-marker-implemented.html) · [29 原生样式选项](./ui/29-later-native-options.html) · [37 README 显著性](./ui/37-readme-later-prominence.html)
- **设置卡与进度条**：[38 外观折叠分段](./ui/38-settings-section-grouping.html) · [39 进度条对齐](./ui/39-progress-bar-alignment.html) · [40 dock 进度条官方同步](./ui/40-dock-bar-official-sync.html) · [42 进度条底部呼吸位](./ui/42-dock-bar-bottom-space.html)

## 设计阶段的存档（2026-09 定稿，实现已完成）

这些是立项时的设计文档，**描述的是当时的计划，不是当前实现**。当前实现看上面两节。

- [project-overview.md](./project-overview.md) — 项目总览与目录索引
- [design/01-problem-and-goals.md](./design/01-problem-and-goals.md) — 问题定义与目标
- [design/02-user-research.md](./design/02-user-research.md) — 用户调研与场景
- [design/03-competitive-analysis.md](./design/03-competitive-analysis.md) — 竞品分析
- [design/04-information-architecture.md](./design/04-information-architecture.md) — 信息架构
- [design/05-interaction-flows.md](./design/05-interaction-flows.md) — 交互流程
- [design/06-error-strategy.md](./design/06-error-strategy.md) — 错误处理策略
- [design/07-notification-strategy.md](./design/07-notification-strategy.md) — 提醒策略
- [design/08-accessibility.md](./design/08-accessibility.md) — 无障碍与国际化
- [design/09-privacy-and-security.md](./design/09-privacy-and-security.md) — 隐私与安全
- [`../prd.md`](../prd.md) — PRD 单文件版（保留归档）

## 素材与一次性的产物

- [notes/dock-alignment.md](./notes/dock-alignment.md)、[notes/icons.md](./notes/icons.md) — dock 对齐调研、图标清单
- [notes/logo-change-summary.md](./notes/logo-change-summary.md)、[notes/logo-comparison.md](./notes/logo-comparison.md)、[notes/user-response.md](./notes/user-response.md) — Logo 更换记录
- [issues/001-hover-card-schedule-status.md](./issues/001-hover-card-schedule-status.md) — 悬浮卡片不反映定时状态（多数议题在 Gitea 上，这里是少数留档的）
- [promo/README.md](./promo/README.md) — 宣传视频工程（[brief](./promo/BRIEF.md) / [脚本](./promo/SCRIPT.md) / [分镜](./promo/STORYBOARD.md)）
- [media/](./media/) — 截图与动图；各轮采集说明见 [ui-matrix-2026-10-28](./media/ui-matrix-2026-10-28-realgui/README.md)、[ui-matrix-2026-10-30](./media/ui-matrix-2026-10-30-realgui/README.md)、[verify-1.12.0](./media/verify-1.12.0/README.md)、[hover-idle-2026-11-11](./media/hover-idle-2026-11-11/README.md)
- [`../references/`](../references/) — 上游 `dsh-schedule` / `dsh-sleep-send` 源码分析

## 约定

- **一处事实只有一份**：一个结论如果这里和别处都写了，以本索引「改代码」「支持什么」两节里的文档为准。
- 文档里的 `src/` 路径应对应真实文件；发现对不上就是文档的锅，不是代码的锅。
