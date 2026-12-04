/**
 * 投递确认的「队列命运」判据（issue：一次重试变成三份提醒）。
 *
 * ## 这个文件锁住的现场
 *
 * 2026-12-04 的真实日志（`session-28f09f0a-…`）：
 *
 *   14:42:22.094  agent/inbox/spliced  inserted:[本条]     ← 投递成功，耐久在日志里
 *   14:42:22.095  turn/start
 *   14:42:22.096  agent/inbox/spliced  removedCount:1      ← driver claim，无 outcome
 *   14:42:22.702  compaction/start                          ← 自动压缩卡住 step ~64s
 *   14:42:24.137  command/done  delivery_unconfirmed        ← 旧判据 2s 后判未确认
 *   14:42:24.127  schedule/change create                    ← 补偿重挂（多余）
 *   14:43:27.101  user/message  本条                        ← 晚到 65s，但确实送达
 *
 * 旧判据只认 `user/message`，于是「已经送达」被判成「可能丢了」，`keep` 策略重挂一条，
 * 用户点两次重试 ⇒ 同一份提醒发三遍。本文件钉住新的三态判据：
 *
 *  - `delivered`：日志里已有它的 `user/message`；
 *  - `queued`：仍停在队列里，**或**曾被 driver 从 `next-turn` claim 走（无 `outcome` 的移除）；
 *  - `unconfirmed`：以上都没有（含 `outcome:'canceled'` 的显式丢弃）。
 *
 * 其中两条是**承重**的、容易被"顺手放宽"改坏的：
 *
 *  1. `next-step` 的 claim **不算** `queued`。那条路径正是 `delivery.ts` 开篇记录过
 *     的静默丢失：批次被一个请求上下文已定的 step 取走，日志里有 `user/message` 却不进
 *     请求。放宽它等于让 `steerDelivery='steer'` 档重新变成"丢了也报成功"。
 *  2. `outcome:'canceled'` 的移除**不算** claim。那是 `clear()` / `remove()` / `replace()`
 *     这类显式丢弃（用户清空队列、删除条目），消息没进 surface 就是真没送到。
 * @module tests/delivery-queued
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyDelivery, confirmDelivery } from '../lib/delivery.js';
import { UserScheduleRuntime } from '../lib/runtime.js';
import { foldScheduleEventsLikeUpstream as foldScheduleEvents } from '../lib/user-tools.js';
import { recordOwnership } from '../lib/ownership-store.js';
import { freshOwnershipDir } from './helpers/ownership-state.ts';
import { FakeAgent, asAgent } from './helpers/fake-agent.ts';
import { FakeSession } from './helpers/fake-session.ts';

/** FakeLog 只实现 ownEvents/eventAt/seq，交给被测函数时统一转型。 */
const asSession = (log: FakeLog): any => log as unknown as any;

freshOwnershipDir();

let seq = 0;

/** 现代形状的最小假 Session：`seq` + `eventAt` + `ownEvents`（与 delivery-cursor 同形）。 */
class FakeLog {
  header: any;
  inheritedEventCount: any;
  log: any[];

  constructor() {
    this.header = { id: `session-queued-${++seq}` };
    this.inheritedEventCount = 0;
    this.log = [];
  }

  get seq() {
    return this.log.length;
  }

  ownEvents() {
    return this.log.slice(this.inheritedEventCount);
  }

  eventAt(at: any) {
    return this.log[at];
  }

  /** 内核投递原语第一步：把消息插进队列（`inserted` 里是那条完整消息）。 */
  spliceIn(target: string, message: any) {
    this.log.push({
      type: 'agent/inbox/spliced',
      seq: this.log.length,
      time: Date.now(),
      data: { target, start: 0, inserted: [message] },
    });
  }

  /** driver 的 claim：移除且**没有** `outcome`。 */
  claim(target: string, count = 1) {
    this.log.push({
      type: 'agent/inbox/spliced',
      seq: this.log.length,
      time: Date.now(),
      data: { target, start: 0, removedCount: count, inserted: [] },
    });
  }

  /** 显式丢弃（clear/remove/replace）：移除且带 `outcome:'canceled'`。 */
  cancel(target: string, count = 1) {
    this.log.push({
      type: 'agent/inbox/spliced',
      seq: this.log.length,
      time: Date.now(),
      data: { target, start: 0, removedCount: count, inserted: [], outcome: 'canceled' },
    });
  }

  journal(messageId: string) {
    this.log.push({
      type: 'user/message',
      seq: this.log.length,
      time: Date.now(),
      data: { id: messageId },
    });
  }
}

const m = (id: string) => ({ id, role: 'user', content: [{ type: 'text', text: 'x' }] });

test('队列命运：进 next-turn 未消费 → queued（这就是那次 65s 停顿的现场）', () => {
  const log = new FakeLog();
  log.spliceIn('next-turn', m('msg-1'));
  assert.equal(classifyDelivery(asSession(log), 'msg-1'), 'queued', '耐久排队必须算送达证据');
});

test('队列命运：next-turn 被 driver claim（无 outcome）→ queued', () => {
  // 真实时序：inserted 之后 2ms 就被 claim。此刻日志里既不在队列、也还不是 user/message，
  // 旧判据在这一刻判未确认——补偿重挂就是从这里冒出来的。
  const log = new FakeLog();
  log.spliceIn('next-turn', m('msg-2'));
  log.claim('next-turn');
  assert.equal(classifyDelivery(asSession(log), 'msg-2'), 'queued', 'next-turn 的 claim 必须算送达');
});

test('队列命运：next-step 被 claim → unconfirmed（静默丢失那条路径不许放宽）', () => {
  const log = new FakeLog();
  log.spliceIn('next-step', m('msg-3'));
  log.claim('next-step');
  assert.equal(
    classifyDelivery(asSession(log), 'msg-3'),
    'unconfirmed',
    'next-step 批次可能落进请求上下文已定的 step，这条不能算成功',
  );
});

test('队列命运：显式取消（outcome=canceled）→ unconfirmed', () => {
  const log = new FakeLog();
  log.spliceIn('next-turn', m('msg-4'));
  log.cancel('next-turn');
  assert.equal(classifyDelivery(asSession(log), 'msg-4'), 'unconfirmed', '用户清队列不等于发送成功');
});

test('队列命运：claim 之后又落成 user/message → delivered', () => {
  const log = new FakeLog();
  log.spliceIn('next-turn', m('msg-5'));
  log.claim('next-turn');
  assert.equal(classifyDelivery(asSession(log), 'msg-5'), 'queued');
  log.journal('msg-5');
  assert.equal(classifyDelivery(asSession(log), 'msg-5'), 'delivered', '落 surface 后必须升级为 delivered');
});

test('队列命运：被取消后又重新插回队列 → queued', () => {
  const log = new FakeLog();
  log.spliceIn('next-turn', m('msg-6'));
  log.cancel('next-turn');
  assert.equal(classifyDelivery(asSession(log), 'msg-6'), 'unconfirmed');
  log.spliceIn('next-turn', m('msg-6'));
  assert.equal(classifyDelivery(asSession(log), 'msg-6'), 'queued', '重新排队后应恢复为 queued');
});

test('队列命运：别人的 splice 不得污染本条的判定', () => {
  const log = new FakeLog();
  log.spliceIn('next-turn', m('other'));
  assert.equal(classifyDelivery(asSession(log), 'msg-7'), 'unconfirmed');
});

test('confirmDelivery：queued 当场返回，不必等 user/message 落盘', async () => {
  const log = new FakeLog();
  log.spliceIn('next-turn', m('msg-8'));
  const startedAt = Date.now();
  const verdict = await confirmDelivery(asSession(log), 'msg-8', 1500);
  assert.equal(verdict, 'queued');
  assert.ok(
    Date.now() - startedAt < 200,
    '进了队列还等满了确认预算——这正是把 65s 停顿拖成「未确认」的旧行为',
  );
});

test('confirmDelivery：轮询期间先 claim 再落盘，判 queued 而不是 unconfirmed', async () => {
  const log = new FakeLog();
  for (let i = 0; i < 10; i += 1) log.spliceIn('next-turn', m(`noise-${i}`));

  const timer = setTimeout(() => {
    log.spliceIn('next-turn', m('msg-9'));
    log.claim('next-turn');
  }, 60);
  try {
    assert.equal(await confirmDelivery(asSession(log), 'msg-9', 1500), 'queued');
  } finally {
    clearTimeout(timer);
  }
});

/**
 * 端到端：agent 正忙（消息进队列即被 claim、`user/message` 迟迟不出现）时，
 * 「插话发送」必须报成功，且**不得**补偿重挂。
 *
 * 这个 agent 按真内核的形状投递：`followup` 写 `spliced(inserted)` 再写
 * `spliced(removedCount:1)`（无 outcome），**不写** `user/message` —— 正是
 * 2026-12-04 那 65 秒里的日志形状（`FakeAgent` 的 `splice:true` 会连
 * `user/message` 一起写，覆盖不到这个窗口）。
 */
class BusyAgent extends FakeAgent {
  #first = true;
  followup(message: any): void {
    this.messages.push(message);
    // 第一次投递：进队列后立刻被 claim，然后「卡住」——不写 user/message。
    this.session.append('agent/inbox/spliced', {
      target: 'next-turn',
      start: 0,
      inserted: [{ id: message.id, role: 'user', content: message.content }],
    });
    if (this.#first) {
      this.session.append('agent/inbox/spliced', {
        target: 'next-turn',
        start: 0,
        removedCount: 1,
        inserted: [],
      });
      this.#first = false;
    }
  }
}

function setupBusy({ settings = {} } = {}) {
  freshOwnershipDir();
  const sessionId = 'session-busy';
  const uid = 'uid-busy-1';
  const record = {
    id: 'schedule-1',
    kind: 'after',
    prompt: '忙时插话',
    afterSeconds: 600,
    scheduledAt: new Date(Date.now() + 600_000).toISOString(),
  };
  const session = new FakeSession([
    { type: 'schedule/change', seq: 0, time: 0, data: { version: 1, operation: 'create', schedule: record } },
  ]);
  session.header.id = sessionId;
  recordOwnership(sessionId, record.id, 'user', uid);
  const agent = new BusyAgent({ id: 'agent-busy', session, echo: false });
  const ctx = {
    sessions: { flush: async () => true },
    agents: { get: () => agent, roots: () => [agent] },
    logger: { warn: () => undefined, info: () => undefined },
  };
  const runtime = new UserScheduleRuntime(ctx as any, asAgent(agent), () => ({
    steerDelivery: 'followup',
    confirmDelivery: true,
    onUnconfirmed: 'keep',
    ...settings,
  }));
  return { session, agent, runtime, uid, record };
}

const dispatches = (session: any) =>
  session.events.filter((e: any) => e.type === 'schedule/change' && e.data.operation === 'dispatch');

const createsOf = (session: any) =>
  session.events.filter((e: any) => e.type === 'schedule/change' && e.data.operation === 'create');

test('端到端：agent 忙、消息停在队列 → 插话成功，且不重挂（不多出一条提醒）', async () => {
  const { session, runtime, uid } = setupBusy();
  const startedAt = Date.now();
  const result = await runtime.steerById(uid);

  assert.equal(result.ok, true, '消息已耐久入队，不该报「投递未确认」');
  assert.ok(Date.now() - startedAt < 500, '仍在等 user/message 落盘——那正是旧行为的病根');
  assert.equal(dispatches(session).length, 1, '出列标记必须写下');

  assert.equal(createsOf(session).length, 1, '补偿重挂不该发生——原消息已在队列里，再挂一条就是重复提醒');
  assert.equal(foldScheduleEvents(session.events, 0).active.length, 0, '提醒应已出列');
});

/**
 * 反面对照：真的没有证据时，旧行为**必须**原样保留。
 *
 * 判据放宽on的代价只有一种：把「真丢失」也认成成功。所以这条用例用同一个
 * `BusyAgent`，但把它的第一批 splice 换成「进队列随后被显式取消」——
 * 日志里再也找不到这条消息的任何去向，`keep` 策略必须照旧重挂并报可重试。
 */
class VanishingAgent extends FakeAgent {
  followup(message: any): void {
    this.messages.push(message);
    this.session.append('agent/inbox/spliced', {
      target: 'next-turn',
      start: 0,
      inserted: [{ id: message.id, role: 'user', content: message.content }],
    });
    this.session.append('agent/inbox/spliced', {
      target: 'next-turn',
      start: 0,
      removedCount: 1,
      inserted: [],
      outcome: 'canceled',
    });
  }
}

function setupVanishing() {
  freshOwnershipDir();
  const sessionId = 'session-vanish';
  const uid = 'uid-vanish-1';
  const record = {
    id: 'schedule-1',
    kind: 'after',
    prompt: '被取消的插话',
    afterSeconds: 600,
    scheduledAt: new Date(Date.now() + 600_000).toISOString(),
  };
  const session = new FakeSession([
    { type: 'schedule/change', seq: 0, time: 0, data: { version: 1, operation: 'create', schedule: record } },
  ]);
  session.header.id = sessionId;
  recordOwnership(sessionId, record.id, 'user', uid);
  const agent = new VanishingAgent({ id: 'agent-vanish', session, echo: false });
  const ctx = {
    sessions: { flush: async () => true },
    agents: { get: () => agent, roots: () => [agent] },
    logger: { warn: () => undefined, info: () => undefined },
  };
  const runtime = new UserScheduleRuntime(ctx as any, asAgent(agent), () => ({
    steerDelivery: 'followup',
    confirmDelivery: true,
    onUnconfirmed: 'keep',
  }));
  return { session, runtime, uid };
}

test('端到端：真丢失（队列里被取消）→ 仍报未确认并重挂', async () => {
  const { session, runtime, uid } = setupVanishing();
  const result = await runtime.steerById(uid);

  assert.equal(result.ok, false, '没有任何送达证据时必须如实报失败');
  assert.equal(result.code, 'delivery_unconfirmed');
  assert.equal(createsOf(session).length, 2, 'keep 策略下必须补偿重挂一条，否则真丢失就静默了');
  assert.equal(
    foldScheduleEvents(session.events, 0).active.length,
    1,
    '端态必须仍是「一条活动提醒」，用户能重试',
  );
});
