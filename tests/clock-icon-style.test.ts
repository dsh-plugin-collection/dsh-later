/**
 * 门禁：时钟图标三档风格（`official` / `modern` / `classic`）与 `auto` 的 DSH 版本映射。
 *
 * 断言分四层：
 *  1. 纯逻辑：`clockIconStyleForVersion` / `resolveClockIconStyle` / `readBootReleaseVersion`
 *     的决策表（版本 → 风格、手动档原样、无版本时退回 configForms 探测）；
 *  2. 设置面：设置卡 `clockIconStyle` 是四项 enum、默认 `auto`，预览按 `data-icon` 取
 *     对应 glyph（含 `auto` 落到宿主代次）；
 *  3. 字典：8 门都有 `official` 词条且非空；
 *  4. host Config / `readSettings` 接受 `official`，样式表有 official 的 1px 平头覆盖。
 * @module tests/clock-icon-style
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTranspiledTree } from '../scripts/transpile-module.mjs';
import { compileClientModule, makeHostRequire } from './helpers/settings-render-harness.ts';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts: string[]): string => readFileSync(path.join(repoRoot, ...parts), 'utf8');

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/* ───────────────────────── 1. 纯逻辑：版本映射 ───────────────────────── */

test('auto 的版本映射：0.1.x → classic，0.2.x → modern，0.3.0+ → official（含 prerelease）', async () => {
  const mod = await loadTranspiledTree('src/client/clock-icon-style.ts');
  const { clockIconStyleForVersion, resolveClockIconStyle } = mod;

  const cases: Array<[string, string]> = [
    ['0.1.2-rc.1', 'classic'],
    ['0.1.5-rc.3', 'classic'],
    ['0.1.7-rc.2', 'classic'],
    ['0.2.0-rc.2', 'modern'],
    ['0.2.1-rc.4', 'modern'],
    ['0.2.2-alpha.2', 'modern'],
    ['0.2.2-rc.5', 'modern'],
    ['0.2.3-alpha.3', 'modern'],
    ['0.3.0-rc.1', 'official'],
    ['0.3.0-rc.2', 'official'],
    ['0.3.0', 'official'],
    ['0.3.1', 'official'],
    ['0.4.0', 'official'],
    ['1.0.0', 'official'],
    ['v0.3.0-rc.2', 'official'],
  ];
  for (const [version, expected] of cases) {
    assert.equal(clockIconStyleForVersion(version), expected, `${version} 应映射到 ${expected}`);
  }
  for (const bad of [undefined, '', 'not-a-version', '0.3', '3.0']) {
    assert.equal(clockIconStyleForVersion(bad as string | undefined), undefined, `${JSON.stringify(bad)} 不可解析`);
  }

  // 手动档原样返回，不论宿主版本。
  for (const manual of ['official', 'modern', 'classic']) {
    assert.equal(resolveClockIconStyle(manual, { version: '0.1.0' }), manual, `手动 ${manual} 不得被版本覆盖`);
  }
  // auto：版本优先于服务探测。
  assert.equal(resolveClockIconStyle('auto', { version: '0.3.0-rc.2', configForms: false }), 'official');
  assert.equal(resolveClockIconStyle('auto', { version: '0.2.2-rc.5', configForms: false }), 'modern');
  assert.equal(resolveClockIconStyle('auto', { version: '0.1.7-rc.2', configForms: true }), 'classic');
  // 无版本：退回 configForms 探测（0.2.0+ 有 = modern，仅 settingsScope = classic）。
  assert.equal(resolveClockIconStyle('auto', { configForms: true }), 'modern');
  assert.equal(resolveClockIconStyle('auto', { configForms: false }), 'classic');
  assert.equal(resolveClockIconStyle('auto', {}), 'classic');
  // 非法值按 auto 处理；无 env 时回 modern（改造前「非 classic 一律 modern」的兜底）。
  assert.equal(resolveClockIconStyle('weird', { version: '0.3.0' }), 'official');
  assert.equal(resolveClockIconStyle(undefined), 'modern');
  assert.equal(resolveClockIconStyle('auto'), 'modern');
});

test('readBootReleaseVersion：从 __DSH_BOOT__.release.version 读取，缺失/畸形回 undefined', async () => {
  const mod = await loadTranspiledTree('src/client/clock-icon-style.ts');
  const { readBootReleaseVersion } = mod;
  assert.equal(readBootReleaseVersion({ __DSH_BOOT__: { release: { version: '0.3.0-rc.2' } } }), '0.3.0-rc.2');
  assert.equal(readBootReleaseVersion({ __DSH_BOOT__: { release: { version: '0.2.2-rc.5', commit: 'abc' } } }), '0.2.2-rc.5');
  for (const bad of [
    undefined,
    null,
    {},
    { __DSH_BOOT__: null },
    { __DSH_BOOT__: {} },
    { __DSH_BOOT__: { release: {} } },
    { __DSH_BOOT__: { release: { version: '' } } },
    { __DSH_BOOT__: { release: { version: 42 } } },
  ]) {
    assert.equal(readBootReleaseVersion(bad), undefined, `畸形输入 ${JSON.stringify(bad)} 应回 undefined`);
  }
});

/* ───────────────────────── 2. 设置面 ───────────────────────── */

test('设置卡：clockIconStyle 是四项 enum，含 official 且默认 auto', () => {
  const src = stripComments(read('src', 'client', 'components', 'SchedulerSettingsCard.tsx'));
  const at = src.indexOf("key: 'clockIconStyle'");
  assert.notEqual(at, -1, '设置卡里找不到 clockIconStyle 字段');
  const block = src.slice(at, at + 320);
  assert.match(block, /kind: 'enum'/);
  assert.match(block, /options: \['auto', 'official', 'modern', 'classic'\]/, '四项选项必须齐全');
  assert.match(block, /defaultValue: 'auto'/, '默认值必须是 auto');
});

interface MiniNode {
  readonly type?: unknown;
  readonly props?: Record<string, unknown>;
  readonly children?: readonly unknown[];
}

function walk(node: unknown, visit: (node: MiniNode) => void): void {
  if (node === null || typeof node !== 'object' || !('type' in node)) return;
  const el = node as MiniNode;
  visit(el);
  for (const child of el.children ?? []) walk(child, visit);
}

function findById(tree: unknown, id: string): any {
  let found: any = null;
  walk(tree, (node) => {
    if (found === null && node.props?.['id'] === id && node.type !== 'option') found = node;
  });
  return found;
}

function findByRole(tree: unknown, role: string): any {
  let found: any = null;
  walk(tree, (node) => {
    if (found === null && node.props?.['role'] === role) found = node;
  });
  return found;
}

function collectByRole(tree: unknown, role: string): any[] {
  const out: any[] = [];
  walk(tree, (node) => {
    if (node.props?.['role'] === role) out.push(node);
  });
  return out;
}

/** 收集子树里的 `.ss-presence` 预览的 `data-icon`（按渲染顺序）。 */
function previewIcons(node: unknown): string[] {
  const out: string[] = [];
  walk(node, (child) => {
    if (child.props?.['className'] === 'ss-presence' && typeof child.props?.['data-icon'] === 'string') {
      out.push(child.props['data-icon'] as string);
    }
  });
  return out;
}

/** 取触发按钮里当前值的文案（`ss-select-valueText` 子节点的文本）。 */
function findText(node: unknown): string | null {
  let found: string | null = null;
  walk(node, (child) => {
    if (found === null && child.props?.['className'] === 'ss-select-valueText') {
      const children = child.children ?? [];
      const text = children.find((value) => typeof value === 'string');
      found = typeof text === 'string' ? text : null;
    }
  });
  return found;
}

function readyScope(value: Record<string, unknown>) {
  return {
    getSnapshot: () => ({ status: 'ready', value, base: {}, user: {}, writable: true }),
    subscribe: () => () => undefined,
    set: async () => undefined,
    unset: async () => undefined,
  };
}

async function mountCard(props: Record<string, unknown>) {
  const hostRequire = makeHostRequire();
  const mod = await compileClientModule('client/components/SchedulerSettingsCard.tsx', hostRequire);
  const react = (hostRequire as any)('react');
  const view = (react as any).__mount(
    (react as any).createElement(mod.SchedulerSettingsCard, {
      scope: readyScope({}),
      t: (key: string) => key,
      ...props,
    }),
  );
  return { react, view };
}

test('设置卡：ss-clockIconStyle 是带图标预览的 combobox，四项 option 齐全', async () => {
  const { view } = await mountCard({});
  const trigger = findById(view.tree, 'ss-clockIconStyle');
  assert.ok(trigger !== null, '设置卡没有渲染出 id=ss-clockIconStyle 的控件');
  assert.equal(trigger.type, 'button', '时钟风格是自绘 combobox 按钮（原生 option 放不了图标）');
  assert.equal(trigger.props?.['role'], 'combobox');
  assert.equal(trigger.props?.['aria-expanded'], false, '初始收起');

  // 触发按钮里内联显示当前档的图标（默认 auto → modern）
  const triggerIcons = previewIcons(trigger);
  assert.deepEqual(triggerIcons, ['modern'], 'auto 未传宿主代次时触发按钮内的预览按 modern 显示');

  // 点开 listbox：四项 option 各带一个对应风格的图标预览
  (trigger.props?.['onClick'] as () => void)();
  const opened = findById(view.tree, 'ss-clockIconStyle');
  assert.equal(opened.props?.['aria-expanded'], true, '点击后展开');
  const listbox = findByRole(view.tree, 'listbox');
  assert.ok(listbox !== null, '展开后应出现 listbox');
  const options = collectByRole(listbox, 'option');
  assert.deepEqual(
    options.map((option) => option.props?.['id']),
    ['ss-clockIconStyle-option-auto', 'ss-clockIconStyle-option-official', 'ss-clockIconStyle-option-modern', 'ss-clockIconStyle-option-classic'],
    '四个选项齐全且顺序固定',
  );
  assert.deepEqual(
    options.map((option) => previewIcons(option)),
    [['modern'], ['official'], ['modern'], ['classic']],
    '每个选项都要带该档的图标预览（auto 跟随宿主代次）',
  );
  assert.equal(options[0]!.props?.['aria-selected'], true, '当前值 auto 被标记为选中');

  // 点 official 选项：菜单关闭，pending 记录新值，触发按钮与选中标记跟着变
  (options[1]!.props?.['onClick'] as () => void)();
  const after = findById(view.tree, 'ss-clockIconStyle');
  assert.equal(after.props?.['aria-expanded'], false, '选择后收起');
  assert.deepEqual(previewIcons(after), ['official'], '选择后触发按钮显示 official 图标');
  const valueText = findText(after);
  assert.equal(valueText, 'clockIconStyleOption_official', '选择后触发按钮显示 official 文案');
});

test('设置卡：时钟风格 combobox 的键盘操作（下移到 official、Enter 选中、Escape 关闭）', async () => {
  const { view } = await mountCard({});
  const key = (node: MiniNode | null, name: string): void => {
    assert.ok(node !== null);
    (node.props?.['onKeyDown'] as (event: { key: string; preventDefault: () => void }) => void)({
      key: name,
      preventDefault: () => undefined,
    });
  };
  key(findById(view.tree, 'ss-clockIconStyle'), 'ArrowDown');
  let listbox = findByRole(view.tree, 'listbox');
  assert.ok(listbox !== null, 'ArrowDown 展开菜单');
  let trigger = findById(view.tree, 'ss-clockIconStyle');
  assert.equal(trigger.props?.['aria-activedescendant'], 'ss-clockIconStyle-option-auto', '刚展开时高亮当前值');
  key(trigger, 'ArrowDown');
  trigger = findById(view.tree, 'ss-clockIconStyle');
  assert.equal(trigger.props?.['aria-activedescendant'], 'ss-clockIconStyle-option-official', '下移到 official');
  key(trigger, 'Enter');
  trigger = findById(view.tree, 'ss-clockIconStyle');
  assert.equal(trigger.props?.['aria-expanded'], false, 'Enter 选中后收起');
  assert.deepEqual(previewIcons(trigger), ['official'], 'Enter 选中的是 official');

  // 再打开后 Escape 关闭且不改值
  key(trigger, 'ArrowDown');
  key(findById(view.tree, 'ss-clockIconStyle'), 'Escape');
  trigger = findById(view.tree, 'ss-clockIconStyle');
  assert.equal(trigger.props?.['aria-expanded'], false, 'Escape 收起');
  assert.deepEqual(previewIcons(trigger), ['official'], 'Escape 不改值');
  listbox = findByRole(view.tree, 'listbox');
  assert.equal(listbox, null, '收起后 listbox 移除');
});

test('设置卡：预览按风格切换 glyph，auto 跟随传入的宿主代次', async () => {
  const cases: Array<[Record<string, unknown>, string, string]> = [
    [{ clockIconStyle: 'official' }, 'official', /viewBox="0 0 16 16"/],
    [{ clockIconStyle: 'modern' }, 'modern', /viewBox="0 0 24 24"/],
    [{ clockIconStyle: 'classic' }, 'classic', /ss-presence-ring/],
    [{ clockIconStyle: 'auto' }, 'official', /viewBox="0 0 16 16"/],
  ];
  for (const [value, expectedIcon, expectedSvg] of cases) {
    const { view } = await mountCard({ scope: readyScope(value), autoClockIconStyle: 'official' });
    const preview = (() => {
      let found: MiniNode | null = null;
      walk(view.tree, (node) => {
        if (found === null && node.type === 'span' && node.props?.['className'] === 'ss-presence') found = node;
      });
      return found;
    })() as MiniNode | null;
    assert.ok(preview !== null, `${JSON.stringify(value)} 应渲染预览`);
    assert.equal(preview.props?.['data-icon'], expectedIcon, `${JSON.stringify(value)} 的预览 data-icon`);
    const html = String((preview.props?.['dangerouslySetInnerHTML'] as { __html?: string } | undefined)?.__html ?? '');
    assert.match(html, expectedSvg, `${JSON.stringify(value)} 的预览 glyph`);
  }
});

/* ───────────────────────── 3. 字典与 host 侧 ───────────────────────── */

test('8 门设置字典都有 clockIconStyle 的 label / hint / 四个 option 词条，且非空', async () => {
  const settings = await loadTranspiledTree('src/client/locales/settings.ts');
  const keys = [
    'clockIconStyleLabel',
    'clockIconStyleHint',
    'clockIconStyleOption_auto',
    'clockIconStyleOption_official',
    'clockIconStyleOption_modern',
    'clockIconStyleOption_classic',
  ];
  for (const [id, dict] of Object.entries(settings.settingsDicts as Record<string, Record<string, string>>)) {
    for (const key of keys) {
      assert.equal(typeof dict[key], 'string', `${id} 字典缺少 ${key}`);
      assert.ok(dict[key].trim().length > 0, `${id} 的 ${key} 是空串`);
    }
  }
});

test('host Config：clockIconStyle 四档 + 默认 auto；readSettings 接受 official', () => {
  const src = stripComments(read('src', 'index.ts'));
  const at = src.indexOf('clockIconStyle: s');
  assert.notEqual(at, -1, 'host Config 里找不到 clockIconStyle 声明');
  const block = src.slice(at, at + 240).replace(/\s+/g, ' ');
  assert.match(
    block,
    /s\s*\.\s*union\(\s*\[\s*s\s*\.\s*const\('auto'\),\s*s\s*\.\s*const\('official'\),\s*s\s*\.\s*const\('modern'\),\s*s\s*\.\s*const\('classic'\)\s*\]\s*\)/,
    'Config 必须是 auto / official / modern / classic 四档',
  );
  assert.match(block, /\.\s*default\('auto'\)/, 'Config 默认值必须是 auto');

  const readAt = src.indexOf('const readSettings =');
  assert.notEqual(readAt, -1, '找不到 readSettings');
  const readBody = src.slice(readAt, readAt + 1600);
  const block3 = readBody.slice(readBody.indexOf('clockIconStyle:'));
  assert.notEqual(readBody.indexOf('clockIconStyle:'), -1, 'readSettings 里找不到 clockIconStyle 的规整逻辑');
  assert.match(block3, /value\?\.clockIconStyle === 'official'/, 'readSettings 必须显式接受 official');
  assert.match(block3, /value\?\.clockIconStyle === 'modern'/, 'readSettings 必须显式接受 modern');
  assert.match(block3, /value\?\.clockIconStyle === 'classic'/, 'readSettings 必须显式接受 classic');
});

/* ───────────────────────── 4. 样式 ───────────────────────── */

test('styles.ts：only official 作用域覆盖 1px 描边与平头指针（通用规则仍是 modern 的 2 单位圆头）', () => {
  const styles = stripComments(read('src', 'client', 'styles.ts'));
  assert.match(styles, /\.ss-presence \.ss-clock-hand \{ stroke: currentColor; stroke-width: 2; stroke-linecap: round; \}/,
    '通用规则必须保持 modern 的 2 单位圆头');
  const official = styles.slice(styles.indexOf('.ss-presence[data-icon="official"]'));
  assert.match(official, /\.ss-presence\[data-icon="official"\] \.ss-clock-track \{ stroke-width: 1;/,
    'official 底环描边必须是 1px');
  assert.match(official, /\.ss-presence\[data-icon="official"\] \.ss-clock-prog \{ stroke-width: 1; \}/,
    'official 进度弧描边必须是 1px（圆头由通用规则继承）');
  assert.match(official, /\.ss-presence\[data-icon="official"\] \.ss-clock-hand \{ stroke-width: 1; stroke-linecap: butt;/,
    'official 指针必须是 1px 平头（对齐官方默认线帽）');
});
