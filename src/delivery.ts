/**
 * 插话投递的「投递 + 送达确认」原语。
 *
 * 为什么需要投递确认：`agent.steer()` 把消息放进 `next-step`，语义是「下一个 step
 * 边界消费」。若插话恰好撞上 `turn/start`，核心的 `inbox.claim('next-step', …)` 会把
 * **整批** `next-step` 取走交给一个**请求上下文已定**的 step —— 消息落进 surface
 * （日志里确有一条 `user/message`）却不进实际请求，即**静默丢失**。实测时序：
 *
 *   t+0ms   agent/inbox/spliced  → 插入 next-step
 *   t+1ms   turn/start           → turn 17 开始（同一毫秒）
 *   t+1ms   agent/inbox/spliced  → removedCount:1, inserted:[]  ← 被 claim 吞掉
 *   t+17ms  request/header       → 请求已按旧上下文构造
 *
 * `agent.followup()` 入 `next-turn`，与 `next-step` 是两条独立队列，
 * `claim('next-step', …)` 不触碰它，**结构上不存在**这个竞态 —— 故默认用它。
 *
 * 送达确认**只读会话日志**，不监听 `inbox/claimed` / `request/header` 等运行时
 * 事件：那些事件的顺序是核心内部实现细节，监听它们等于把插件耦合到核心时序上，
 * 核心一改就静默失效。日志格式是插件已经在依赖的稳定面（`foldUserState` 同源）。
 * @module dsh-later/delivery
 *
 * ## 只认 `user/message` 是不够的（issue：投递未确认导致重复提醒）
 *
 * 曾经的判据是「日志里有没有这条 message id 的 `user/message`」，2s 内没有就判未确认。
 * 但内核的投递是**两段式**的：`followup`/`steer` 先把消息写进 `agent/inbox/spliced`
 * （耐久、已在日志里），`user/message` 要等 driver 在**下一个 step 边界把自己 append
 * 进 surface 时**才出现。两段之间的间隔不归插件控制，实测出现过 65s：
 *
 *   14:42:22.094  spliced（inserted: 本条）        ← 投递已经成功且耐久
 *   14:42:22.095  turn/start
 *   14:42:22.096  spliced（removedCount:1）        ← driver 已 claim，不再排队
 *   14:42:22.702  compaction/start                  ← 自动压缩把 step 卡住 ~64s
 *   14:43:27.101  user/message（本条）              ← 晚到 65s
 *
 * 中间那一刻的日志里，这条消息**既不在队列、也还不是 `user/message`**——旧判据于是
 * 在 2s 后判「未确认」，`onUnconfirmed='keep'` 便按「可能丢了」补偿重挂一条，而原消息
 * 其实已经送达。用户点一次重试就多出一条，点两次多两条（同一份提醒发三遍）。
 *
 * 所以确认判据改为读**队列命运**（{@link DeliveryVerdict}），三个面都从持久化日志推出：
 *
 *  - `delivered`：日志里有它的 `user/message`（与旧判据同义）；
 *  - `queued`：它仍在某条队列里，或**曾被 driver 从 `next-turn` claim 走**——
 *    claim 在日志里留下的是「spliced 插入 → spliced 移除且**没有** `outcome:'canceled'`」
 *    这条签名（{@link applySpliceFate}），是耐久事实，不是运行时事件；
 *  - `unconfirmed`：以上都没有（含被 `outcome:'canceled'` 显式丢弃）。
 *
 * 为什么 `next-step` 的 **claim** 不算 `queued`：那正是上面那段竞态——被 claim 走的
 * `next-step` 批次交给的是一个请求上下文**已经构造好**的 step，消息可能落进 surface
 * 却不进那次请求；历史实测里更常见的是「插入后同毫秒被 claim 移除、连 `user/message`
 * 都不留」。两个分支都说明：**claim 那一步才是丢失时刻**。这条判据不能因为「多数情况
 * 没问题」而放宽，否则 `steerDelivery='steer'` 档下静默丢失会重新变成「已确认」。
 *
 * 反过来，**仍停在** `next-step` 里（还没被取走）算 `queued`：它耐久地待在队列里，
 * 丢失窗口（claim）还没有发生，`steer` 档下 agent 正忙时会在这里停上很久——把它判成
 * 失败正是本次要修的那类假阴性。这笔取舍是刻意的：宁可让「claim 前就看一眼」算成功，
 * 也不在正常排队时反复喊「未确认」。
 *
 * ## 这个判据明确接受的代价
 *
 * 判成 `queued` 之后，消息仍可能被用户**清空队列**（`inbox.clear()` / 逐条删除）而
 * 最终没进 surface。那一次不会再重挂——与旧行为不同，旧行为会在 2s 后判未确认并重挂。
 * 这里选「不重挂」：重挂的前提是「可能丢了」，而队列里确实有一条用户刚刚亲手删掉的
 * 消息时，再挂一条等于把用户刚取消的东西塞回去；且旧行为那条重挂本身就会在
 * 「消息其实还在队列里」的正常时序下产出重复提醒（本次事故）。日志里 `outcome:'canceled'`
 * 那一支仍然判 `unconfirmed`，所以「投递当时就被丢弃」这类真丢失不受影响。
 */

import type { Session, SessionEvent } from '@deepseek-ai/dsh-session';
import type { UserMessage } from '@deepseek-ai/dsh-llm';
import { readEventAt, readLogCursor, readOwnEvents } from './upstream-compat.js';

/** 投递方式（与 settings 的 steerDelivery 同源，避免循环依赖故在此重述）。 */
export type DeliveryMode = 'followup' | 'steer';

/**
 * 投递判定结果（见模块头「只认 user/message 是不够的」）。
 *
 * - `delivered`：消息已是会话 surface 的一部分（日志里有 `user/message`）；
 * - `queued`：消息已**耐久**地进了投递队列、或已被 driver 从 `next-turn` 取走，
 *   只是还没到它落成 `user/message` 的时刻。对调用方而言与 `delivered` 同为成功——
 *   两者的差别只在于「什么时候看到它」，不构成重试的理由；
 * - `unconfirmed`：日志里找不到任何证据。这才是真正该让用户看到「可重试」的态。
 */
export type DeliveryVerdict = 'delivered' | 'queued' | 'unconfirmed';

/**
 * 投递确认的超时预算。
 *
 * 正常核对在**毫秒级**完成（消息 append 后同一次宏任务内即可读到）；2s 是留给
 * 极端调度延迟的宽裕上限，超时即判「未确认」——宁可让用户看到可重试的提示，
 * 也不要静默当成成功。
 *
 * 注意：自改为读「队列命运」之后，本预算只覆盖 `unconfirmed` 那条**真失败**路径；
 * 消息一旦进队列就当场判 `queued` 返回，不再需要等它落成 `user/message`。所以
 * 上面那次 65s 的压缩停顿不会再把它拖成未确认。
 */
export const DELIVERY_CONFIRM_TIMEOUT_MS = 2000;

/** 投递确认轮询间隔（远小于超时预算，保证正常情况一两轮即命中）。 */
const CONFIRM_POLL_INTERVAL_MS = 25;

const sleep = (ms: number): Promise<void> =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/** 单条事件里是否带着这个 message id（判据与旧实现逐字一致，只是不再一次读全表）。 */
function eventCarriesMessage(event: unknown, messageId: string): boolean {
  const data = (event as { data?: unknown }).data;
  if (data === null || typeof data !== 'object') return false;
  const record = data as { content?: unknown; id?: unknown; message?: unknown };
  // user/message 形态：{ content, source, role, id }
  if (record.id === messageId) return true;
  // assistant/step 等包裹形态：{ message: { id, ... } }
  const nested = record.message;
  return nested !== null && typeof nested === 'object' && (nested as { id?: unknown }).id === messageId;
}

/**
 * 日志中是否出现该 message id 的 `user/message`。
 *
 * 单看这一条已经**不足以**判送达（见模块头），保留它是为了：
 *  1. `delivered` 那一档的判据本身；
 *  2. 诊断与测试里「消息到底落进 surface 没有」这个更窄的问题。
 */
export function hasMessageInLog(session: Session, messageId: string): boolean {
  try {
    for (const event of readOwnEvents(session)) {
      if (eventCarriesMessage(event, messageId)) return true;
    }
  } catch {
    // 读日志失败一律按「未确认」处理：不确认就不敢写 dispatch。
    return false;
  }
  return false;
}

/** 两条投递队列（与内核 `ReactLoopInbox` 的 key 同源）。 */
type InboxTarget = 'next-turn' | 'next-step';

function isInboxTarget(value: unknown): value is InboxTarget {
  return value === 'next-turn' || value === 'next-step';
}

/**
 * 单条消息在日志里的「命运」。
 *
 * 刻意只跟踪**我们这一条**（而不是维护整张队列）：一次插话只有一个 message id，
 * 逐事件做的是 O(1) 的位置算术，不需要为了回答一个是非题把整份 inbox 折出来。
 */
interface MessageFate {
  /** 仍停在哪条队列里（= 耐久排队中）。 */
  pendingIn: InboxTarget | undefined;
  /** 在 `pendingIn` 这条队列里的位置（用于判断后续 splice 是否把它删掉/移位）。 */
  pendingPos: number | undefined;
  /** 被 driver claim 走的队列（日志里那条「移除且无 outcome」的 splice 签名）。 */
  claimedFrom: InboxTarget | undefined;
  /** 已经落成 `user/message`。 */
  journaled: boolean;
}

function newFate(): MessageFate {
  return { pendingIn: undefined, pendingPos: undefined, claimedFrom: undefined, journaled: false };
}

/** splice 荷载里本判据用到的四个字段（其余（如 `outcome`）在这里只是可有可无的信息）。 */
interface SplicePayload {
  readonly target?: unknown;
  readonly start?: unknown;
  readonly removedCount?: unknown;
  readonly inserted?: unknown;
  readonly outcome?: unknown;
}

/**
 * 把一条 splice 事件应用到本消息的「命运」上。
 *
 * 语义按内核 `ReactLoopInbox.mutate` 归一化后执行（`next = inbox.toSpliced(start,
 * removedCount, ...inserted)`），但只算我们这一条：
 *
 *  1. 若它正停在目标队列里且落在被删区间 → 摘掉；`outcome === 'canceled'` 说明是
 *     `clear()` / `remove()` / `replace()` 这类**显式丢弃**（用户删提醒、取消队列），
 *     其余（没有 outcome）就是 driver 的 `claim`。
 *  2. 若它正停在目标队列里、但在被删区间之后 → 位置随 `inserted.length - removedCount` 平移。
 *  3. 若它出现在 `inserted` 里 → 重新排队（位置 = `start + index`），并把此前的 claim
 *     标记作废（同一条 id 又进了队列，当然还算排队中）。
 */
function applySpliceFate(fate: MessageFate, messageId: string, raw: unknown): void {
  if (raw === null || typeof raw !== 'object') return;
  const splice = raw as SplicePayload;
  if (!isInboxTarget(splice.target)) return;
  const target = splice.target;
  const start = typeof splice.start === 'number' && Number.isSafeInteger(splice.start) && splice.start >= 0
    ? splice.start
    : 0;
  const removed = typeof splice.removedCount === 'number' && Number.isSafeInteger(splice.removedCount) && splice.removedCount > 0
    ? splice.removedCount
    : 0;
  const inserted: readonly unknown[] = Array.isArray(splice.inserted) ? splice.inserted : [];

  if (fate.pendingIn === target && fate.pendingPos !== undefined) {
    const pos = fate.pendingPos;
    if (pos >= start && pos < start + removed) {
      fate.pendingIn = undefined;
      fate.pendingPos = undefined;
      if (splice.outcome === 'canceled') {
        // 显式丢弃：连此前的 claim 判定一起作废，否则「claim 过又取消」会被误判成排队中。
        fate.claimedFrom = undefined;
      } else if (fate.claimedFrom === undefined) {
        fate.claimedFrom = target;
      }
    } else if (pos >= start + removed) {
      fate.pendingPos = pos - removed + inserted.length;
    }
  }

  if (fate.pendingIn === undefined) {
    const index = inserted.findIndex((message) => eventCarriesMessage({ data: message }, messageId));
    if (index >= 0) {
      fate.pendingIn = target;
      fate.pendingPos = start + index;
      fate.claimedFrom = undefined;
    }
  }
}

/** 把一条事件应用到「命运」上；非 splice 的事件按旧判据处理。 */
function applyFate(fate: MessageFate, messageId: string, event: SessionEvent | undefined): void {
  if (event === undefined || event === null) return;
  const type = (event as { type?: unknown }).type;
  if (type === 'agent/inbox/spliced') {
    applySpliceFate(fate, messageId, (event as { data?: unknown }).data);
    return;
  }
  /**
   * `delivered` 那一档沿用**旧判据逐字不变**：任何事件里带着这个 message id 就算进了
   * surface（`user/message` 的 `{id}`，以及 `assistant/step` 等包裹形态的
   * `{message:{id}}`）。不要在这里收窄成「只认 `user/message`」——那会把旧实现能认出
   * 的包裹形态判漏，属于纯粹的判据退化。
   */
  if (eventCarriesMessage(event, messageId)) fate.journaled = true;
}

/**
 * 由「命运」给出判定。
 *
 * 判定顺序是承重的：`journaled` 优先（既落了 surface 就是 `delivered`，无论此前排过队
 * 还是被 claim 过）；其次是「仍排队」与「被 `next-turn` claim」两档 `queued`（原因见
 * 模块头最后一段）；其余一律 `unconfirmed`。
 */
function verdictOf(fate: MessageFate): DeliveryVerdict {
  if (fate.journaled) return 'delivered';
  if (fate.pendingIn !== undefined) return 'queued';
  if (fate.claimedFrom === 'next-turn') return 'queued';
  return 'unconfirmed';
}

function foldFate(session: Session, messageId: string): MessageFate {
  const fate = newFate();
  try {
    for (const event of readOwnEvents(session)) applyFate(fate, messageId, event);
  } catch {
    // 读日志失败一律按「未确认」处理：不确认就不敢写 dispatch、更不敢重挂。
  }
  return fate;
}

/**
 * 一次全量扫描给出的判定（同步、无轮询）。
 *
 * 给「已经在轮询窗口里判了未确认、但消息恰好晚一步落盘」的收尾复核用：插话路径在
 * 决定补偿重挂**之前**再调一次本函数，能把「2s 边界上的竞态」再关掉一层。
 */
export function classifyDelivery(session: Session, messageId: string): DeliveryVerdict {
  if (messageId.length === 0) return 'unconfirmed';
  return verdictOf(foldFate(session, messageId));
}

/**
 * 等待投递在日志里留下证据；超时返回 `unconfirmed`。
 *
 * 第一枪必须是**全量**扫：`deliver()` 之后消息往往在同一个宏任务里就落盘了（正常路径
 * 毫秒级），它就躺在已存在的日志尾部之前；若一上来就按「本次调用时抓的尾号」往前扫，
 * 反而会把它跳过。全量那一趟**同时**折出「队列命运」（{@link foldFate}），所以
 * `queued` 档也是当场就判，不必等 `user/message`。
 *
 * 之后每轮只扫**新增段**（`readEventAt` 增量），把新事件喂给同一份命运跟踪器：
 * 日志 append-only，未确认期间新增的事件必然落在上次扫到的位置之后。这比「每 25ms
 * 重跑一遍全量 fold」省一个量级——后者在 fork 会话上每次还会因 `ownEvents()`
 * 返回新拷贝而多拷一份全量日志。
 */
export async function confirmDelivery(
  session: Session,
  messageId: string,
  timeoutMs = DELIVERY_CONFIRM_TIMEOUT_MS,
): Promise<DeliveryVerdict> {
  if (messageId.length === 0) return 'unconfirmed';
  const fate = foldFate(session, messageId);
  const initial = verdictOf(fate);
  if (initial !== 'unconfirmed') return initial;

  let cursorSeq = readLogCursor(session).tail;
  const deadline = Date.now() + Math.max(0, timeoutMs);
  while (Date.now() < deadline) {
    await sleep(CONFIRM_POLL_INTERVAL_MS);
    const cursor = readLogCursor(session);
    if (cursor.tail < cursorSeq) {
      // 日志比扫描位点还短：会话被替换/重建过（例如换了个 Session 实例传进来）。
      // 这时增量扫会漏掉整段，退回全量扫一次——宁可多花一次，不要静默漏判。
      const refolded = foldFate(session, messageId);
      const refoldedVerdict = verdictOf(refolded);
      if (refoldedVerdict !== 'unconfirmed') return refoldedVerdict;
      cursorSeq = cursor.tail;
      continue;
    }
    while (cursorSeq < cursor.tail) {
      const at = cursorSeq;
      cursorSeq += 1;
      let event: SessionEvent | undefined;
      try {
        event = readEventAt(session, at);
      } catch {
        // 读失败按「未确认」收敛，并停在已扫位点：下一轮从这儿接着试。
        cursorSeq = at;
        break;
      }
      // 位点是空洞（内核契约上不该出现：`seq === log.length` 保证连续）就跳过继续扫，
      // 绝不能在这里 return——那会让位点永远卡在同一格，轮询到超时也追不上后续事件。
      applyFate(fate, messageId, event);
      const verdict = verdictOf(fate);
      if (verdict !== 'unconfirmed') return verdict;
    }
  }
  return 'unconfirmed';
}

/**
 * 取消息 id（`createUserMessage` 会生成 uuid）。
 *
 * `UserMessage.id` 在类型上是必填，但运行时若某代内核未填则这里回落空串，
 * 调用方的确认逻辑对空 id 一律判「无法确认」。
 */
export function messageIdOf(message: UserMessage): string {
  const id = (message as { id?: unknown }).id;
  return typeof id === 'string' ? id : '';
}
