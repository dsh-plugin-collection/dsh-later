/**
 * dock / 面板 / 命令改动提醒时的 `[SCHEDULE CHANGE]` 通知（借原生 Schedule 的
 * change notice，方向相反：收件人是本会话的模型）。
 *
 * 钉三件事：
 *  1. **正文**：五种动词、字段顺序、JSON 转义、缺字段整行省略（纯函数单测）；
 *  2. **接线**：六个用户面入口（create / edit / pause / resume / delete /
 *     `/schedule` `/later` 多次写法）各发且只发对应动词的通知；模型工具路径
 *     **不发**（它自己就是改动者）；
 *  3. **投递**：有 `agent.inject` 走 inject 且 idle 时补 flush；老代次没有
 *     `inject` 退 `followup`；running 中的 agent 不 flush。
 *
 * 装配口径与 `11b-cold-delivery` / `archive-gate-cleanup` 一致（真 cordis Context +
 * 真 `lib/` 驱动完整 `apply()`），命令经 `defs` 里的 `CommandDefinition.handler`
 * 直接调用（`command-i18n` 的同款入口）。
 *
 * @module tests/change-notice
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Context } from '@deepseek-ai/cordis';
import * as plugin from '../lib/index.js';
import { buildScheduleChangeText } from '../lib/change-notice.js';
import { userScheduleCreate } from '../lib/user-tools.js';
import { allOwnership } from '../lib/ownership-store.js';
import { freshOwnershipDir } from './helpers/ownership-state.ts';
import { FakeAgent } from './helpers/fake-agent.ts';
import { FakeSession } from './helpers/fake-session.ts';

/** 一次装配：只给命令面要的服务，外加 flush 计数。 */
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
  let flushes = 0;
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
    flush: async (session: any) => {
      flushes += 1;
      return published.get(session?.header?.id) === session || published.size === 0;
    },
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
  return { ctx, defs, agentsSvc, liveAgents, resumed, resumeCalls, warned, fiber, flushes: () => flushes };
}

/** 一条命令调用（`command-i18n` 的同款形状）。 */
function invocation(agent: any, rawInput: string) {
  return { commandId: 't', agent, rawInput, attachments: [], signal: new AbortController().signal };
}

/** 取通知正文里的某一行字段（`schedule_id_json: "x"` → `x`）。 */
function fieldOf(text: string, name: string): string | undefined {
  const line = text.split('\n').find((candidate) => candidate.startsWith(`${name}: `));
  return line === undefined ? undefined : JSON.parse(line.slice(name.length + 2)) as string;
}

async function shutdown(boot: any) {
  try {
    await boot.fiber.dispose();
  } catch {
    /* 拆除失败不改写断言结论 */
  }
}

// ── 1. 正文纯函数 ────────────────────────────────────────────────────────────

test('buildScheduleChangeText：五种动词、字段顺序、缺字段整行省略、JSON 转义', () => {
  for (const kind of ['created', 'updated', 'paused', 'resumed', 'deleted'] as const) {
    const text = buildScheduleChangeText({ kind, id: 'schedule-1', prompt: 'p', scheduledAt: '2026-12-23T00:00:00.000Z' });
    assert.ok(text.startsWith('[SCHEDULE CHANGE]\n'), '标题行借原生');
    assert.ok(text.includes(`change: ${kind}\n`), `动词行：${kind}`);
    assert.ok(
      text.indexOf('schedule_id_json:') < text.indexOf('schedule_prompt_json:')
        && text.indexOf('schedule_prompt_json:') < text.indexOf('scheduled_at_json:'),
      '字段顺序：id → prompt → scheduled_at',
    );
  }
  const bare = buildScheduleChangeText({ kind: 'deleted', id: 'schedule-9' });
  assert.ok(!bare.includes('schedule_prompt_json:'), 'prompt 缺失整行省略');
  assert.ok(!bare.includes('scheduled_at_json:'), 'scheduledAt 缺失整行省略');
  const escaped = buildScheduleChangeText({ kind: 'updated', id: 'x', prompt: '引号 " 与\n换行' });
  assert.equal(fieldOf(escaped, 'schedule_prompt_json'), '引号 " 与\n换行', '正文经 JSON 转义后可原样读回');
});

// ── 2. 六个用户面入口各发各的动词 ───────────────────────────────────────────

test('面板/命令创建：一条 created 通知，idle 时补 flush', async () => {
  freshOwnershipDir();
  const boot = bootAssembly();
  await boot.fiber;
  const session = new FakeSession('s-create');
  const agent = new FakeAgent({ id: 's-create', session });
  boot.liveAgents.push(agent);
  try {
    const def = boot.defs.get('user-schedule-create');
    assert.ok(def !== undefined, '前置：user-schedule-create 已注册');
    const result = await def.handler(invocation(agent, '{"prompt":"喝水","after_seconds":60}'));
    assert.equal(result.kind, 'success');
    assert.equal(agent.injected.length, 1, '用户面创建 ⇒ 恰好一条通知');
    const text = agent.injected[0].content[0].text;
    assert.ok(text.includes('change: created'), '动词 created');
    assert.equal(fieldOf(text, 'schedule_prompt_json'), '喝水');
    assert.ok(fieldOf(text, 'scheduled_at_json') !== undefined, '创建时刻必须随通知给出');
    assert.equal(agent.injected[0].source.form, 'notice', '与提醒同款 notice 形态，不冒充用户气泡');
    assert.equal(boot.flushes(), 2, '事务 flush 一次 + 通知 flush 一次（idle）');
  } finally {
    await shutdown(boot);
  }
});

test('/later 多次写法：逐条 created 通知', async () => {
  freshOwnershipDir();
  const boot = bootAssembly();
  await boot.fiber;
  const session = new FakeSession('s-multi');
  const agent = new FakeAgent({ id: 's-multi', session });
  boot.liveAgents.push(agent);
  try {
    const def = boot.defs.get('later');
    assert.ok(def !== undefined);
    const result = await def.handler(invocation(agent, '+1h*2 起来喝水'));
    assert.equal(result.kind, 'success');
    assert.equal(agent.injected.length, 2, '两条任务两条通知，按条对账');
    for (const message of agent.injected) {
      assert.ok(message.content[0].text.includes('change: created'));
    }
  } finally {
    await shutdown(boot);
  }
});

test('改内容 / 暂停 / 恢复 / 删除：updated / paused / resumed / deleted', async () => {
  freshOwnershipDir();
  const boot = bootAssembly();
  await boot.fiber;
  const session = new FakeSession('s-lifecycle');
  const agent = new FakeAgent({ id: 's-lifecycle', session });
  boot.liveAgents.push(agent);
  try {
    const create = boot.defs.get('user-schedule-create');
    const created = JSON.parse((await create.handler(invocation(agent, '{"prompt":"喝水","after_seconds":600}'))).text);
    const uid = allOwnership('s-lifecycle')[created.id].uid;

    const edit = boot.defs.get('user-schedule-edit');
    const edited = JSON.parse((await edit.handler(invocation(agent, `{"id":"${uid}","prompt":"起来喝水"}`))).text);
    assert.ok(agent.injected.at(-1).content[0].text.includes('change: updated'));
    assert.equal(fieldOf(agent.injected.at(-1).content[0].text, 'schedule_prompt_json'), '起来喝水');

    const pause = boot.defs.get('user-schedule-pause');
    const paused = JSON.parse((await pause.handler(invocation(agent, `{"id":"${edited.id}"}`))).text);
    assert.ok(agent.injected.at(-1).content[0].text.includes('change: paused'));
    assert.equal(fieldOf(agent.injected.at(-1).content[0].text, 'schedule_id_json'), paused.schedule_id);

    const resume = boot.defs.get('user-schedule-resume');
    const resumed = JSON.parse((await resume.handler(invocation(agent, `{"uid":"${uid}"}`))).text);
    assert.ok(agent.injected.at(-1).content[0].text.includes('change: resumed'));
    assert.equal(fieldOf(agent.injected.at(-1).content[0].text, 'schedule_id_json'), resumed.schedule_id);

    const del = boot.defs.get('user-schedule-delete');
    const deleted = JSON.parse((await del.handler(invocation(agent, `{"id":"${uid}"}`))).text);
    assert.equal(deleted.deleted, true);
    assert.ok(agent.injected.at(-1).content[0].text.includes('change: deleted'));
    // 通知里的 id 是日志里的 schedule id（恢复后的新 id），不是入参 uid。
    assert.equal(fieldOf(agent.injected.at(-1).content[0].text, 'schedule_id_json'), resumed.schedule_id);
  } finally {
    await shutdown(boot);
  }
});

// ── 3. 模型工具路径不发通知 ─────────────────────────────────────────────────

test('模型工具直接建提醒：不发通知（改动者自己就是模型）', async () => {
  freshOwnershipDir();
  const boot = bootAssembly();
  await boot.fiber;
  const session = new FakeSession('s-tool');
  const agent = new FakeAgent({ id: 's-tool', session });
  boot.liveAgents.push(agent);
  try {
    const result = await userScheduleCreate({ prompt: '喝水', after_seconds: 60 }, agent as never, boot.ctx as never);
    assert.equal(result.ok, true);
    assert.equal(agent.injected.length, 0, '工具路径经过的是 user-tools，不碰 change notice');
  } finally {
    await shutdown(boot);
  }
});

// ── 4. 投递降级面 ───────────────────────────────────────────────────────────

test('老代次没有 inject：退 followup，通知不丢', async () => {
  freshOwnershipDir();
  const boot = bootAssembly();
  await boot.fiber;
  const session = new FakeSession('s-old');
  const agent = new FakeAgent({ id: 's-old', session, injectSupport: false });
  boot.liveAgents.push(agent);
  try {
    const def = boot.defs.get('user-schedule-create');
    await def.handler(invocation(agent, '{"prompt":"喝水","after_seconds":60}'));
    assert.equal(agent.injected.length, 0);
    assert.equal(agent.messages.length, 1, 'followup 兜底台账收到通知');
    assert.ok(agent.messages[0].content[0].text.includes('change: created'));
  } finally {
    await shutdown(boot);
  }
});

test('running 中的 agent：通知排队但不 flush', async () => {
  freshOwnershipDir();
  const boot = bootAssembly();
  await boot.fiber;
  const session = new FakeSession('s-busy');
  const agent = new FakeAgent({ id: 's-busy', session, status: 'running' });
  boot.liveAgents.push(agent);
  try {
    const def = boot.defs.get('user-schedule-create');
    await def.handler(invocation(agent, '{"prompt":"喝水","after_seconds":60}'));
    assert.equal(agent.injected.length, 1, 'inject 照样排队（步边界认领）');
    assert.equal(boot.flushes(), 1, '只有事务那一次 flush；通知不抢落盘');
  } finally {
    await shutdown(boot);
  }
});
