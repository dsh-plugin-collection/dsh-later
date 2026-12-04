/**
 * settings 快照读的成本与失效（架构评审 A-2）。
 *
 * ## 缺陷本体
 *
 * `src/index.ts` 的 0.2.0 轨道把 `readLive` 写成 `() => readSettings(describeValue())`，
 * 而 `describeValue()` 每次调 `ctx.settings.describe()`。宿主那一侧是
 * `configuration().flatMap(...)`——遍历**全部插件**的条目，每条还要
 * `JSON.stringify([uid, schema.toJSON(), config])` 加两次 `projectForm`
 * （`dsh-settings/lib/index.js` 的 `describe()`），成本随插件条目数线性增长。
 *
 * 本机真内核实测（0.2.2-rc.5、最小 profile、13 个可配置条目）：**5.09ms/次**。
 * 而 `src/runtime.ts` 一次投递要读它 2~4 次（`deliver` 读投递方式、`verifyDelivery`
 * 读确认开关、未确认分支再读一次 `onUnconfirmed`），`src/index.ts` 的工具执行也读。
 * 于是单次投递白烧十几到二十毫秒在**同步**的 describe 上——而值几乎每次都一样。
 *
 * ## 本文件钉的两件事（缺一条就会放行一个更坏的实现）
 *
 *  1. **一次投递只 describe 一次**：用能计数的假 settings 服务，断言经 `steerById`
 *     （插话投递）走完一次投递时 `describe` 恰好被调用 1 次。只测这一条的话，
 *     "永久缓存"也能过——而永久缓存比现状更坏（设置页改了不生效）。
 *  2. **失效判据是事件、且只认 `ENTRY_ID`**：`settings/document-updated('later')`
 *     之后**下一条**读必须拿到新值；而 `'dsh-later'`（settings 命名空间）与别的插件 id
 *     发出的事件**不得**让缓存失效（宿主从来只发 profile 条目 id，把命名空间也当命中键
 *     等于「别的插件每次保存都冲掉本插件的缓存」= 缓存名存实亡）。
 *
 * ## 假 settings 为什么带 `update`
 *
 * 只有 `describe()` 的服务**没有**任何东西会在值变化时发那个事件（事件由宿主的
 * `describe()` 自己 emit，`dsh-settings/lib/index.js` 的 `describe()` 尾部；进入 describe
 * 的入口是 `update()/mutate()/replace()` 与 `app-boot/config-reload`）。没有写入口就没有
 * 事件源，此时缓存等于永久陈旧——所以真实现只在宿主提供写入口时启用快照缓存。本文件的
 * 假件因此带 `update`，与**只有 describe** 的那些既有假件（`settings-live-binding`）刻意
 * 不同：后者测「值会变时必须读到新值」，前者测「值没变时不该重复取」。
 *
 * @module tests/settings-describe-cost
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Context } from '@deepseek-ai/cordis';
import * as plugin from '../lib/index.js';
import { UserScheduleRuntime } from '../lib/runtime.js';
import { recordOwnership } from '../lib/ownership-store.js';
import { freshOwnershipDir } from './helpers/ownership-state.ts';
import { FakeAgent } from './helpers/fake-agent.ts';
import { FakeSession } from './helpers/fake-session.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

/**
 * 捕获 `apply()` 经 `runtimeRegistry.create` 构造的 `UserScheduleRuntime`。
 *
 * 注册表是 apply 的局部量、不外露；`requestDrive` 在 attach 里同步被调用，所以在
 * prototype 上打一层记录 `this`（编译后的软私有字段 `getSettings` 是普通属性，
 * 与 `settings-live-binding` 用的是同一个观测面）。
 */
const runtimes: any[] = [];
{
  const proto = UserScheduleRuntime.prototype as any;
  if (!proto.__describeCostCaptureInstalled) {
    const original = proto.requestDrive;
    proto.requestDrive = function patched(this: any) {
      runtimes.push(this);
      return original.call(this);
    };
    proto.__describeCostCaptureInstalled = true;
  }
}

/** 可计数的假 settings：真 `SettingsForms` 的最小面（describe + 写入口）。 */
function countingSettings(raw: Record<string, any>) {
  const state = { calls: 0 };
  const service = {
    // `update` 只需要存在：它的存在意味着"宿主会在值变化时 describe() 并 emit
    // settings/document-updated"，这正是快照失效事件源的必要条件。
    async update() {
      /* 本测试自己驱动事件；真正的写语义不在这个假件的判定范围内 */
    },
    describe() {
      state.calls += 1;
      return [{ ns: 'later', value: { ...raw } }];
    },
  };
  return { service, state };
}

/**
 * 起一次真装配（与 `settings-live-binding` 同一条路：真 cordis 的 `Context` + 真 lib/）。
 * @param settings - 假 `ctx.settings` 服务。
 * @param session - 该 root agent 的会话（用例自己要往日志里播一条提醒）。
 */
async function bootAssembly(settings: any, session: FakeSession) {
  const defs = new Map<string, any>();
  const commandsSvc = {
    register(definition: any) {
      defs.set(definition.name, definition);
      return () => defs.delete(definition.name);
    },
  };
  const toolsSvc = {
    register(tool: any) {
      defs.set(`tool:${tool.name}`, tool);
      return () => defs.delete(`tool:${tool.name}`);
    },
  };
  // `splice: true`：投递按内核原语写 `agent/inbox/spliced` + `user/message`，用例才能用
  // 事件形状证明「投递真的发生过」（文本命中在本仓是禁止的判据）。
  const agent = new FakeAgent({ id: session.header.id, session, splice: true, hostCtx: true, toolSink: defs });

  const ctx = new Context();
  ctx.provide('agents', { roots: () => [agent], get: () => agent, isOwnedBy: () => false, list: () => [agent] });
  ctx.provide('sessions', { flush: async () => true, get: () => session });
  ctx.provide('tools', toolsSvc);
  ctx.provide('commands', commandsSvc);
  ctx.provide('settings', settings);
  // 子 fiber 依赖：`registerBundledSkill` 走 `ctx.inject(['skills'])`；缺了它入口 fiber
  // 会停在 PENDING、apply() 里的 effect 一个都不跑（那时测的就不是插件了）。
  ctx.provide('skills', { registerProvider: () => () => undefined });

  runtimes.length = 0;
  const fiber = await ctx.plugin(
    { apply: plugin.apply, inject: plugin.inject, name: plugin.name, Config: plugin.Config },
    {},
  );
  await flush();
  return { ctx, defs, agent, session, fiber };
}

/** 播一条**尚未到点**的提醒（日志 create + sidecar 条目），供插话路径提前投递。 */
function seedActiveReminder(sessionId: string, prompt: string) {
  const session = new FakeSession(sessionId);
  const target = Date.now() + 60_000;
  session.append('schedule/change', {
    version: 1,
    operation: 'create',
    schedule: { id: 'schedule-1', kind: 'after', prompt, afterSeconds: 60, scheduledAt: new Date(target).toISOString() },
  });
  recordOwnership(sessionId, 'schedule-1', 'context', 'uid-1', undefined, undefined, target);
  return session;
}

const RAW = {
  maxSchedules: 20,
  allowLongPrompts: false,
  maxPromptChars: 1000,
  steerDelivery: 'followup',
  confirmDelivery: true,
};

// ── 1. 一次投递只取一次快照 ────────────────────────────────────────────────

test('一次插话投递：getSettings() 读 2 次，但 describe 只被调用 1 次', async () => {
  freshOwnershipDir();
  const nonce = `DESC-${Math.random().toString(36).slice(2, 8)}`;
  const session = seedActiveReminder('session-desc', nonce);
  const { service, state } = countingSettings(RAW);
  const boot = await bootAssembly(service, session);
  try {
    const runtime = runtimes[0];
    assert.ok(runtime, '装配后应经 runtimeRegistry.create 构造过 runtime');

    const before = state.calls;
    const result = await runtime.steerById('schedule-1');
    const delta = state.calls - before;

    assert.equal(result.ok, true, `插话应成功：${JSON.stringify(result)}`);
    // 前置：投递真发生了——否则「describe 只调 1 次」可能只是「压根没读设置」。
    const spliced = session.events.filter(
      (e: any) =>
        e.type === 'agent/inbox/spliced' &&
        (e.data?.inserted ?? []).some((m: any) =>
          (m?.content ?? []).some((b: any) => typeof b?.text === 'string' && b.text.includes(nonce)),
        ),
    );
    assert.equal(spliced.length, 1, '插话投递必须落一条 agent/inbox/spliced');
    /**
     * 修复前这里是 2（`deliver` 读投递方式 + `verifyDelivery` 读确认开关）；修复后是 1。
     * 判据用**调用次数**而不是毫秒：单次 describe 的实测值是 5.09ms，但这个数在本机与
     * CI 上会抖；次数是确定的事实，而「一次投递取一份快照」正是要钉的语义。
     */
    assert.equal(delta, 1, `一次投递只应取一份 settings 快照（实测 describe ${delta} 次）`);
  } finally {
    await boot.fiber.dispose();
  }
});

// ── 2a. 失效判据是事件：同一条目的事件之后读到新值 ──────────────────────────

test('settings/document-updated(ENTRY_ID) 之后，下一条读拿到新值（不是永久缓存）', async () => {
  freshOwnershipDir();
  const raw = { ...RAW };
  const { service } = countingSettings(raw);
  const session = seedActiveReminder('session-invalidate', `INV-${Math.random().toString(36).slice(2, 8)}`);
  const boot = await bootAssembly(service, session);
  try {
    const runtime = runtimes[0];
    assert.ok(runtime, '装配后应构造过 runtime');
    assert.equal(runtime.getSettings().steerDelivery, 'followup', '初始值');

    raw.steerDelivery = 'steer';
    // `settings/document-updated` 是 dsh-settings 的 Context merge 事件；本包的类型面里
    // 没有它（我们只 type-only import 了那个包，没有它的 Events 映射），故此处放宽。
    (boot.ctx as any).emit('settings/document-updated', 'later');
    await flush();
    assert.equal(runtime.getSettings().steerDelivery, 'steer', '条目事件之后必须重取，否则设置页热改不生效');

    raw.confirmDelivery = false;
    (boot.ctx as any).emit('settings/document-updated', 'later');
    await flush();
    assert.equal(runtime.getSettings().confirmDelivery, false, '第二个字段同样要跟事件走');
  } finally {
    await boot.fiber.dispose();
  }
});

// ── 2b. 失效粒度：只认 profile 条目 id ─────────────────────────────────────

test('别的名字的事件不得让缓存失效（命名空间 dsh-later / 其他插件 id 都不算命中）', async () => {
  freshOwnershipDir();
  const raw = { ...RAW };
  const { service, state } = countingSettings(raw);
  const session = seedActiveReminder('session-granularity', `GRAN-${Math.random().toString(36).slice(2, 8)}`);
  const boot = await bootAssembly(service, session);
  try {
    const runtime = runtimes[0];
    runtime.getSettings(); // 先建立快照
    const baseline = state.calls;

    // 值确实变了，但宿主没有为本条目发事件（是别的插件保存 / 命名空间事件）。
    raw.steerDelivery = 'steer';
    (boot.ctx as any).emit('settings/document-updated', 'dsh-later');
    (boot.ctx as any).emit('settings/document-updated', 'other-plugin');
    await flush();

    assert.equal(
      runtime.getSettings().steerDelivery,
      'followup',
      '非 ENTRY_ID 的事件不该冲掉缓存：把命名空间也当命中键，等于每次别的插件保存都让本插件重扫全量表单',
    );
    assert.equal(state.calls - baseline, 0, '这两条事件不该引发任何 describe 调用（读走的仍是快照）');
  } finally {
    await boot.fiber.dispose();
  }
});
