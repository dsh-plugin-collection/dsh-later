/**
 * 用户调度的**折叠层**：把会话日志（+ sidecar）折成「当前还活着哪些提醒」。
 *
 * 本文件从 `user-tools.ts` 拆出（**纯搬运，逐字未改**）。它持有两条读视图：
 *  1. `schedule/change` 事件的 fold（`foldScheduleEventsCompat` 与
 *     `foldScheduleEventsLikeUpstream`）；
 *  2. 所有权与投递形态的 fold（`foldOwnedIds` / `foldOwnedDelivery` / `foldUserState`）。
 * 外加把「折失败」收敛成 `internal_error` 的唯一入口 `foldOrFail`。
 *
 * ## ⚠️ 这两条 fold 必须一起改（护栏随代码搬到了本文件，没有被拆散）
 *
 * `foldScheduleEventsCompat`（**产品路径**，本仓容错实现）与
 * `foldScheduleEventsLikeUpstream`（**测试对照**，按上游契约）在本文件里仍是相邻的两个
 * 函数，中间只隔一个文档块。拆分时刻意**没有把它们分到两个文件**——原因就是
 * `foldScheduleEventsLikeUpstream` 自己的文档块里那条约束：两者语义必须同步，否则
 * 「本仓写进日志的事件」与「按上游折出来的事件」会给出不同结论，而 AC-20
 * （与内核同时安装互不干扰）靠的正是这层对照。将来若有人把其中一个搬走，
 * 那条「两处必须一起改」的注释叙事必须**复制到两个文件**，否则护栏就丢了。
 *
 * 跨代实况：`dsh-schedule@0.2.2-alpha.3` 起上游不再导出 `foldScheduleEvents`
 * 与 `scheduleView`，本仓在 `schedule-compat.ts` 里做存在性探测（有上游就用上游、
 * 没有就用等价实现）。同一份日志在不同代次上由不同实现折叠 —— 这正是
 * 「两处同步」不能靠人记、只能靠护栏的理由。
 *
 * @module dsh-later/user-folds
 */

import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session';
import { resolveEveryOccurrence } from '@deepseek-ai/dsh-schedule';
import type { ScheduleRecord } from '@deepseek-ai/dsh-schedule';
import { OWNED_EVENT } from './domain.js';
import type { UserScheduleOwnedChange, UserScheduleDelivery } from './domain.js';
import type { HostText } from './locale-scope.js';
import { allOwnership, ownershipGeneration } from './ownership-store.js';
import {
  asLegacySchedules,
  decodeScheduleChangeCompat,
  pickUpstreamExport,
} from './schedule-compat.js';
import type { ScheduleChange } from './schedule-compat.js';
import type { UserScheduleError } from './user-errors.js';
import { readFoldInput, readLogCursor } from './upstream-compat.js';

type FoldScheduleEvents = (
  events: readonly SessionEvent[],
  inheritedEventCount?: number,
) => { readonly active: readonly ScheduleRecord[]; readonly seenIds: readonly string[] };

/** 上游 `foldScheduleEvents`；`0.2.2-alpha.3` 起不存在。 */
const upstreamFold = pickUpstreamExport<FoldScheduleEvents>('foldScheduleEvents');

/**
 * `foldScheduleEvents` 的本仓等价实现。
 *
 * 上游语义（`dsh-schedule` 的 `applyScheduleChanges`，照抄不是猜想）：
 *  - 校验 `inheritedEventCount` 是 `[0, events.length]` 内的安全整数；
 *  - 只折叠**继承前缀之后**的 `schedule/change` 事件；
 *  - `create` 要求 id 未被用过（`seenIds` 累积），随后进 `active`；
 *  - `delete` 要求目标在 `active` 里；
 *  - `dispatch`：一次性（after/at）直接出列；`every` 带 `acceptedAt`，按
 *    `resolveEveryOccurrence` 推进到下一次，没有下一次才出列。
 *
 * 上游用 `ScheduleLogError` 表达「日志不自洽」。本仓的读路径一贯是**跳过**而不是
 * 整份拒读（见 `projection.ts` 对 decode 失败的注释），所以这里对不自洽的序列
 * 直接忽略该条变更，保持与投影同一口径。
 */
function foldScheduleEventsCompat(
  events: readonly SessionEvent[],
  inheritedEventCount = 0,
): { readonly active: readonly ScheduleRecord[]; readonly seenIds: readonly string[] } {
  if (upstreamFold !== undefined) return upstreamFold(events, inheritedEventCount);
  const start =
    Number.isSafeInteger(inheritedEventCount) && inheritedEventCount >= 0 && inheritedEventCount <= events.length
      ? inheritedEventCount
      : events.length;
  const active = new Map<string, ScheduleRecord>();
  const seen = new Set<string>();
  for (const event of events.slice(start)) {
    if (event.type !== 'schedule/change') continue;
    let change: ScheduleChange;
    try {
      change = decodeScheduleChangeCompat(event.data);
    } catch {
      continue;
    }
    if (change.operation === 'create') {
      if (seen.has(change.schedule.id)) continue;
      seen.add(change.schedule.id);
      active.set(change.schedule.id, change.schedule as ScheduleRecord);
      continue;
    }
    if (change.operation === 'delete') {
      active.delete(change.id);
      continue;
    }
    const record = active.get(change.id);
    if (record === undefined) continue;
    if (record.kind !== 'every') {
      active.delete(change.id);
      continue;
    }
    const acceptedAt = (change as { acceptedAt?: string }).acceptedAt;
    if (acceptedAt === undefined) continue;
    const occurrence = resolveEveryOccurrence(record, Date.parse(acceptedAt));
    if (occurrence.nextScheduledAt === undefined) active.delete(change.id);
    else active.set(change.id, Object.freeze({ ...record, scheduledAt: occurrence.nextScheduledAt }) as ScheduleRecord);
  }
  return { active: [...active.values()], seenIds: [...seen] };
}

/**
 * 只读的 `foldScheduleEvents` 同义函数：**按上游契约**折 schedule/change。
 *
 * 名字里的 `LikeUpstream` 是刻意的：它不是「测试专用桩」——语义就是上游那个函数，
 * 只是上游从 `dsh-schedule@0.2.2-alpha.3` 起不再导出它，而本仓需要在任一内核代次上
 * 都能拿到同一份契约。叫 `…ForTest` 会让人以为它只是个假件，于是要么被悄悄改成
 * 「和本仓实现一样」而丢掉上游对照，要么被当成可以随便改的测试辅助。
 *
 * 签名与上游那个函数一致：有上游就用上游（与内核
 * `foldScheduleEvents(session.ownEvents())` 逐字同源），没有就用本仓等价实现
 * （{@link foldScheduleEventsCompat}）。
 *
 * 为什么不能直接在测试里 `import { foldScheduleEvents } from '@deepseek-ai/dsh-schedule'`：
 * 那个导出从 0.2.2-alpha.3 起就不存在了，在缺它的代次上是**链接期**硬失败，
 * 整个测试文件一条用例都跑不起来（不是某条断言红）。而 import 期的分支没人写得了，
 * 所以这个「有就用、没有就退回等价实现」的选择必须留在模块内部。
 *
 * 它**不**在产品路径上：`src/` 内部不使用它，产品代码一律走
 * `foldScheduleEventsCompat`。当前唯一消费者是 `tests/`——那些用例要「用上游折一遍」
 * 来对照本插件写入的事件（AC-20「与内核同时安装互不干扰」靠的就是这层对照）。
 */
export function foldScheduleEventsLikeUpstream(
  events: readonly SessionEvent[],
  inheritedEventCount?: number,
): { readonly active: readonly ScheduleRecord[]; readonly seenIds: readonly string[] } {
  return foldScheduleEventsCompat(events, inheritedEventCount ?? 0);
}

/**
 * 从会话日志导出「用户创建过的 schedule id 集合」。
 *
 * 只对**已迁移**的 pre-1.4 历史日志有意义（见 #58 与 `scripts/migrate-owned-events.mjs`）；
 * 新日志不再包含该事件，本函数对它们恒为空集。
 */
export function foldOwnedIds(events: readonly SessionEvent[]): Set<string> {
  const owned = new Set<string>();
  for (const event of events) {
    if (event.type !== OWNED_EVENT) continue;
    const data = event.data as unknown as UserScheduleOwnedChange;
    if (typeof data !== 'object' || data === null || data.version !== 1) continue;
    if (data.operation === 'add') owned.add(data.id);
    else if (data.operation === 'remove') owned.delete(data.id);
  }
  return owned;
}

/**
 * 从会话日志导出「schedule id → 到点注入形态」映射（默认 `context`）。
 * 供 runtime 在 dispatch 时按 `/later` 与 `/schedule` 分别注入。
 */
export function foldOwnedDelivery(
  events: readonly SessionEvent[],
): ReadonlyMap<string, UserScheduleDelivery> {
  const map = new Map<string, UserScheduleDelivery>();
  for (const event of events) {
    if (event.type !== OWNED_EVENT) continue;
    const data = event.data as unknown as UserScheduleOwnedChange;
    if (typeof data !== 'object' || data === null || data.version !== 1) continue;
    if (data.operation === 'remove') {
      map.delete(data.id);
      continue;
    }
    map.set(data.id, data.delivery ?? 'context');
  }
  return map;
}

/**
 * 会话级 fold 缓存（P1-6）：事件日志只增不改（事件溯源），
 * 按「数组身份 + 长度」判定命中——append 原地 push 使长度变化即失效；
 * 整体换数组则身份不同也失效。两种实现风格下都安全。
 *
 * 消除热路径（每次 drive / 每次工具调用）对全量日志的重复 O(n) 扫描。
 */
export interface UserFoldState {
  /**
   * `foldScheduleEvents` 的结果，按**本插件的读视图**收窄。
   *
   * 0.1.5 返回 `ScheduleRecord`；0.1.7 返回 `LegacyScheduleRecord`
   * （`title` 可选，因为 title 成为必填前写入的历史事件没有该字段），
   * 且 `ScheduleRecord` 联合新增了 daily/weekly/cron 三个本插件不产生的变体。
   *
   * 收窄到 `Legacy*` 视图对读路径是**语义正确**的：本插件只创建
   * after/at/every，title 缺失时投影回退到 prompt（见 projection.ts）。
   * 统一在此收口，避免每个消费点各写一次断言。
   */
  readonly folded: FoldedUserSchedules;
  readonly owned: ReadonlySet<string>;
  readonly delivery: ReadonlyMap<string, UserScheduleDelivery>;
}

/** fold 结果中本插件关心的字段面（`active` 按 Legacy 视图收窄）。 */
export interface FoldedUserSchedules {
  readonly active: readonly ScheduleRecord[];
  readonly seenIds: ReadonlySet<string>;
}

interface FoldCacheEntry {
  /** 会话日志的继承前缀长度（fork 点变了必须重算）。 */
  readonly offset: number;
  /** 会话日志尾号（append-only，尾号不变即内容不变）。 */
  readonly tail: number;
  /** sidecar 变更代数：所有权/留档可以在日志不加事件的情况下被改写。 */
  readonly generation: number;
  readonly state: UserFoldState;
}

const foldCache = new WeakMap<object, FoldCacheEntry>();

/** fold 当前会话的完整用户调度状态（带缓存；调用方不得变更返回值）。
 *
 * 跨代 Session API 探测已收敛到 `upstream-compat.ts`（readFoldInput /
 * readLogCursor）——新 rc 若再改名只动那一处。
 *
 * 判据为什么从「数组引用 + 长度」换成「游标 + sidecar 代数」：`ownEvents()` 在
 * fork / 子代理会话（`inheritedEventCount > 0`）上每次 `log.slice()` 返回**新数组**，
 * 引用比较恒不命中——缓存对这类会话完全不存在，而且光是判定一次就要先拷一份全量
 * 日志。本函数在一次派发里被调两次（`runtime.driveOnce` 预算一次、维护事务内再算
 * 一次），插话路径同样两次，于是每个 fork 会话上的每一轮都白 fold 两遍。
 * 换成零分配的 `seq` 游标后，命中路径连日志数组都不必读。
 *
 * `generation` 那一维是新加的：结果里的 `owned`/`delivery` 有一部分来自 sidecar，
 * 而 sidecar 不属于会话日志。旧判据在 root 会话上本来就有这个盲区（引用+长度都
 * 不变时 sidecar 改了读不到），只是 fork 会话上缓存从不命中、反而看不见。既然这次
 * 让 fork 会话也开始吃缓存，就把这个盲区一并封掉——代价是任一会话写 sidecar 会让
 * 全部 fold 缓存作废，而写 sidecar 只发生在用户改动提醒时，那一刻本就该重算。
 */
export function foldUserState(session: Session): UserFoldState {
  const cursor = readLogCursor(session);
  // 代数按**会话**取（issue #207）：`mirrorDueIndex` 让 sidecar 变成每次投递都写的东西，
  // 全局那一枚于是变成"A 会话投递 ⇒ B 会话白折一遍全量日志"。拿不到 sessionId 时退回
  // 全局计数（广播式失效，语义与旧实现一致）。
  const sessionIdOf = session.header?.id;
  const generation = ownershipGeneration(
    typeof sessionIdOf === 'string' && sessionIdOf.length > 0 ? sessionIdOf : undefined,
  );
  const cached = foldCache.get(session);
  if (
    cached !== undefined &&
    cached.offset === cursor.offset &&
    cached.tail === cursor.tail &&
    cached.generation === generation
  ) {
    return cached.state;
  }
  // 只有真要重算时才读日志：命中路径上一次分配都没有。
  // 数组与前缀长度**成对**取自 readFoldInput——曾经这里是 `readOwnEvents()` 配
  // `cursor.offset`，等于把继承前缀排除两次，fork 会话上要么抛错要么静默丢最早的
  // 自有事件（见 upstream-compat.ts 的 readFoldInput 注释）。
  const { events, inheritedEventCount } = readFoldInput(session);
  // number 形式进入 foldScheduleEvents：0.1.2 brandshape 校验接受 safe integer；
  // 0.1.1 直接收 number。
  const folded = asLegacySchedules(foldScheduleEventsCompat(events, inheritedEventCount) as never);
  // 所有权与投递形态：sidecar 为准（新写入），日志中的历史 OWNED 事件作底
  // （仅对已迁移的历史日志有效，见 #58：未迁移的旧日志会被宿主整份拒读）。
  const sessionId = sessionIdOf;
  const owned = foldOwnedIds(events);
  const delivery = new Map(foldOwnedDelivery(events));
  if (typeof sessionId === 'string' && sessionId.length > 0) {
    for (const [id, entry] of Object.entries(allOwnership(sessionId))) {
      owned.add(id);
      if (!delivery.has(id)) delivery.set(id, entry.delivery);
    }
  }
  const state: UserFoldState = {
    folded,
    owned,
    delivery,
  };
  foldCache.set(session, { offset: cursor.offset, tail: cursor.tail, generation, state });
  return state;
}

/**
 * 折一次 fold，失败时折成 `internal_error`。**不抛**——所有调用点都要落一条回执。
 *
 * 为什么单独成形：`try { const state = foldUserState(agent.session); … } catch {
 * return { ok:false, code:'internal_error', message: text.t(errToolLogUnreadable) } }`
 * 在 create/list/delete/edit/pause/resume 六处重复，`code` 与字典键任一处抄错就是
 * 「同一个故障两种文案」。这里把「读不出日志 = internal_error」写成唯一一处。
 *
 * 返回判别式联合：`result.ok` 为 true 时带 `state`，否则是可以直接 return 的
 * 闭包错误值（`ok: false` 与 `UserScheduleError` 的判别式同源，故 `if (!r.ok)` 即可收窄）。
 * 不用 `instanceof` / 自定义类：回执值是会被 JSON 化的字面量，保持纯数据。
 * @param agent - 目标会话的 agent。
 * @param text - 本调用钉住的文案来源（事务体里一律用它，不依赖「此刻作用域是什么」）。
 */
export function foldOrFail(
  agent: Agent,
  text: HostText,
): { readonly ok: true; readonly state: UserFoldState } | UserScheduleError {
  try {
    return { ok: true, state: foldUserState(agent.session) };
  } catch {
    // 裸 `text.t(...)` 而不是 `internalError(text)`：后者在没拿到字典时兜底走
    // `hostT()`（当前作用域），而这里要的恰恰是随闭包带进来的那一份——事务体里
    // 「此刻作用域是什么」不该再被读一次。
    return { ok: false, code: 'internal_error', message: text.t('errToolLogUnreadable') };
  }
}
