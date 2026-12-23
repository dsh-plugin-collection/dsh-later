/**
 * user-tools 集成测试：用假 session/ctx 验证 create/list/delete，
 * 并验证写入的 `schedule/change` 事件能被 dsh-schedule 自身的 fold 解码
 * （AC-20 兼容性：与其同时安装互不干扰）。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
// `foldScheduleEvents` 自 dsh-schedule@0.2.2-alpha.3 起被移除，从上游具名 import 是
// 链接期硬失败（整个文件一条用例都跑不起来）。这里取本仓的同义实现：有上游走上游，
// 没有走 `foldScheduleEventsCompat`——正是要在跨代上都核对本插件写入的事件能被折出来。
import { MIN_EVERY_SECONDS } from '../lib/due.js';
import {
  DEFAULT_MAX_SCHEDULES,
  foldScheduleEventsLikeUpstream as foldScheduleEvents,
  userScheduleCreate,
  userScheduleDelete,
  userScheduleEditPrompt,
  userScheduleList,
} from '../lib/user-tools.js';
import { OWNED_EVENT } from '../lib/domain.js';
import { freshOwnershipDir, markOwnership } from './helpers/ownership-state.ts';
import { FakeAgent, asAgent } from './helpers/fake-agent.ts';
import { FakeSession, asSession } from './helpers/fake-session.ts';
import { allOwnership, findScheduleIdByUid, getOwnership, hasOwnership } from '../lib/ownership-store.js';

/** 极简假 Session：支持 events/header/append。 */
// 假件已收到 `tests/helpers/`（FakeSession / FakeAgent 各只此一份）。

/** 假 agent。 */
function fakeAgent(events: any[] = []) {
  return new FakeAgent({ id: 'agent-test', session: new FakeSession(0, events) });
}

/** 假 ctx：flush 恒真。 */
const fakeCtx = {
  sessions: {
    flush: async () => true,
  },
};

const atInput = {
  prompt: '检查构建结果',
  at: { date: '2999-01-01', time: '14:00:00', time_zone: 'Asia/Shanghai' },
  time_zone: 'Asia/Shanghai',
};

test('create 写入与 dsh-schedule 完全兼容的 schedule/change 事件', async () => {
  const agent = fakeAgent();
  const result = await userScheduleCreate(atInput, agent, fakeCtx);
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.equal(result.kind, 'at');
  assert.equal(result.source, 'user-tool');
  assert.equal(result.delivery_mode, 'session-local');
  assert.equal(result.state, 'scheduled');

  // 事件数量：只写 schedule/change（所有权走 sidecar，不再写伴生事件）
  const ownedEvents = agent.session.events.filter((e) => e.type === OWNED_EVENT);
  assert.equal(ownedEvents.length, 0, '不再写入伴生所有权事件');
  assert.equal(hasOwnership(agent.session.header.id, result.id), true);
  const changes = agent.session.events.filter((e) => e.type === 'schedule/change');
  assert.equal(changes.length, 1);

  // dsh-schedule 自身 fold 能解码（无 source 字段 → 不会抛 corrupt）
  const folded = foldScheduleEvents(agent.session.events, 0);
  assert.equal(folded.active.length, 1);
  assert.equal(folded.active[0].id, result.id);
});

test('create after_seconds / every_seconds 分支', async () => {
  const agent1 = fakeAgent();
  const after = await userScheduleCreate(
    { prompt: '10 分钟后', after_seconds: 600, time_zone: 'Asia/Shanghai' },
    agent1,
    fakeCtx,
  );
  assert.ok(after.ok);
  if (after.ok) assert.equal(after.kind, 'after');

  const agent2 = fakeAgent();
  const every = await userScheduleCreate(
    { prompt: '5 分钟一次', every_seconds: 300, time_zone: 'Asia/Shanghai' },
    agent2,
    fakeCtx,
  );
  assert.ok(every.ok);
  if (every.ok) assert.equal(every.kind, 'every');
});

test('create 校验：空 prompt / 多选 / 非法时区 / 过低频次', async () => {
  const agent = fakeAgent();
  const empty = await userScheduleCreate({ prompt: '   ', after_seconds: 1, time_zone: 'Asia/Shanghai' }, agent, fakeCtx);
  assert.deepEqual({ ...empty }, { ok: false, code: 'invalid_prompt', message: '提醒内容不能为空。' });

  const multi = await userScheduleCreate(
    { prompt: 'x', after_seconds: 600, every_seconds: 300, time_zone: 'Asia/Shanghai' },
    fakeAgent(),
    fakeCtx,
  );
  assert.ok(!multi.ok && multi.code === 'invalid_selector');

  const badTz = await userScheduleCreate(
    { prompt: 'x', after_seconds: 600, time_zone: 'Not/AZone' },
    fakeAgent(),
    fakeCtx,
  );
  assert.ok(!badTz.ok && badTz.code === 'invalid_time_zone');

  // 地板是**本仓自己的** 300（不是随内核漂的 MIN_EVERY_INTERVAL_SECONDS：0.1.7-rc.1
  // 及更早是 300、rc.2 起是 60），见 src/due.ts 的 MIN_EVERY_SECONDS 与 issue #198。
  const tooFast = await userScheduleCreate(
    { prompt: 'x', every_seconds: MIN_EVERY_SECONDS - 1, time_zone: 'Asia/Shanghai' },
    fakeAgent(),
    fakeCtx,
  );
  assert.ok(!tooFast.ok && tooFast.code === 'frequency_too_high');
  // 恰在地板上必须放行：把 300 写成 `< 300` 还是 `<= 300` 只差一次边界，别靠人眼读。
  const atFloor = await userScheduleCreate(
    { prompt: 'x', every_seconds: MIN_EVERY_SECONDS, time_zone: 'Asia/Shanghai' },
    fakeAgent(),
    fakeCtx,
  );
  assert.ok(atFloor.ok, `every_seconds=${MIN_EVERY_SECONDS} 必须被接受：${JSON.stringify(atFloor)}`);
});

test('create 过去时间 → not_future', async () => {
  const past = await userScheduleCreate(
    { prompt: 'x', time_zone: 'Asia/Shanghai', at: { date: '2000-01-01', time: '00:00:00', time_zone: 'Asia/Shanghai' } },
    fakeAgent(),
    fakeCtx,
  );
  assert.ok(!past.ok && past.code === 'not_future');
});

test('单 session 上限 quota_exceeded', async () => {
  const agent = fakeAgent();
  // 占满额度（100 条，秒粒度 after 递增保证 id 不重复）
  for (let i = 0; i < DEFAULT_MAX_SCHEDULES; i += 1) {
    const r = await userScheduleCreate(
      { prompt: `t${i}`, after_seconds: 3600 + i, time_zone: 'Asia/Shanghai' },
      agent,
      fakeCtx,
    );
    assert.ok(r.ok);
  }
  const over = await userScheduleCreate(
    { prompt: '超额', after_seconds: 3600, time_zone: 'Asia/Shanghai' },
    agent,
    fakeCtx,
  );
  assert.ok(!over.ok && over.code === 'quota_exceeded');
});

test('list 只返回用户创建的任务，且含状态', async () => {
  const agent = fakeAgent();
  await userScheduleCreate(atInput, agent, fakeCtx);
  const list = await userScheduleList(agent);
  assert.ok(list.ok);
  if (!list.ok) return;
  assert.equal(list.schedules.length, 1);
  assert.equal(list.schedules[0].prompt, '检查构建结果');
  assert.ok(['scheduled', 'overdue'].includes(list.schedules[0].state));
});

test('delete 删除成功 / 不存在返回 deleted:false', async () => {
  const agent = fakeAgent();
  const created = await userScheduleCreate(atInput, agent, fakeCtx);
  assert.ok(created.ok);
  if (!created.ok) return;
  const del = await userScheduleDelete(created.id, agent, fakeCtx);
  assert.deepEqual({ ...del }, {
    ok: true,
    id: created.id,
    deleted: true,
    // 通知面需要的三件附加信息（schedule id / 内容 / 到期时刻），见 change-notice.ts。
    schedule_id: created.id,
    prompt: created.prompt,
    scheduled_at: created.scheduled_at,
  });
  // 确认 dsh-schedule fold 中已移除
  assert.equal(foldScheduleEvents(agent.session.events, 0).active.length, 0);

  const missing = await userScheduleDelete('schedule-999', agent, fakeCtx);
  assert.deepEqual({ ...missing }, { ok: true, id: 'schedule-999', deleted: false, code: 'schedule_not_found' });
});

test('永久分配不重复的 id', async () => {
  const agent = fakeAgent();
  const first = await userScheduleCreate(atInput, agent, fakeCtx);
  assert.ok(first.ok);
  // 删除后再创建，id 不复用（0.1.7 起为随机 UUID，见 schedule-compat.ts）
  await userScheduleDelete(first.id, agent, fakeCtx);
  const second = await userScheduleCreate(
    { prompt: 'again', time_zone: 'Asia/Shanghai', at: { date: '2999-01-02', time: '10:00:00', time_zone: 'Asia/Shanghai' } },
    agent,
    fakeCtx,
  );
  assert.ok(second.ok);
  if (first.ok && second.ok) {
    assert.notEqual(second.id, first.id, '删除后重建不得复用旧 id');
    assert.match(second.id, /^schedule-[0-9a-f-]{36}$/, 'id 应为 schedule- + UUID');
  }
});

// ─── P0-1：delivery 信任边界 ───────────────────────────────────────────

test('P0-1：工具/通用通道夹带 delivery:"user" 必须被忽略（安全回归）', async () => {
  freshOwnershipDir();
  const agent = fakeAgent();
  // 模型在工具参数 / GUI 在面板载荷里夹带 delivery —— 一律无效
  const smuggled = await userScheduleCreate(
    { ...atInput, delivery: 'user' },
    agent,
    fakeCtx,
  );
  assert.ok(smuggled.ok);
  const ownedEvents = agent.session.events.filter((e) => e.type === OWNED_EVENT);
  assert.equal(ownedEvents.length, 0, '不再写入伴生所有权事件');
  assert.equal(getOwnership(agent.session.header.id, smuggled.id)?.delivery, 'context'); // 未获得代发形态
});

test('P0-1：仅可信通道（trustedDelivery）能声明 user 代发形态', async () => {
  const agent = fakeAgent();
  const later = await userScheduleCreate(
    { prompt: '稍后替我说', after_seconds: 600 },
    agent,
    fakeCtx,
    DEFAULT_MAX_SCHEDULES,
    { trustedDelivery: 'user' }, // 只有人类显式输入的 /later 走这里
  );
  assert.ok(later.ok);
  assert.equal(getOwnership(agent.session.header.id, later.id)?.delivery, 'user');
});

// ─── P1-8：时区可选 ──────────────────────────────────────────────────

test('P1-8：time_zone 缺省时用检测时区创建成功', async () => {
  const agent = fakeAgent();
  const result = await userScheduleCreate({ prompt: '不带时区', after_seconds: 600 }, agent, fakeCtx);
  assert.ok(result.ok);
  if (result.ok) {
    assert.equal(result.kind, 'after');
    assert.ok(result.scheduled_at.length > 0);
  }
});

// ─── P0-4：过期 at 任务禁止改内容 ─────────────────────────────────────

test('create 的 sidecar 所有权在 flush 失败时回滚', async () => {
  freshOwnershipDir();
  const agent = fakeAgent();
  const failingCtx = { sessions: { flush: async () => false } };
  const result = await userScheduleCreate(
    { prompt: '不会落盘', after_seconds: 600, time_zone: 'Asia/Shanghai' },
    agent,
    failingCtx,
  );
  assert.ok(!result.ok && result.code === 'persistence_uncertain');
  assert.equal(hasOwnership(agent.session.header.id, result.id), false, 'sidecar 已回滚');
});

test('delete 成功后撤销 sidecar 所有权；flush 失败时保留', async () => {
  freshOwnershipDir();
  const sessionId = 'session-delete-case';
  const agent = fakeAgent();
  agent.session.header.id = sessionId;
  const created = await userScheduleCreate(
    { prompt: '待删', after_seconds: 600, time_zone: 'Asia/Shanghai' },
    agent,
    fakeCtx,
  );
  assert.ok(created.ok);
  assert.equal(hasOwnership(sessionId, created.id), true);
  await userScheduleDelete(created.id, agent, fakeCtx);
  assert.equal(hasOwnership(sessionId, created.id), false);
  // flush 失败：保留所有权（日志可能未落盘，运行时仍需追踪）
  const agent2 = fakeAgent();
  agent2.session.header.id = sessionId;
  const created2 = await userScheduleCreate(
    { prompt: '删除失败', after_seconds: 600, time_zone: 'Asia/Shanghai' },
    agent2,
    fakeCtx,
  );
  assert.ok(created2.ok);
  const failing = { sessions: { flush: async () => false } };
  await userScheduleDelete(created2.id, agent2, failing);
  assert.equal(hasOwnership(sessionId, created2.id), true, 'flush 失败时保留 sidecar');
});

test('edit 保留投递形态并迁移 sidecar 所有权', async () => {
  freshOwnershipDir();
  const sessionId = 'session-edit-case';
  const agent = fakeAgent();
  agent.session.header.id = sessionId;
  const created = await userScheduleCreate(
    { prompt: '稍后替我说', after_seconds: 600 },
    agent,
    fakeCtx,
    DEFAULT_MAX_SCHEDULES,
    { trustedDelivery: 'user' },
  );
  assert.ok(created.ok);
  const edited = await userScheduleEditPrompt(created.id, '改个说法', agent, fakeCtx);
  assert.ok(edited.ok);
  assert.equal(getOwnership(sessionId, created.id), undefined, '旧 id 所有权已撤销');
  assert.equal(getOwnership(sessionId, edited.id)?.delivery, 'user', '新 id 继承 user 形态');
});

test('P0-4：编辑已过期的 at 任务返回 already_overdue，不产生新事件', async () => {
  const pastRecord = {
    id: 'schedule-past',
    kind: 'at',
    prompt: '旧的',
    scheduledAt: new Date(Date.now() - 60_000).toISOString(),
  };
  // 种子事件是 `Partial<FakeSessionEvent>`：`seq`/`time` 由桩件补齐，这里只给
  // `type`/`data`（与既有写法一致）。注解按共享桩件的种子类型来，避免被推成 `never`。
  const agent = fakeAgent([
    { type: 'schedule/change', data: { version: 1, operation: 'create', schedule: pastRecord } },
    { type: OWNED_EVENT, data: { version: 1, operation: 'add', id: 'schedule-past' } },
  ] as any[]);
  const before = agent.session.events.length;
  const edited = await userScheduleEditPrompt('schedule-past', '新内容', agent, fakeCtx);
  assert.ok(!edited.ok && edited.code === 'already_overdue');
  assert.equal(agent.session.events.length, before); // 无任何写入
});

// ─── #205：flush 失败时日志侧也要回滚，两侧成对 ───────────────────────────

/**
 * 折叠后的「日志端态」——与 dsh-schedule 自己的 fold 同一条实现
 * （`foldScheduleEventsLikeUpstream` 有上游就走上游）。
 *
 * 为什么断言落在折叠端态而不是「事件条数」：修复要保证的是「日志里没有一条
 * 未落根的 create」，而「有几条事件」既可能是 create+delete（正常回滚），也可能是
 * create 单独一条（没回滚）。只有 fold 出来的 active 才能把两者分开。
 */
const activeAfter = (agent: any) => foldScheduleEvents(agent.session.events, 0).active;

/** flush 恒失败、且 append 会真的记进假日志的 ctx。 */
const failingFlushCtx = { sessions: { flush: async () => false } };

test('#205 create：flush 失败后日志侧没有未落根的 create', async () => {
  freshOwnershipDir();
  const agent = fakeAgent();
  const result = await userScheduleCreate(
    { prompt: '不会落盘', after_seconds: 600, time_zone: 'Asia/Shanghai' },
    agent,
    failingFlushCtx,
  );
  assert.ok(!result.ok && result.code === 'persistence_uncertain');
  assert.equal(hasOwnership(agent.session.header.id, result.id), false, 'sidecar 已回滚');
  // 修复前这里 fold 出 1 条：create 事件留在日志里、sidecar 已被撤，于是下次冷恢复
  // 会折出一条无人认领、扫描器也看不见的提醒。
  assert.deepEqual(activeAfter(agent), [], '日志侧必须补偿一笔 delete');
});

test('#205 edit：flush 失败后日志侧仍是旧记录（内容、时刻都没换）', async () => {
  freshOwnershipDir();
  const sessionId = 'session-edit-rollback';
  const agent = fakeAgent();
  agent.session.header.id = sessionId;

  const created = await userScheduleCreate(
    { prompt: '旧内容', after_seconds: 600, time_zone: 'Asia/Shanghai' },
    agent,
    fakeCtx,
  );
  assert.ok(created.ok);
  const before = activeAfter(agent);
  assert.equal(before.length, 1);

  const edited = await userScheduleEditPrompt(created.id, '新内容', agent, failingFlushCtx);
  assert.ok(!edited.ok && edited.code === 'persistence_uncertain');

  const after = activeAfter(agent);
  assert.equal(after.length, 1, `日志侧应仍有一条记录，实际 ${after.length}`);
  // 修复前这几条都红：端态里是新内容，用户却被告知"未确认"，面板与日志各说一套。
  assert.equal(after[0].prompt, '旧内容', '回滚后日志侧必须是旧内容');
  // 时刻按秒重建，故容差 1s：after 的重建用「剩余秒数」，不是原 ISO 串。
  const drift = Math.abs(Date.parse(after[0].scheduledAt) - Date.parse(before[0].scheduledAt));
  assert.ok(drift <= 1000, `回滚后时刻漂移 ${drift}ms，超出 1s`);
  // 日志 id **刻意换新**（复用旧 id 会被上游严格 fold 判 `was reused`，那是更糟的
  // 永久读坏）；稳定身份靠 uid 延续，wire 面看到的仍是同一条提醒。
  assert.notEqual(after[0]!.id, before[0]!.id, '重建必须换新日志 id');
  // `allOwnership` 经 `allowJs` 从 `lib/` 推断，`Object.values` 在这条链上落到 `unknown[]`
  // （emit 丢了 `Readonly<Record<string, OwnedEntry>>`）。条目本身只用来读 uid/delivery，
  // 标成具体形状即可，不必绕道 `any`。
  const ownedEntries = Object.values(allOwnership(sessionId)) as Array<{
    uid?: string;
    delivery?: string;
  }>;
  const uid: string | undefined = ownedEntries.find(
    (entry) => entry.uid !== undefined && entry.delivery === 'context',
  )?.uid;
  assert.ok(uid !== undefined, '回滚后的记录仍须有稳定 uid');
  assert.equal(findScheduleIdByUid(sessionId, uid!), after[0]!.id, 'uid 必须指回重建后的 id');
});
