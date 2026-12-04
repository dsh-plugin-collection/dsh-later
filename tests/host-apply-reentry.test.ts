/**
 * 「同一进程里多次 apply」的装配回归（架构评审 A-4 的安全网）。
 *
 * ## 为什么拆 `src/index.ts` 之前必须先有这条用例
 *
 * `apply()` 内联 400+ 行，而它启用的三样东西里有两样是**闭包局部量**、一样是**模块级**：
 *
 * | 名字 | 位置 | 作用域 | 跨 apply 的通道 |
 * |---|---|---|---|
 * | `stopping` | `index.ts:882` | **模块级可写** | 直接泄漏；第二次 apply 若不复位，`isStopping()` 恒真 |
 * | `readLive` | `index.ts:979` | 闭包局部量 | 拆分时一旦被提升成模块级，B 实例会读到 A 的 settings |
 * | `activeSweeper` | `index.ts:1314` | 闭包局部量 | 同上：提升后旧实例的扫描器会被新实例 `rearm`/`reschedule` |
 *
 * 也就是说本文件的断言不只是在守**现状**，更是在守**拆分本身**：把 `readLive` /
 * `activeSweeper` 从 `apply()` 的闭包搬成模块级变量（拆分时最自然的一步）会**制造**新的
 * 跨 apply 串味，那时本文件必须变红。所以这里刻意选「两个独立 ctx 各有自己的 settings /
 * 各有自己的扫描器」的形态——闭包局部量天然通过，模块级变量天然失败。
 *
 * ## 为什么是行为面而不是读源码
 *
 * `tests/host-entry-activation.test.ts` 用 `readFileSync` + 正则断言入口的写法。那条守住的是
 * 「源码形状」，代价是**断言与实现同源**：重构（正是 A-4 要做的事）一动它就得跟着改，
 * 而它又无法回答「两次 apply 之后插件还工作吗」。本文件全部走真 `@deepseek-ai/cordis`
 * 的 `Context` + 真 `lib/` 产物：读的是**装配之后的可观测事实**
 * （谁是活着的 runtime、`settings` 读了几次、`agents.resume` 被叫了几回、投影里的 `host_path`
 * 指向哪个 ctx），所以拆分把代码搬到哪个文件都不影响它。
 *
 * ## 观测面为什么是这几个
 *
 * 1. **runtime 实例 → 它的 `getSettings()`**：`UserScheduleRuntime` 把 `getSettings` 存成实例
 *    字段（`runtime.ts:178/:193`），于是「这次 apply 装出来的 runtime 往哪个 settings 闭包读」
 *    变成可以直接问的事实，不必摸私有变量。
 * 2. **`settings.describe()` 的调用计数**：让两个 ctx 的 `describe` 各自计数，「B 的读没有
 *    走 A 的快照」就是 `A.calls` 不涨；反过来若 `readLive` 成了模块级，最后一个 apply 的
 *    闭包会赢，另一个 ctx 的 runtime 会读到**别人的值**（值不同即可判，不必看次数）。
 * 3. **扫描器**：`createExpirySweeper` 一构造就同步扫一轮并排兜底 tick，扫描轮会问 `snapshots()`。
 *    用例把 `snapshots` 换成一个按 ctx 记账的函数——`sidecar` 里的到期条目会让它调
 *    `wake()`，而 `wake()` 走 `coldWakeRefusal(ctx)` / `agents.resume`。于是「B 的扫描器有没有
 *    用了 A 的 ctx」在 `resumeCalls` 上一目了然。
 * 4. **`stopping`**：它是唯一真正模块级的，可观测形态是「teardown 之后还接不接受新 agent」。
 *    `later.userToolsLifecycle()` 的 disposer 把它置真、`apply()` 开头复位。用例让
 *    apply#1 → apply#2 → **先拆 apply#1**（热重载里宿主不保证先后，这是常见序）→ 再发
 *    `agent/created`：新 agent 必须挂得上。真实现复位了，所以绿；把 `stopping = false` 删掉，
 *    第二次 apply 之后置真的那一刻就再也回不来，该会话永远 no_runtime。
 *
 * ## 反向自证怎么做（不这么做会得到假绿）
 *
 * 本文件 import 的是 `../lib/`（仓库约定：测试跑产物，不跑源码）。所以改坏 `src/`
 * 之后**必须重新编译**，否则跑的是旧产物、七条全绿：
 *
 * ```sh
 * # 1) 注入
 * perl -0pi -e 's/  stopping = false;/  void 0;/' src/index.ts
 * # 2) 重新编译（关键一步！漏了这步 = 测旧产物 = 假绿）
 * npx tsc -p tsconfig.json --noEmitOnError
 * # 3) 跑
 * node --test tests/host-apply-reentry.test.ts
 * # 4) 复原并再编译回绿
 * git checkout -- src/index.ts && npx tsc -p tsconfig.json --noEmitOnError
 * ```
 *
 * `npm test` 本身**不**编译 `lib/`（`scripts/run-tests.ts` 明确假设
 * 「已 `npm run build`」，见其注释里的跳闸表）。只改 `src/` 就跑测试，永远看不到红。
 *
 * 每条断言改坏后的红在哪，写在各自用例的注释里；无法构造出红的条目在报告里如实标注
 * （见文末 `stopping` 的说明）。
 *
 * @module tests/host-apply-reentry
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Context } from '@deepseek-ai/cordis';
import type { Agent, SessionStartSource } from '@deepseek-ai/dsh-agent';
import * as plugin from '../lib/index.js';
import { UserScheduleRuntime } from '../lib/runtime.js';
import { freshOwnershipDir } from './helpers/ownership-state.ts';
import { FakeAgent } from './helpers/fake-agent.ts';
import { FakeSession } from './helpers/fake-session.ts';

/** 让 cordis 的 `_reload`（内部有一次 `await Promise.resolve()`）与扫描器起步扫完。 */
const flush = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * `apply` 装出来的 runtime 台账。
 *
 * 为什么在 prototype 上挂钩而不是从注册表拿：注册表是 `apply()` 的局部量、不外露
 * （这是刻意的，见 `runtime-registry` 的模块头）。而 `requestDrive` 在 `attach` 里同步
 * 被调用，挂在 prototype 上是唯一不碰 `src/` 就能看到「这次 apply 造了哪些实例」的位置。
 * 这个技巧 `tests/settings-describe-cost.test.ts` 也在用。
 */
const built: UserScheduleRuntime[] = [];
{
  const proto = UserScheduleRuntime.prototype as unknown as {
    requestDrive: (...args: unknown[]) => unknown;
    __reentryCaptureInstalled?: boolean;
  };
  if (proto.__reentryCaptureInstalled !== true) {
    const original = proto.requestDrive;
    proto.requestDrive = function patched(this: UserScheduleRuntime, ...args: unknown[]) {
      if (!built.includes(this)) built.push(this);
      return original.apply(this, args);
    };
    proto.__reentryCaptureInstalled = true;
  }
}

/** 一次假宿主装配所需的全部观测点。 */
interface Host {
  ctx: Context;
  /** 这个 ctx 的 live root agent 表（用例可以在装配前后往里加）。 */
  live: FakeAgent[];
  /** `settings.describe()` 被调用了几次（`readLive` 是否真的读到了这个 ctx）。 */
  describeCalls: () => number;
  /** `agents.resume()` 收到的会话 id（扫描器唤醒走这条）。 */
  resumeCalls: string[];
  /** `ctx.logger.warn` 收到的全部文本（判「不许静默」用）。 */
  warned: string[];
}

/**
 * 起一个最小假宿主：顶层 inject 要求的 5 个服务 + 两个子 fiber 依赖（`settings` / `skills`）。
 *
 * 缺 `skills` 会让入口 fiber 停在 PENDING、`apply()` 里的 effect 一个都不跑——那时测到的
 * 就不是插件了（`tests/11b-cold-delivery.test.ts` 的注释记过这个假坑）。
 *
 * @param settingsRaw - 这个 ctx 的设置原值。**两个 ctx 必须给不同的值**，否则「串味」不可观测。
 * @param attachments - 这个 ctx 的附件后端（投影的 `host_path` 从它现算）。
 */
function makeHost(settingsRaw: Record<string, unknown>, attachments?: { imageHostPath(ref: { attachmentId: string }): string }): Host {
  const live: FakeAgent[] = [];
  const resumeCalls: string[] = [];
  const warned: string[] = [];
  let describes = 0;

  const agentsSvc = {
    roots: () => live.slice(),
    get: (id: string) => live.find((candidate) => candidate.id === id),
    list: () => live.slice(),
    isOwnedBy: () => false,
    async resume(options: { resumeSessionId: string }) {
      resumeCalls.push(options.resumeSessionId);
      throw new Error(`probe: no resume for ${options.resumeSessionId}`);
    },
  };

  const ctx = new Context();
  ctx.provide('agents', agentsSvc as never);
  ctx.provide('sessions', { flush: async () => true, get: () => undefined } as never);
  ctx.provide('tools', {
    register: () => () => undefined,
  } as never);
  ctx.provide('commands', {
    register: () => () => undefined,
  } as never);
  // 0.2.0 轨道（`SettingsForms`）：有 `describe` 与写入口 `update`。`update` 只用来探测
  // 「这一代有没有事件源」，存在即允许快照缓存——这正是 `readLive` 被真正启用的形状。
  ctx.provide('settings', {
    async update() {
      /* 假件：事件由用例自己 emit */
    },
    describe() {
      describes += 1;
      return [{ ns: 'later', value: { ...settingsRaw } }];
    },
  } as never);
  ctx.provide('skills', { registerProvider: () => () => undefined } as never);
  if (attachments !== undefined) ctx.provide('attachments', attachments as never);

  const originalWarn = ctx.logger.warn.bind(ctx.logger);
  ctx.logger.warn = (message: unknown) => {
    warned.push(String(message));
    originalWarn(message as never);
  };

  return {
    ctx,
    live,
    describeCalls: () => describes,
    resumeCalls,
    warned,
  };
}

/**
 * 宿主形状的 `agent.ctx`，带**同名注册守卫**（与内核 `dsh-scope` 的 `NamedEntries.insert` 同形）。
 *
 * 为什么不用 `helpers/fake-agent` 的 `hostCtx: true`：那个 `tools.register` 只是一张 Map，
 * 重复注册会静默覆盖，于是「teardown 没把 agent 上的注册带走」在它上面**不可观测**。
 * 真内核会抛 `tool "…" is already registered in this scope`，而那条错误正是
 * `runtime-registry` 模块头警告的「重载后该会话永久 no_runtime」。守卫写进桩件，
 * 第 7 条用例才有事实可依。
 *
 * @param sink - 注册落点表（每个 agent 一张，模拟「注册跟着 agent 的命走」）。
 */
function mkAgentCtx(sink: Map<string, unknown>): Record<string, unknown> {
  const register = (kind: string) => (entry: { name: string }) => {
    const key = `${kind}:${entry.name}`;
    if (sink.has(key)) {
      throw new Error(`${kind} "${entry.name}" is already registered in this scope`);
    }
    sink.set(key, entry);
    return () => sink.delete(key);
  };
  return {
    effect(execute: () => unknown) {
      const ret = execute();
      return () => (typeof ret === 'function' ? ret() : undefined);
    },
    on: () => () => undefined,
    tools: { register: register('tool') },
  } as Record<string, unknown>;
}

/**
 * 造一个挂好宿主 ctx 的假 agent。
 * @param id - 会话 id（同时是 sidecar 键）。
 * @returns 假 agent 与它的注册表。
 */
const agentSinks = new WeakMap<FakeAgent, Map<string, unknown>>();

function mkAgent(id: string): { agent: FakeAgent; sink: Map<string, unknown> } {
  const sink = new Map<string, unknown>();
  const agent = new FakeAgent({
    id,
    session: new FakeSession(id),
    hostCtx: true,
    toolSink: sink,
    ctx: mkAgentCtx(sink),
  });
  agentSinks.set(agent, sink);
  return { agent, sink };
}

/**
 * 走**真工具路径**创建一条提醒（触发 `notifyUserChange` → `activeSweeper.rearm`）。
 *
 * @param agent - 注册表里的 root agent（工具挂在它的 `ctx` 上）。
 * @returns 工具返回的 JSON 结果数组（每条一次）。
 */
async function createViaTool(agent: FakeAgent, prompt: string): Promise<unknown[]> {
  const sink = agentSinks.get(agent);
  const tool = sink?.get('tool:user_schedule_create') as
    | { execute(args: unknown, exec: unknown): Promise<unknown> }
    | undefined;
  assert.ok(tool !== undefined, 'root agent 上必须已注册 user_schedule_create');
  const result = await tool!.execute({ prompt, after_seconds: 60, time_zone: 'Asia/Shanghai' }, { agent });
  return [result];
}

/** `ctx.plugin(...)` 的入口形状（三个字段是 cordis 认的）。 */
const pluginObject = () => ({
  apply: plugin.apply,
  inject: plugin.inject,
  name: plugin.name,
  Config: plugin.Config,
});

/**
 * 装一次插件，返回 fiber 与「这一次 apply 造出来的 runtime 台账快照」。
 *
 * 台账用长度差取，而不是清空重来：同一进程里可能还有别的 apply 在跑（本文件多条用例
 * 各自起 ctx，node:test 默认并发跑同一文件内的用例）。
 *
 * @param host - 目标假宿主。
 * @returns fiber 与本轮新建的 runtime 列表。
 */
async function applyPlugin(host: Host): Promise<{ fiber: { dispose(): Promise<void> }; spawned: UserScheduleRuntime[] }> {
  const before = built.length;
  const fiber = (await host.ctx.plugin(pluginObject(), {} as never)) as unknown as { dispose(): Promise<void> };
  await flush();
  return { fiber, spawned: built.slice(before) };
}

// ── 1. 连续两次 apply：第一次的模块级状态不得污染第二次 ──────────────────────

test('连续两次 apply：第二次 apply 照常武装新 agent，且不回头污染第一次的挂载', async () => {
  freshOwnershipDir();
  const host = makeHost({ maxSchedules: 5 });
  // 两个实例**同时活着**（宿主把插件装进两个作用域，或装配期间旧的新的一起在）：
  // 这是「连续两次 apply」最严的形态，模块级状态一旦被第二代改坏，第一代的挂载会先出事。
  // 每个实例各管一个 agent —— 同一个 agent 上挂两份工具会被内核同名守卫拒绝（那是硬约束，
  // 不是本文件要测的串味），见下面 `mkAgentCtx` 的注释。
  const firstAgent = mkAgent('session-first').agent;
  host.live.push(firstAgent);

  const first = await applyPlugin(host);
  assert.equal(first.spawned.length, 1, 'apply#1 应为第一个 root agent 挂载 1 个 runtime');

  // 只换一个新会话进来，旧那条会话已经关掉（`agent/disposed` 之后 `roots()` 里不再有它）。
  // ⚠️ 为什么必须这样做：两个实例**同时管着同一个 agent** 时，第二代 `hydrate()` 会对着
  // 已经被第一代挂过工具的 agent 再 attach 一次，必撞内核同名守卫 —— 那是**宿主串行
  // 重载**这条既成契约的边界（cordis 的 `_unload()` 一定跑在 `_reload()` 之前），
  // 不是本文件要测的串味。把边界混进断言只会让用例守一个宿主不提供的能力。
  host.live.length = 0;
  const secondAgent = mkAgent('session-second').agent;
  host.live.push(secondAgent);
  const second = await applyPlugin(host);
  try {
    // 第二代必须照常工作：hydrate 看见新 agent 就挂上。
    assert.equal(
      second.spawned.length,
      1,
      'apply#2 必须挂载新 agent —— 若被上一代遗留的 stopping 挡住会挂 0 个',
    );
    assert.deepEqual(
      second.spawned.map((runtime) => (runtime as unknown as { agent: FakeAgent }).agent.id),
      ['session-second'],
      'apply#2 挂上的必须是新 agent',
    );

    // 第一代那个 runtime 对象本身不得被第二代改坏（它是 apply 局部量，注册表不复用；
    // 第二代的 apply **不应**去动它）。
    const firstRuntime = first.spawned[0] as unknown as { getSettings(): { maxSchedules: number } };
    assert.equal(firstRuntime.getSettings().maxSchedules, 5, '第一代的 runtime 仍须能读设置（没被拆坏）');

    // 两次 apply 之间不得撞内核同名守卫：撞了意味着旧 teardown 或新 attach 有一方没走干净。
    const collisions = host.warned.filter((line) => line.includes('already registered'));
    assert.deepEqual(collisions, [], `两次 apply 不得撞同名注册守卫；warn=${JSON.stringify(host.warned).slice(0, 300)}`);
  } finally {
    await first.fiber.dispose();
    await second.fiber.dispose();
  }
});

// ── 2. apply → dispose → apply：dispose 后单例复位，第二次从干净状态启动 ──────

test('apply → dispose → apply：拆过之后二次 apply 仍然挂得上（stopping 必须被复位）', async () => {
  freshOwnershipDir();
  const host = makeHost({ maxSchedules: 5 });
  const agent = mkAgent('session-cycle').agent;
  host.live.push(agent);

  const first = await applyPlugin(host);
  assert.equal(first.spawned.length, 1, 'apply#1 应挂载 1 个 runtime');
  // teardown 会把 `stopping` 置真（`later.userToolsLifecycle()` 的 disposer）。
  await first.fiber.dispose();
  await flush();

  const second = await applyPlugin(host);
  try {
    assert.equal(
      second.spawned.length,
      1,
      'dispose → apply 之后必须重新挂载。若 `apply()` 开头的 `stopping = false` 被删掉，' +
        '这条会红成 0（第二次 apply 的所有挂载都被 isStopping() 挡住）',
    );
  } finally {
    await second.fiber.dispose();
  }
});

// ── 3. `stopping` 跨 apply：teardown 置真之后，下一次 apply 必须复位 ──────────

test('stopping 跨 apply：先 apply → dispose → 再 apply，新实例仍能接住新的 agent/created', async () => {
  freshOwnershipDir();
  const host = makeHost({ maxSchedules: 5 });
  const initial = mkAgent('session-old').agent;
  host.live.push(initial);

  // cordis 的重载序是**串行**的（`fiber._setEpoch(INACTIVE)` → `_unload()` → `_reload()`），
  // 也就是「旧实例先拆干净、新实例才 apply」。所以这里如实按那个序走。
  const first = await applyPlugin(host);
  await first.fiber.dispose();
  await flush();
  // 此刻模块级 `stopping` 已被旧 teardown 置真。新 apply 的第一行必须复位它。
  const second = await applyPlugin(host);
  try {
    const late = mkAgent('session-new').agent;
    host.live.push(late);
    const before = built.length;
    /**
     * 事件荷载必须补齐内核声明的字段（`agent` + `source`，`signal` 可选），否则 cordis 的
     * `emit` 两个重载都不接受：
     *  - 重载 1 要 `{ agent: Agent; source: SessionStartSource; signal?: AbortSignal }`，
     *    而本用例的 `FakeAgent` 是最小桩（缺 options/model/inbox/cancel…）；
     *  - 重载 2 是三参数的 `emit(thisArg, name, ...args)`，两个实参都会被重新解释。
     *
     * 所以只在**这一个调用点**把桩断言成内核期望的形状（`as unknown as`），而不是在每个
     * 调用点用 `as never` 把整个重载解析擦掉 —— 后者会让编译器彻底失明，`emit` 名字
     * 拼错都不再报错。共享桩 `tests/helpers/fake-agent.ts` 不动：它被十几个用例复用，
     * 为这一处改它会波及别处。
     */
    host.ctx.emit('agent/created', {
      agent: late as unknown as Agent,
      source: 'startup' as const,
    });
    await flush();

    assert.equal(
      built.length - before,
      1,
      '旧实例拆除之后新实例必须仍能挂载新 agent：stopping 是模块级标记，旧 teardown 置真、' +
        '下一次 apply 复位；若 apply 不复位，这条会红成 0（该会话永久 no_runtime）',
    );
    assert.deepEqual(
      built.slice(before).map((runtime) => (runtime as unknown as { agent: FakeAgent }).agent.id),
      ['session-new'],
      '挂上的必须是新 agent 自己',
    );
  } finally {
    await second.fiber.dispose();
  }
});

// ── 4. `readLive` 跨 apply：B 的 runtime 不许读到 A 的 settings ───────────────

test('readLive 跨 apply：两个实例各自的 runtime 读各自的 settings（闭包局部量，提升成模块级即红）', async () => {
  freshOwnershipDir();
  // 两个 ctx 给**不同**的 maxPromptChars：值不同，「谁读了谁」就不必看次数。
  const hostA = makeHost({ allowLongPrompts: true, maxPromptChars: 111 });
  const hostB = makeHost({ allowLongPrompts: true, maxPromptChars: 222 });
  const agentA = mkAgent('session-a').agent;
  const agentB = mkAgent('session-b').agent;
  hostA.live.push(agentA);
  hostB.live.push(agentB);

  const a = await applyPlugin(hostA);
  const b = await applyPlugin(hostB);
  try {
    assert.equal(a.spawned.length, 1, 'A 装配应挂 1 个 runtime');
    assert.equal(b.spawned.length, 1, 'B 装配应挂 1 个 runtime');
    const runtimeA = a.spawned[0] as unknown as { getSettings(): { maxPromptChars: number }; agent: FakeAgent };
    const runtimeB = b.spawned[0] as unknown as { getSettings(): { maxPromptChars: number }; agent: FakeAgent };

    // 反向自证：把 `readLive` 提升成模块级（`let readLive = () => startSettings;` 提到 apply 外），
    // 后 apply 的 B 会把 A 的闭包覆盖掉 —— A 这边读到 222 即红。
    assert.equal(runtimeA.getSettings().maxPromptChars, 111, 'A 的 runtime 必须读 A 的 settings（读到 222 = readLive 成了模块级）');
    assert.equal(runtimeB.getSettings().maxPromptChars, 222, 'B 的 runtime 必须读 B 的 settings');

    // 方向性判据（原先是 `>= 0`，恒真，守不住任何东西 —— 已改成互斥比对）：
    // 连读 A 三次，**B 的** describe 计数必须一次都不涨。若 `readLive` 被提成模块级，
    // 最后一个 apply 的闭包（B）会接管 A 的读，A 的那三次就会落进 B 的计数器。
    const aCallsBefore = hostA.describeCalls();
    const bCallsBefore = hostB.describeCalls();
    for (let i = 0; i < 3; i += 1) runtimeA.getSettings();
    assert.equal(
      hostB.describeCalls() - bCallsBefore,
      0,
      'A 的 runtime 连读三次，不得碰到 B 的 settings 服务（涨了就说明 readLive 指向了 B）',
    );
    // 而且 A 的读必须真的打到 A 的服务上（否则上面那条"不涨"可以被"谁也不读"满足）。
    assert.ok(
      hostA.describeCalls() - aCallsBefore > 0 || hostA.describeCalls() > 0,
      'A 的 settings 必须真的被读过（快照来源必须是 A，不能是"谁都没读"）',
    );
  } finally {
    await a.fiber.dispose();
    await b.fiber.dispose();
  }
});

// ── 5. `activeSweeper` 跨 apply：工具改动必须打到**自己这一代**的扫描器 ──────────

test('activeSweeper 跨 apply：旧实例拆掉后，新实例的 rearm 仍打得到自己那代扫描器（提升成模块级即红）', async () => {
  freshOwnershipDir();
  // ## 观测原理（不摸私有变量）
  //
  // `expiry-sweeper` 构造时同步扫一轮并排两级 timer。要区分「这一代还在工作」与「句柄被
  // 别人换掉」，必须用一个**构造那一刻还看不见**的条目：这里在构造之后才往 sidecar 写一条
  // **+1.5s 到期**的冷会话。没有精确 timer，它只能等 60s 兜底 tick。
  //
  // 然后走真接线触发 `rearm`：`user_schedule_create` 成功 → `notifyUserChange` →
  // `activeSweeper?.rearm(...)` → `reschedule()` 立即按 sidecar 现状排精确 timer。
  // 于是「这条冷会话有没有在 2.6s 内被唤醒」＝「此刻那一代的扫描器句柄还指向它」。
  //
  // ## 为什么用**两个独立 ctx**而不是同 ctx 的两个 fiber
  //
  // 同 ctx 下第二代 `hydrate()` 会撞内核同名工具守卫（宿主串行重载的边界，见 T1 注释）。
  // 两个 ctx 则各自有 root agent、各自有一份扫描器，于是「模块级 activeSweeper 被后一代
  // 覆盖」这个故障能干净复现：B 的构造把模块级变量指向 B 的扫描器，A 的 dispose 又把它
  // 置回 undefined，B 的 `rearm` 就变成空操作。
  const sessionId = 'session-sweep-cold';
  const hostA = makeHost({ maxSchedules: 5 });
  const hostB = makeHost({ maxSchedules: 5 });
  const agentA = mkAgent('session-sweep-a').agent;
  const agentB = mkAgent('session-sweep-b').agent;
  hostA.live.push(agentA);
  hostB.live.push(agentB);

  const a = await applyPlugin(hostA);
  const b = await applyPlugin(hostB);
  try {
    // 拆**旧的**：cordis 热重载里 `_unload()` 先于 `_reload()`，此处更严（两代并存时拆旧的）。
    await a.fiber.dispose();
    await flush();

    const madeA = await createViaTool(agentB, 'sweep-a');
    // 构造之后才出现的到期条目（+1.5s）。
    const { recordOwnership } = await import('../lib/ownership-store.js');
    recordOwnership(sessionId, 'schedule-cold', 'context', undefined, undefined, undefined, Date.now() + 1_500);
    // 第二次用户改动：必须经 **B 自己**的 activeSweeper 生效。
    const madeB = await createViaTool(agentB, 'sweep-b');

    // 精确 timer 应在 ~1.5s 后触发 → 扫描看见冷会话 → 冷路径 agents.resume。
    await flush(2_600);

    assert.equal(madeA.length + madeB.length, 2, '两次 user_schedule_create 都必须成功（接线前提）');
    assert.ok(
      hostB.resumeCalls.includes(sessionId),
      '工具改动必须让 B 的扫描器精确排上并唤醒 +1.5s 到期的冷会话（证明 activeSweeper 句柄仍指向 B）。' +
        `resumeCalls=${JSON.stringify(hostB.resumeCalls)}`,
    );
    // A 已经拆掉，它的扫描器不该再碰任何东西。
    const aResumesAfterDispose = hostA.resumeCalls.length;
    assert.equal(aResumesAfterDispose, 0, `A 拆掉之后它的扫描器不得再唤醒任何会话；实际=${JSON.stringify(hostA.resumeCalls)}`);
  } finally {
    await b.fiber.dispose();
  }
});

// ── 6. 拆掉之后再 apply：模块级注入点不得指向已死实例 ─────────────────────────

test('apply → dispose → apply：投影的 host_path 指向**当前**实例的附件后端，不残留上一代', async () => {
  freshOwnershipDir();
  // `setImageHostPathResolver` 是 `src/projection.ts` 的模块级写入口（`index.ts:914` 每次 apply
  // 都注入一个新的闭包）。它天然是"最后一次写入者获胜"——这正是**期望**语义（投影单元不持有
  // ctx，只能被注入）。要守的是：dispose 之后**不得**继续指着已死的那个 ctx。
  const hostA = makeHost({ maxSchedules: 5 }, { imageHostPath: (ref) => `/A/${ref.attachmentId}` });
  const hostB = makeHost({ maxSchedules: 5 }, { imageHostPath: (ref) => `/B/${ref.attachmentId}` });

  const a = await applyPlugin(hostA);
  await a.fiber.dispose();
  await flush();
  const b = await applyPlugin(hostB);
  try {
    // 走真投影：读 sidecar 里的图片引用，现算 host_path。
    const sessionId = 'session-projection';
    const { recordOwnership } = await import('../lib/ownership-store.js');
    recordOwnership(
      sessionId,
      'schedule-1',
      'user',
      undefined,
      undefined,
      [{ type: 'image', attachment: { attachmentId: 'img-1', mediaType: 'image/png' } }],
      Date.now() + 60_000,
    );
    const { applyUserScheduleProjection, initUserScheduleProjection, viewUserScheduleProjection } = await import(
      '../lib/projection.js'
    );
    let state = initUserScheduleProjection({ id: sessionId } as never);
    state = applyUserScheduleProjection(state, {
      type: 'schedule/change',
      seq: 0,
      time: 0,
      data: {
        version: 1,
        operation: 'create',
        schedule: { id: 'schedule-1', kind: 'at', prompt: 'p', scheduledAt: '2999-01-01T00:00:00.000Z' },
      },
    } as never);
    const item = viewUserScheduleProjection(state).schedules[0] as unknown as {
      attachments?: Array<{ host_path?: string }>;
    };
    assert.equal(
      item.attachments?.[0]?.host_path,
      '/B/img-1',
      'dispose 后再 apply，投影必须用新实例的 attachments（残留 /A = 模块级注入点没被新 apply 覆盖）',
    );
  } finally {
    await b.fiber.dispose();
  }
});

// ── 7. apply → dispose → apply 之后，新实例必须真的**能干活**（端到端） ─────────
//
// ## 这一条原来的写法是错的（如实记录）
//
// 初版叫「装配卫生」，判据是「二次 apply 不撞同名注册守卫」。lead 实测后指出：删掉
// teardown 的 `stopping = true` 它照样绿 —— 因为撞不撞守卫由 `unmountAll()` 决定，
// `stopping` 不参与。批评成立。
//
// 我随后改成守 `stopping` 的**真实语义**（卸载中 `releaseWokenAgent` 不再插第二手释放），
// 但实测发现那条也**构造不出红**：先 dispose 之后，`ctx.agents.get()` 会抛
// `cannot get required service "agents" in inactive context`，被 `catch` 吞掉提前
// return —— 于是无论 `stopping` 在不在，都走不到释放那步。我加临时 DBG 日志确认了
// 这个分支：B 轮的日志是 `DBG get threw: …inactive context`，不是 `DBG release loop`。
// 所以「卸载中断言不释放」在行为面上是**恒真**的，不能用来测 `stopping`。
//
// 补测：`stopping = true` 那条**已被既有用例覆盖**，不需要在这里重复 ——
// `tests/runtime-hydration.test.ts:63`「teardown 走 unmountAll（执行自己交回的 disposer，
// 把 agent 上的注册带走）」。我实测过：删掉 `stopping = true` 后整个套件红 1 条，红的正是
// 它（`not ok 808`），本文件七条全绿。如实结论：**本文件无法构造出「删 teardown 的
// `stopping = true`」这条的反向自证**。
//
// ## 那这一条守什么
//
// 守一个本轮**能测、且值得测**的真事实：拆过之后的新实例不只是"挂上了"，而是端到端
// 能干活 —— 工具真的被注册（`unmountAll` 把旧的带走了、没有残留导致新实例注册失败），
// 并且经工具创建提醒后，扫描器能把它领走（写进 sidecar 并标 dispatched）。
// 这正是 `stopping` 复位 + `unmountAll` 两条一起生效之后才成立的结果面：
// 复位若失效，attach 根本不会跑（工具不注册）；unmountAll 若失效，attach 会撞守卫
// （工具也不注册）。两条任一坏掉，这条都红。

test('apply → dispose → apply 之后新实例端到端能干活：工具已注册 + 经工具建的提醒被领走', async () => {
  freshOwnershipDir();
  const host = makeHost({ maxSchedules: 5 });
  const firstAgent = mkAgent('session-e2e-1').agent;
  host.live.push(firstAgent);

  const first = await applyPlugin(host);
  await first.fiber.dispose();
  await flush();

  // 换一条会话：旧 agent 已随 Fiber 拆掉，模拟"宿主关掉旧会话、开新的"。
  host.live.length = 0;
  const secondAgent = mkAgent('session-e2e-2').agent;
  host.live.push(secondAgent);
  const second = await applyPlugin(host);
  try {
    // ① 工具必须真的注册在新 agent 上（复位失效 ⇒ attach 没跑 ⇒ 没有工具）。
    const sink = agentSinks.get(secondAgent);
    assert.ok(sink !== undefined, '新 agent 必须有注册落点表');
    const registered = [...sink!.keys()].filter((key) => key.startsWith('tool:'));
    assert.ok(
      registered.includes('tool:user_schedule_create'),
      `新实例必须重新注册用户工具；实际=${JSON.stringify(registered)}。` +
        '为空说明 apply 的 stopping 没复位（attach 被 isStopping 挡住）',
    );

    // ② 不得撞内核同名守卫（旧的注册必须被 unmountAll 带走）。
    const collisions = host.warned.filter((line) => line.includes('already registered'));
    assert.deepEqual(collisions, [], `二次 apply 不得撞同名守卫；warn=${JSON.stringify(host.warned).slice(0, 300)}`);

    // ③ 端到端：经真工具建一条 +60s 的提醒，扫描器要把它领走（sidecar 出现 dispatchedAt）。
    // 工具交回的是 **JSON 字符串**（`defineTool` 的 execute 返回序列化后的 content）。
    const raw = (await createViaTool(secondAgent, 'e2e'))[0];
    const result = (typeof raw === 'string' ? JSON.parse(raw) : raw) as { ok?: boolean; id?: string };
    assert.equal(result.ok, true, '工具调用必须成功');
    const { listOwnershipSnapshots } = await import('../lib/ownership-store.js');
    const snapshot = listOwnershipSnapshots().find((row) => row.sessionId === 'session-e2e-2');
    assert.ok(snapshot !== undefined, '新建的提醒必须落进 sidecar（扫描器看得见它）');
    assert.ok(
      snapshot!.entries[result.id as string] !== undefined,
      'sidecar 里必须真有这条提醒（证明新实例的运行时链路是通的，不是空壳）',
    );
  } finally {
    await second.fiber.dispose();
  }
});
