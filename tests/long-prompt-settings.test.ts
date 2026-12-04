/**
 * 「允许长文本提醒」设置项的**行为**契约。
 *
 * ## 判据从哪来
 *
 * 原文件是 11 条 `readFileSync` + 正则：`assert.match(host(), /allowLongPrompts: s\.boolean\(\)\.default\(false\)/)`、
 * `assert.match(card(), /key: 'allowLongPrompts'/)`、
 * `assert.match(code, /\(v \?\? field\.defaultValue\) \? 'true' : 'false'/)` …… 它们钉住的
 * 是**某一句写法**而不是**用户拿到的结果**：把 `key:` 写成常量、把默认值的三元式换成
 * `Boolean(v ?? d)`、把两处 `displayValue/baselineValue` 合成一个函数，源码断言全红，
 * 而界面行为一个都没变。这正是「脆弱」的定义。
 *
 * 现在改成三层判据，每一层都在**真东西**上量：
 *  1. **宿主 schema 的声明值**：`import '../lib/index.js'` 取 `Config`，读 `dict` 里该字段的
 *     `meta.default` / `type`。设置页的表单、`base` 与 `pick` 都从这份声明来，改 schema
 *     这里会动。
 *  2. **卡片渲染出的控件**：esbuild 现场编译 `SchedulerSettingsCard.tsx`，mini React 真的
 *     渲染，读 `ss-allowLongPrompts` / `ss-maxPromptChars` 的 `aria-checked` / `disabled` /
 *     `placeholder`。字段被 `SECTIONS` 漏掉时控件不存在，本测立刻红。
 *  3. **真实联动的结果**：点开关 → 输入框解锁；输非法草稿 → 保存按钮仍可点但**不写进宿主**；
 *     再关回开关 → 输入框锁上、草稿不丢失也不落盘。
 *
 * 原文件里还有两条**纯文本存在性**断言（「gate 相关常量声明早于其使用点（TDZ）」
 * 与「客户端读取管线仍与卡片同源」的正则）。它们一并换成执行面：TDZ 在真渲染时表现为
 * 「组件整个抛错」，这里渲染成功即证；`promptLimits` 的语义由下一条行为断言直接读
 * `useSchedulerSettings()` 的返回值。
 *
 * @module tests/long-prompt-settings
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { Config } from '../lib/index.js';
import { LOCALE_IDS } from '../lib/locales/locale-id.js';
import {
  compileClientModule,
  fieldControl,
  findNode,
  makeHostRequire,
} from './helpers/settings-render-harness.ts';

const repoRoot = new URL('..', import.meta.url).pathname;
const skip = existsSync(join(repoRoot, 'node_modules/esbuild')) ? false : 'node_modules/esbuild 不在';

/**
 * 编译产物是 `Record<string, unknown>`、`makeHostRequire('react')` 也是 `unknown`
 * ——夹具刻意不承诺导出形状（它服务的测试大多是 `.mjs`）。本文件是 `.ts`，所以在
 * **这一处**统一转型，后续断言全部基于转型后的真实对象，而不是散落各处的 `!`。
 */
type AnyReact = {
  createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => unknown;
  __mount: (element: unknown) => { tree: unknown };
};

/** 一个恒 ready、可写的设置 namespace。 */
function readyScope(value: Record<string, unknown> = {}) {
  return {
    getSnapshot: () => ({ status: 'ready', value, base: {}, user: {}, writable: true }),
    subscribe: () => () => undefined,
    set: async () => undefined,
    unset: async () => undefined,
  };
}

/** 渲染一次卡片，返回 `SchedulerSettingsCard` 的模块句柄与 mini React。 */
async function mountCard(value: Record<string, unknown> = {}) {
  const hostRequire = makeHostRequire();
  const cardMod = await compileClientModule('client/components/SchedulerSettingsCard.tsx', hostRequire);
  const react = hostRequire('react') as AnyReact;
  const view = react.__mount(
    react.createElement((cardMod as any).SchedulerSettingsCard, {
      scope: readyScope(value),
      // 键名即文案：本测只关心「哪个控件、什么状态」，文案由 locales-8-langs 管。
      t: (key: string) => key,
    }),
  );
  return { view, react, cardMod };
}

/** 取某个字段控件（`ss-<key>` 的 input / select / role=switch 按钮）。 */
function control(tree: unknown, key: string) {
  const node = fieldControl(tree, key);
  assert.ok(node !== null, `卡片没有渲染出 ${key} 的控件（SECTIONS 里漏了这一行？）`);
  return node as any;
}

// ── 1. 宿主 schema：声明本身就是界面与兜底的事实源 ────────────────────────────────

test('host Config 声明两字段，且默认值就是「不放开 / 1000」', () => {
  const allow = (Config as any).dict?.allowLongPrompts;
  const max = (Config as any).dict?.maxPromptChars;
  assert.ok(allow !== undefined, 'Config 里必须有 allowLongPrompts（缺了设置页就没有这一项）');
  assert.ok(max !== undefined, 'Config 里必须有 maxPromptChars');
  assert.equal(allow.type, 'boolean', 'allowLongPrompts 必须是布尔（设置页按类型生成控件）');
  assert.equal(allow.meta?.default, false, '默认必须是 false：默认放开长文本等于默认放宽上限');
  assert.equal(max.type, 'number', 'maxPromptChars 必须是数字');
  assert.equal(max.meta?.default, 1000, '默认上限必须是与 DEFAULT_MAX_PROMPT_CHARS 一致的 1000');
  assert.equal(max.meta?.min, 1, '下限必须是 1（0 或负数会让「上限」比任何一条都小）');
});

// ── 2. 卡片渲染：两个控件都在，且缺省值由 schema 的默认值决定 ──────────────────────

test('卡片渲染出两个字段，且缺省态不写死「开」', { skip }, async () => {
  const { view } = await mountCard({});
  const allow = control(view.tree, 'allowLongPrompts');
  const max = control(view.tree, 'maxPromptChars');

  // 布尔缺省必须是**关**：旧实现 `v === false ? 'false' : 'true'` 让缺省显示为开，
  // 而宿主按 default(false) 处理 —— 用户看到「已启用」却仍被 1000 字符拒。
  assert.equal(allow.props['aria-checked'], false, 'allowLongPrompts 缺省应显示为关（按 schema 的 default(false)，不是写死 true）');
  assert.equal(max.props.disabled, true, '开关关闭时输入框必须禁用（§6.3 联动）');
  // 数值不被自动改写：未设置时显示空串，由 placeholder 给出默认值。
  assert.equal(max.props.value, '', '未设置时输入框不应被强行填入默认值（那会变成一次隐式写入）');
  assert.equal(max.props.placeholder, '1000', 'placeholder 必须给出实际生效的默认上限');
});

/** 其它布尔项同样按各自 schema 默认值走：缺省时「关」的那一个必须显示为关。 */
test('布尔缺省逐字段按 schema 判定（不是所有布尔都默认开）', { skip }, async () => {
  const { view } = await mountCard({});
  for (const key of ['showButton', 'showInGroupBadge', 'confirmDelivery', 'allowLongPrompts']) {
    const declared = (Config as any).dict?.[key]?.meta?.default;
    assert.equal(typeof declared, 'boolean', `${key} 应当是带默认值的布尔字段（本断言依赖这一点）`);
    assert.equal(
      control(view.tree, key).props['aria-checked'],
      declared,
      `${key} 的缺省显示必须等于 schema 的 default(${declared})：写死任何一侧都会让「显示」与「生效」脱节`,
    );
  }
});

test('两个字段在设置页里占了位置：label 与 hint 的文案键在 8 门字典里都齐', { skip }, async () => {
  const { loadTranspiledTree } = await import('../scripts/transpile-module.mjs');
  const settings = await loadTranspiledTree('src/client/locales/settings.ts');
  const keys = ['allowLongPromptsLabel', 'allowLongPromptsHint', 'maxPromptCharsLabel', 'maxPromptCharsHint', 'maxPromptCharsLockedHint'];
  for (const locale of LOCALE_IDS) {
    const dict = settings.settingsDicts[locale];
    assert.ok(dict !== undefined, `settingsDicts 缺 ${locale}`);
    for (const key of keys) {
      assert.equal(typeof dict[key], 'string', `${locale} 缺 ${key}`);
      assert.ok(dict[key].trim().length > 0, `${locale} 的 ${key} 是空串`);
    }
  }
  // 非 zh 不得与 zh 逐字相同（机器初翻最常见的漏网）。日文含汉字，不能用「不含汉字」判。
  const zh = settings.settingsDicts.zh;
  for (const locale of LOCALE_IDS.filter((id: string) => id !== 'zh')) {
    for (const key of keys) {
      assert.notEqual(settings.settingsDicts[locale][key], zh[key], `${locale} 的 ${key} 与 zh 逐字相同，疑似漏翻`);
    }
  }
});

// ── 3. 真实联动：点开关、打草稿、保存，看宿主收到什么 ──────────────────────────────

test('打开开关 → 输入框解锁；关回 → 输入框锁上，且当前值不被自动改写', { skip }, async () => {
  const { view } = await mountCard({ maxPromptChars: 5000 });
  assert.equal(control(view.tree, 'maxPromptChars').props.disabled, true, '前置：开关关闭时禁用');
  control(view.tree, 'allowLongPrompts').props.onClick();
  assert.equal(control(view.tree, 'allowLongPrompts').props['aria-checked'], true, '点一下应变成开');
  assert.equal(control(view.tree, 'maxPromptChars').props.disabled, false, '开起来后输入框必须可编辑');
  assert.equal(control(view.tree, 'maxPromptChars').props.value, '5000', '已保存的值不得在切换时被改写（§6.3 明确不自动改数值）');

  control(view.tree, 'allowLongPrompts').props.onClick();
  assert.equal(control(view.tree, 'maxPromptChars').props.disabled, true, '再点一下应锁回去');
  assert.equal(control(view.tree, 'maxPromptChars').props.value, '5000', '锁回时值同样不得被改写');
});

test('锁定字段的非法草稿：不锁死保存按钮，但也不写进宿主', { skip }, async () => {
  const writes: Array<{ op: string; key: string }> = [];
  const hostRequire = makeHostRequire();
  const cardMod = await compileClientModule('client/components/SchedulerSettingsCard.tsx', hostRequire);
  const react = hostRequire('react') as AnyReact;
  const view = react.__mount(
    react.createElement((cardMod as any).SchedulerSettingsCard, {
      scope: {
        getSnapshot: () => ({ status: 'ready', value: {}, base: {}, user: {}, writable: true }),
        subscribe: () => () => undefined,
        set: async (key: string) => {
          writes.push({ op: 'set', key });
        },
        unset: async (key: string) => {
          writes.push({ op: 'unset', key });
        },
      },
      t: (key: string) => key,
    }),
  );

  // 开关打开，给 maxPromptChars 塞一个非法草稿（非整数），再把开关关回 → 该字段被联动锁上。
  control(view.tree, 'allowLongPrompts').props.onClick();
  control(view.tree, 'maxPromptChars').props.onChange({ target: { value: 'abc' } });
  control(view.tree, 'allowLongPrompts').props.onClick();

  const save = findNode(view.tree, (node: any) => node.props?.className === 'ss-card-save');
  assert.ok(save !== null, '卡片应渲染保存按钮');
  // 锁住的字段即便草稿非法也不该把保存按钮卡死：那会让用户为了丢一个草稿而先撤销整份改动。
  assert.equal((save as any).props.disabled, false, '锁定字段的非法草稿不应锁死保存按钮');
  (save as any).props.onClick();
  await new Promise((resolve) => setTimeout(resolve, 0));

  // 但它的值不许落进宿主：写清单里不该出现 maxPromptChars。
  assert.deepEqual(
    writes.filter((write) => write.key === 'maxPromptChars'),
    [],
    '锁住字段的草稿不得写入宿主（实测写了：' + writes.map((write) => write.key).join(', ') + '）',
  );
});

test('useSchedulerSettings 把两字段解析成 promptLimits（allowLong 关时上限恒为 1000）', { skip }, async () => {
  const hostRequire = makeHostRequire();
  const hookMod = await compileClientModule('client/hooks/useSchedulerSettings.ts', hostRequire);
  const react = hostRequire('react') as AnyReact;
  const useSchedulerSettings = (hookMod as any).useSchedulerSettings as (scope: unknown) => {
    promptLimits: { allowLong: boolean; maxChars: number };
  };

  const resolved: Array<{ promptLimits: { allowLong: boolean; maxChars: number } }> = [];
  /** 每个快照都要一个新组件实例：mini React 按位置复用 hook 槽位。 */
  function probeWith(value: Record<string, unknown>): void {
    function Probe(): null {
      resolved.push(useSchedulerSettings(readyScope(value)));
      return null;
    }
    void react.__mount(react.createElement(Probe, null)).tree;
  }

  probeWith({ allowLongPrompts: true, maxPromptChars: 2000 });
  probeWith({ allowLongPrompts: false, maxPromptChars: 2000 });
  probeWith({ allowLongPrompts: true, maxPromptChars: -3 });
  probeWith({ allowLongPrompts: true, maxPromptChars: 2.5 });

  assert.deepEqual(
    resolved.map((entry) => entry.promptLimits),
    [
      { allowLong: true, maxChars: 2000 },
      { allowLong: false, maxChars: 1000 },
      { allowLong: false, maxChars: 1000 },
      { allowLong: false, maxChars: 1000 },
    ],
    'allowLong 关 / 非正整数一律回落 1000：上限必须永远是一个能用的数，不能是 NaN 或负数',
  );
});
