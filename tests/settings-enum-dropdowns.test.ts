/**
 * 门禁：设置卡里所有 `kind: 'enum'` 字段都用自绘 combobox（不再是原生 `<select>`），
 * 且带预览的枚举（时钟风格 / 进度条风格 / 气泡标记 / 按钮位置 / 侧栏状态）每个选项里
 * 都有对应的预览节点。
 *
 * 为什么不让原生 `<select>` 回来：`<option>` 里不能可靠地渲染 SVG/预览，而这些枚举
 * 主要靠图形区分（时钟 glyph、胶囊/官方进度条、气泡左右上下标记、按钮左右位置、侧栏
 * 状态徽标）。同时统一成一套控件后，键盘操作（上下/Home/End/Enter/Escape）与焦点行为
 * 在所有下拉上一致。纯行为枚举（steerDelivery / onUnconfirmed）也走同一套控件。
 *
 * 判据是渲染结果：现场编译组件、用 mini React 真渲染，逐个点开下拉查 `role="option"`
 * 与预览节点——不是 grep 源码。
 * @module tests/settings-enum-dropdowns
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { compileClientModule, makeHostRequire } from './helpers/settings-render-harness.ts';

const skip = existsSync(new URL('../node_modules/esbuild', import.meta.url).pathname)
  ? false
  : 'node_modules/esbuild 不在';

function readyScope(value: Record<string, unknown> = {}) {
  return {
    getSnapshot: () => ({ status: 'ready', value, base: {}, user: {}, writable: true }),
    subscribe: () => () => undefined,
    set: async () => undefined,
    unset: async () => undefined,
  };
}

async function mountCard() {
  const hostRequire = makeHostRequire();
  const mod = await compileClientModule('client/components/SchedulerSettingsCard.tsx', hostRequire);
  const react = hostRequire('react') as any;
  const view = react.__mount(
    react.createElement((mod as any).SchedulerSettingsCard, {
      scope: readyScope(),
      t: (key: string) => key,
      autoClockIconStyle: 'official',
    }),
  );
  return { react, view };
}

/** 找到卡片里某个字段的触发按钮。 */
function triggerOf(tree: unknown, key: string): any {
  let found: any = null;
  const walk = (node: any): void => {
    if (found !== null || node === null || typeof node !== 'object' || !('type' in node)) return;
    if (node.props?.id === `ss-${key}`) found = node;
    for (const child of node.children ?? []) walk(child);
  };
  walk(tree);
  return found;
}

function nodesWithRole(node: unknown, role: string): any[] {
  const out: any[] = [];
  const walk = (n: any): void => {
    if (n === null || typeof n !== 'object' || !('type' in n)) return;
    if (n.props?.role === role) out.push(n);
    for (const child of n.children ?? []) walk(child);
  };
  walk(node);
  return out;
}

function classesIn(node: unknown): string[] {
  const out: string[] = [];
  const walk = (n: any): void => {
    if (n === null || typeof n !== 'object' || !('type' in n)) return;
    if (typeof n.props?.className === 'string') out.push(n.props.className);
    for (const child of n.children ?? []) walk(child);
  };
  walk(node);
  return out;
}

/** 七个 enum 与各自在设置卡里的选项个数。 */
const ENUMS: ReadonlyArray<readonly [string, number]> = [
  ['buttonPlacement', 2],
  ['clockIconStyle', 4],
  ['bubbleMarker', 4],
  ['progressBarStyle', 2],
  ['presence', 2],
  ['steerDelivery', 2],
  ['onUnconfirmed', 2],
];

test('设置卡不再渲染原生 <select>，七个 enum 都是 combobox + listbox', { skip }, async () => {
  const { view } = await mountCard();
  const nativeSelects: any[] = [];
  const walk = (node: any): void => {
    if (node === null || typeof node !== 'object' || !('type' in node)) return;
    if (node.type === 'select') nativeSelects.push(node);
    for (const child of node.children ?? []) walk(child);
  };
  walk(view.tree);
  assert.deepEqual(nativeSelects, [], '设置卡里不应再有原生 <select>');

  for (const [key, count] of ENUMS) {
    const trigger = triggerOf(view.tree, key);
    assert.ok(trigger !== null, `缺少 ${key} 的控件`);
    assert.equal(trigger.type, 'button', `${key} 应是 button`);
    assert.equal(trigger.props?.role, 'combobox', `${key} 应是 combobox`);
    assert.equal(trigger.props?.['aria-expanded'], false, `${key} 初始收起`);
    assert.equal(trigger.props?.['aria-controls'], `ss-${key}-listbox`, `${key} 的 aria-controls 指向自己的 listbox`);

    (trigger.props?.['onClick'] as () => void)();
    const listboxes = nodesWithRole(view.tree, 'listbox').filter((n) => n.props?.id === `ss-${key}-listbox`);
    assert.equal(listboxes.length, 1, `${key} 点开后应有自己的 listbox`);
    const options = nodesWithRole(listboxes[0], 'option');
    assert.equal(options.length, count, `${key} 的选项个数应为 ${count}`);
    assert.ok(
      options.every((option) => option.props?.['aria-selected'] !== undefined),
      `${key} 每个选项都应带 aria-selected`,
    );
  }
});

test('带预览的五个枚举：触发按钮与每个选项里都有预览节点', { skip }, async () => {
  const { view } = await mountCard();
  const cases: ReadonlyArray<readonly [string, string]> = [
    ['clockIconStyle', '.ss-presence'],
    ['progressBarStyle', '.ss-pv-bar'],
    ['bubbleMarker', '.ss-pv-bubble'],
    ['buttonPlacement', '.ss-pv-composer'],
    ['presence', '.ss-pv-row'],
  ];
  for (const [key, cls] of cases) {
    const trigger = triggerOf(view.tree, key);
    assert.ok(
      classesIn(trigger).some((c) => c.split(/\s+/).includes(cls.slice(1))),
      `${key} 的触发按钮里应有 ${cls} 预览`,
    );
    (trigger.props?.['onClick'] as () => void)();
    const listbox = nodesWithRole(view.tree, 'listbox').find((n) => n.props?.id === `ss-${key}-listbox`);
    assert.ok(listbox !== undefined, `${key} 没有 listbox`);
    for (const option of nodesWithRole(listbox, 'option')) {
      assert.ok(
        classesIn(option).some((c) => c.split(/\s+/).includes(cls.slice(1))),
        `${key} 的选项 ${option.props?.id} 里应有 ${cls} 预览`,
      );
    }
  }
});

test('纯行为枚举没有预览节点，上下键与 Enter 选择照常工作', { skip }, async () => {
  const { view } = await mountCard();
  const trigger = triggerOf(view.tree, 'steerDelivery');
  assert.ok(trigger !== null);
  assert.ok(
    !classesIn(trigger).some((c) => c.includes('ss-pv-')),
    'steerDelivery 没有可画的视觉差异，不应带预览',
  );
  const key = (node: any, name: string): void => {
    (node.props?.['onKeyDown'] as (event: { key: string; preventDefault: () => void }) => void)({
      key: name,
      preventDefault: () => undefined,
    });
  };
  key(trigger, 'ArrowDown');
  let current: any = triggerOf(view.tree, 'steerDelivery');
  assert.equal(current.props?.['aria-expanded'], true, 'ArrowDown 展开');
  assert.equal(current.props?.['aria-activedescendant'], 'ss-steerDelivery-option-followup', '刚展开时高亮当前值');
  key(current, 'ArrowDown');
  current = triggerOf(view.tree, 'steerDelivery');
  assert.equal(current.props?.['aria-activedescendant'], 'ss-steerDelivery-option-steer', '下移到 steer');
  key(current, 'Enter');
  current = triggerOf(view.tree, 'steerDelivery');
  assert.equal(current.props?.['aria-expanded'], false, 'Enter 选中后收起');
  const listbox = nodesWithRole(view.tree, 'listbox').find((n) => n.props?.id === 'ss-steerDelivery-listbox');
  assert.equal(listbox, undefined, '收起后 listbox 移除');
});
