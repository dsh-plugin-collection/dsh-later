# 数据模型

> 三处事实源，别混：**事件日志**在 dsh-schedule 的 `schedule/change`（本插件只写、不改形状）；
> **所有权与留档**在插件自己的 sidecar 文件；**GUI 读的是**会话投影 `userSchedules` 的 wire 值。
> 本文所有路径/版本号都能在 `src/ownership-store.ts`、`src/projection.ts`、
> `docs/design-decisions.md` §1c 里逐条对上。

---

## 1. 核心实体

### 1.1 ScheduleRecord（提醒记录）

完全复用 dsh-schedule 的记录格式（`node_modules/@deepseek-ai/dsh-schedule/lib/types/types.d.ts`：

```typescript
// 延时提醒
interface AfterScheduleRecord {
  readonly id: ScheduleId;          // 品牌类型；0.1.7 起是 `schedule-<uuid>`
  readonly kind: 'after';
  readonly title: string;           // 0.1.7-rc.2 起必填：trim 后非空、≤120 字符
  readonly prompt: string;          // 提醒内容（已 trim）
  readonly afterSeconds: number;    // 正整数延时（安全整数）
  readonly scheduledAt: string;     // 四位年份的 RFC 3339 UTC 目标时刻
}

// 绝对时间提醒
interface AtScheduleRecord {
  readonly id: ScheduleId;
  readonly kind: 'at';
  readonly title: string;
  readonly prompt: string;
  readonly scheduledAt: string;
}

// 固定间隔提醒
interface EveryScheduleRecord {
  readonly id: ScheduleId;
  readonly kind: 'every';
  readonly title: string;
  readonly prompt: string;
  readonly everySeconds: number;    // 固定间隔；本插件另设 ≥300 的地板（见 §4.1）
  readonly scheduledAt: string;     // 活动期是「下一次锚点对齐发生」，暂停/出列后是最后发生
}
```

两个容易读错的边界：

- **`title` 不是本插件字段，是上游 0.1.7 起强制的存量字段。** 旧内核（0.1.2 / 0.1.5 / 0.1.7-rc.1）
  写进日志的记录没有它，于是上游在 0.1.7-rc.2 之后对「缺失 / 未 trim / >120」一律抛
  `ScheduleLogError`，而**不是跳过**。本插件写入时由 `deriveScheduleTitle()` 从 prompt 派生合法
  title（截断到 120，优先词边界）；读路径 `withScheduleTitle()` 只补齐、不改写已有值
  （`src/schedule-compat.ts`）。
- **0.1.7 的记录联合还多了 `daily` / `weekly` / `cron`。** 本插件只产出/消费 after / at / every
  三种；遇到其他插件写入的变体时，wire 侧归一成 `every`（`src/projection.ts` 的 `wireItemOf`），
  避免未知 kind 漏到客户端。

### 1.2 ScheduleChange（事件日志荷载）

dsh-schedule 对荷载做**严格解码**（`hasExactKeys` 拒绝任何多余字段）。所以本插件写入的
`schedule/change` **逐字保持上游形状，不追加 `source` 或任何私有字段**——加一个字段就会让
dsh-schedule 自己的 fold 抛 `corrupt_schedule_log`，破坏「两个插件同时安装、互不干扰」
（AC-20）。用户来源的记录改走 sidecar（§6）与投影（§5）。

```typescript
interface ScheduleCreateChange {   // operation: 'create'
  readonly version: 1;
  readonly operation: 'create';
  readonly schedule: LegacyScheduleRecord;   // 0.1.7 读侧类型：title 可选
}
interface ScheduleDeleteChange {   // operation: 'delete'
  readonly version: 1;
  readonly operation: 'delete';
  readonly id: ScheduleId;
}
interface OneShotScheduleDispatchChange {  // after / at 的派发记账
  readonly version: 1;
  readonly operation: 'dispatch';
  readonly id: ScheduleId;
}
interface EveryScheduleDispatchChange {    // every 的派发记账
  readonly version: 1;
  readonly operation: 'dispatch';
  readonly id: ScheduleId;
  readonly acceptedAt: string;             // 判定时选中的那一次发生的墙钟时刻
}
```

`version` 恒为 `1`；上游从 0.2.2-alpha.3 起不再导出 `ScheduleChange` 这组类型，本插件在
`src/schedule-compat.ts` 里自行声明并保留解码器（投影与投递两条通道共用这一份）。

### 1.3 所有权记录（sidecar）

不是事件，不在会话日志里。形状见 §6.2。

---

## 2. 状态派生

### 2.1 两条 fold 通道，同一个口径

| 通道 | 入口 | 输入 |
|---|---|---|
| 投影（GUI 读） | `applyUserScheduleProjection`（`src/projection.ts`） | 宿主把整份日志从 seq 0 折进来，`seq < seedSeq` 的事件不进状态 |
| 投递（runtime 读） | `foldUserState` → `foldScheduleEventsCompat`（`src/user-tools.ts`） | `readFoldInput(session)` 返回的**自有段** + `inheritedEventCount` |

两通道吃的「哪些事件属于本会话」是同一个数字（`inheritedEventCount`），所以「投影里看得见」
与「投递通道认得」不会分叉——这是 issue #11 的修复口径，也是 `tests/projection-endseed-parity`
钉住的性质。

`schedule/change` 的折法（上游语义，`src/user-tools.ts` 的 `foldScheduleEventsCompat`）：

- `create`：id 未被用过（`seenIds` 累积）→ 进 `active`；
- `delete`：目标在 `active` 里才移除；
- `dispatch`：一次性（after/at）直接出列；`every` 带 `acceptedAt`，按 `resolveEveryOccurrence`
  推进到下一次，没有下一次才出列。

上游用 `ScheduleLogError` 表达「日志不自洽」并整份拒读；本插件的读路径一贯是**跳过那条变更**
（与投影对解码失败的处置同源）。

### 2.2 管理视图（wire 值）

```typescript
interface ScheduleRecordView {      // user_schedule_list / create 的回执（snake_case）
  readonly id: string;
  readonly kind: 'after' | 'at' | 'every';
  readonly prompt: string;
  readonly after_seconds?: number;
  readonly every_seconds?: number;
  readonly scheduled_at: string;    // RFC 3339 UTC
  readonly state: 'scheduled' | 'overdue';
  readonly delivery_mode: 'session-local';   // 上游叫 'host'，wire 统一归一
  readonly source: 'user-tool';              // 这是**回执字段**，不是日志字段
}
```

`source` 只出现在这条回执视图里：它由本插件依「sidecar 有这条所有权」判定后写出，
不写进 `schedule/change`（§1.2）。

投影 wire 项另有一套字段（`src/domain.ts` 的 `UserScheduleWireItem`）：`id` / `kind` / `prompt` /
`scheduled_at` / `delivery_mode: 'session-local'`，另有可选的 `status: 'active' | 'paused'`、
`remaining_seconds`、`paused_at`、`schedule_id`、`window_seconds`、`attachments` / `attachments_total`。
`id` 的口径是**稳定身份**：活动项优先 `ownership.uid`，没有就用日志 `schedule_id`；暂停项恒为 `uid`。

---

## 3. ID 分配

上游 0.1.5 用确定性递增（`schedule-1`、`schedule-2`…，靠 `seenIds` 避让）；0.1.7 的
`ScheduleService.create` 改成 `ScheduleId(\`schedule-${randomUUID()}\`)` 并**删掉了**
`allocateScheduleId` 导出。本插件对齐 0.1.7：

```typescript
// src/schedule-compat.ts 的 allocateScheduleIdCompat
return ScheduleId(`schedule-${randomUUID()}`);
```

它在两代上都能用（`ScheduleId` 只是 brand 校验，任意非空字符串通过），所以不存在版本分支。
`ownership-store` 把 id 当作**不透明字符串**（无排序、无数字解析），递增还是 UUID 对功能无影响。
**不要再写「ID 是递增序号」**——那会把 0.1.5 的历史行为当成现状。

---

## 4. 时间规范化

### 4.1 输入格式

| 类型 | 格式 | 示例 |
|---|---|---|
| `after_seconds` | 正整数（安全整数，上界 `MAX_AFTER_SECONDS`） | `600`（10 分钟） |
| `at`（字符串） | 必须**带显式偏移**的 RFC 3339 | `2026-08-19T14:00:00+08:00` |
| `at`（对象） | `{date, time, time_zone}` | `{date: "2026-08-19", time: "14:00", time_zone: "Asia/Shanghai"}` |
| `every_seconds` | 正整数，本插件地板 `MIN_EVERY_SECONDS = 300` | `300`（5 分钟） |

三条收紧规则都在 `src/user-tools.ts` 的 `validateCreateInput` 里：

- **`at` 字符串没有偏移一律拒绝**（`invalid_rule` + 「需带显式时区」文案）。替用户猜时区得到的是
  静默错值，比一次可读的拒绝坏得多（issue #76）。
- **`at` 对象先规范化再交给上游**：`9:00` → `09:00:00`、空格分隔 → `T`、`+0800` → `+08:00`。
  只补拼法、不猜语义。
- **DST 缺口在本地就拦**：`epochFromLocal` 返回 `undefined` 即「这一天这个墙钟不存在」。
  预览层与提交层同一个函数，所以「面板不让选 ⇔ 提交被拒」同源。

数值上界单独判，因为上游把秒数直接折成 epoch，超出 `Date` 合法区间后 `toISOString()` 抛
`RangeError`，链路上没人 try 住它：`after_seconds` / `every_seconds` 超过 `MAX_AFTER_SECONDS`
→ `invalid_rule`；`every_seconds < 300` → `frequency_too_high`（**取严一侧**，不跟上游地板漂）。

### 4.2 输出格式

所有 `scheduledAt` 统一为**四位年份的 RFC 3339 UTC** 串，由上游 `futureInstant()` 生成：
`new Date(target).toISOString()`。目标不在未来抛 `not_future`，超出四位年份表示范围抛
`time_out_of_range`。

```
2026-08-19T06:00:00.000Z
```

### 4.3 时区处理

```typescript
// 时区验证（IANA），实现在 src/user-tools.ts 的 isValidIanaZone
function isValidIanaZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// 本地墙钟 → epoch（**不是** toUtcString，那个函数不存在）
function epochFromLocal(date: string, time: string, timeZone: string): number | undefined
// src/smart-window.ts：在候选偏移里挑「字段完全吻合」的最小瞬点；
// 回拨日同一墙钟出现两次取较早，前拨跳过的墙钟返回 undefined
```

墙钟←epoch 两步都做偏移校正（不依赖进程时区）：`resolveWallClock` 求字段吻合的瞬点，
`epochFromLocal` 反向解析。`at` 走对象形态时，这两个函数是同一条链。

---

## 5. 事件溯源

### 5.1 事件日志示例

```jsonl
{"type":"schedule/change","data":{"version":1,"operation":"create","schedule":{"id":"schedule-3f1c…","kind":"after","title":"检查构建结果","prompt":"检查构建结果","afterSeconds":600,"scheduledAt":"2026-08-19T06:00:00.000Z"}}}
{"type":"schedule/change","data":{"version":1,"operation":"create","schedule":{"id":"schedule-8ab2…","kind":"every","title":"检查服务状态","prompt":"检查服务状态","everySeconds":300,"scheduledAt":"2026-08-19T06:05:00.000Z"}}}
{"type":"schedule/change","data":{"version":1,"operation":"dispatch","id":"schedule-3f1c…"}}
{"type":"schedule/change","data":{"version":1,"operation":"dispatch","id":"schedule-8ab2…","acceptedAt":"2026-08-19T06:05:00.000Z"}}
{"type":"schedule/change","data":{"version":1,"operation":"delete","id":"schedule-8ab2…"}}
```

### 5.2 重放恢复

读路径不自己解析日志：`readOwnEvents(session)`（0.1.2+ 是 `ownEvents()`，0.1.1 退回 `.events`）
给出事件数组，`readInheritedEventCount` 给出 fork 切点，两者**成对**从 `readFoldInput` 取出——
曾有一次实现把「已切好的数组」配「切点数字」再切一遍，fork 会话上要么抛错要么静默丢最早的
自有事件（见 `src/upstream-compat.ts` 的注释）。

```typescript
// 实际形状（src/user-tools.ts 的 foldUserState）
const { events, inheritedEventCount } = readFoldInput(session);
const folded = foldScheduleEventsCompat(events, inheritedEventCount);
const owned  = foldOwnedIds(events);              // 历史伴生事件，仅读兼容
const ownership = allOwnership(sessionId);        // sidecar 为准
```

fold 结果按 `(offset, tail, sidecar 代数)` 缓存；sidecar 可在日志一个事件都不加的情况下被改写
（暂停项插话清留档就是这种路径），所以缓存判据必须带上 sidecar 的代数。

---

## 6. 存储层

### 6.1 三处落盘，职责不同

| 内容 | 位置 | 谁写 |
|---|---|---|
| 会话事件日志（含 `schedule/change`） | `<DSH_HOME>/sessions/<project-key>/<session-id>/session.v<N>.jsonl[.zstd]` | 宿主（本插件只 `session.append`） |
| 所有权 / 暂停留档 / 到期索引 | `<DSH_HOME>/plugin-state/later/<sessionId>.json` | 本插件（sidecar） |
| 投影 checkpoint 缓存 | 宿主 storage domain 的 `session_projcache`（磁盘上是 `<DSH_HOME>/storages/session_projcache/sessions/<sessionId>.json`） | 宿主（本插件只贡献 `stateSchema` + `stateVersion`） |

> 旧文档写的是 `~/.dsh/sessions/{session-id}/events.jsonl`，**两个字段都错**：真实布局多一层
> `--<project-key>--`（cwd 的路径编码）目录，文件名是**按格式代次编号**的
> `session.v4.jsonl.zstd`（当前 `SESSION_FORMAT_VERSION = 4`，压缩后缀由后端配置决定），v0 才叫
> `session.jsonl`。设备与宿主的 `dsh-session-persistence-jsonl`（`projectDir` / `sessionDir` /
> `generationLogFilename`）与 `dsh-session-format`（`sessionFormatLogFilename`）在这里逐条对上；
> 本机 `~/.dsh/sessions/` 下 2583 份 `session.v4.jsonl.zstd`、813 份 `session.v3…`、344 份
> `session.jsonl.zstd` 就是现成的实测。

**本插件从不直接读写会话日志文件**：读走 `session.ownEvents()`，写走 `session.append` +
`ctx.sessions.flush`。路径知识属于宿主，写进文档只是为了让排障的人找得到文件。

### 6.2 sidecar 的形状与版本

```typescript
/** src/ownership-store.ts */
interface OwnershipFile {
  readonly version: 1 | 2 | 3;                          // 当前写回 3
  readonly entries: Record<string, OwnedEntry>;          // schedule id → 所有权
  readonly paused?: Record<string, PausedEntry>;         // uid → 暂停留档（v1 无此字段）
}

interface OwnedEntry {
  readonly delivery: 'context' | 'user';  // 到点注入形态：/later 是 user，其余 context
  readonly createdAt: number;             // 创建时刻 epoch ms（诊断用）
  readonly uid?: string;                  // 稳定身份，跨 pause/resume/日志 id 变更
  readonly windowSeconds?: number;        // 进度条总窗口（resume 后 afterSeconds 只是剩余时长）
  readonly attachments?: readonly ScheduledAttachment[];
  readonly scheduledAt?: number;          // 到期时刻 epoch ms（v3 起新写入必带）
  readonly dispatchedAt?: number;         // 消化标记（只由 mirrorDueIndex 写）
}

interface PausedEntry {                   // 仅 kind==='after'；不进会话日志
  readonly uid: string;
  readonly prompt: string;
  readonly delivery: 'context' | 'user';
  readonly kind: 'after';
  readonly remainingSeconds: number;      // 暂停瞬间的剩余秒数（resume 时当 after_seconds）
  readonly originalScheduledAt: string;   // 原目标时刻（仅展示）
  readonly originalAfterSeconds?: number; // resume 后进度条不从 0 重跑
  readonly lastScheduleId: string;        // 暂停前的日志 id（审计/关联）
  readonly pausedAt: number;
  readonly attachments?: readonly ScheduledAttachment[];
}
```

**格式版本**（`CURRENT_VERSION = 3`，读入时接受 1/2/3）：

| 版本 | 引入 | 差异 |
|---|---|---|
| v1 | 2026-09-10 sidecar 化 | 只有 `entries`，**没有** `paused` |
| v2 | 暂停/恢复 | 增加 `paused`（uid → 留档） |
| v3 | issue #11b 宿主级扫描 | 每条 `entries` 带 `scheduledAt`，供零 live 会话时判断到期 |

读路径对 v1/v2 老条目**不在这里回算** `scheduledAt`：回算要读会话日志，而这一层是纯磁盘层、
没有 session 句柄。回算与「回算不出来就保守跳过并告警」都在扫描器注入的
`resolveScheduledAt`（`src/index.ts` 接线、`src/expiry-sweeper.ts` 的
`resolveScheduledAtFromLog` 执行）里，由需要到期时刻的消费者显式调用：`after` 用
`createdAt + afterSeconds`，`at` 用记录自带的时刻；拿不到会话句柄或回算不出就返回
`undefined`，扫描器保守跳过并告警一次。写回时统一升到 3。

其它已实测的边界：

- **原子写**：临时文件 + `rename`；`rename` 失败（跨设备等）退化为直接写目标文件。
- **损坏读**：JSON 解析失败把坏文件改名成 `<path>.corrupt-<ts>` 保留现场，按空表继续。
- **进程内缓存**按 `(mtimeMs, size)` 校验，热路径零读盘；每次落盘同时拨一次 sidecar 代数，
  fold 缓存据此失效（按会话记账，见 issue #207）。
- **路径解析优先级**：`DSH_LATER_STATE_DIR`（测试/便携）> 旧名 `DSH_SESSION_SCHEDULER_STATE_DIR`
  （升级过渡）> `$DSH_HOME` > `~/.dsh`。插件 2026-09-12 改名，旧目录
  `<home>/plugin-state/session-scheduler/` 在首次启动时自动迁移（目录 rename 优先，失败逐文件复制；
  不写一次性标记，重复执行天然幂等）。
- **容量**：每会话 ≤100 条（`DEFAULT_MAX_SCHEDULES`）；`listOwnershipSnapshots` 单文件上限 8MB，
  超限跳过该文件并告警，不让一个坏文件吃掉整轮扫描。
- **清理**：`mirrorDueIndex` 把「已消化」条目打上 `dispatchedAt`，60s 后从索引里摘掉；
  条目清空（且无暂停留档）的 sidecar 文件被顺手删掉，避免每轮扫描白付一次 `statSync`。

### 6.3 为什么所有权不在会话日志里（2026-09 缺口事故）

这一节是 §6 的存在理由，不是历史花絮：

1. 早期实现把「这条提醒由用户创建」记成一条自有事件 `session-scheduler/user-schedule`
   （`{version:1, operation:'add'|'remove', id, delivery?}`）。它不在宿主事件词汇表内。
2. 宿主持久化层在特定时序下会「seq 已消费但行未落盘」，恰好命中这类伴生事件：内存日志长度 +1，
   行却没写进磁盘，日志里留下**永久 seq 缺口**。
3. dsh-session 的读路径（含 v0→v3 格式迁移）对缺口 **fail-closed**，整份历史被拒读，GUI 表现为
   「历史加载失败：… has seq gap (expected N, got N+1)」。2026-09-10 用 position-aware 重编号脚本
   离线修复了 79 份受损日志（备份在 `~/.dsh/sessions/.seqgap-repair-backup-20260910/`），但伴生
   事件本身随行丢失、不可恢复。
4. 根治：所有权 + 投递形态完全移出会话日志，改存插件私有 sidecar（§6.2）。sidecar 是本地文件、
   加字段天然向后兼容，也不会把「一行写坏」放大成「整份历史不可读」。

**写序**：sidecar **先于** `session.append`（投影 fold 在 create 事件到达时按 sidecar 判定归属）；
`flush` 失败则**回滚** sidecar 并在日志侧补一笔反向事件，避免与日志漂移（issue #205）。
`delete` 在 `flush` 成功之后才撤销所有权；暂停项删除只清 sidecar（该 id 在 pause 时已被删出日志，
再补一条 `schedule/change delete` 会让日志读到不自洽状态）。

**读兼容**：日志里残留的历史伴生事件仍按原逻辑 fold（`OWNED_EVENT` / `foldOwnedIds`），
但插件不再产生它们。前提是那份历史已按 #58 迁移（`scripts/migrate-owned-events.mjs --apply`
给旧记录补 `ignorable: true`）——未迁移的旧日志会被宿主持久层整份拒读，根本轮不到 fold。

### 6.4 到期索引（`dispatchedAt` 的由来）

宿主级扫描器的到期视图**只能读 sidecar**：冷会话的日志读不到（`ctx.sessions.get` 按内核定义只
返回 live 会话），而「要不要叫醒」的判定恰好发生在会话还冷的时候。于是「投递真相」只能反过来
落地：由能读日志的那一方（runtime）在 `dispatch` 的同一同步块里把 fold 的端态镜像进去
（`mirrorDueIndex`），扫描器继续只读索引。

`dispatchedAt` 是那次镜像的消化标记，语义边界三条都是承重的：

- 只由 `mirrorDueIndex` 写，值 = 镜像那一刻的端态，**不是**投递时刻的精确记录；
- **不删条目**：`uid` / `attachments` / `windowSeconds` 必须留着，补偿重挂（`rearmOneShot`）
  在 dispatch **之后**才回读它们；
- 任何**显式写入新到期时刻**的覆盖写（create / edit / resume / 补偿重挂）都会清掉它。

### 6.5 客户端存储

```typescript
// src/client/local-store.ts；key = 'dsh-later:pending'
interface PendingSchedule {
  readonly clientSeq: number;   // 客户端自增序号，去重键
  readonly createdAt: number;   // epoch ms
  readonly payload: CreateCommandPayload;   // 与 slash 命令体一致
}
```

定位：**仅用于网络中断时的暂存与幂等重投，不是 source of truth**。刷新后以宿主投影为准；
同步成功才删除。面板状态（模式、选中日期/时刻、时区）全是 React state，不落盘。

---

## 7. 投影契约：`stateVersion: 5`

`src/projection.ts` 的 `userSchedulesProjectionUnit` 声明内部状态 schema 与版本：

```typescript
const userSchedulesStateSchema = z.object({
  sessionId: z.string(),                                  // init 由 header 注入
  owned: z.array(z.string()),                              // 用户工具创建的 schedule id 集合
  active: z.array(scheduleRecordStateSchema),              // 当前活动记录
  seedSeq: z.number(),                                     // 继承前缀切点（seq）
  paused: z.array(pausedStateSchema).default([]),          // sidecar 暂停留档镜像
});
```

**契约要求内部状态是 plain JSON**（持久化投影缓存的前提），所以 `owned` / `active` 用数组而不是
`Set` / `Map`；`stateSchema`（不是 `schema`）在恢复前校验状态；`wire: { viewSchema, view }`
才是让单元 client-visible 的形状——没有 `wire` 的单元会被宿主当 host-only 跳过，
`useProjection('userSchedules')` 永远读到 `undefined`（见 design-decisions §7）。

版本演进（每一段都是升版理由，不是例行 +1）：

| stateVersion | 引入 | 为什么必须升 |
|---|---|---|
| 2 | 初始 | 只有 active 列表 |
| 3 | sidecar 化（§6.3） | state 新增 `sessionId` + 所有权来自 sidecar；旧缓存的 fold 语义已不同 |
| 4 | 暂停/恢复 | `paused[]` 镜像进 state，wire 带 `status` / `remaining_seconds` |
| **5** | issue #11 | 继承前缀切点改由 `init` 的第二参数 `inheritedEventCount` 供给 |

**为什么 5 不能只改 fold、必须升版**（这条最容易被人「优化掉」）：v4 的缓存 cell 很可能正是被旧
版「见 end-seed 就清空」抹空的那份状态。宿主 `restore()` 只在 `ver` 相等时才从行的水位往后折
（`dsh-session-projection/lib/index.js:286-300`），尾部那条重放 `session/end-seed` 过了新 fold 只是
no-op，历史里的 create 事件**再也不会被重看**——不升版，修复对已中毒的会话永远不生效。
版本失配时 `restoreFloor()` 返回 0，宿主整段重折（同文件 223-231 行），中毒行随之作废；代价是
每个会话一次性重折，之后照常吃缓存。

**view 侧另有一条硬约束**：`viewUserScheduleProjection` 不能直接信任 `state.paused`——投影 cell
只在事件到达时由 `apply` 推进，而「删除暂停项」只清 sidecar、**不写会话事件**（见 §6.3 末）。
没有新事件就没有新帧，`state.paused` 会永久停在最后一次事件时的快照上。所以 view 必须**以
sidecar 为准重读**，`state.paused` 只是镜像。

---

## 8. Fork 隔离（AC-07）

判据是 **`init(header, inheritedEventCount)` 送进来的继承前缀长度**，不是 `session/end-seed`
事件：

- `seq < seedSeq` 的事件一律不进状态（`seedIsBefore`），于是派生会话不继承父会话的提醒；
- 投递通道 `foldUserState` → `readFoldInput` 吃的是**同一个数字**，两条通道口径一致。

为什么必须换掉按事件判：内核**每次冷恢复会话**都会在日志尾部补一条 `session/end-seed {}`，
它标记的是「本会话自己历史的重放结束」，不是归属边界。旧实现见该事件即清空 active，于是投影被
抹空而投递通道照常工作：提醒照发，dock 倒计时条与侧栏却是空的，用户看不见也就取消不掉。
也不能改按 `data.inherited === true` 分派——0.1.2-rc.1 的 fork 边界也只发 `{}`（那代根本没有
`inherited` 字段）。**决策不变（fork 不继承），只换判据。**

---

## 参考链接

- dsh-schedule 数据模型: `node_modules/@deepseek-ai/dsh-schedule/lib/types/types.d.ts`（随该包分发）
- 会话日志的物理布局与格式代次: `node_modules/@deepseek-ai/dsh-session-persistence-jsonl`、
  `node_modules/@deepseek-ai/dsh-session-format`、`node_modules/@deepseek-ai/dsh-session`
- DSH Session 文档: https://deepseek-harness.github.io/deepseek-harness/reference/subsystems/session/
- RFC 3339: https://datatracker.ietf.org/doc/html/rfc3339
- IANA 时区数据库: https://www.iana.org/time-zones
