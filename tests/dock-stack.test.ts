/**
 * dock 栈位置判据（`src/client/dock-stack.ts`）的回归测试。
 *
 * 锁住 0.3.0 的两代 DOM 形状：
 *  - 0.2.x：条目根直接挂在 `[data-slot="conversation.input.dock"]` 锚点下；
 *  - 0.3.0：每个条目包在 `<div data-slot-item style="display:contents">` 里。
 *
 * 两代都必须正确得出 `attachesAbove`（上方最近可见条目的渲染根 margin-bottom < 0）
 * 与 `hasBelow`（下方还有可见条目）；空包装层、隐藏条目与 `[data-slot-error]`
 * 崩溃空锚点都不算可见 dock。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTranspiledTree } from '../scripts/transpile-module.mjs';

const { evaluateDockStack } = await loadTranspiledTree('src/client/dock-stack.ts');

interface FakeEl {
  tag: string;
  attrs: Record<string, string>;
  children: FakeEl[];
  parentElement: FakeEl | null;
  firstElementChild: FakeEl | null;
  nextElementSibling: FakeEl | null;
  previousElementSibling: FakeEl | null;
  getAttribute(name: string): string | null;
}

function el(tag: string, attrs: Record<string, string> = {}, children: FakeEl[] = []): FakeEl {
  const node: FakeEl = {
    tag,
    attrs,
    children: [],
    parentElement: null,
    firstElementChild: null,
    nextElementSibling: null,
    previousElementSibling: null,
    getAttribute(name: string) {
      return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name]! : null;
    },
  };
  node.children = children;
  children.forEach((child, i) => {
    child.parentElement = node;
    child.previousElementSibling = i > 0 ? children[i - 1]! : null;
    child.nextElementSibling = i < children.length - 1 ? children[i + 1]! : null;
  });
  node.firstElementChild = children[0] ?? null;
  return node;
}

const anchor = (...entries: FakeEl[]) => el('div', { 'data-slot': 'conversation.input.dock' }, entries);
const wrapper = (...children: FakeEl[]) => el('div', { 'data-slot-item': '' }, children);
const dockRoot = (attrs: Record<string, string> = {}) => el('div', { class: 'ss-dock-root', ...attrs });

interface ProbeOptions {
  display?: (node: FakeEl) => string;
  visible?: (node: FakeEl) => boolean;
  marginBottom?: (node: FakeEl) => number;
}

function probeOf(options: ProbeOptions) {
  return {
    display: (node: FakeEl) => options.display?.(node) ?? 'block',
    visible: (node: FakeEl) => options.visible?.(node) ?? true,
    marginBottom: (node: FakeEl) => options.marginBottom?.(node) ?? 0,
  };
}

test('0.3.0 包装层：上方队列条（-9px）被识别为 attach 式，空 width 包装层不算下方 dock', () => {
  const queue = dockRoot({ 'data-queue-dock': '' });
  const ours = dockRoot({ 'data-ss-dock': '' });
  const costMeterEmpty = wrapper(); // 组件返回 null：包装层仍在，但没有任何子元素
  const slot = anchor(wrapper(queue), wrapper(ours), costMeterEmpty);

  const flags = evaluateDockStack(ours as any, probeOf({
    display: (node) => (node.attrs['data-slot-item'] !== undefined ? 'contents' : 'block'),
    marginBottom: (node) => (node === queue ? -9 : 0),
  }) as any);
  assert.deepEqual(flags, { attachesAbove: true, hasBelow: false });
  void slot;
});

test('0.3.0 包装层：下方还有可见 dock 时 hasBelow=true', () => {
  const queue = dockRoot({ 'data-queue-dock': '' });
  const ours = dockRoot({ 'data-ss-dock': '' });
  const below = dockRoot({ 'data-other-dock': '' });
  anchor(wrapper(queue), wrapper(ours), wrapper(), wrapper(below));

  const flags = evaluateDockStack(ours as any, probeOf({
    display: (node) => (node.attrs['data-slot-item'] !== undefined ? 'contents' : 'block'),
    marginBottom: (node) => (node === queue ? -9 : 0),
  }) as any);
  assert.deepEqual(flags, { attachesAbove: true, hasBelow: true });
});

test('0.2.x 直接子元素：旧形状仍然工作', () => {
  const queue = dockRoot({ 'data-queue-dock': '' });
  const ours = dockRoot({ 'data-ss-dock': '' });
  const below = dockRoot({ 'data-other-dock': '' });
  anchor(queue, ours, below);

  const flags = evaluateDockStack(ours as any, probeOf({
    marginBottom: (node) => (node === queue ? -9.5 : 0),
  }) as any);
  assert.deepEqual(flags, { attachesAbove: true, hasBelow: true });
});

test('浮卡（margin 0）在上方不成管；下方空包装层被跳过', () => {
  const goal = dockRoot({ 'data-goal-bar': 'true' });
  const ours = dockRoot({ 'data-ss-dock': '' });
  anchor(wrapper(goal), wrapper(ours), wrapper());

  const flags = evaluateDockStack(ours as any, probeOf({
    display: (node) => (node.attrs['data-slot-item'] !== undefined ? 'contents' : 'block'),
    marginBottom: () => 0,
  }) as any);
  assert.deepEqual(flags, { attachesAbove: false, hasBelow: false });
});

test('上方 [data-slot-error] 崩溃空锚点被跳过，不算 attach 式', () => {
  const ours = dockRoot({ 'data-ss-dock': '' });
  // 0.3.0：崩溃空锚点是一个没有 data-slot-item 包裹的空 div；0.2.x：直接在锚点下。
  anchor(wrapper(el('div', { 'data-slot-error': 'conversation.input.dock' })), wrapper(ours));

  const flags = evaluateDockStack(ours as any, probeOf({
    display: (node) => (node.attrs['data-slot-item'] !== undefined ? 'contents' : 'block'),
  }) as any);
  assert.deepEqual(flags, { attachesAbove: false, hasBelow: false });
});

test('空包装层、display:none 与零尺寸条目都不算可见 dock（两代都跳过）', () => {
  const queue = dockRoot({ 'data-queue-dock': '' });
  const ours = dockRoot({ 'data-ss-dock': '' });
  const hidden = dockRoot();
  const zero = dockRoot();
  anchor(wrapper(), wrapper(queue), wrapper(ours), wrapper(hidden), wrapper(zero));

  const flags = evaluateDockStack(ours as any, probeOf({
    display: (node) => {
      if (node === hidden) return 'none';
      return node.attrs['data-slot-item'] !== undefined ? 'contents' : 'block';
    },
    visible: (node) => node !== zero,
    marginBottom: (node) => (node === queue ? -9 : 0),
  }) as any);
  assert.deepEqual(flags, { attachesAbove: true, hasBelow: false });
});

test('找不到插槽锚点时 fail-open：两个结论都 false', () => {
  const ours = dockRoot();
  // 不在任何 [data-slot] 锚点下。
  anchor(wrapper(ours));
  const orphan = dockRoot();
  const flags = evaluateDockStack(orphan as any, probeOf({}) as any);
  assert.deepEqual(flags, { attachesAbove: false, hasBelow: false });
});
