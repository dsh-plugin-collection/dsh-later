# 架构

> 面向开发者/维护者的技术文档。用户向的介绍与使用见根目录 `README.md`。

## 总体架构

```
DSH Host
├── dsh-schedule            ← 底层引擎：事件溯源 / dispatch / followup（peer 依赖，先加载）
│       │
│       ▼
└── dsh-later   ← 本插件（用户接口层）
    ├── 用户工具 user_schedule_*          → 写 schedule/change（与 dsh-schedule 完全兼容）
    │                                        + 写入插件 sidecar（所有权 / 暂停留档 / 到期索引）
    ├── slash 命令（client→host 变更通道）  → 复用同一套 user-tools 逻辑
    ├── 宿主级到期扫描器                    → 零 live 会话时按 sidecar 的到期时刻叫醒会话
    └── 会话投影 userSchedules             → GUI 实时读任务列表
            │
            ▼ (WebSocket / HTTP)
DSH Web Client
├── conversation.input.dock 插槽（id: later-dock, order 30）
│   └── ScheduleDock  待发送提醒条：折叠头 + 每行「时间 · 倒计时 · 正文 · 进度条」+ 编辑/暂停/删除/插话
│                     呈现对齐宿主 QueueDock，排在排队消息条之后（见 design-decisions.md §8）
├── conversation.input.right / .left 插槽（id: later, order 50；按 buttonPlacement 二选一）
│   ├── SchedButton   输入框工具行的时钟按钮，打开面板（默认右侧，可选左侧）
│   └── SchedPanel    智能时段 / 自定义时间 / 预览 / 任务列表（TaskList）
├── conversation.chat.node（keyed：user / steering / turn-trigger）
│   ├── LaterUserMessageView  定时消息气泡标记（包官方行，只叠标记；设置 off 时不包）
│   └── ReminderRowView       /schedule 到点提醒的可读行（只换本插件提醒的唤醒通知）
└── settings.section / plugins.bundle.config
    └── SchedulerSettingsCard  智能时段、长文本、时钟风格等设置项
```

> 侧栏会话行的状态点由 `client/session-presence.ts` 注入，不走上面这些插槽。它**不直接读**
> `sessions.list`，而是消费 `src/client/schedule-summary-store.ts`（该 store 才去读宿主
> `session.list` 基线里的 `projectionValues.userSchedules`）。

## 数据流

```
用户在面板确认 / 输入 /later / 模型调工具
  └─(/user-schedule-create {json})  → 宿主 handler（user-tools 事务，按 agent 串行）
        ├─ sidecar 先写：所有权 / 到期时刻 / （/later）附件  → <DSH_HOME>/plugin-state/later/<sessionId>.json
        ├─ schedule/change {create}   （dsh-schedule 可解码，互不干扰）→ 会话事件日志
        └─ flush 会话；失败则回滚 sidecar（避免两边漂移）
        └─ 用户面通道另发一条 [SCHEDULE CHANGE] 通知（change-notice.ts；模型工具通道不发）
  → 到期：runtime fold 出记录 → schedule/change {dispatch} 记账
          → followup()（默认）或 steer()（插话）注入 → 送达确认只读会话日志
  → 无人打开会话时：expiry-sweeper 扫 sidecar 的 scheduledAt → 叫醒该会话 → 回到上面那条链路
  → 投影 userSchedules 推送 → dock 条与面板任务列表更新
```

## 调度器（`runtime.ts`）——为什么需要

dsh-schedule 的 runtime 只在三类时机重驱：agent 创建、**其自身工具**的持久化变更、agent 转 idle。经本插件命令/工具创建的用户提醒不会命中这三类，导致 timer 不武装、不到期触发（曾在上线 E2E 中实测复现）。因此本插件自带一个 per-agent 用户调度器：

- 用户 create/delete 成功后 `requestDrive()`；agent 转 idle 也自愈重驱。
- 复用 dsh-schedule 导出的领域函数（fold / `resolveEveryOccurrence` / `render*Framing`）与 `agent.followup()`，按同款「fold → 注入 → append dispatch → flush」语义派发。
- **去重**：与 dsh-schedule 共用**同一份持久化日志**，`fold → append dispatch` 在同一 JS 线程内同步完成，先到者写入后另一方 fold 即见已派发 → 不会双触发（一次性与固定间隔均成立；E2E 与集成测试已验证）。
- 会话从没被拉起（冷启动、agent 已 dispose）时上面这条链没有执行者：`expiry-sweeper.ts` 按 sidecar 里的 `scheduledAt` 判断到期并用 `runtimeRegistry.mount` + `requestDrive()` 叫醒会话，之后走的仍是同一条链路（见 design-decisions.md D1/D2）。唤醒面另借原生 Schedule 的两条政策：**归档会话不唤醒**（记 `undelivered(archived)`，解档后补投）、**已删会话的 sidecar 顺手批删**（`sessionPersistence.stat` 查无即清，见 design-decisions.md §14）。

## 目录结构

树里每个路径都是**仓库相对**的（`src/…`），只写文件名的话 `index.ts`（`src/` 与 `src/locales/` 各一个）与 `strings.ts`（`src/` 与 `src/client/` 各一个）无法消歧。职责一律是「它解决什么问题」，不是源码注释的摘要。**改动 `src/` 的文件集合时这份树要一起改**——`tests/docs-architecture-tree.test.ts` 会盯着两个方向。

```
dsh-later/
├── src/                                            # 源码根（host 与 client 同目录，靠 tsconfig 分端编译）
│   │
│   ├── ── 宿主入口 ──
│   │   ├── src/index.ts                            # 装配：投影 / 命令 / 用户工具 / skill / 调度器 / 扫描器
│   │   ├── src/domain.ts                           # 领域类型、事件荷载、投影键与 settings 命名空间的扩展声明
│   │   ├── src/user-tools.ts                       # 用户工具入口层：六个工具实现 + 语言作用域 + 对外再导出面
│   │   ├── src/user-errors.ts                      # 闭包错误面：错误码联合、稳定错误值、id 判据、上游错误本地化
│   │   ├── src/prompt-limits.ts                    # 入参校验层：字符上限策略与 create 的三选一/时区/at 归一化
│   │   ├── src/user-folds.ts                       # 折叠层：schedule/change 与所有权/投递的 fold、fold 缓存
│   │   ├── src/user-persistence.ts                 # 持久化层：per-agent 串行事务、append/flush/补偿、wire 视图序列化
│   │   ├── src/strings.ts                          # 宿主文案的对外符号面（字典本体在 src/locales/host.ts）
│   │   ├── src/skill.ts                            # 随包 SKILL.md 的 skill provider（读盘失败只降级不抛）
│   │   └── src/later-message-source.ts             # /later 代发消息的来源标记（host 写、client 读）
│   │
│   ├── ── 领域与调度 ──
│   │   ├── src/projection.ts                       # userSchedules 的 fold 与 wire 契约（stateVersion 5）
│   │   ├── src/projection-registration.ts          # 投影注册两代签名的收敛点（disposer / handle）
│   │   ├── src/runtime.ts                          # per-agent 用户提醒调度器：武装、到期、派发、投递分流
│   │   ├── src/runtime-registry.ts                 # root agent ↔ runtime 的挂载表（幂等 / 水合 / 自愈）
│   │   ├── src/expiry-sweeper.ts                   # 宿主级到期扫描器：零 live 会话时叫醒会话
│   │   ├── src/due.ts                              # 到期判定与时刻收窄的唯一口径，外加时长上下界
│   │   ├── src/delivery.ts                         # 投递原语（followup / steer）与送达确认
│   │   ├── src/change-notice.ts                   # 用户面改动 → 给模型的一条 [SCHEDULE CHANGE] 通知（借原生口径）
│   │   ├── src/attachment-blocks.ts                # 附件块按内核能力原样透传或降级成文本
│   │   ├── src/commands.ts                         # slash 命令通道：载荷归一、回执拼装、9 条命令定义
│   │   ├── src/schedule-parser.ts                  # /schedule 与 /later 的落定、上界与多次展开（纯函数，不碰 I/O）
│   │   ├── src/time-matcher.ts                     # 时间匹配器：归一化 / 最长匹配扫描 / 语言无关语法（issue #16）
│   │   ├── src/schedule-compat.ts                  # dsh-schedule 0.1.5 ↔ 0.1.7 的版本桥接与解码器
│   │   ├── src/smart-window.ts                     # 智能时段与墙钟→epoch 解析（host/client 共享）
│   │   ├── src/time-utils.ts                       # 时间格式化与本地/绝对时刻的规范化文法（共享）
│   │   ├── src/time-words.ts                       # 解析器用的多语言时间词典：写法 → 语义原子（不是界面文案）
│   │   └── src/locale-format.ts                    # 占位符替换与按 locale 取字典（零依赖，三套字典共用）
│   │
│   ├── ── 存储与索引 ──
│   │   └── src/ownership-store.ts                  # 所有权 / 暂停留档 / 到期索引的 sidecar 存储（原子写、按 mtime 缓存）
│   │
│   ├── ── 跨代兼容 ──
│   │   ├── src/upstream-compat.ts                  # 兼容层的再导出门面（导出面逐项不变是契约）
│   │   ├── src/upstream-shims.ts                   # 编译期类型补丁：旧内核缺的类型/字段在本地补齐
│   │   ├── src/kernel-matrix.ts                    # 代次台账，以及由它推导的 peer / engines 范围串
│   │   ├── src/kernel-version.ts                   # 内核版本探测与 semver 比较（纯探测、可注入）
│   │   ├── src/kernel-identity.ts                  # 内核模块同源护栏：same / different / unknown 三态
│   │   └── src/session-surface.ts                  # Session 读取器与 root agent 判定（鸭子类型分流）
│   │
│   ├── ── 客户端 ──
│   │   ├── 入口与插槽
│   │   │   ├── src/client/index.tsx                # 浏览器入口：插槽注册、命令通道、跨插件导出面
│   │   │   ├── src/client/styles.ts                # ss- 命名空间样式注入串（走宿主 --dsw-* / --dsh-composer-* 变量）
│   │   │   ├── src/client/types.ts                 # 客户端共享的 wire 类型（与 host 侧手写镜像）
│   │   │   ├── src/client/strings.ts               # 客户端错误令牌（不是字典，永不翻译）
│   │   │   └── src/client/runtime-augment.d.ts     # 客户端 cordis Context 的类型增强（只声明用到的契约）
│   │   ├── conversation.input.right / .left（按钮 / 面板 / 列表 / 设置卡）
│   │   │   ├── src/client/components/SchedButton.tsx      # 输入框工具行的时钟按钮 + 倒计时芯片
│   │   │   ├── src/client/components/SchedPanel.tsx       # 定时配置面板（快捷芯片 / 自定义 / 确认）
│   │   │   ├── src/client/components/TaskList.tsx         # 面板内的已设定任务列表与状态点
│   │   │   ├── src/client/components/SchedulerSettingsCard.tsx # 设置页的时段与长文本卡片（时钟风格预览）
│   │   │   ├── src/client/hooks/useSchedules.ts           # 投影读取 + 命令调用 + 网络降级暂存
│   │   │   ├── src/client/hooks/useSchedulerSettings.ts   # 把设置 namespace 解析成面板可用的运行值
│   │   │   ├── src/client/hooks/useStableHook.ts          # 会话作用域 hook 的身份冻结（旧 renderer 不提供时）
│   │   │   ├── src/client/local-store.ts                  # localStorage 暂存与幂等重投
│   │   │   ├── src/client/command-outcome.ts              # 命令受理结果（只表达 matched，不含业务事实）
│   │   │   ├── src/client/panel-focus.ts                  # 面板焦点合同：打开入面板、关闭按需归还
│   │   │   ├── src/client/primitives-compat.ts            # 官方 primitives 的能力探测与响亮降级
│   │   │   ├── src/client/clock-icon-style.ts             # 时钟图标三档解析与 auto 的 DSH 版本映射（纯逻辑）
│   │   │   └── src/client/button-placement.ts             # 按钮挂左/右两档的设置解析与插槽映射（纯逻辑）
│   │   ├── conversation.input.dock（待发送提醒条）
│   │   │   ├── src/client/components/ScheduleDock.tsx     # 折叠 dock 条：行内编辑 / 暂停恢复 / 删除 / 插话
│   │   │   ├── src/client/dock-stack.ts                   # 栈内位置探测：兼容 0.3.0 data-slot-item 包装层，跳过空包装与崩溃锚点
│   │   │   ├── src/client/bar-geometry.ts                 # 进度条窗口与比例，活动期与冻结期同一基准
│   │   │   ├── src/client/bar-style.ts                    # 进度条风格（官方同步 / 原效果）的设置解析（纯逻辑）
│   │   │   ├── src/client/useCountdown.ts                 # 间隔重渲染 hook（倒计时与紧急度共用）
│   │   │   ├── src/client/rel-phrases.ts                  # 客户端字典 → formatRelative 所需措辞面的映射
│   │   │   └── src/client/attachment-failure.ts           # 附件读取失败分类（宿主拒绝 ≠ 真损坏）
│   │   ├── conversation.chat.node（气泡标记 / 提醒唤醒行）
│   │   │   ├── src/client/components/LaterUserMessageView.tsx # 官方 user/steering 行的标记叠加器（不接管整行）
│   │   │   ├── src/client/components/ReminderRowView.tsx  # 官方 turn-trigger 行的提醒换皮（只拦本插件标记）
│   │   │   ├── src/client/reminder-row-text.ts            # 摘要切成「右侧时刻 + 左侧正文」（纯逻辑）
│   │   │   ├── src/client/entry-overlay.ts                # 包官方 priority-0 条目的通用层（不抢渲染位）
│   │   │   ├── src/client/bubble-marker.ts                # 标记设置解析与挂载决策（纯逻辑）
│   │   │   ├── src/client/marker-controller.ts            # 气泡标记的挂载生命期与能力门禁
│   │   │   └── src/client/reminder-row-controller.ts      # 提醒唤醒行的挂载生命期
│   │   ├── 侧栏 presence（session 行 / 悬浮卡片）
│   │   │   ├── src/client/session-presence.ts             # presence 入口：装配下面四模块，签名与 dispose 不变
│   │   │   ├── src/client/presence.ts                     # badge 档位、进度与相对时刻措辞的纯逻辑（无 DOM）
│   │   │   ├── src/client/presence/host-dom.ts            # 对宿主 DOM 的全部假设 + fiber 反查会话 id
│   │   │   ├── src/client/presence/badge.ts               # 行内 badge 的注入 / 重画 / 进度弧 / 时钟风格
│   │   │   ├── src/client/presence/hover-card.ts          # 悬浮卡片状态区的增补与合并
│   │   │   └── src/client/presence/drift.ts               # DOM 漂移自检：命中 0 行时告警一次
│   │   └── 跨插件公共面（摘要 / 分组 facet / 媒体 URL）
│   │       ├── src/client/schedule-summary.ts             # 跨会话摘要的纯计算与分组聚合
│   │       ├── src/client/schedule-summary-store.ts       # 摘要的可订阅 store（列表订阅 / 30s tick / 60s RPC）
│   │       ├── src/client/useScheduleSummary.ts           # 摘要的 React 订阅入口（store 迟到也重渲染）
│   │       ├── src/client/schedule-facet.ts               # 分组 facet 的协议常量与可见性纯逻辑
│   │       ├── src/client/group-status-facet.ts           # 向 dsh-group-status 注册 facet 与图标
│   │       ├── src/client/useSchedT.ts                    # 跟随宿主 locale 取词的 hook（函数式 / object 两路）
│   │       ├── src/client/workspace-path-compat.ts        # 本地路径 → 媒体 URL 的对外入口（不探测宿主）
│   │       └── src/client/media-url.ts                    # 上述入口的纯字符串实现（跨代唯一的实现）
│   │
│   └── ── 语言资源 ──
│       ├── src/locale-scope.ts                      # 语言作用域的唯一实现（AsyncLocalStorage，一次调用钉一个 locale）
│       ├── src/locales/locale-id.ts                 # 语言 id 的唯一来源（打断三棵字典树之间的循环 import）
│       ├── src/locales/index.ts                     # 宿主侧字典的统一入口（只汇总 host 与 locale-id）
│       ├── src/locales/host.ts                      # 宿主文案 8 语言字典（zh 定义键集、en 与 hostDicts 都在本文件）
│       ├── src/locales/host.de.ts                   # 德语宿主文案（机器初翻，未经母语审校）
│       ├── src/locales/host.es.ts                   # 西语宿主文案（机器初翻，未经母语审校）
│       ├── src/locales/host.fr.ts                   # 法语宿主文案（机器初翻，未经母语审校）
│       ├── src/locales/host.ja.ts                   # 日语宿主文案（机器初翻，未经母语审校）
│       ├── src/locales/host.pt.ts                   # 葡语宿主文案（机器初翻，未经母语审校）
│       ├── src/locales/host.ru.ts                   # 俄语宿主文案（机器初翻，未经母语审校）
│       ├── src/client/locales/ui.ts                 # dock / 面板文案 8 语言字典（zh 定义键集）
│       ├── src/client/locales/ui.de.ts              # 德语界面文案（机器初翻，未经母语审校）
│       ├── src/client/locales/ui.es.ts              # 西语界面文案（机器初翻，未经母语审校）
│       ├── src/client/locales/ui.fr.ts              # 法语界面文案（机器初翻，未经母语审校）
│       ├── src/client/locales/ui.ja.ts              # 日语界面文案（机器初翻，未经母语审校）
│       ├── src/client/locales/ui.pt.ts              # 葡语界面文案（机器初翻，未经母语审校）
│       ├── src/client/locales/ui.ru.ts              # 俄语界面文案（机器初翻，未经母语审校）
│       ├── src/client/locales/settings.ts           # 设置卡文案 8 语言字典与 mergedFor 合并点
│       ├── src/client/locales/settings.de.ts        # 德语设置卡文案（机器初翻，未经母语审校）
│       ├── src/client/locales/settings.es.ts        # 西语设置卡文案（机器初翻，未经母语审校）
│       ├── src/client/locales/settings.fr.ts        # 法语设置卡文案（机器初翻，未经母语审校）
│       ├── src/client/locales/settings.ja.ts        # 日语设置卡文案（机器初翻，未经母语审校）
│       ├── src/client/locales/settings.pt.ts        # 葡语设置卡文案（机器初翻，未经母语审校）
│       └── src/client/locales/settings.ru.ts        # 俄语设置卡文案（机器初翻，未经母语审校）
│
├── lib/                                            # 构建产物（tsc + esbuild），不要手改、也不是源码目录
├── tests/                                          # node:test；*.test.ts 为主，*.test.mjs 是尚未迁完的尾巴
├── scripts/                                        # 验证与发布工具（.ts；同名 .mjs 是一行再导出的兼容 shim）
├── build.ts                                        # tsc(host) + 客户端类型检查 + esbuild(client)
├── watch.ts                                        # 监听 src/ 重建（复用 build.ts 的策略）
├── cordis.patch.yml                                # bundle patch
└── package.json
```

> 两处容易踩的边界：`src/client/**` 被根 `tsconfig.json` **exclude**，由 esbuild 单独 bundle 进
> `lib/client.js`（所以客户端文件不能 import `node:` 内置模块）；`src/upstream-shims.ts` 编译后只有
> `export {};`，永远不在任何静态 import 闭包里——`check:lib-reach` 按产物形状把它认作可接受的例外。

## 相关文档

- [关键设计决策](./design-decisions.md)
- [数据模型（含 sidecar 与 stateVersion 契约）](./technical/02-data-model.md)
- [验证状态与验收对照](./verification.md)
