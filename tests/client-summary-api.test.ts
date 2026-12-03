/**
 * 跨插件公共 API 契约单测（issue #17）——直接驱动构建产物 `lib/client.js`。
 *
 * 验收标准：消费方（dsh-group-status 等）在 `dsh.client.external` 里声明
 * dsh-later 后 `require('dsh-later/client')`，即可拿到：
 *   - `getScheduleSummaryStore()`：已由 apply 登记的摘要 store
 *   - `summarizeScheduleGroup(map, sessionIds)`：分组聚合
 *   - `useScheduleSummary()`：React 订阅 hook
 * 并且 store 与 `sessions.list` 同源、卸载后自动注销。
 * @module tests/client-summary-api.test
 */
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

/** 装载客户端 bundle（浏览器模块加载器格式的最小 shim）。 */
/** bundle 的导出面：一组函数 + 它们用到的常量/对象。测试只按下标取用，故用索引签名。 */
type ClientBundle = {
  readonly apply: (ctx: unknown, config?: unknown) => unknown;
  readonly getScheduleSummaryStore: (ctx?: unknown) => unknown;
  readonly subscribeScheduleSummaryStore: (fn: () => void) => () => void;
  readonly useScheduleSummary: (ctx?: unknown) => unknown;
  readonly buildScheduleSummary: (...args: unknown[]) => unknown;
  readonly summarizeScheduleGroup: (...args: unknown[]) => unknown;
};

async function loadClientBundle(): Promise<ClientBundle> {
  const src = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8');
  let captured: { factory?: (require: (id: string) => unknown) => unknown } | undefined;
  // 这个测试要把浏览器 bundle 装进一份假 `window`，而 `globalThis.window` 在 Node 里
  // 没有索引签名（TS7017）。用一次局部转型拿到可写的假 window，比给 `Global` 打补丁
  // 更窄——影响面只在这个函数体里。
  const g = globalThis as unknown as { window?: Record<string, unknown> };
  const savedWindow = g.window;
  g.window = {
    __ModuleLoader__: {
      load: (def: any) => {
        captured = def;
      },
    },
    addEventListener() {},
    removeEventListener() {},
    setTimeout: (...args: Parameters<typeof setTimeout>) => setTimeout(...args),
    clearTimeout: (...args: Parameters<typeof clearTimeout>) => clearTimeout(...args),
    innerHeight: 800,
  };
  try {
    // eslint-disable-next-line no-new-func
    new Function('window', src)(g.window);
  } finally {
    if (savedWindow === undefined) delete g.window;
    else g.window = savedWindow;
  }
  if (captured === undefined) throw new Error('bundle did not register a module');
  const require = (id: any) => {
    if (id === 'react') {
      return {
        createElement: () => null,
        Fragment: () => null,
        useState: (v: any) => [typeof v === 'function' ? v() : v, () => {}],
        useEffect: () => {},
        useMemo: (f: any) => f(),
        useCallback: (f: any) => f,
        useRef: (v: any) => ({ current: v }),
        useSyncExternalStore: (_sub: any, get: any) => get(),
      };
    }
    if (id === 'react/jsx-runtime' || id === 'react/jsx-dev-runtime') {
      return { jsx: () => null, jsxs: () => null, Fragment: () => null };
    }
    if (id === 'react-dom' || id === 'react-dom/client') {
      return { createPortal: () => null, createRoot: () => ({ render() {}, unmount() {} }) };
    }
    // 宿主 seed 模块（PLATFORM_MODULES，issue #19）：图标组件在测试里不渲染，
    // 给空组件桩；非 Icon 导出照旧报错（保持与运行时一致的响亮失败）。
    // 唯二例外是 primitives-compat 探测的两个定位 hook：issue #24 起面板外壳
    // 会读它们来决定「用官方锚定/外部点击关闭」还是「本地兜底」，故必须给出
    // 桩（否则读到 undefined 走兜底分支，虽不报错，但探测路径就没被覆盖到）。
    if (id === '@deepseek-ai/dsh-client-ui-primitives') {
      const hooks = {
        useAnchoredPosition: () => ({ left: '0px', top: '0px' }),
        useDismissOnOutsidePointer: () => {},
      };
      return new Proxy({}, {
        get: (_target, name) => {
          if (typeof name === 'string' && name.startsWith('Icon')) return () => null;
          if (typeof name === 'string' && name in hooks) return (hooks as Record<string, unknown>)[name];
          throw new Error(`unexpected primitives export: ${String(name)}`);
        },
      });
    }
    throw new Error(`unexpected host require: ${id}`);
  };
  assert.ok(captured.factory !== undefined, 'bundle 必须注册一个 factory');
  return captured.factory(require) as ClientBundle;
}

/** 最小 sessions 服务桩。 */
function makeSessions(byId: any) {
  let current = { byId };
  const listeners = new Set<() => void>();
  return {
    list: {
      getSnapshot: () => current,
      subscribe: (listener: any) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    refresh: async () => {},
    set(next: any) {
      current = { byId: next };
      for (const listener of [...listeners]) (listener as () => void)();
    },
  };
}

/** 驱动 apply 的 ctx 桩（与 tests/hover-card.test.mjs 同形）。 */
function makeCtx(sessions: any, disposers: any) {
  const slots = {
    register: () => () => {},
    inject: (hole: any, fn: any) => {
      try {
        fn();
      } catch {
        /* 插槽注册在本测不参与渲染 */
      }
    },
    subscribe: () => () => {},
    entries: () => [],
    entriesOfSlot: () => [],
  };
  const ctx = {
    get: (name: any) => {
      if (name === 'slots') return slots;
      if (name === 'sessions') return sessions;
      if (name === 'locale') return { getSnapshot: () => ({ active: 'zh' }), subscribe: () => () => {}, register: () => () => {}, bind: () => (key: any) => key };
      return undefined;
    },
    effect: (fn: any) => {
      const dispose = fn();
      if (typeof dispose === 'function') disposers.push(dispose);
      return () => {};
    },
    on: () => () => {},
    inject: (_names: any, callback: any) => callback(ctx),
  };
  (ctx as Record<string, unknown>).slots = slots;
  return ctx;
}

const NOW = Date.now();
const iso = (offsetMs: any) => new Date(NOW + offsetMs).toISOString();

test('契约：bundle 导出摘要 API，apply 登记 store 且与 sessions.list 同源', async () => {
  const mod = await loadClientBundle();
  // 逐个按名字取用：`ClientBundle` 没有索引签名，动态下标读不到东西。
  for (const name of ['apply', 'getScheduleSummaryStore', 'subscribeScheduleSummaryStore', 'useScheduleSummary', 'buildScheduleSummary', 'summarizeScheduleGroup'] as const) {
    assert.equal(typeof mod[name], 'function', `lib/client.js 必须导出 ${name}`);
  }

  const SESSION = 'session-abc';
  const OTHER = 'session-def';
  const sessions = makeSessions({
    [SESSION]: { projectionValues: { userSchedules: { schedules: [{ scheduled_at: iso(3600_000) }] } } },
    [OTHER]: { projectionValues: { userSchedules: { schedules: [] } } },
  });

  // apply 之前：没有生效的 store（消费方必须容忍）。
  assert.equal(mod.getScheduleSummaryStore(), undefined);

  const disposers: any[] = [];
  mod.apply(makeCtx(sessions, disposers));

  const store = mod.getScheduleSummaryStore();
  assert.ok(store !== undefined, 'apply 必须登记摘要 store');

  // 契约形状：Map<SessionId, { count, nextAt, state }>
  // `getScheduleSummaryStore()` 的返回类型在 `lib/` 下是 `unknown`，
  // 这里按测试要核对的实际形状收口（契约见下面几条断言）。
  type SummaryEntry = { count: number; nextAt: number; state: string };
  type SummaryStore = { getSnapshot: () => Map<string, SummaryEntry> };
  const typedStore = store as unknown as SummaryStore;
  const summary = typedStore.getSnapshot();
  assert.equal(summary.size, 1, '无任务的会话不得出现在摘要里');
  const entry = summary.get(SESSION);
  assert.ok(entry !== undefined, `${SESSION} 应出现在摘要里`);
  assert.equal(entry.count, 1);
  assert.equal(entry.nextAt, Date.parse(iso(3600_000)));
  assert.ok(['scheduled', 'urgent', 'overdue'].includes(entry.state));

  // 分组聚合（消费方最常用的入口）。
  const group = mod.summarizeScheduleGroup(summary, [SESSION, OTHER, 'session-missing']) as {
    sessions: number; count: number;
  };
  assert.equal(group.sessions, 1);
  assert.equal(group.count, 1);

  // 列表变化 → store 摘要随之更新。
  sessions.set({});
  assert.equal(typedStore.getSnapshot().size, 0, '列表清空后摘要必须同步清空');

  // 卸载 → 注销 store（消费方再次读到 undefined，不得拿着已释放的 store）。
  assert.ok(disposers.length > 0, 'apply 必须注册清理函数');
  for (const dispose of disposers) dispose();
  assert.equal(mod.getScheduleSummaryStore(), undefined);
});

test('契约：多次 require 拿到同一份 store（模块级单例）', async () => {
  const mod = await loadClientBundle();
  const sessions = makeSessions({});
  const disposers: any[] = [];
  mod.apply(makeCtx(sessions, disposers));
  try {
    type SummaryStore = { getSnapshot: () => Map<string, unknown> };
    const a = mod.getScheduleSummaryStore() as unknown as SummaryStore;
    // 等效消费方的 `require('dsh-later/client')`：模块导出面是同一对象。
    const b = mod.getScheduleSummaryStore() as unknown as SummaryStore;
    assert.equal(a, b);
    assert.equal(a.getSnapshot().size, 0);
  } finally {
    for (const dispose of disposers) dispose();
  }
});
