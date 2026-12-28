/**
 * 插槽条目包装层（issue #19 问题一）的结构守护。
 *
 * ## 这个文件在防什么
 *
 * 旧实现往 `conversation.chat.node` 注册 priority -10 的影子条目，直接把官方
 * `user` / `steering` 整行挤掉：官方行里声明的 `conversation.chat.user-actions`
 * 失去出口，dsh-rewind 的 ↶ 静默消失。现在的修复是**不改渲染位、只包官方条目**：
 *
 *  1. 只包 key 命中且 priority 为官方 0 的条目；其它 priority（别的插件的影子）不碰；
 *  2. 除了一个马上撤销的刷新 key，不往目标插槽注册任何条目；
 *  3. 卸载时只有 `entry.component` 仍是本层包装才还原；别的插件又包了一层时不硬拆，
 *     只把本层标 inactive；
 *  4. 条目晚于本插件出现（宿主异步装 chat）时，订阅通知能补包。
 * @module tests/entry-overlay
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTranspiled } from '../scripts/transpile-module.mjs';

const { installEntryOverlay } = await loadTranspiled('src/client/entry-overlay.ts');

interface FakeEntry {
  component: unknown;
  options: { key: string; priority?: number; id?: string };
}

function officialUser(props: unknown): unknown { return { official: 'user', props }; }
function officialSteering(props: unknown): unknown { return { official: 'steering', props }; }
function shadowUser(): unknown { return { shadow: true }; }

function setup() {
  const entries: FakeEntry[] = [
    { options: { key: 'user', priority: 0 }, component: officialUser },
    { options: { key: 'steering', priority: 0 }, component: officialSteering },
    { options: { key: 'user', priority: -10 }, component: shadowUser },
  ];
  const listeners: Array<() => void> = [];
  const registrations: Array<{ name: string; key?: string; priority?: number }> = [];
  let unsubscribed = 0;
  const slots = {
    entries(name: string) {
      return name === 'conversation.chat.node' ? entries : [];
    },
    subscribe(name: string, listener: () => void) {
      assert.equal(name, 'conversation.chat.node');
      listeners.push(listener);
      return () => { unsubscribed += 1; };
    },
    register(declaration: { name: string; key?: string; priority?: number }) {
      registrations.push(declaration);
      return () => {};
    },
  };
  const fire = () => { for (const listener of [...listeners]) listener(); };
  return { entries, listeners, registrations, slots, fire, unsubscribed: () => unsubscribed };
}

test('只包官方 priority-0 的 key；不碰别的 priority；不往目标插槽注册影子条目', () => {
  const { entries, registrations, slots } = setup();
  const calls: Array<{ original: unknown; active: () => boolean }> = [];
  const overlay = installEntryOverlay({
    slots,
    slot: 'conversation.chat.node',
    keys: ['user', 'steering'],
    refreshKey: 'dsh-later:test-refresh',
    createReplacement: (original: unknown, active: () => boolean) => {
      calls.push({ original, active });
      return function wrapper() { return { wrapped: original }; };
    },
  });
  overlay.sync();

  const user = entries.find((e) => e.options.key === 'user' && e.options.priority === 0)!;
  const steering = entries.find((e) => e.options.key === 'steering')!;
  const shadow = entries.find((e) => e.options.priority === -10)!;
  assert.notEqual(user.component, officialUser, '官方 user 条目应被包装');
  assert.notEqual(steering.component, officialSteering, '官方 steering 条目应被包装');
  assert.equal(shadow.component, shadowUser, '别的 priority 条目不能被碰');
  assert.deepEqual(calls.map((c) => c.original), [officialUser, officialSteering]);
  assert.equal(calls[0]!.active(), true);

  // 唯一一次注册是刷新探针，且不是对 user/steering 的影子注册
  assert.equal(registrations.length, 1);
  assert.equal(registrations[0]!.key, 'dsh-later:test-refresh');
  assert.equal(registrations[0]!.priority, undefined);
  assert.equal(entries.some((e) => e.options.priority === -10 && e.options.key === 'dsh-later:test-refresh'), false);

  // 幂等：再 sync 不重复包
  const afterFirst = user.component;
  overlay.sync();
  assert.equal(user.component, afterFirst);
  assert.equal(calls.length, 2);
  overlay.dispose();
});

test('官方条目晚到：订阅通知触发补包', () => {
  const entries: FakeEntry[] = [];
  const listeners: Array<() => void> = [];
  const slots = {
    entries: () => entries,
    subscribe: (_name: string, listener: () => void) => { listeners.push(listener); return () => {}; },
    register: () => () => {},
  };
  const overlay = installEntryOverlay({
    slots,
    slot: 'conversation.chat.node',
    keys: ['turn-trigger'],
    refreshKey: 'dsh-later:test-refresh',
    createReplacement: (original: unknown) => () => ({ wrapped: original }),
  });
  overlay.sync();
  assert.equal(entries.length, 0);
  entries.push({ options: { key: 'turn-trigger', priority: 0 }, component: officialUser });
  for (const listener of listeners) listener();
  assert.notEqual(entries[0]!.component, officialUser, '官方条目出现后应被包住');
  overlay.dispose();
  assert.equal(entries[0]!.component, officialUser, '卸载后还原');
});

test('卸载：未被再次包装则还原；被别的插件再包一层时不硬拆，本层置 inactive', () => {
  const { entries, slots } = setup();
  const activeFlags: Array<() => boolean> = [];
  const overlay = installEntryOverlay({
    slots,
    slot: 'conversation.chat.node',
    keys: ['user', 'steering'],
    refreshKey: 'dsh-later:test-refresh',
    createReplacement: (original: unknown, active: () => boolean) => {
      activeFlags.push(active);
      return () => ({ wrapped: original });
    },
  });
  overlay.sync();
  const user = entries.find((e) => e.options.key === 'user' && e.options.priority === 0)!;
  const steering = entries.find((e) => e.options.key === 'steering')!;

  // 模拟另一个插件（如 dsh-rewind）又包了一层：entry.component 不再是本层
  const outer = () => ({ outer: true });
  const ourSteeringWrapper = steering.component;
  steering.component = outer;
  overlay.dispose();

  assert.equal(steering.component, outer, '不能把外层插件刚写的包装拆掉');
  assert.equal(activeFlags[1]!(), false, '被外层压住的那层要置 inactive（直通）');
  assert.equal(user.component, officialUser, '没被再包的条目应还原');
  assert.equal(activeFlags[0]!(), false);
  assert.notEqual(ourSteeringWrapper, outer);
});

test('包装工厂返回 undefined 时保持原组件，不抛错', () => {
  const { entries, slots } = setup();
  const overlay = installEntryOverlay({
    slots,
    slot: 'conversation.chat.node',
    keys: ['user', 'steering'],
    refreshKey: 'dsh-later:test-refresh',
    createReplacement: () => undefined,
  });
  assert.doesNotThrow(() => overlay.sync());
  assert.equal(entries[0]!.component, officialUser);
  assert.equal(entries[1]!.component, officialSteering);
  overlay.dispose();
});

test('没有 entries/subscribe 的宿主：退化为不动，不抛错', () => {
  const overlay = installEntryOverlay({
    slots: { register: () => () => {} },
    slot: 'conversation.chat.node',
    keys: ['user'],
    refreshKey: 'dsh-later:test-refresh',
    createReplacement: () => () => null,
  });
  assert.doesNotThrow(() => overlay.sync());
  assert.doesNotThrow(() => overlay.dispose());
});
