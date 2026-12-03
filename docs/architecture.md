# 架构

> 面向开发者/维护者的技术文档。用户向的介绍与使用见根目录 `README.md`。

## 总体架构

```
DSH Host
├── dsh-schedule            ← 底层引擎：事件溯源 / dispatch / followup（peer 依赖，先加载）
│       │
│       ▼
└── dsh-later   ← 本插件（用户接口层）
    ├── 用户工具 user_schedule_*          → 写 schedule/change（完全兼容）
    │                                        + 伴生 ownership 事件（标记用户来源）
    ├── slash 命令（client→host 变更通道）  → 复用同一套 user-tools 逻辑
    └── 会话投影 userSchedules             → GUI 实时读任务列表
            │
            ▼ (WebSocket / HTTP)
DSH Web Client
├── conversation.input.dock 插槽（id: later-dock, order 30）
│   └── ScheduleDock  待发送提醒条：折叠头 + 每行「时间 · 倒计时 · 正文 · 进度条」+ 编辑/暂停/删除/插话
│                     呈现对齐宿主 QueueDock，排在排队消息条之后（见 design-decisions.md §8）
└── conversation.input.right 插槽（id: later, order 50）
    ├── SchedButton   输入框右侧时钟按钮，打开面板
    └── SchedPanel    智能时段 / 自定义时间 / 预览 / 任务列表（TaskList）
```

> 侧栏会话行的状态点由 `client/session-presence.ts` 注入，不走上面两个插槽。它**不直接读** `sessions.list`，而是消费 `src/client/schedule-summary-store.ts`（该 store 才去读宿主 `session.list` 基线里的 `projectionValues.userSchedules`）。

## 数据流

```
用户在面板确认
  └─(/user-schedule-create {json})  → 宿主 handler
        ├─ schedule/change {create}      （dsh-schedule 可解码，互不干扰）
        └─ session-scheduler/user-schedule {add}（本插件自有）
  → session 事件日志（JSONL，服务端持久化）
  → 到期：dsh-schedule runMaintenance → followup() 注入用户角色消息
  → 投影 userSchedules 推送 → dock 条与面板任务列表更新
```

## 调度器（`runtime.ts`）——为什么需要

dsh-schedule 的 runtime 只在三类时机重驱：agent 创建、**其自身工具**的持久化变更、agent 转 idle。经本插件命令/工具创建的用户提醒不会命中这三类，导致 timer 不武装、不到期触发（曾在上线 E2E 中实测复现）。因此本插件自带一个 per-agent 用户调度器：

- 用户 create/delete 成功后 `requestDrive()`；agent 转 idle 也自愈重驱。
- 复用 dsh-schedule 导出的领域函数（fold / `resolveEveryOccurrence` / `render*Framing`）与 `agent.followup()`，按同款「fold → 注入 → append dispatch → flush」语义派发。
- **去重**：与 dsh-schedule 共用**同一份持久化日志**，`fold → append dispatch` 在同一 JS 线程内同步完成，先到者写入后另一方 fold 即见已派发 → 不会双触发（一次性与固定间隔均成立；E2E 与集成测试已验证）。

## 目录结构

```
dsh-later/
├── src/
│   ├── index.ts              # 宿主入口：用户工具 + 命令 + 投影 + 调度器装配
│   ├── domain.ts             # 事件/投影类型 + SessionEventMap/ProjectionMap/StateMap 扩展
│   ├── user-tools.ts         # user_schedule_create/list/delete/edit + foldOwnedDelivery
│   ├── projection.ts         # userSchedules 投影 fold（fork 隔离；stateSchema+wire 契约）
│   ├── runtime.ts            # 用户提醒调度器（武装 timer、到期 dispatch + followup、delivery 分流）
│   ├── commands.ts           # 客户端↔宿主变更通道（slash command：create/list/delete/edit/schedule/later）
│   ├── schedule-parser.ts    # 时间文法解析（纯函数；`/schedule`/`/later` 的一句写法 → 1..N 个时刻）
│   ├── smart-window.ts       # 智能时段计算（纯函数，host/client 共享）
│   ├── time-utils.ts         # 时间格式化（纯函数，host/client 共享；相对/绝对时间支持 zh/en）
│   ├── locale-format.ts      # 占位符替换 + 按 locale 取字典（零依赖，三套字典共用）
│   ├── upstream-compat.ts    # 兼容层的**再导出门面**（实现已按读者拆到下面三个模块）
│   ├── kernel-matrix.ts      # 代次台账与 peer 范围推导（读者：sync-peer-matrix 脚本与代次护栏测试）
│   ├── session-surface.ts    # Session 读取器与 root agent 判定（运行期每次 fold/投递都走这一半）
│   ├── kernel-version.ts     # 内核版本探测（解析 / 比较 / 按入口上溯取 package.json 版本）
│   └── client/
│       ├── index.tsx         # 浏览器入口：input.right / input.dock 两个插槽注册 + 命令通道
│       ├── styles.ts         # ss- 命名空间组件样式（走宿主 --dsw-* / --dsh-composer-* 变量）+ dock 编辑样式
│       ├── strings.ts        # 双语微文案字典（zh/en 键集一致）+ format 占位符
│       ├── useSchedT.ts      # 跟随宿主 locale 的文案 hook（useSyncExternalStore）
│       ├── session-presence.ts # 侧栏会话行状态点的**入口**（badge / 悬浮卡片 / 漂移自检的组装）
│       ├── presence/         # 上述三件职责的实现：host-dom / badge / hover-card / drift
│       └── components/       # SchedButton / SchedPanel / ScheduleDock（含行内编辑）/ TaskList / SchedulerSettingsCard
├── tests/                    # 单元 + 集成测试（node:test；`.ts` 为主，`.mjs` 是尚未迁完的尾巴）
├── scripts/                  # 验证与发布工具（`.ts`；同名 `.mjs` 是一行再导出的兼容 shim）
├── build.ts                  # tsc(host) + 客户端类型检查 + esbuild(client)；部署策略见 build-fallback/relink 两个策略文件
├── watch.ts                  # 监听 src/ 重建（复用 build.ts 的策略）
├── cordis.patch.yml          # bundle patch
└── package.json
```

## 相关文档

- [关键设计决策](./design-decisions.md)
- [验证状态与验收对照](./verification.md)
