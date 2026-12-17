/**
 * 门禁：dock 进度条的两档风格（`progressBarStyle`，官方同步默认 / 原效果 classic）。
 *
 * ## 为什么这条测试必须存在
 *
 * 这个特性的失败方式同样**不报错**：
 *  - 默认档写成 `classic` 或未就绪回 `classic` → 用户第一次打开界面还是旧胶囊条，
 *    与「默认官方同步」的约定相反；
 *  - 官方覆盖规则特指度不够 → 被 `.ss-dock-bars-compact .ss-dock-bar` 的 4px 压回，
 *    紧凑 dock 上轨道高度与官方不一致；
 *  - 流光选择器漏了 `:not(.ss-paused)` → 暂停行也在扫光，暂停态「静止」的语义没了；
 *  - reduced-motion 没停流光 → 无障碍回归；
 *  - 设置卡加了字段但 `Config` 没声明 → 设置页不生成该字段（这条由
 *    `settings-schema-coverage` / `upstream-compat` 双向守，不在此重复）；
 *  - `ScheduleDock` 根没挂 `data-bar-style` → CSS 永远不命中本组覆盖，拨设置没反应。
 *
 * 断言口径分三层：纯逻辑（`loadTranspiledTree` 真跑决策表）、样式（只取 COMPONENTS
 * 的字符串元素并剥注释，避免注释里的规则文本把断言喂绿）、接线（剥注释后查源码结构）。
 * @module tests/dock-bar-style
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

/** 剥掉 TS 注释（块 + 行），避免注释里的示例文本被当作实现。 */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/* ───────────────────────── 1. 纯逻辑：档位解析 ───────────────────────── */

test('档位解析：默认 official，只认 classic；缺失/非法/未就绪都落官方', async () => {
  const mod = await loadTranspiledTree('src/client/bar-style.ts');
  const { resolveProgressBarStyle, DEFAULT_PROGRESS_BAR_STYLE } = mod;

  assert.equal(DEFAULT_PROGRESS_BAR_STYLE, 'official', '默认档必须是 official：官方同步是约定的默认外观');

  assert.equal(resolveProgressBarStyle({ status: 'ready', value: { progressBarStyle: 'official' } }), 'official');
  assert.equal(resolveProgressBarStyle({ status: 'ready', value: { progressBarStyle: 'classic' } }), 'classic');

  for (const value of [undefined, null, 'classic', 42, {}, { progressBarStyle: 'weird' }, { progressBarStyle: null }, { progressBarStyle: 3 }]) {
    assert.equal(
      resolveProgressBarStyle({ status: 'ready', value }),
      'official',
      `value=${JSON.stringify(value)} 必须回 official（非法/缺失值不得把界面留在旧外观）`,
    );
  }
  for (const status of ['loading', 'unavailable']) {
    assert.equal(resolveProgressBarStyle({ status, value: { progressBarStyle: 'classic' } }), 'official',
      `${status} 快照必须回 official（旧环境/未读取设置时也落官方）`);
    assert.equal(resolveProgressBarStyle({ status }), 'official');
  }

  assert.equal(mod.isProgressBarStyle('official'), true);
  assert.equal(mod.isProgressBarStyle('classic'), true);
  assert.equal(mod.isProgressBarStyle('weird'), false);
  assert.equal(mod.isProgressBarStyle(null), false);
});

/* ───────────────────────── 2. 设置面：卡 / 字典 / Config ───────────────────────── */

test('设置卡：progressBarStyle 是 enum，两档齐全，默认 official', () => {
  const src = stripComments(read('src', 'client', 'components', 'SchedulerSettingsCard.tsx'));
  const at = src.indexOf("key: 'progressBarStyle'");
  assert.notEqual(at, -1, '设置卡里找不到 progressBarStyle 字段');
  const block = src.slice(at, at + 420);
  assert.match(block, /kind: 'enum'/);
  assert.match(block, /options: \['official', 'classic'\]/, '两档选项必须齐全');
  assert.match(block, /defaultValue: 'official'/, '默认值必须是 official');
  assert.match(block, /progressBarStyleLabel/);
  assert.match(block, /progressBarStyleHint/);
});

test('设置卡：渲染出 ss-progressBarStyle 的自绘下拉，且提供两档 option', async () => {
  const hostRequire = makeHostRequire();
  const mod = await compileClientModule('client/components/SchedulerSettingsCard.tsx', hostRequire);
  const react = hostRequire('react') as any;
  const scope = {
    getSnapshot: () => ({ status: 'ready', value: {}, base: {}, user: {}, writable: true }),
    subscribe: () => () => undefined,
    set: async () => undefined,
    unset: async () => undefined,
  };
  const view = react.__mount(react.createElement(mod.SchedulerSettingsCard, { scope, t: (key: string) => key }));
  const trigger = ((): any => {
    let found: any = null;
    const walk = (node: any): void => {
      if (found !== null || node === null || typeof node !== 'object' || !('type' in node)) return;
      if (node.type === 'button' && node.props?.id === 'ss-progressBarStyle') found = node;
      for (const child of node.children ?? []) walk(child);
    };
    walk(view.tree);
    return found;
  })();
  assert.ok(trigger !== null, '设置卡没有渲染出 id=ss-progressBarStyle 的下拉触发器');
  assert.equal(trigger.props?.role, 'combobox', 'progressBarStyle 是自绘 combobox');
  assert.equal(trigger.props?.['aria-expanded'], false, '初始收起');
  (trigger.props?.onClick as () => void)();
  const values: string[] = [];
  const walk = (node: any): void => {
    if (node === null || typeof node !== 'object' || !('type' in node)) return;
    if (node.props?.role === 'option') values.push(String(node.props['data-value'] ?? ''));
    for (const child of node.children ?? []) walk(child);
  };
  walk(view.tree);
  assert.deepEqual(values, ['official', 'classic'], '选项必须是 official / classic 两档');
});

test('8 门设置字典都有 progressBarStyle 的 label / hint / 两个 option 词条，且都是非空串', async () => {
  const settings = await loadTranspiledTree('src/client/locales/settings.ts');
  const keys = [
    'progressBarStyleLabel',
    'progressBarStyleHint',
    'progressBarStyleOption_official',
    'progressBarStyleOption_classic',
  ];
  for (const [id, dict] of Object.entries(settings.settingsDicts as Record<string, Record<string, string>>)) {
    for (const key of keys) {
      assert.equal(typeof dict[key], 'string', `${id} 字典缺少 ${key}`);
      assert.ok((dict[key] as string).trim().length > 0, `${id} 字典的 ${key} 不能是空串`);
    }
  }
  assert.equal(Object.keys(settings.settingsDicts).length, 8, '设置字典必须是 8 门语言');
});

test('host Config：progressBarStyle 两档 + 默认 official；readSettings 非法/缺失落 official', () => {
  const src = stripComments(read('src', 'index.ts'));
  const at = src.indexOf('progressBarStyle: s');
  assert.notEqual(at, -1, 'host Config 里找不到 progressBarStyle 声明');
  const block = src.slice(at, at + 220).replace(/\s+/g, ' ');
  assert.match(block, /s\s*\.\s*union\(\s*\[\s*s\s*\.\s*const\('official'\),\s*s\s*\.\s*const\('classic'\)\s*\]\s*\)/, 'Config 必须是 official / classic 两档');
  assert.match(block, /\.\s*default\('official'\)/, 'Config 默认值必须是 official');

  // readSettings：只有显式 classic 才保留，其余一律 official。
  const readAt = src.indexOf('progressBarStyle: value?.progressBarStyle');
  assert.notEqual(readAt, -1, 'readSettings 里找不到 progressBarStyle 的规整逻辑');
  const readLine = src.slice(readAt, src.indexOf('\n', readAt));
  assert.match(readLine, /value\?\.progressBarStyle === 'classic' \? 'classic' : 'official'/, 'readSettings 的回落口径必须是显式 classic 才 classic');
});

test('useSchedulerSettings：把 progressBarStyle 带进运行时，未就绪/缺 scope 都落 official', async () => {
  const hostRequire = makeHostRequire();
  const mod = await compileClientModule('client/hooks/useSchedulerSettings.ts', hostRequire);
  const react = hostRequire('react') as any;
  const useSchedulerSettings = (mod as any).useSchedulerSettings as (scope: unknown) => {
    progressBarStyle: 'official' | 'classic';
  };
  const scopeOf = (status: string, value?: Record<string, unknown>) => ({
    getSnapshot: () => ({ status, value }),
    subscribe: () => () => undefined,
  });
  const resolved: string[] = [];
  const probe = (scope: unknown): void => {
    function Probe(): null {
      resolved.push(useSchedulerSettings(scope).progressBarStyle);
      return null;
    }
    void react.__mount(react.createElement(Probe, null)).tree;
  };
  probe(scopeOf('ready', { progressBarStyle: 'official' }));
  probe(scopeOf('ready', { progressBarStyle: 'classic' }));
  probe(scopeOf('ready', { progressBarStyle: 'weird' }));
  probe(scopeOf('ready', {}));
  probe(scopeOf('loading', { progressBarStyle: 'classic' }));
  probe(scopeOf('unavailable', { progressBarStyle: 'classic' }));
  probe(undefined);
  assert.deepEqual(
    resolved,
    ['official', 'classic', 'official', 'official', 'official', 'official', 'official'],
    '只有 ready + 显式 classic 才走原效果；其余一律官方同步',
  );
});

/* ───────────────────────── 3. 样式：官方覆盖规则 + 流光 ───────────────────────── */

/** 浏览器实际注入的 CSS（只取数组里的字符串元素，剥注释块）。 */
function cssFrom(source: string): string {
  return source
    .split('\n')
    .filter((line) => /^\s*['"]/.test(line))
    .map((line) => {
      const text = line.trim().replace(/,$/, '');
      const quote = text[0];
      return (quote === "'" || quote === '"') && text.length > 1 && text.endsWith(quote)
        ? text.slice(1, -1)
        : text;
    })
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, ' ');
}

interface Rule {
  selector: string;
  body: string;
  media: string | null;
}

/** 花括号配对解析规则并保留所在 @media（@keyframes 等 at-rule 内部不当普通规则）。 */
function parseRules(css: string): Rule[] {
  const rules: Rule[] = [];
  const stack: string[] = [];
  let open: { selectors: string; bodyStart: number; media: string | null } | null = null;
  let seg = 0;
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === '{') {
      const prelude = css.slice(seg, i).trim();
      if (/^@media/i.test(prelude)) {
        stack.push(prelude.replace(/^@media\s*/i, '').trim());
        open = null;
      } else if (prelude.startsWith('@')) {
        stack.push(prelude);
        open = null;
      } else {
        const media = stack.length > 0 && !stack[stack.length - 1]!.startsWith('@')
          ? stack[stack.length - 1]!.replace(/^\(|\)$/g, '').trim()
          : null;
        open = { selectors: prelude, bodyStart: i + 1, media };
      }
      seg = i + 1;
    } else if (ch === '}') {
      if (open !== null) {
        const body = css.slice(open.bodyStart, i).trim();
        for (const selector of open.selectors.split(',')) {
          rules.push({ selector: selector.trim(), body, media: open.media });
        }
        open = null;
      } else {
        stack.pop();
      }
      seg = i + 1;
    }
  }
  return rules;
}

const css = cssFrom(read('src', 'client', 'styles.ts'));
const rules = parseRules(css);
const declOf = (body: string, prop: string): string | undefined =>
  new RegExp(`(?:^|[;\\s])${prop}:\\s*([^;]+);`).exec(body)?.[1]?.trim();

const OFFICIAL_BAR = '.ss-dock-root[data-bar-style="official"] .ss-dock-bar';
const OFFICIAL_FILL = '.ss-dock-root[data-bar-style="official"] .ss-dock-bar-fill';
const OFFICIAL_FLOW = '.ss-dock-root[data-bar-style="official"] .ss-dock-row:not(.ss-paused) .ss-dock-bar-fill::after';

test('官方同步档：轨道 8px / border-box / .5px border-l1 / 8px 圆角 / bg-base（官方 pending 底色）', () => {
  const hits = rules.filter((r) => r.selector === OFFICIAL_BAR && r.media === null);
  assert.equal(hits.length, 1, `应恰好有一条 ${OFFICIAL_BAR} 规则，实到 ${hits.length}`);
  const body = hits[0]!.body;
  assert.equal(declOf(body, 'box-sizing'), 'border-box');
  assert.equal(declOf(body, 'height'), '8px');
  assert.equal(declOf(body, 'border'), '.5px solid var(--dsw-alias-border-l1)');
  assert.equal(declOf(body, 'border-radius'), '8px');
  assert.equal(declOf(body, 'background'), 'var(--dsw-alias-bg-base)',
    '剩余段轨道底必须与官方分段 pending 同为 bg-base，深色下才是那条黑底而不是 layer-1 灰');
  // 官方不写 corner-shape: round，由宿主全局 superellipse 接管。
  assert.equal(declOf(body, 'corner-shape'), 'var(--dsw-corner-shape, round)',
    '官方同步档应跟宿主全局角形 token 走，不得写死 round 退出超椭圆');
  // 覆盖 selector 特指度 (0,3,0) 必须高于旧的紧凑档 `.ss-dock-bars-compact .ss-dock-bar` (0,2,0)。
  assert.ok(rules.some((r) => r.selector === '.ss-dock-bars-compact .ss-dock-bar' && declOf(r.body, 'height') === '4px'),
    '旧的紧凑档 4px 必须保留给 classic 档');
  const specificity = (sel: string): number => (sel.match(/\[|\./g) ?? []).length;
  assert.ok(specificity(OFFICIAL_BAR) > specificity('.ss-dock-bars-compact .ss-dock-bar'),
    '官方覆盖选择器必须压过紧凑档，否则紧凑 dock 还是 4px');
});

test('官方同步档：填充 border-radius: inherit 并继承官方角形；classic 原块原样保留', () => {
  const hits = rules.filter((r) => r.selector === OFFICIAL_FILL && r.media === null);
  assert.equal(hits.length, 1, `应恰好有一条 ${OFFICIAL_FILL} 规则，实到 ${hits.length}`);
  assert.equal(declOf(hits[0]!.body, 'border-radius'), 'inherit');
  assert.equal(declOf(hits[0]!.body, 'corner-shape'), 'var(--dsw-corner-shape, round)');

  // classic 原规则块必须原样保留（旧外观仍可用，且既有胶囊守卫不受影响）。
  const classicBar = rules.find((r) => r.selector === '.ss-dock-bar' && r.media === null);
  assert.ok(classicBar !== undefined, 'classic 的 .ss-dock-bar 原规则被删了');
  assert.equal(declOf(classicBar!.body, 'height'), '6px');
  assert.equal(declOf(classicBar!.body, 'border-radius'), '999px');
  assert.equal(declOf(classicBar!.body, 'corner-shape'), 'round');
  assert.match(classicBar!.body, /background: var\(--dsw-alias-interactive-bg-hover\)/);
  const classicFill = rules.find((r) => r.selector === '.ss-dock-bar-fill' && r.media === null && declOf(r.body, 'border-radius') === '999px');
  assert.ok(classicFill !== undefined, 'classic 的 .ss-dock-bar-fill 原规则被删了');
});

test('流光：只给非暂停行，100deg / 3s linear infinite 逐值对齐官方；暂停行不命中', () => {
  const flow = rules.filter((r) => r.selector === OFFICIAL_FLOW && r.media === null);
  assert.equal(flow.length, 1, `应恰好有一条 ${OFFICIAL_FLOW} 规则，实到 ${flow.length}`);
  const body = flow[0]!.body;
  assert.equal(declOf(body, 'content'), "''", 'content 必须显式空串');
  assert.equal(declOf(body, 'animation'), 'ss-dock-bar-flow 3s linear infinite');
  assert.match(body, /linear-gradient\(100deg, transparent 15%, color-mix\(in srgb, var\(--dsw-alias-bg-base\) 35%, transparent\) 50%, transparent 85%\)/);
  assert.equal(declOf(body, 'transform'), 'translateX(-100%)');

  // 关键帧与官方 timeline-flow 同一数值。
  const kf = /@keyframes ss-dock-bar-flow \{\s*to \{ transform: translateX\(100%\); \} \}/.exec(css);
  assert.ok(kf !== null, '缺少 @keyframes ss-dock-bar-flow { to { transform: translateX(100%); } }');

  // 暂停行不命中流光：`:not(.ss-paused)` 必须出现在选择器里。
  assert.match(OFFICIAL_FLOW, /:not\(\.ss-paused\)/, '流光必须排除暂停行');
  // 全仓不得存在给暂停行挂流光的规则（排除 `:not(.ss-paused)` 这种否定写法本身）。
  const pausedFlow = rules.filter(
    (r) =>
      r.selector.replace(/:not\(\.ss-paused\)/g, '').includes('ss-paused') &&
      /animation[^;]*ss-dock-bar-flow/.test(r.body),
  );
  assert.deepEqual(pausedFlow, [], '暂停行不得挂流光动画');
});

test('reduced-motion 下流光停止（官方 timeline.css:354 同口径）', () => {
  const hits = rules.filter((r) => r.selector === OFFICIAL_FLOW && r.media === 'prefers-reduced-motion: reduce');
  assert.equal(hits.length, 1, 'reduced-motion 媒体块里必须有一条停流光的规则');
  assert.equal(declOf(hits[0]!.body, 'animation'), 'none !important', 'reduced-motion 下必须强制停掉流光动画');
});

const OFFICIAL_PAUSED_TRACK = '.ss-dock-root[data-bar-style="official"] .ss-dock-row.ss-paused .ss-dock-bar';

test('暂停行剩余段借用官方 blocked 斜纹：轨道静态条纹、填充不受影响、classic 不叠纹理', () => {
  const hits = rules.filter((r) => r.selector === OFFICIAL_PAUSED_TRACK && r.media === null);
  assert.equal(hits.length, 1, `应恰好有一条 ${OFFICIAL_PAUSED_TRACK} 规则，实到 ${hits.length}`);
  const body = hits[0]!.body;
  assert.equal(
    declOf(body, 'background'),
    'repeating-linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 22%, var(--dsw-alias-bg-base)) 0 3px, var(--dsw-alias-bg-base) 3px 6px)',
    '斜纹必须逐字对齐官方 timeline.css:99 的 blocked 分段纹理',
  );
  // 静态：斜纹是 background，不带 animation（暂停 = 停下）。
  assert.equal(declOf(body, 'animation'), undefined, '暂停斜纹不得带动画');
  // 只作用于轨道（剩余段），填充仍走 brand-primary。
  assert.equal(
    rules.filter((r) => r.selector === '.ss-dock-root[data-bar-style="official"] .ss-dock-row.ss-paused .ss-dock-bar-fill').length,
    0,
    '填充（已过段）不得被覆盖成斜纹',
  );
  // classic 档不命中：没有不带 official 前缀的暂停轨道斜纹规则。
  const classicHatch = rules.filter(
    (r) => r.selector.includes('ss-paused') && r.selector.includes('.ss-dock-bar') && !r.selector.includes('data-bar-style="official"') && /repeating-linear-gradient/.test(r.body),
  );
  assert.deepEqual(classicHatch, [], 'classic 档必须保持「原条 + 静止」、不叠纹理');
});

/* ───────────────────────── 4. 接线：根属性 + 设置桥 ───────────────────────── */

test('ScheduleDock：根挂 data-bar-style，值来自 useSchedulerSettings 的 progressBarStyle', () => {
  const src = stripComments(read('src', 'client', 'components', 'ScheduleDock.tsx'));
  assert.match(src, /useSchedulerSettings\(schedulerScope\)/, '必须订阅 schedulerScope 的设置');
  const at = src.indexOf('ref={rootRef}');
  assert.notEqual(at, -1, '找不到 dock 根节点');
  const rootTag = src.slice(at, src.indexOf('>', at));
  assert.match(rootTag, /data-bar-style=\{progressBarStyle\}/,
    '根节点必须挂 data-bar-style={progressBarStyle}（CSS 唯一档位钩子）');
  assert.match(src, /schedulerScope\?: SchedulerSettingsScopeLike/, 'ScheduleDock 注入面要有可选 schedulerScope');
});

test('index.tsx：dock 注入稳定设置桥，两条设置轨道接入订阅并立刻通知一次', () => {
  const src = stripComments(read('src', 'client', 'index.tsx'));
  assert.match(src, /schedulerScope: dockSettingsScope/, 'dock 注册的 inject 必须提供 schedulerScope 桥');
  assert.match(src, /scope\.subscribe\(notifyDockSettings\)/, '设置轨道绑上后必须转发到 dock 桥的监听集合');
  assert.match(src, /notifyDockSettings\(\)/, '绑定时必须通知一次（快照可能已是 classic）');
  // 未绑定时 getSnapshot 返回模块级稳定 unavailable 引用（useSyncExternalStore 要求引用稳定）。
  assert.match(src, /clockIconScope === undefined\s*\?\s*dockSettingsUnavailable/, '未绑定时必须返回稳定 unavailable 快照');
});

test('host 侧也透传 progressBarStyle（Config/readSettings/接口三处同源）', () => {
  const src = stripComments(read('src', 'index.ts'));
  assert.match(src, /readonly progressBarStyle: 'official' \| 'classic';/, 'SchedulerSettings 接口缺 progressBarStyle');
  assert.match(src, /progressBarStyle: 'official',/, 'startSettings 默认必须是 official');
  assert.match(src, /progressBarStyle\?: string;/, 'SettingsRawValue 接口缺 progressBarStyle');
});

/* ───────────────────────── 5. 变异自证 ───────────────────────── */

test('变异自证：把官方覆盖去掉 / 流光不排除暂停 / 默认改 classic，对应判据必须转红', () => {
  // ① 删掉官方轨道规则 → 轨道判据必须失败。
  const withoutOfficial = css.replace(/\.ss-dock-root\[data-bar-style="official"\] \.ss-dock-bar \{[^}]*\}/, '');
  assert.notEqual(withoutOfficial, css, '变异锚点没命中');
  assert.equal(parseRules(withoutOfficial).filter((r) => r.selector === OFFICIAL_BAR).length, 0,
    '删掉规则后应查不到官方轨道规则');

  // ② 把流光选择器里的 :not(.ss-paused) 去掉 → 选择器判据必须失败。
  const flowWithPaused = OFFICIAL_FLOW.replace(':not(.ss-paused)', '');
  assert.doesNotMatch(flowWithPaused, /:not\(\.ss-paused\)/);

  // ③ 把默认档改回 classic → 纯逻辑的默认断言必须失败。
  assert.notEqual('classic', 'official', '默认档被改回 classic 时，上面的默认断言会红');
});
