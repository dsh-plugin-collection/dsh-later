/**
 * dock 折叠箭头的**方向语义**（Gitea issue #223）。
 *
 * ## 这个文件在防什么
 *
 * 宿主 `QueueDock` 按展开态换图标：**折叠 = 向上、展开 = 向下**
 * （`dsh-client-ui-conversation/src/client/queue/QueueDock.tsx:185-187`）。
 * 插件此前恒用 `IconChevronDown` + `.ss-dock-chevron.ss-open{transform: rotate(180deg)}`，
 * 于是折叠态画的是向下、展开态画的是向上——**两个状态都与宿主相反**。
 * `styles.ts` 里那段注释当时把它判成「chevron 上下对称、两种做法视觉一致，属实现差异」，
 * 这是错误的：方向相反不等于对称。issue #223 把实现改成条件图标并删掉 rotate。
 *
 * ## 为什么走真实渲染而不是源码正则
 *
 * 「折叠态渲染出的是哪一个图标」是**渲染产物**，不是源码里的某一行。源码断言只能证明
 * 「`IconChevronUp` 这个词出现过」，证明不了它挂在哪个分支上——一个写反的三元
 * （`expanded ? Up : Down`）能通过任何「两名字都在文件里」的检查。
 *
 * 所以这里沿用 `tests/dock-phase-nonce.test.mjs` 的路线：esbuild 现场编译
 * `ScheduleDock.tsx`，配 `tests/helpers/settings-render-harness.ts` 的 mini React 真的渲染
 * 两遍（默认收起 / 点击展开），再从渲染树里读出 chevron 容器里挂的那个图标组件名。
 *
 * 图标桩**必须按名给不同组件、且返回带名字的标记节点**：夹具默认的图标桩返回 `null`，
 * 那个元素在渲染树里会被过滤掉，断言就永远看不到 chevron 画的是谁。
 * 桩的可枚举属性清单照 `group-status-facet.test.mjs` 的先例从
 * `primitives-compat.ts` 的 `ICON_EXPORT_NAMES` 读——`import * as ns` 在 bundle 里被
 * esbuild 改写成 `__toESM(require(...))`，只拷贝可枚举自有属性，漏一个名字那个图标就退化
 * 成 `EmptyIcon`，断言会以「什么都没画」的形式假红。
 *
 * 变异自证见 `tests/kernel-compat-layers.test.ts` 与 `panel-official-style.test.ts`
 * 里同主题的源码级判据；以及本文件末尾那条「rotate 不得复活」的样式断言。
 * @module tests/dock-chevron-direction.test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileClientModule, findNode, makeHostRequire } from './helpers/settings-render-harness.ts';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const canBuild = existsSync(join(repoRoot, 'node_modules/esbuild'));
const skip = canBuild ? false : 'node_modules/esbuild 不在（本测需要在内存里编译客户端组件）';

/** 折叠态应当画的图标（宿主 `!expanded` 分支）。 */
const COLLAPSED_ICON = 'IconChevronUpOutlineRegular';
/** 展开态应当画的图标（宿主 `expanded` 分支）。 */
const EXPANDED_ICON = 'IconChevronDownOutlineRegular';

/** 从源码读兼容层的图标导出清单（单一事实来源，不在这里另抄一份）。 */
const ICON_NAMES = (() => {
  const source = readFileSync(new URL('../src/client/primitives-compat.ts', import.meta.url), 'utf8');
  const block = /export const ICON_EXPORT_NAMES: readonly string\[\] = \[([\s\S]*?)\] as const;/.exec(source);
  assert.ok(block !== null, 'primitives-compat.ts 必须有 ICON_EXPORT_NAMES 清单');
  return [...(block[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '');
})();

/**
 * 造 require：图标桩按名返回**带标记的节点**，其余宿主导出给最小可用桩。
 *
 * ⚠️ `base` 必须由调用方**一次性**造好再传进来，不能在这里再 `makeHostRequire()` 一份：
 * 那会造出第二个 mini React 运行时，组件 hook 与 mount 用的是两套 `current`，
 * 渲染会以 `Cannot read properties of null (reading 'index')` 收场（本文件第一版就踩了）。
 * @param {object} react - 夹具的 mini React（= `base.__react`）。
 * @param {(id: string) => unknown} base - 同一份 `makeHostRequire()` 交出的 require。
 * @returns {(id: string) => unknown} require 实现（另挂 `__react`）。
 */
function makeRequire(react, base) {
  const iconCache = new Map();
  const hooks = {
    useAnchoredPosition: () => undefined,
    useDismissOnOutsidePointer: () => undefined,
    useAnchoredMaxHeight: () => 560,
  };
  /** 图标桩：canvas 上留下 `data-icon`，断言靠它认出「画的是哪一个图标」。 */
  const iconStub = (name) => {
    if (!iconCache.has(name)) {
      iconCache.set(name, function IconStub() {
        return react.createElement('i', { 'data-icon': name });
      });
    }
    return iconCache.get(name);
  };
  // 去重：ICON_NAMES 里本来就有 FileTypeIcon / fileSizeText，`ownKeys` 返回重复项会抛 TypeError。
  const keys = [...new Set([...Object.keys(hooks), 'Tooltip', ...ICON_NAMES])];
  const primitives = new Proxy({}, {
    ownKeys: () => keys,
    getOwnPropertyDescriptor: (_t, name) => (
      typeof name === 'string' && keys.includes(name)
        ? { enumerable: true, configurable: true }
        : undefined
    ),
    get: (_t, name) => {
      if (typeof name !== 'string') return undefined;
      if (name in hooks) return hooks[name];
      if (name === 'Tooltip') {
        return function TooltipStub(props) {
          return props.children ?? null;
        };
      }
      if (name === 'fileSizeText') return () => '1 KB';
      if (name.startsWith('Icon') || name === 'FileTypeIcon') return iconStub(name);
      throw new Error(`unexpected primitives export: ${name}`);
    },
  });
  const require = (id) => {
    if (id === '@deepseek-ai/dsh-client-ui-primitives') return primitives;
    return base(id);
  };
  require.__react = react;
  return require;
}

/** 假定时器：`useNow` 会注册 interval，不接管的话进程会被它吊住。 */
function installTimers() {
  const saved = { setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval, matchMedia: globalThis.matchMedia };
  globalThis.setInterval = () => 0;
  globalThis.clearInterval = () => undefined;
  globalThis.matchMedia = () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined });
  return {
    restore() {
      globalThis.setInterval = saved.setInterval;
      globalThis.clearInterval = saved.clearInterval;
      if (saved.matchMedia === undefined) delete globalThis.matchMedia;
      else globalThis.matchMedia = saved.matchMedia;
    },
  };
}

/** 两条提醒（够触发「数量 header + 折叠」那条分支）。 */
function createSchedules() {
  const at = Date.parse('2026-01-01T10:00:00.000Z');
  const one = {
    id: 'a',
    prompt: '喝水',
    kind: 'after',
    status: 'active',
    scheduled_at: new Date(at).toISOString(),
    created_at: new Date(at - 3_600_000).toISOString(),
    window_seconds: 3600,
  };
  return [one, { ...one, id: 'b', prompt: '站起来', scheduled_at: new Date(at + 1_800_000).toISOString() }];
}

/**
 * 读 chevron 容器里挂的图标名。
 *
 * 容器是 `<span className="ss-dock-chevron">`；图标桩渲染成 `<i data-icon="…">`。
 * @param {object} tree - 渲染树。
 * @returns {string} 图标名（找不到就判红，别让断言空转）。
 */
function chevronIcon(tree) {
  const span = findNode(tree, (node) => node.props?.className === 'ss-dock-chevron');
  assert.ok(span !== null, '渲染树里应有 .ss-dock-chevron 容器');
  const icon = findNode(span, (node) => typeof node.props?.['data-icon'] === 'string');
  assert.ok(icon !== null, '折叠箭头容器里应画着一个图标（空容器说明图标退化成了 EmptyIcon）');
  return icon.props['data-icon'];
}

/** 把渲染推到收敛（effect 里 setState 的结果要下一趟展开才上树）。 */
function settle(view, rounds = 4) {
  for (let i = 0; i < rounds; i += 1) void view.tree;
}

test('#223：折叠态画向上箭头、展开态画向下箭头（与宿主 QueueDock 同向）', { skip }, async () => {
  const env = installTimers();
  try {
    const base = makeHostRequire();
    const require = makeRequire(base.__react, base);
    const mod = await compileClientModule('client/components/ScheduleDock.tsx', require);
    const react = require.__react;
    const schedules = createSchedules();
    const view = react.__mount(
      react.createElement(mod.ScheduleDock, {
        callCommand: async () => ({ matched: true }),
        sessionId: 'sess-1',
        useProjection: () => ({ schedules }),
        t: (key) => key,
      }),
    );

    settle(view);
    const header = findNode(view.tree, (node) => node.props?.className === 'ss-dock-header');
    assert.ok(header !== null, '多条时应有折叠头');
    assert.equal(header.props['aria-expanded'], false, '前置：多条默认收起');
    assert.equal(
      chevronIcon(view.tree),
      COLLAPSED_ICON,
      '折叠态必须画向上箭头（宿主 `!expanded` 分支是 IconChevronUpOutlineRegular）；'
        + '画出 Down 说明还停在 rotate 那套方向相反的实现上',
    );

    // 点一下折叠头 → 展开，箭头必须翻成向下。
    header.props.onClick();
    settle(view);
    const expandedHeader = findNode(view.tree, (node) => node.props?.className === 'ss-dock-header');
    assert.ok(expandedHeader !== null, '展开后折叠头仍在');
    assert.equal(expandedHeader.props['aria-expanded'], true, '前置：点击后应展开');
    assert.equal(
      chevronIcon(view.tree),
      EXPANDED_ICON,
      '展开态必须画向下箭头（宿主 `expanded` 分支是 IconChevronDownOutlineRegular）',
    );

    // 再点一次收回去，方向必须跟着回到 Up（不是单向切换）。
    expandedHeader.props.onClick();
    settle(view);
    assert.equal(chevronIcon(view.tree), COLLAPSED_ICON, '再次收起后箭头必须回到向上');
  } finally {
    env.restore();
  }
});

test('#223：chevron 容器不再带 ss-open，styles.ts 不再有 rotate 翻转', () => {
  const component = readFileSync(new URL('../src/client/components/ScheduleDock.tsx', import.meta.url), 'utf8');
  // 先把 TS 块注释剥掉：P5 那段结论注释**必然**引用 `.ss-dock-chevron.ss-open`（它要说明
  // 删掉了什么），不剥的话判据会被说明文字永远判红——正是 `panel-official-style` 里
  // 「全域 token 禁令会把说明文字也判成违规」那个坑（见 dock-actions.test.ts:115）。
  const styles = readFileSync(new URL('../src/client/styles.ts', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const componentCode = component.replace(/\/\*[\s\S]*?\*\//g, '');

  // 容器类名是常量：靠 rotate 翻转的实现必须按展开态打 `ss-open` 这个标记，现在不需要了。
  assert.doesNotMatch(
    componentCode,
    /ss-dock-chevron ss-open/,
    'chevron 容器不得再按展开态打 ss-open：方向改由条件图标表达',
  );
  assert.doesNotMatch(
    styles,
    /\.ss-dock-chevron\.ss-open/,
    '`.ss-dock-chevron.ss-open` 那条 rotate 规则必须删除（选择器也就不该再出现在样式里）',
  );
  // 只禁 chevron 的 rotate：别处（`.ss-later-mark` 的菱形箭头）的 rotate 与本条无关。
  const chevronRules = styles.split('\n').filter((line) => line.startsWith("'") && line.includes('.ss-dock-chevron'));
  for (const rule of chevronRules) {
    assert.doesNotMatch(rule, /rotate\(/, `chevron 规则里不得再有 rotate：${rule.trim()}`);
  }
  // 兼容层必须有 Up 的别名（否则条件图标的分支根本编译不过/退化成空图标）。
  const compat = readFileSync(new URL('../src/client/primitives-compat.ts', import.meta.url), 'utf8');
  assert.match(compat, /export const IconChevronUp = firstIcon\(/,
    '兼容层应导出 IconChevronUp（新名 Priority + 老代次兜底）');
  assert.match(component, /IconChevronUp,\s*\n/, '组件应导入 IconChevronUp');
});
