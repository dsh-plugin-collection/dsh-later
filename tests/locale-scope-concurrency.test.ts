/**
 * 语言作用域的**并发隔离**：两条不同 locale 的命令调用交错执行时，回执语言必须各自正确。
 *
 * ## 为什么这条必须存在（架构评审 A-1）
 *
 * 宿主的 `CommandService.execute` 逐调用独立 `await`（`dsh-commands/lib/index.js` 里
 * `await withAbort(Promise.resolve(output), signal)`），所以两个标签页/两个会话同时发
 * `/later` 会**真并发**。命令 handler 的回执语言原本读「此刻栈顶是什么」：
 * A 压 en → 挂起 → B 压 zh → A 恢复后读到的是 **B 的 zh**，B 恢复后读到 A 的 en。
 * 表现是回执语言随机跳、且不报错——安静失败那种，最难查。
 *
 * 判据不用逐字比对整段文案（里面有时间戳，会随分钟边界漂），而是用语言属性：
 * 用户内容用 ASCII 写，于是「en 回执不含汉字 / zh 回执含汉字」就是语言落地的证据。
 *
 * ## 第二条：两套栈已合并
 *
 * 本仓曾有 `user-tools.ts` 的 `hostLocaleStack` 与 `schedule-parser.ts` 的 `localeStack`
 * 两份互不相通的栈，同一进程里「命令面」与「工具面」看到的语言可以不一致。合并后
 * 两边是同一个作用域：从任一入口进入，另一个入口都读得到。
 * @module tests/locale-scope-concurrency
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  currentCommandLocale,
  enterCommandLocale,
  resetCommandLocaleForTest,
  userScheduleCommands,
} from '../lib/commands.js';
import {
  currentHostLocale,
  enterHostLocale,
  resetHostLocaleForTest,
} from '../lib/user-tools.js';
import { freshOwnershipDir } from './helpers/ownership-state.ts';
import { FakeAgent, asAgent } from './helpers/fake-agent.ts';

const HAN = /\p{Script=Han}/u;

/** handler 内部只用到 `sessions.flush`；文案断言不需要更完整的假 ctx。 */
const commandCtx = { sessions: { flush: async () => true }, logger: { warn: () => undefined } };

/** 注册一套命令；`getLocale` 每次调用现读，模拟宿主 locale 服务的实时值。 */
function defs(getLocale: () => string | undefined) {
  return userScheduleCommands(commandCtx as never, 100, () => undefined, undefined, getLocale) as Array<
    { name: string; handler: (invocation: unknown) => Promise<{ kind: string; text?: string }> }
  >;
}

/** 造一次命令调用（形状照宿主 `CommandInvocation`）。 */
function invocation(agent: FakeAgent, rawInput: string) {
  return {
    commandId: 'c-concurrency',
    agent: asAgent(agent),
    rawInput,
    attachments: [],
    signal: new AbortController().signal,
  };
}

test('并发：两条不同 locale 的 /later 交错执行，回执各自是本语言', async () => {
  freshOwnershipDir();
  // 一个可变的 locale 源：两次调用的 `getLocale()` 分别返回不同的值，
  // 正好复现「宿主在两个调用之间切换了语言」的真实情形。
  let active: string | undefined = 'en';
  const later = defs(() => active).find((d) => d.name === 'later');
  assert.ok(later, '/later 没注册上');

  const agentA = new FakeAgent({ id: 'agent-concurrency-a' });
  const agentB = new FakeAgent({ id: 'agent-concurrency-b' });
  // 两个 agent 各自一条事务尾，因此两次创建真的并行（同一 agent 会被串行化）。
  active = 'en';
  const first = later.handler(invocation(agentA, '+1h*2 drink water'));
  active = 'zh';
  const second = later.handler(invocation(agentB, '+1h*2 drink water'));

  const [en, zh] = await Promise.all([first, second]);
  assert.equal(en.kind, 'success', `en 那条没建成：${en.text}`);
  assert.equal(zh.kind, 'success', `zh 那条没建成：${zh.text}`);
  // 用户内容 'drink water' 是 ASCII，剥掉它之后剩下的都是回执文案本身。
  const enText = String(en.text).split('drink water').join(' ');
  assert.ok(!HAN.test(enText), `en 的回执混进了汉字（读到了另一条调用的语言）：${en.text}`);
  assert.ok(HAN.test(String(zh.text)), `zh 的回执应是中文（被另一条调用串走了）：${zh.text}`);
});

test('两套语言栈已合并：从命令面进入的作用域，工具面读得到（反向同样）', () => {
  resetCommandLocaleForTest();
  resetHostLocaleForTest();
  const exitCommand = enterCommandLocale('de');
  try {
    assert.equal(currentHostLocale(), 'de', '命令面压入的 de，工具面应读到同一层');
  } finally {
    exitCommand();
  }
  const exitHost = enterHostLocale('ja');
  try {
    assert.equal(currentCommandLocale(), 'ja', '工具面压入的 ja，命令面应读到同一层');
  } finally {
    exitHost();
  }
  assert.equal(currentHostLocale(), undefined, '退出后应回到无作用域');
  assert.equal(currentCommandLocale(), undefined, '退出后应回到无作用域');
});

test('两套栈合并后仍只有一份复位入口：任一侧 reset 都清干净', () => {
  enterCommandLocale('en');
  resetHostLocaleForTest();
  assert.equal(currentCommandLocale(), undefined, 'resetHostLocaleForTest 应清掉命令面看到的那层');
  enterHostLocale('de');
  resetCommandLocaleForTest();
  assert.equal(currentHostLocale(), undefined, 'resetCommandLocaleForTest 应清掉工具面看到的那层');
});
