/**
 * 用户调度的**持久化层**：per-agent 串行事务、日志 append 及其失败补偿、wire 视图序列化。
 *
 * 本文件从 `user-tools.ts` 拆出（**纯搬运，逐字未改**）。六个入口（create / list /
 * delete / edit / pause / resume）仍在 `src/user-tools.ts`；这里只放它们共用的那一层
 * 「排队 → append → flush → 失败回滚 → 序列化成回执」。
 *
 * **所有读改写操作按 agent 串行化**（同 dsh-schedule 的 agent-scoped 队列），
 * 保证 id 分配与 fold 不会并发竞争 —— 下面 `runUserScheduleTransaction` 的注释里
 * 「模块头承诺的按 agent 串行化」指的就是这一句。
 *
 * 为什么这一层要独立：补偿逻辑的每一条注释都是**事故复盘**（#205 的日志与 sidecar
 * 漂移、上游严格 fold 对复用 id 抛 `was reused`）。它和「参数怎么校验」
 * （`prompt-limits.ts`）、「日志怎么折」（`user-folds.ts`）是三种不同的关注点；混在
 * 一个文件里时，改一条校验文案的人要翻过几百行回滚逻辑。
 *
 * `ScheduleRecordView` 与 `serializeScheduleView` 在本文件里**仍然同处一处**：
 * `tests/attachment-lifecycle.test.mjs` 那条「类型声明的每个成员都必须被序列化器输出」
 * 的判据靠的就是两者可以就近逐字对比。拆分只改了那条护栏读取的文件路径，
 * 断言一个字没动 —— 原始意图（类型视图与序列化函数不许各改各的）原样保留。
 *
 * @module dsh-later/user-persistence
 */

import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Session, SessionEventMap } from '@deepseek-ai/dsh-session';
import { ScheduleId } from '@deepseek-ai/dsh-schedule';
import type { ScheduleRecord } from '@deepseek-ai/dsh-schedule';
import type { UserScheduleCreateInput } from './prompt-limits.js';
import {
  allocateScheduleIdCompat as allocateScheduleId,
  createAfterRecord as createAfterScheduleRecord,
  createAtRecord as createAtScheduleRecord,
  createEveryRecord as createEveryScheduleRecord,
  pickUpstreamExport,
  toChangePayload,
} from './schedule-compat.js';
import { foldUserState } from './user-folds.js';

/**
 * `ScheduleView` / `ScheduleState` / `ScheduleDeliveryMode` / `ScheduleChange`
 * 在 `dsh-schedule@0.2.2-alpha.3` 起一并从类型面移除（GitHub issue #12）。
 *
 * 这四个是本仓**读视图**的输入/输出形状，语义与旧版一致，因此在本仓自行声明，
 * 而不是跟着上游 import（跨代时上游会删、而本仓仍要用）：
 *  - `ScheduleState`：`scheduled`（还没到点）/ `overdue`（已到点未派发）；
 *  - `ScheduleDeliveryMode`：本插件恒为 `'host'`（提醒不离开所属会话）；
 *  - `ScheduleView` = `ScheduleRecord` + 上面两项；
 *  - `ScheduleChange`：`schedule/change` 事件解出的三种操作，**声明在
 *    `schedule-compat.ts`**（与解码器同处一层），这里再导出以保住
 *    `lib/types/user-tools.d.ts` 的既有导出面。
 */
export type ScheduleState = 'scheduled' | 'overdue';
export type ScheduleDeliveryMode = 'host';
export type ScheduleView = ScheduleRecord & {
  readonly state: ScheduleState;
  readonly deliveryMode: ScheduleDeliveryMode;
};
export type { ScheduleChange } from './schedule-compat.js';

type ScheduleViewFn = (record: ScheduleRecord, now: number) => ScheduleView;

/** 上游 `scheduleView`；`0.2.2-alpha.3` 起不存在。 */
const upstreamView = pickUpstreamExport<ScheduleViewFn>('scheduleView');

/**
 * `scheduleView` 的本仓等价实现。
 *
 * 上游实现只有两行：`{...record, state: now >= Date.parse(record.scheduledAt) ? 'overdue' : 'scheduled',
 * deliveryMode: 'host'}`（`dsh-schedule` 的 `scheduleView`）。`deliveryMode` 恒为 `'host'`
 * 是「提醒不离开所属会话」的固定语义，不是运行时参数，所以不需要跟着内核变。
 */
export function scheduleViewCompat(record: ScheduleRecord, now: number): ScheduleView {
  if (upstreamView !== undefined) return upstreamView(record, now);
  return Object.freeze({
    ...record,
    state: now >= Date.parse(record.scheduledAt) ? 'overdue' : 'scheduled',
    deliveryMode: 'host',
  }) as ScheduleView;
}

/** 记录视图的 snake_case 序列化。 */
export type ScheduleRecordView = {
  readonly id: string;
  readonly kind: ScheduleRecord['kind'];
  readonly prompt: string;
  readonly after_seconds?: number;
  readonly every_seconds?: number;
  readonly scheduled_at: string;
  readonly state: 'scheduled' | 'overdue';
  readonly delivery_mode: 'session-local';
  readonly source: 'user-tool';
};

/** 把 dsh-schedule 的 view 序列化为 snake_case 记录。 */
export function serializeScheduleView(view: ScheduleView): ScheduleRecordView {
  return {
    id: view.id,
    kind: view.kind,
    prompt: view.prompt,
    ...(view.kind === 'after' ? { after_seconds: view.afterSeconds } : {}),
    ...(view.kind === 'every' ? { every_seconds: view.everySeconds } : {}),
    scheduled_at: view.scheduledAt,
    state: view.state,
    // 0.1.5 内核给 'session-local'，0.1.7 改名为 'host'——两者语义相同
    // （提醒永不离开所属会话）。wire 契约对外归一为 'session-local'，
    // 避免内核改名传导到客户端与已存档的对话内容。
    delivery_mode: 'session-local',
    source: 'user-tool',
  };
}

/** 每个 agent 一个事务尾，串行化用户的读改写操作。 */
const tails = new WeakMap<object, Promise<void>>();

/** 在当前 agent 的事务尾之后运行操作。 */
export function runUserScheduleTransaction<T>(
  agent: Agent,
  operation: () => Promise<T>,
): Promise<T> {
  const run = (tails.get(agent) ?? Promise.resolve()).then(operation);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  tails.set(agent, tail);
  /**
   * 清位必须等 tail **落定之后**，而且只在仍是自己时才清。
   *
   * 原先写成 `try { return run } finally { …tails.delete(agent) }`：`finally` 紧跟
   * 在 `return run` 之后**同步**执行，那一刻 `run` 还是个 pending promise，队尾就
   * 被当场删掉了。下一个并发调用 `tails.get(agent)` 取到 undefined，于是直接起跑
   * ——模块头承诺的「按 agent 串行化」从未真正生效过。
   *
   * 为什么是「落定后 + 比对身份」两条一起：操作在跑的时候 tail 必须留在表里，第三
   * 个操作才会排到它后面；而自己已经不是队尾时不能清，那等于替后来者抹掉它正在排
   * 的位置。清早了 = 并发，清晚了 = 白占一条已落定的 promise（WeakMap 以 agent 为
   * 键不会泄漏，但没必要留着）。
   */
  tail.then(() => {
    if (tails.get(agent) === tail) tails.delete(agent);
  });
  return run;
}

/** 等待一个成功的持久化 barrier。 */
export async function flushSession(ctx: Context, session: Session): Promise<boolean> {
  try {
    return (await ctx.sessions.flush(session)) === true;
  } catch {
    return false;
  }
}

/**
 * 补偿事件里 `schedule/change` 的荷载类型。
 *
 * 直接取宿主 `SessionEventMap` 里的那一项，而不是本文件头那个同名的读视图
 * `ScheduleChange`：读视图被本仓收窄过（`{operation, schedule?}` 一组，不含 `version`），
 * 拿它当写载荷 tsc 会如实报不可赋值。这里让「写进日志的荷载」跟着宿主声明走，
 * 跨代时由宿主自己变更形状。
 *
 * 注（拆分时新增的一行）：上句说的「本文件头那个同名的读视图」在本文件里已不成立——
 * 那份读视图由 `schedule-compat.ts` 声明、`src/user-tools.ts` 再导出（名
 * `ScheduleChange`），与 `user-folds.ts` 的容错 fold 共用同一个解码器。取舍的理由不变。
 */
export type SessionChangePayload = SessionEventMap['schedule/change'];

/**
 * 一次写事务的日志侧补偿入口：**补偿本身失败只告警，绝不改写本次返回值**。
 *
 * 为什么补偿要单独成形：`append` 之后 `flush` 返回 false，说明内存里的日志可能没
 * 落盘（也可能只落了前半段）。那一刻唯一还能表达「这件事没成」的地方就是日志本身，
 * 而已经 append 的 create 无法撤销（上游 fold 对 id 复用与「删已 dispatch 的 id」
 * 都抛错——见 runtime.ts 的 `rearmOneShot` 那段）。于是补一笔**反向事件**把端态压回去。
 *
 * 为什么失败只 warn：此刻用户拿到的必须是「持久化未确认」这条真话。把补偿失败
 * 升级成另一种错误码，会让「日志侧到底有没有这笔」更难判断，而补偿其实并不保证
 * 成功（flush 已经不可用）。返回值不变是本函数的契约。
 *
 * 注意补偿事件**不再 flush**：刚失败的就是持久化 barrier，再调一次只会得到同样的
 * 结论；内存里的补偿事件已经进了日志，宿主下一次 flush（下一次成功事务）会带上它。
 */
export function compensateAppend(
  ctx: Context,
  session: Session,
  agent: Agent,
  events: readonly { readonly type: 'schedule/change'; readonly data: SessionChangePayload }[],
  reason: string,
): void {
  for (const event of events) {
    try {
      session.append(event.type, event.data);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      ctx.logger?.warn(`later: ${reason}补偿追加失败 agent "${agent.id}": ${detail}`);
    }
  }
}

/**
 * 把一条**因 flush 失败而从日志里消失**的旧记录重新立起来（edit 路径的日志侧补偿）。
 *
 * 为什么不按直觉写「create(旧 id)」：`dsh-schedule` 的严格 fold（0.1.5 / 0.1.7 / 0.2.1
 * 都导出版本）对**复用已见过的 id** 直接抛 `schedule id … was reused`，本仓在那些
 * 代次上取到的正是那条严格 fold（`upstreamFold` 存在就用它）。补一笔旧 id 会把整条
 * schedule 折叠路径打成永久抛错——下一次 `user_schedule_list` 直接回「日志读取失败」，
 * 比丢掉一条提醒更糟。0.2.2-alpha.3 起本仓自己的容错 fold 对复用 id 是静默跳过，
 * 于是同一份补偿在那一侧又会变成**什么都不做**。
 *
 * 所以走本仓已有的既有做法（`runtime.ts` 的 `rearmOneShot` 同一个理由）：**换新 id、
 * 保住内容与时刻**，uid 不变。三件事各有代价，都写着：
 *  - `after` 用「剩余秒数」重建，目标时刻按秒取整，最多漂 <1s；
 *  - `at` 原样保留 ISO 时刻；
 *  - `every` 只能按原间隔从「现在」重排，下一次时刻可能比原来晚不到一个间隔
 *    （周期提醒本来就没有「第几次」的概念，能够晚一点、不会早发）。
 *
 * @returns 重建后的日志 id；连事件都构造不出来时返回 undefined（调用方只告警）。
 */
export function restoreEditedRecord(
  folded: ReturnType<typeof foldUserState>['folded'],
  existing: ScheduleRecord,
  now: number,
): ScheduleRecord | undefined {
  const id = allocateScheduleId(folded);
  try {
    if (existing.kind === 'after') {
      const target = Date.parse(existing.scheduledAt);
      const remaining = Number.isFinite(target) ? Math.max(1, Math.ceil((target - now) / 1000)) : existing.afterSeconds;
      return createAfterScheduleRecord(id, existing.prompt, remaining, now);
    }
    if (existing.kind === 'at') {
      return createAtScheduleRecord(id, existing.prompt, existing.scheduledAt, now);
    }
    const everySeconds =
      existing.kind === 'every' && typeof existing.everySeconds === 'number' ? existing.everySeconds : 300;
    return createEveryScheduleRecord(id, existing.prompt, everySeconds, now);
  } catch {
    return undefined;
  }
}

/** 构造一条通过与 dsh-schedule 完全兼容的 `schedule/change` 记录。 */
export function buildScheduleRecord(input: UserScheduleCreateInput, id: ReturnType<typeof ScheduleId>, now: number): ScheduleRecord {
  if (input.at !== undefined) {
    return createAtScheduleRecord(id, input.prompt, input.at as Parameters<typeof createAtScheduleRecord>[2], now);
  }
  if (input.after_seconds !== undefined) {
    return createAfterScheduleRecord(id, input.prompt, input.after_seconds, now);
  }
  return createEveryScheduleRecord(id, input.prompt, input.every_seconds as number, now);
}
