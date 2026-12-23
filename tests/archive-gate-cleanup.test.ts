/**
 * 借原生 Schedule 的两条投递政策（2026-12 审计的落地件）：
 *
 *  1. **归档闸**：原生投递拒绝归档中的目标会话（`archiveAdmission()` + runtime 的
 *     archived 闸），任务等解档才重新拾起。本插件的扫描器同口径：归档会话不被冷唤醒，
 *     到期条目记 `undelivered(archived)`（留痕、不丢、250ms 宽限后重试）。
 *  2. **目标消失批删**：原生对「目标会话没了」的任务做批删（`deleteInactive()` /
 *     `archiveAdmission()`）。本插件同口径：`sessionPersistence.stat` 查无此会话 ⇒
 *     清掉它的 sidecar，不再每轮扫描都走一遍「叫不醒」再刷假告警。
 *
 * 装配口径与 `11b-cold-delivery.test.ts` 一致（真 cordis Context + 真 `lib/` 驱动完整
 * `apply()`，只换定时器），额外给假宿主补 `workspaceRegistry` / `sessionPersistence`
 * 两个服务——真宿主里它们分别由 dsh-workspace 与 dsh-session-persistence 挂载。
 *
 * 判据纪律：断言**状态与告警口径**（resume 调用表、sidecar 文件存在性、warn 里的
 * 原因词），不做整段文本命中；`archived` / `已不存在` 这两个词是 noteRefused 与
 * 清理分支各自唯一稳定可观测面。
 *
 * @module tests/archive-gate-cleanup
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Context } from '@deepseek-ai/cordis';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as plugin from '../lib/index.js';
import { discardSidecar } from '../lib/ownership-store.js';
import { freshOwnershipDir } from './helpers/ownership-state.ts';
import { FakeAgent } from './helpers/fake-agent.ts';
import { FakeSession, asSession } from './helpers/fake-session.ts';

/** 让微任务（含 cordis `_reload` 的 `await Promise.resolve()`）跑一轮。 */
const flush = () => new Promise((resolve) => setTimeout(resolve, 5));

/** 轮询直到 `predicate()` 为真或超时；返回是否在超时前为真。 */
async function until(predicate: () => boolean, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return predicate();
}

/**
 * 一次装配。与 11b 的同名假件同口径，另加两个本文件要用的服务位：
 *  - `workspaceRegistry`：归档态的唯一来源（缺席 ⇒ 归档闸恒假，行为退回借用之前）；
 *  - `sessionPersistence`：`stat` 是「会话还在不在」的内核判据（header-only）。
 */
function bootAssembly(options: {
  resume?: (sessionId: string) => any;
  sessionController?: any;
  workspaceRegistry?: { archivedSessionIds: string[] };
  sessionPersistence?: { stat: (id: string) => Promise<unknown> };
} = {}) {
  const defs = new Map();
  const toolsSvc = {
    register(tool: any) {
      defs.set(`tool:${tool.name}`, tool);
      return () => defs.delete(`tool:${tool.name}`);
    },
  };
  const commandsSvc = {
    register(definition: any) {
      defs.set(definition.name, definition);
      return () => defs.delete(definition.name);
    },
  };
  const liveAgents: any[] = [];
  const resumed: any[] = [];
  const resumeCalls: string[] = [];
  const published = new Map();
  const agentsSvc = {
    roots: () => liveAgents.slice(),
    get: (id: any) => liveAgents.find((agent) => agent.id === id),
    isOwnedBy: () => false,
    list: () => liveAgents.slice(),
    async resume(opts: any) {
      resumeCalls.push(opts.resumeSessionId);
      if (options.resume === undefined) throw new Error(`no resume support for ${opts.resumeSessionId}`);
      const agent = options.resume(opts.resumeSessionId);
      const handle = { agent, dispose: async () => undefined };
      resumed.push(handle);
      if (published.get(agent.id) === undefined) published.set(agent.id, agent.session);
      const at = liveAgents.findIndex((entry) => entry.id === agent.id);
      if (at === -1) liveAgents.push(agent);
      else liveAgents[at] = agent;
      return handle;
    },
  };
  const warned: string[] = [];
  const ctx = new Context();
  ctx.provide('agents', agentsSvc);
  ctx.provide('sessions', {
    flush: async (session: any) => published.get(session?.header?.id) === session || published.size === 0,
    get: (id: any) => published.get(id),
  });
  ctx.provide('tools', toolsSvc);
  ctx.provide('commands', commandsSvc);
  ctx.provide('settings', { describe: () => [{ ns: 'later', value: {} }] });
  ctx.provide('skills', { registerProvider: () => () => undefined });
  if (options.sessionController !== undefined) ctx.provide('sessionController', options.sessionController);
  if (options.workspaceRegistry !== undefined) ctx.provide('workspaceRegistry', options.workspaceRegistry);
  if (options.sessionPersistence !== undefined) ctx.provide('sessionPersistence', options.sessionPersistence);
  const originalWarn = ctx.logger.warn.bind(ctx.logger);
  ctx.logger.warn = (message: unknown) => {
    warned.push(String(message));
    originalWarn(message);
  };
  const fiber = ctx.plugin(
    { apply: plugin.apply, inject: plugin.inject, name: plugin.name, Config: plugin.Config },
    {},
  );
  return { ctx, defs, agentsSvc, liveAgents, resumed, resumeCalls, warned, fiber };
}

/** 关掉一次装配。 */
async function shutdown(boot: any) {
  try {
    await boot.fiber.dispose();
  } catch {
    /* 拆除失败不改写断言结论 */
  }
}

/** 直接落一份 sidecar JSON（等价于「上一进程留下的提醒」）。 */
function writeSidecar(sessionId: string, payload: unknown) {
  writeFileSync(join(process.env.DSH_LATER_STATE_DIR!, `${sessionId}.json`), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

/** 造一条创建事件（形状与 `schedule/change create` 一致，记录字段逐键精确）。 */
function createEvent({ id, kind, title = '提醒', prompt, scheduledAt }: any) {
  return {
    version: 1,
    operation: 'create',
    schedule: { id, kind, title, prompt, scheduledAt: new Date(scheduledAt).toISOString() },
  };
}

/**
 * 播一条**已到期**的 `at` 提醒：会话日志 + sidecar。
 * @returns 便于断言的素材。
 */
function seedDueReminder(sessionId: string, nonce: string, overdueMs = 2500) {
  const session = new FakeSession(sessionId);
  const target = Date.now() - overdueMs;
  const id = 'schedule-1';
  session.append('schedule/change', createEvent({ id, kind: 'at', prompt: nonce, scheduledAt: target }));
  writeSidecar(sessionId, {
    version: 3,
    entries: { [id]: { delivery: 'context', createdAt: target - 60_000, uid: `uid-${nonce}`, scheduledAt: target } },
    paused: {},
  });
  return { session, id, target, nonce };
}

/** 读某个会话日志里的投递证据（只看事件形状，不做文本命中）。 */
function deliveryOf(session: any, nonce: string) {
  const spliced = session.events.filter(
    (e: any) =>
      e.type === 'agent/inbox/spliced' &&
      (e.data?.inserted ?? []).some((message: any) =>
        (message?.content ?? []).some((block: any) => typeof block?.text === 'string' && block.text.includes(nonce)),
      ),
  );
  return { spliced };
}

const sidecarPath = (sessionId: string) => join(process.env.DSH_LATER_STATE_DIR!, `${sessionId}.json`);

// ── 1. 归档闸：到期也不唤醒，留痕不丢 ────────────────────────────────────────

test('归档会话：到期条目不冷唤醒，记 undelivered(archived)，sidecar 原样保留', async () => {
  freshOwnershipDir();
  const { session, nonce } = seedDueReminder('session-arch', `ARCH-${Math.random().toString(36).slice(2, 8)}`);
  const registry = { archivedSessionIds: ['session-arch'] };
  const boot = bootAssembly({
    resume: (sessionId: string) => new FakeAgent({ id: sessionId, session: asSession(session), splice: true, hostCtx: true }),
    workspaceRegistry: registry,
  });
  try {
    await boot.fiber;
    await flush();
    const ok = await until(() => boot.warned.some((line) => line.includes('archived')), 1500);
    assert.ok(ok, `归档会话必须留痕 undelivered(archived)；warn=${JSON.stringify(boot.warned).slice(0, 400)}`);
    assert.deepEqual(boot.resumeCalls, [], '归档会话不得被冷唤醒（resume 一次都不该有）');
    assert.equal(deliveryOf(session, nonce).spliced.length, 0, '归档期间不得投递');
    assert.ok(existsSync(sidecarPath('session-arch')), '软闸只暂缓不丢弃：sidecar 必须还在');
  } finally {
    await shutdown(boot);
  }
});

// ── 2. 解档后自愈：同一条提醒被同一个扫描器补投 ─────────────────────────────

test('解档后：扫描器在宽限期重试里恢复投递，无需任何用户动作', async () => {
  freshOwnershipDir();
  const { session, nonce } = seedDueReminder('session-unarch', `UNARCH-${Math.random().toString(36).slice(2, 8)}`);
  const registry = { archivedSessionIds: ['session-unarch'] };
  const boot = bootAssembly({
    resume: (sessionId: string) => new FakeAgent({ id: sessionId, session: asSession(session), splice: true, hostCtx: true }),
    workspaceRegistry: registry,
  });
  try {
    await boot.fiber;
    // 先钉住「归档期间不投」，再解档。
    await until(() => boot.warned.some((line) => line.includes('archived')), 1500);
    assert.equal(deliveryOf(session, nonce).spliced.length, 0, '解档前不得投递');
    // 解档：归档列表清空。宽限期（250ms）后的下一轮扫描必须自己把它捞回来。
    registry.archivedSessionIds = [];
    const ok = await until(() => deliveryOf(session, nonce).spliced.length > 0, 3000);
    assert.ok(ok, `解档后必须恢复投递；warn=${JSON.stringify(boot.warned).slice(0, 400)}`);
    assert.deepEqual(boot.resumeCalls, ['session-unarch'], '解档后经 agents.resume 拉起该会话');
  } finally {
    await shutdown(boot);
  }
});

// ── 3. 已删会话：sidecar 批删，在场会话照旧 ─────────────────────────────────

test('已删会话：stat 查无 ⇒ 清掉 sidecar、不再刷假告警；在场会话照常投递', async () => {
  freshOwnershipDir();
  const goneNonce = `GONE-${Math.random().toString(36).slice(2, 8)}`;
  const aliveNonce = `ALIVE-${Math.random().toString(36).slice(2, 8)}`;
  seedDueReminder('session-gone', goneNonce);
  const alive = seedDueReminder('session-alive', aliveNonce);
  const boot = bootAssembly({
    resume: (sessionId: string) =>
      new FakeAgent({
        id: sessionId,
        // session-alive 的日志才是投递落点；session-gone 走不到这一步（stat 先拦）。
        session: asSession(alive.session),
        splice: true,
        hostCtx: true,
      }),
    sessionPersistence: {
      stat: async (id: string) => (id === 'session-gone' ? undefined : { header: { id } }),
    },
  });
  try {
    await boot.fiber;
    const cleaned = await until(() => boot.warned.some((line) => line.includes('已不存在')), 1500);
    assert.ok(cleaned, `已删会话必须被点名清理；warn=${JSON.stringify(boot.warned).slice(0, 400)}`);
    assert.ok(!existsSync(sidecarPath('session-gone')), '已删会话的 sidecar 文件必须不在');
    assert.ok(
      !boot.warned.some((line) => line.includes('无法叫醒')),
      '已删会话不得再走「两条唤醒路径都不可用」的假告警',
    );
    const delivered = await until(() => deliveryOf(alive.session, aliveNonce).spliced.length > 0, 1500);
    assert.ok(delivered, `在场会话必须照常投递；warn=${JSON.stringify(boot.warned).slice(0, 400)}`);
    assert.ok(existsSync(sidecarPath('session-alive')), '在场会话的 sidecar 不得被误清');
  } finally {
    await shutdown(boot);
  }
});

test('sessionPersistence 缺席（老代次）：清理闸整体让位，行为退回借用之前', async () => {
  freshOwnershipDir();
  const { session, nonce } = seedDueReminder('session-old', `OLD-${Math.random().toString(36).slice(2, 8)}`);
  const boot = bootAssembly({
    resume: (sessionId: string) => new FakeAgent({ id: sessionId, session: asSession(session), splice: true, hostCtx: true }),
    // 刻意不给 sessionPersistence：stat 查不到 ⇒ 清理闸短路，唤醒路径照旧。
  });
  try {
    await boot.fiber;
    const ok = await until(() => deliveryOf(session, nonce).spliced.length > 0, 1500);
    assert.ok(ok, `无 sessionPersistence 时必须照旧投递；warn=${JSON.stringify(boot.warned).slice(0, 400)}`);
    assert.ok(existsSync(sidecarPath('session-old')), '没被清掉：文件还在（投递后由 digest 路径收敛）');
  } finally {
    await shutdown(boot);
  }
});

// ── 4. 单元面：discardSidecar / isArchivedSession / canWakeColdSession ──────

test('discardSidecar：删文件、摘缓存、幂等', () => {
  freshOwnershipDir();
  writeSidecar('session-unit', { version: 3, entries: { 'schedule-1': { delivery: 'context', createdAt: 1, uid: 'u', scheduledAt: Date.now() } }, paused: {} });
  assert.equal(discardSidecar('session-unit'), true, '存在时必须删成');
  assert.ok(!existsSync(sidecarPath('session-unit')), '文件必须不在');
  assert.equal(discardSidecar('session-unit'), false, '再删必须幂等返回 false');
  assert.equal(discardSidecar(''), false, '空 id 不得误删');
});

test('isArchivedSession / canWakeColdSession：有 registry 看归档列表，没有恒放行', () => {
  const withRegistry = new Context();
  withRegistry.provide('agents', { get: () => undefined });
  withRegistry.provide('workspaceRegistry', { archivedSessionIds: ['session-a'] });
  assert.equal(plugin.isArchivedSession(withRegistry, 'session-a'), true);
  assert.equal(plugin.isArchivedSession(withRegistry, 'session-b'), false);
  assert.equal(plugin.canWakeColdSession(withRegistry, 'session-a'), false, '归档会话不得判为可唤醒');
  assert.equal(plugin.canWakeColdSession(withRegistry, 'session-b'), true, '非归档会话照常');

  const withoutRegistry = new Context();
  withoutRegistry.provide('agents', { get: () => undefined });
  assert.equal(plugin.isArchivedSession(withoutRegistry, 'session-a'), false, '服务缺席 ⇒ 恒 false（退化面）');
  assert.equal(plugin.canWakeColdSession(withoutRegistry, 'session-a'), true, '老代次行为不变');
});