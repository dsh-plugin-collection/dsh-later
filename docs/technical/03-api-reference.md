# API 参考

> **口径**：本文只列**真实存在的导出与契约**，每一条都能在 `src/` 里指到定义处。
> 立项时的设计稿里有几个从未落地的函数（见 §4 的说明），这里已经删掉——不要按名字去搜，
> 搜不到不是遗漏。

---

## 1. 用户工具

工具在 `src/index.ts` 里以 `defineTool` 注册，**恰好三个**（`user_schedule_create` /
`list` / `delete`）。撤回、暂停、恢复、插话都只在 slash 命令与 GUI 上开放，模型侧没有对应工具
（`tests/readme-facts.test.ts` 把这条钉住，防止文案写成「四个工具」）。

`presentCall` 只影响工具调用行的展示；工具的输出是 **JSON 字符串**（`output.schema.type: 'string'`），
由 `renderText` 渲染成一段文本。

### 1.1 `user_schedule_create`

**描述**：在当前会话中创建定时提醒。每次注册时按当前 settings + locale 生成描述文本，
所以模型看到的字符上限始终与宿主实际校验一致。

**参数**（形状取自 `src/index.ts` 的 `parameters` 字面量；实际校验在
`src/user-tools.ts` 的 `validateCreateInput`）：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `prompt` | string | ✅ | 提醒内容（trim 后非空；默认上限 1000 字符，可在设置里放开） |
| `after_seconds` | number | ❌* | 正整数延时，上界 `MAX_AFTER_SECONDS` |
| `at` | string \| `{date, time, time_zone}` | ❌* | 绝对时间；字符串必须带显式偏移 |
| `every_seconds` | number | ❌* | 固定间隔，本插件地板 300（低于则 `frequency_too_high`） |
| `time_zone` | string | ❌ | IANA 时区；**缺省时用 `detectTimeZone()`**，不是必填 |
| `smart_window` | — | — | **不存在**。智能时段只在面板里算（见 §4.1） |

> *`after_seconds` / `at` / `every_seconds` 有且只有一项；缺项或多选都是 `invalid_selector`。

**请求示例**：

```json
{
  "prompt": "检查构建结果",
  "after_seconds": 600,
  "time_zone": "Asia/Shanghai"
}
```

**响应**（`ScheduleRecordView`，`ok: true` 时与记录字段平铺）：

```json
{
  "ok": true,
  "id": "schedule-3f1c8d2e-…",
  "kind": "after",
  "prompt": "检查构建结果",
  "after_seconds": 600,
  "scheduled_at": "2026-08-19T06:00:00.000Z",
  "state": "scheduled",
  "delivery_mode": "session-local",
  "source": "user-tool"
}
```

`id` 在 0.1.7 起是 `schedule-<uuid>`（不是递增序号，见 §4 与 02-data-model §3）。
`source` 是**回执字段**：由本插件依 sidecar 判定后写出，不写进 `schedule/change`。

**错误响应**：

```json
{
  "ok": false,
  "code": "invalid_selector",
  "message": "after_seconds / at / every_seconds 必须且只能提供一项。"
}
```

### 1.2 `user_schedule_list`

**描述**：列出当前会话的活动提醒（含暂停项由投影负责，工具只列活动记录）。

**参数**：无（`parameters: {}`）。

**响应**：

```json
{
  "ok": true,
  "schedules": [
    {
      "id": "schedule-3f1c8d2e-…",
      "kind": "after",
      "prompt": "检查构建结果",
      "after_seconds": 600,
      "scheduled_at": "2026-08-19T06:00:00.000Z",
      "state": "scheduled",
      "delivery_mode": "session-local",
      "source": "user-tool"
    }
  ]
}
```

### 1.3 `user_schedule_delete`

**描述**：删除指定的活动提醒或暂停留档。

**参数**：

| 字段 | 类型 | 必填 |
|---|---|---|
| `id` | string | ✅ |

`id` 可以是日志里的 schedule id，也可以是暂停项的稳定 uid——`userScheduleDelete` 先按
活动记录解析，落在暂停留档那一支时**只清 sidecar、不写会话事件**（见 02-data-model §6.3）。

**响应**：

```json
{ "ok": true, "id": "schedule-3f1c8d2e-…", "deleted": true }
```

**「没找到」不是 `ok: false`**：它是成功形状里的一个取值（删除是幂等操作）：

```json
{ "ok": true, "id": "schedule-999", "deleted": false, "code": "schedule_not_found" }
```

---

## 2. 内部函数（`src/user-tools.ts`）

### 2.1 `userScheduleCreate`

```typescript
async function userScheduleCreate(
  input: unknown,
  agent: Agent,
  ctx: Context,
  maxSchedules: number = DEFAULT_MAX_SCHEDULES,
  options?: UserScheduleCreateOptions,
  limits?: PromptLimits,
): Promise<UserScheduleCreateResult>
```

**流程**：

1. `withHostLocale(options?.locale, …)` 包住整次调用（回执语言钉在一次调用内）；
2. `validateCreateInput(input, limits)` —— 校验并规范化（见 §3.1）；
3. `runUserScheduleTransaction(agent, …)` —— 按 agent 串行化读改写；
4. `foldOrFail` 折出当前状态，判额度（`activeCount >= maxSchedules` → `quota_exceeded`）；
5. `allocateScheduleId` + `buildScheduleRecord`（上游 `create*ScheduleRecord`，按 arity 决定要不要传 title）；
6. **先** `recordOwnership(sidecar)`，**再** `session.append('schedule/change')`；
7. `flushSession`；失败则 `compensateAppend` 补反向事件 + 回滚 sidecar（`persistence_uncertain`）。

`options` 是「可信通道传入、不属于模型载荷」的上下文：`trustedDelivery`（`/later` 的
`'user'`）、`attachments`（命令框架耐久化后的块）、`locale`。输入载荷里的同名字段**不具效力**。

### 2.2 `userScheduleList`

```typescript
async function userScheduleList(
  agent: Agent,
  locale?: string,
): Promise<UserScheduleListResult>
```

**流程**：`foldOrFail` → 取 `owned` 交集 → `scheduleViewCompat(record, now)` → snake_case 序列化。

### 2.3 `userScheduleDelete`

```typescript
async function userScheduleDelete(
  id: unknown,
  agent: Agent,
  ctx: Context,
  locale?: string,
): Promise<UserScheduleDeleteResult>
```

**流程**：`isValidScheduleId` → 事务内解析 uid→活动 id / 或命中暂停留档 → 写 `delete`
事件并 flush（活动项）或只清 sidecar（暂停项）。

### 2.4 其余写路径（只有命令与 GUI 用）

| 函数 | 用途 |
|---|---|
| `userScheduleEditPrompt(id, newPrompt, agent, ctx, limits?, locale?)` | 改内容 = 删旧建新，保留原时刻与 delivery |
| `userSchedulePause(id, agent, ctx, locale?)` | 仅 `after`；sidecar 留档 + 日志 delete |
| `userScheduleResume(uid, agent, ctx, maxSchedules?, locale?)` | 按 `remainingSeconds` 重建；uid 不变、日志 id 会变 |
| `runUserScheduleTransaction(agent, operation)` | 事务原语（尾部排队，**不是**重入锁） |

---

## 3. 验证函数

### 3.1 `validateCreateInput`

```typescript
function validateCreateInput(
  input: unknown,
  limits: PromptLimits = { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS },
): { ok: true; value: UserScheduleCreateInput } | UserScheduleError
```

**验证规则**：

- 入参必须是对象（数组 / null 都是 `invalid_rule`）；
- `prompt` trim 后非空、不超当前上限（`invalid_prompt`）；
- `after_seconds` / `at` / `every_seconds` 恰好一项（`invalid_selector`）；
- `time_zone` 是可缺省的 IANA 时区（缺省走 `detectTimeZone()`；非法 `invalid_time_zone`）；
- `at` 字符串必须带显式偏移（`invalid_rule`）；对象形态先规范化，并**在此处**判 DST 缺口；
- 数值形状与上界（`invalid_rule`）、`every_seconds` 地板（`frequency_too_high`）；
- 「目标必须在未来」不在这里判——它由上游 `futureInstant` 抛 `not_future` / `time_out_of_range`，
  经 `toInputError` 本地化后回传（见 §3.2 与 §5）。

### 3.2 与上游错误的接续

写路径里 `buildScheduleRecord` 调的是上游 `createAfterScheduleRecord` /
`createAtScheduleRecord` / `createEveryScheduleRecord`，它们抛 `ScheduleInputError`；
本插件用 `toInputError(error, text)` 把它转成 `UserScheduleError`，并按 `INPUT_ERROR_KEY`
表把 message 换成本地化文案（表里没有的码保留上游 message——宁可英文，也不要一条对不上号的
本地文案）。`UserScheduleErrorCode` 是上游 `ScheduleInputErrorCode` 的**超集**，
`tests/error-code-superset.test.ts` 从实际安装的类型声明里取联合并逐项核对。

### 3.3 ID 判据

```typescript
function isValidScheduleId(id: unknown): id is string   // 非空字符串且 trim 后不变
```

**没有 `validateId` 这个函数**（旧文档写过）。判据就是上面这一条，报错的文案按路径不同
（`errToolScheduleIdInvalid` / `errToolUidInvalid`），判据本身同源。

---

## 4. 时间工具

全部是纯函数，`host` 与 `client` 共用；`src/time-utils.ts` 承载文法与格式化，
`src/smart-window.ts` 承载墙钟 ↔ epoch 与智能时段。

### 4.1 `nextSmartTarget`

```typescript
function nextSmartTarget(
  now: number,
  timeZone: string,
  window: SmartWindowConfig = DEFAULT_SMART_WINDOW,
): number
```

**说明**：计算下一个智能时段的目标 epoch 毫秒。当前在午休段 → `now + 2 分钟`；否则取
「下一个工作开始 / 午休结束 / 晚间开始」中最早且 > `now + 2 分钟` 的那个。配置非法抛 `TypeError`。

**只有客户端会算智能时段**：`SchedPanel` 经 `useSchedulerSettings` → `sanitizeSmartWindowConfig`
调 `nextSmartAt`，后者内部才调 `nextSmartTarget`（`src/smart-window.ts` 的同文件调用；
SchedPanel 用的是 `nextSmartAt`）。宿主侧**不**算时段，`getSettings()` 也刻意不搬运那五个边界值
（同一份值造第二条通路正是这类缺陷长期存活的原因）——所以**工具参数里没有 `smart_window`**，
`/later` 无参数时也不会默认排到智能时段。

### 4.2 `epochFromLocal`（替代旧文档的 `nextCustomTarget`）

```typescript
function epochFromLocal(date: string, time: string, timeZone: string): number | undefined
```

**说明**：把「本地日历日期 + 墙钟」在指定 IANA 时区解析成 epoch 毫秒。在候选偏移里挑字段
完全吻合的最小瞬点：回拨日同一墙钟出现两次取较早的一次；前拨跳过的墙钟返回 `undefined`
（「这个时刻不存在」，由调用方给出可读提示）。「自定义时间」的目标时刻就由它算，
**不存在** `nextCustomTarget(now, dateStr, hhmm)` 这个函数。

### 4.3 `canonicalInstantString`（替代旧文档的 `toUtcString`）

```typescript
function canonicalInstantString(raw: unknown): string | undefined
```

**说明**：把绝对时刻字符串改写成上游必收的形式（`T` 分隔 + 大写 `Z` / 带冒号偏移 + 必带秒）。
**只做不改变所指时刻的改写**（补秒、`+0800` → `+08:00`、毫秒补零）；**没有偏移也没有 `Z` 的串
一律拒绝**——替用户猜时区得到的是静默错值。**不存在** `toUtcString(localTime, tz)` 这个函数。

### 4.4 其余同族函数（都在 `src/time-utils.ts` / `src/smart-window.ts`）

| 函数 | 用途 |
|---|---|
| `detectTimeZone()` | 探测进程时区（`time_zone` 缺省时用） |
| `parseLocalClock(raw)` / `canonicalLocalClock(raw)` | 墙钟解析与规范化（`HH:mm` / `HH:mm:ss[.mmm]`） |
| `parseLocalDate(raw)` / `canonicalLocalDate(raw)` | 日历日期解析与规范化（拒 `2026-02-30`） |
| `resolveWallClock(now, timeZone, hour, minute)` | 下一个字段吻合的墙钟瞬点 |
| `nextSmartAt(now, timeZone, window?)` | 智能目标 → `{date, time, time_zone, epoch}`，失败 `null`（面板实际调的是它） |
| `addLocalDays` / `localDateOf` / `localFieldsOf` / `floorToMinute` / `hhmmToMinutes` / `minutesToHhmm` | 墙钟算术与格式化 |
| `formatRelative` / `formatAbsolute` / `formatHhmm` / `pad2` | 展示层格式化（`formatRelative` 吃调用方传入的措辞面） |

> **本节只列真实存在的导出。** 立项设计稿里的 `nextCustomTarget` / `toUtcString` **从未落地**
> （`grep -rn "nextCustomTarget\|toUtcString" src/ lib/` 全仓 0 命中），它们的职责分别由
> `epochFromLocal` 与 `canonicalInstantString` 承担。删掉它们不是遗漏，是纠正文档。

---

## 5. 错误码

`UserScheduleErrorCode`（`src/user-tools.ts`）是**封闭联合**，各码的触发处如下。
注意这张表描述的是**本插件这一侧**；`runtime.steerById` / `runtimeRegistry.ensure` 另有
`stopping` / `delivery_unconfirmed` / `no_runtime` 三个字符串码（它们不是
`UserScheduleErrorCode` 的成员，只在插话通道上出现）。

其中 `delivery_unconfirmed` 的判据是**三态**（`src/delivery.ts` 的 `DeliveryVerdict`），
不是「2 秒内没看到 `user/message`」：

| 判定 | 含义 | 插话通道上的表现 |
|---|---|---|
| `delivered` | 日志里已有这条 message id 的 surface 事件 | 成功 |
| `queued` | 仍耐久地停在 `next-turn`/`next-step`，或已被 driver 从 `next-turn` claim 走 | 成功（**不**重挂） |
| `unconfirmed` | 以上都没有（含被 `outcome:'canceled'` 显式丢弃） | 报 `delivery_unconfirmed` |

`next-step` 的 claim **不算** `queued`：那条路径的批次可能落进一个请求上下文已定的
step（历史上 `steer` 档的静默丢失），放宽它会重新变成「丢了也报成功」。

| 错误码 | 触发条件（判据所在） |
|---|---|
| `invalid_prompt` | `prompt` trim 空 / 超上限（`validatePrompt`） |
| `invalid_selector` | `after_seconds`/`at`/`every_seconds` 多选或缺选 |
| `invalid_time_zone` | 非 IANA 时区（`isValidIanaZone`；含 `at.time_zone`） |
| `not_future` | 目标时刻不在未来（上游 `futureInstant`，经 `toInputError`） |
| `time_out_of_range` | 超出四位年份表示范围（上游 `futureInstant`） |
| `frequency_too_high` | `every_seconds < 300`（本插件取严，不随上游地板漂） |
| `invalid_rule` | 形状错误的总类：非对象入参、`at` 缺偏移、DST 缺口、数值非正整数/超上界、id 非法 |
| `subagent_session` | 上游判定「该会话是子 agent 委派，永不投递」 |
| `schedule_not_found` | 目标 id 既不在活动记录也不在暂停留档 |
| `already_overdue` | 暂停/恢复时该提醒已经到点（不能再冻结/重建） |
| `quota_exceeded` | 同会话活动任务已达 `maxSchedules`（默认 100） |
| `persistence_uncertain` | `flush` 未确认（**不是**「写失败」：已回滚 sidecar，要求用 list 复核） |
| `unsupported_kind` | 对 `every` 类暂停/插话等不支持的操作 |
| `not_paused` | 恢复时目标不在暂停留档 |
| `internal_error` | 未知内部错误 / 日志读失败 / agent 不匹配 |

**没有 HTTP 状态这一列**：这不是 HTTP API，工具回执与命令回执都是进程内的 JSON / 文本。
旧表里的 400/404/503/500 是立项设计稿的残留，会误导读者以为有 REST 面。

---

## 6. 类型定义

### 6.1 `UserScheduleCreateInput`（规范化后的形状）

```typescript
interface UserScheduleCreateInput {
  readonly prompt: string;
  readonly time_zone: string;   // 缺省时在 validateCreateInput 里填 detectTimeZone()
  readonly after_seconds?: number;
  readonly at?: string | { readonly date: string; readonly time: string; readonly time_zone: string };
  readonly every_seconds?: number;
}
```

字段名是 `at`（小写），不是 `At`。

### 6.2 `AtInput` / `LocalAtInput`

```typescript
type AtInput = string | LocalAtInput;    // 上游类型名；本插件工具 schema 里内联成 oneOf

interface LocalAtInput {
  readonly date: string;      // YYYY-MM-DD（真实存在的一天）
  readonly time: string;      // HH:mm 或 HH:mm:ss[.mmm]（可省略秒；毫秒 1–3 位）
  readonly time_zone: string; // IANA
}
```

交付给上游的是**规范化后**的形式（`09:00` → `09:00:00`），且对象形态**恰好**这三个键。

### 6.3 `SmartWindowConfig`

```typescript
interface SmartWindowConfig {
  readonly workStart: string;    // '09:00'（**camelCase**，不是 work_start）
  readonly workEnd: string;      // '18:00'
  readonly lunchStart: string;   // '12:00'
  readonly lunchEnd: string;     // '14:00'
  readonly eveningEnd: string;   // '22:00'
}
```

`DEFAULT_SMART_WINDOW` 就是上面这五个值。序关系必须满足
`workStart < lunchStart < lunchEnd < workEnd < eveningEnd`；`isValidWindow` 判它，
`firstOrderViolation` 返回第一对被写反的相邻边界（设置卡用它把提示挂到具体那两格）。
它只是**设置项**与面板计算的入参，**不是**工具参数。

---

## 7. 插件间契约（client 侧）

### 7.1 模块导出面（`dsh-later/client`）

dsh-later 的浏览器产物 `lib/client.js` 在注册 `apply` 之外，额外导出一组**跨插件公共
API**（[issue #17](http://192.168.4.77:3000/dsh-plugins/dsh-later/issues/17)）。消费方在
`package.json` 的 `dsh.client.external` 里声明 `"dsh-later"`（构建图会把它排在本包之前），
然后在客户端 factory 里 `require('dsh-later/client')`。

| 导出 | 类型 | 说明 |
|---|---|---|
| `getScheduleSummaryStore()` | `() => ScheduleSummaryStore \| undefined` | 当前生效的摘要 store；dsh-later 未 apply 时为 `undefined` |
| `subscribeScheduleSummaryStore(fn)` | `(fn) => () => void` | 订阅 store 登记变化（store 迟到时仍能重渲染） |
| `useScheduleSummary(store?)` | React hook | 订阅摘要；返回 `ScheduleSummaryMap`（引用稳定） |
| `buildScheduleSummary(source, now)` | 纯函数 | 由 `sessions.list` 快照直接算出摘要 |
| `schedulesOfProjection(projectionValues)` | 纯函数 | 从投影值取出任务数组（容错） |
| `summarizeScheduleGroup(map, sessionIds)` | 纯函数 | 按分组聚合（会话数/任务数/最早触发/最高优先级） |
| `createScheduleSummaryStore(sessions, options?)` | 工厂 | 自建 store（高级用法/单测） |

`buildScheduleSummary` 的 `source` 是摘要源形状 `{ byId: Record<SessionId, { projectionValues? }> }`
（即 `sessions.list.getSnapshot()` 的结构子集），不是裸数组。

### 7.2 数据结构

```typescript
/** 会话 id → 该会话的定时摘要（仅含有任务的会话）。 */
type ScheduleSummaryMap = ReadonlyMap<string, ScheduleSummaryEntry>

interface ScheduleSummaryEntry extends PresenceSummary {
  count: number          // 任务数（含暂停项）
  pausedCount: number    // 暂停项数量（计入 count，不参与 nextAt）
  nextAt?: number        // 最早触发时刻（epoch ms）；全部暂停时缺省
  progressFrom?: number  // nextAt 那条任务的窗口起点；无从推导时缺省
  state: PresenceBadgeState   // 'scheduled' | 'urgent' | 'overdue'（urgent = ≤5min）
}

interface GroupScheduleSummary {
  sessions: number       // 组内有任务的会话数
  count: number          // 组内任务总数（含暂停项）
  pausedCount: number
  nextAt?: number        // 组内最早触发时刻
  state?: PresenceBadgeState  // 组内最高优先级（overdue > urgent > scheduled）；无任务时缺省
}
```

### 7.3 store 契约

```typescript
interface ScheduleSummaryStore {
  getSnapshot(): ScheduleSummaryMap       // 引用稳定：内容变化时才换新对象
  subscribe(listener: () => void): () => void
  reload(): void                          // 立即按最新快照重算（内容变化才通知）
  dispose(): void                         // 释放订阅与定时器
}

interface ScheduleSummaryStoreOptions {
  stateTickMs?: number        // 状态重算周期，缺省 30_000
  refreshIntervalMs?: number  // 会话列表重拉周期，缺省 60_000
  now?: () => number          // 当前时刻注入（单测用）
  canRefresh?: () => boolean  // 是否允许发起 refresh RPC，缺省「页面可见时允许」
  autoRefresh?: boolean       // 是否自动周期 refresh，缺省 true
}
```

语义保证：

- **唯一数据权威**：dsh-later 自己的侧栏 badge（`session-presence`）与外部消费者读同一份
  摘要，两边不会漂移。
- 内部负责 `sessions.list` 订阅、30s 状态 tick（`scheduled → urgent → overdue`）与 60s
  `session.list` 读 RPC（仅页面可见时）；消费方不需要自己刷新。
- `dispose()` 后不再通知、不再发 RPC；dsh-later 卸载时自动注销登记表。
- 消费方必须容忍 `getScheduleSummaryStore()` 返回 `undefined`。

### 7.4 消费示例

```js
// package.json: "dsh": { "client": { "platform": "web", "external": ["dsh-later"] } }
const { getScheduleSummaryStore, summarizeScheduleGroup } = require('dsh-later/client')

const store = getScheduleSummaryStore()
if (store !== undefined) {
  const off = store.subscribe(() => {
    const group = summarizeScheduleGroup(store.getSnapshot(), groupSessionIds)
    render(group) // 例如：分组徽标加时钟/紫色点 + 数字
  })
  // 卸载时 off()
}
```

### 7.5 分组 facet（协议 v1）

除摘要 API，本插件还向 `dsh-group-status` 注册一个分组状态 facet：id
`dsh-later.schedule`、协议版本 `1`、`order: 10`。契约文档在对端仓库的
`docs/facet-protocol.md`；可见性设置键是 `showInGroupBadge`（关闭只影响徽标，
提醒照常触发）。纯逻辑在 `src/client/schedule-facet.ts`，注册与图标在
`src/client/group-status-facet.ts`。

---

## 参考链接

- dsh-schedule 工具 schema: `node_modules/@deepseek-ai/dsh-schedule/lib/types/types.d.ts`（随该包分发）
- JSON Schema 规范: https://json-schema.org/
- 数据模型与持久化细节: [02-data-model.md](./02-data-model.md)
