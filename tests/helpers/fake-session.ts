/**
 * 测试共享桩件：**假的 `Session`**（13 个测试文件原先各自抄了一份）。
 *
 * ## 为什么要收成一份
 *
 * `class FakeSession` 此前在 13 个文件里各有一份（合计约 221 行），而且**彼此已经漂了**：
 * 有的 `append()` 返回事件、有的不返回；有的维护 `seq` 计数器、有的用 `events.length`；
 * 有的追加 `appended` 数组、有的不追加；有的 `header` 带 `seedLength`、有的不带 `id`。
 * 漂移的代价不是重复几行，而是**同一个假件在不同文件里对被测代码给出不同契约**：
 * 一处「append 返回事件」能让补偿路径测到东西，另一处不返回则那条路径根本没被走到，
 * 而两边都显示绿。
 *
 * 收成一份之后，形状只在这里定义一次，「只实现 fold 用到的这几个成员」这件事也有了
 * 类型上的落脚处 —— 这是它同时能给出类型、又不再骗人的原因。
 *
 * ## 与真 `Session` 的关系（刻意的）
 *
 * 真 `Session`（`@deepseek-ai/dsh-session`）有 `surface` / `inheritedEventCount` /
 * `firstLiveSeq` / `eventAt()` 等一大堆成员，**这个桩件一个都没有**。被测代码经由
 * `readOwnEvents()`（`src/session-surface.ts`）这条路，只用得到两件东西：
 *
 * 1. `ownEvents()` —— 0.1.2+ 形状，返回自有段事件；
 * 2. `header.seedLength` —— 0.1.1 兜底形状（`readOwnEvents` 的第二条回退）。
 *
 * 另外测试断言自己要读 `session.events`（待断言的日志）与 `header.id`（所有权 sidecar
 * 的键），所以这两样也在桩件里。
 *
 * 因此这里是 `Partial<Session>` 形状的**明确子集**，用 `asSession()` 转型交给被测 API：
 * 转型点集中在 `asSession()` 一处，而不是散落在每个 `const agent = { session }` 上；
 * 桩件真缺了被测代码要用的成员时，错的是**这里**这一个定义，不是 13 个文件。
 *
 * ## 为什么不直接 `implements Session`
 *
 * 那会要求把 `surface`/`firstLiveSeq`/`eventAt` 等一堆用不到的成员也造出来 ——
 * 造出来的假 `surface` 恰恰是「半成品假件冒充真实接口」的那类风险。测试的价值是
 * 捕获回归，不是自身类型完美；所以这里选择**诚实的最小面**：只声明真正实现了的成员，
 * 转型只发生在交给被测函数的那一处。
 *
 * @module tests/helpers/fake-session
 */

/** 一条会话事件的宽松形状（`type`/`data` 由写入方决定，测试只按它们过滤）。 */
export interface FakeSessionEvent {
  type: string;
  seq: number;
  time: number;
  /**
   * 事件负载。刻意是 `any` 而不是 `unknown`：不同测试往同一张日志里塞
   * `schedule/change` / `user/message` / 各代 payload 形状，断言要按各自的
   * `operation`、`delivery` 等字段直接读。桩件的用途是**记录写入**，不是校验
   * payload 契约 —— 校验那件事由 `src/` 里的类型和 wire 测试负责。
   */
  data: any;
}

/** `header` 里测试与 `readOwnEvents()` 真正读到的两个字段。 */
export interface FakeSessionHeader {
  id: string;
  seedLength: number;
}

/** 种子事件数组（`type`/`data` 由写入方给，`seq`/`time` 缺省时自动补齐）。 */
export type FakeSessionSeed = readonly Partial<FakeSessionEvent>[];

let defaultSeq = 0;

/**
 * 假 `Session`：只实现 `ownEvents()` / `header` / `events` / `append()`。
 *
 * 两种构造形状，取决于该文件既有的用法：
 *  - `new FakeSession(seed)` —— 种子事件数组，`seedLength` 恒为 0（多数文件用这个）；
 *  - `new FakeSession(seedLength, seedEvents)` —— `user-tools`／`pause`／`integration`
 *    那几个文件按 `(seedLength, events)` 调用，保留以维持原语义。
 */
export class FakeSession {
  readonly header: FakeSessionHeader;
  /** 完整日志（种子 + 追加）。测试直接读它做断言，`ownEvents()` 也返回它。 */
  readonly events: FakeSessionEvent[];
  /** 本次生命周期内追加的事件（有的文件用它验「到底写了什么」，没有则省略）。 */
  readonly appended: FakeSessionEvent[];
  /**
   * 游标：`readLogCursor()` 优先读 `session.seq`，缺了才退回 `ownEvents().length`。
   * 桩件保留它，让「有游标」这条路真的被走到（否则那些测试测的是回退分支）。
   */
  seq: number;

  constructor(seedOrLength: FakeSessionSeed | number | string = [], seedEvents: FakeSessionSeed = []) {
    // 三种既有构造形状：
    //  - 数组                       → 种子事件，seedLength 0；
    //  - (seedLength, seedEvents)   → 显式继承前缀长度；
    //  - 字符串                     → 显式 session id（投递/所有权路径要按 id 读 sidecar）。
    const id = typeof seedOrLength === 'string' ? seedOrLength : `session-fake-${++defaultSeq}`;
    const seedLength = typeof seedOrLength === 'number' ? seedOrLength : 0;
    const seed = typeof seedOrLength === 'string' || typeof seedOrLength === 'number' ? seedEvents : seedOrLength;
    this.header = { id, seedLength };
    // 种子事件补齐 `seq`/`time`，与内核「事件带顺序号」的形状一致；`data` 原样。
    this.events = seed.map((event, index) => ({
      type: event.type ?? '',
      seq: event.seq ?? index,
      time: event.time ?? 0,
      data: event.data,
    }));
    this.appended = [];
    this.seq = this.events.length;
  }

  /** 0.1.2+ 形状：被测的 `readOwnEvents()` 走这条。 */
  ownEvents(): readonly FakeSessionEvent[] {
    return this.events;
  }

  /** 追加一条事件；返回它（补偿/回滚路径会用到返回值）。 */
  append(type: string, data: any): FakeSessionEvent {
    const event: FakeSessionEvent = { type, seq: this.seq, time: Date.now(), data };
    this.events.push(event);
    this.appended.push(event);
    this.seq += 1;
    return event;
  }
}

/**
 * 把桩件交给**期望真 `Session`** 的被测 API。
 *
 * 转型只在这一处发生，并带注释说明放宽的理由：桩件实现了被测代码经
 * `readOwnEvents()`／`contract` 实际用到的 `ownEvents()`、`header`、`append()`，
 * 其余真 `Session` 成员（`surface`、`inheritedEventCount`、`eventAt`…）故意不实现
 * —— 见文件头「为什么不直接 implements Session」。
 */
export function asSession(session: FakeSession): any {
  // 放宽理由：本桩件只实现 fold/投递路径用到的 ownEvents()/header/append；
  // 真 Session 的 surface/firstLiveSeq/eventAt 等不参与被测逻辑，故不伪造。
  return session as unknown as any;
}
