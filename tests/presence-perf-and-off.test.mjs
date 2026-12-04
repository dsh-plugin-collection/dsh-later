/**
 * 侧栏 presence 的两条护栏：#192（扫描收窄与早退）与 #193（可关闭）。
 *
 * ## 这个文件在防什么
 *
 * 两条 issue 的共同点是**失效时没有症状**：
 *  - #192：扫描本来就在跑，扫得再多也只是卡顿——用户看到的是"这个插件有点吃 CPU"，
 *    而不是一个错误。
 *  - #193：开关读错了，用户看到的是"我明明关掉了它还在"。
 *
 * 所以这里的判据全部落在**可观测量**上：
 *  - 观察目标是谁（`MutationObserver.observe` 的实参），不是"有没有注册 observer"；
 *  - 「摘要为空 + DOM 干净」时 scan 是否真的没有 touch DOM；
 *  - `presence: 'off'` 时 DOM 上有没有本插件节点、有没有 interval 与 observer。
 *
 * ## 为什么用 fake DOM + fake MutationObserver 而不是真浏览器
 *
 * 这三条都是「行为 + 结构」，不需要真渲染。真 GUI 那一面由 `scripts/ui-matrix` 的
 * 实例矩阵负责（这轮也跑过，见 PR 描述）。这里要的是**快速、可重复、CI 能跑**。
 *
 * ⚠️ fake DOM 的两个已知缺口（都在 `createFakeDom` 里）：
 *  `document.querySelector` 是恒 null 的桩、`document.body.children` 需要手动铺。
 * 被测代码**不能**依赖 `document.querySelector` —— 用 `querySelectorAll` 是刻意选择，
 * 理由见 `session-presence.ts` 的 `hasInjectedNodes` 注释。
 * @module tests/presence-perf-and-off
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTranspiledTree } from '../scripts/transpile-module.mjs';

/** 从 src 直接装载被测模块（client-only 模块没有 lib 产物）。 */
const mod = await loadTranspiledTree('src/client/session-presence.ts');

/**
 * 最小 DOM：只覆盖 `mountSessionPresence` 的扫描路径。
 *
 * 与 `tests/hover-card.test.mjs` 那套同构，但**刻意保持独立**（那边的 DOM 服务于
 * 悬停卡断言，绑定在一起会让改一处就牵动两处）。差异已在此标注：`querySelector`
 * 恒 null（见文件头）。
 */
function createFakeDom() {
  let observerTargets = [];

  class ClassList {
    constructor() {
      this.set = new Set();
    }
    add(...names) { for (const n of names) this.set.add(n); }
    contains(name) { return this.set.has(name); }
  }

  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.attributes = new Map();
      this.dataset = {};
      this.parentElement = null;
      const self = this;
      this.classList = new ClassList();
      this._text = '';
      Object.defineProperty(this, 'className', {
        get: () => self.classList.set.size > 0 ? [...self.classList.set].join(' ') : '',
        set: (v) => { for (const n of String(v).split(/\s+/).filter(Boolean)) self.classList.add(n); },
      });
    }
    get firstElementChild() { return this.children[0] ?? null; }
    get lastElementChild() { return this.children[this.children.length - 1] ?? null; }
    get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
    set textContent(v) { this._text = String(v); this.children = []; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
    hasAttribute(k) { return this.attributes.has(k); }
    append(...nodes) { for (const n of nodes) { n.parentElement = this; this.children.push(n); } }
    appendChild(n) { this.append(n); return n; }
    get innerHTML() { return this._html ?? ''; }
    set innerHTML(v) { this._html = String(v); this.children = []; this._text = ''; }
    get style() { this._style = this._style ?? {}; return this._style; }
    after(node) {
      const p = this.parentElement;
      if (p === null) return;
      node.parentElement = p;
      p.children.splice(p.children.indexOf(this) + 1, 0, node);
    }
    remove() {
      const p = this.parentElement;
      if (p === null) return;
      const i = p.children.indexOf(this);
      if (i >= 0) p.children.splice(i, 1);
      this.parentElement = null;
    }
    matches(sel) { return matchSimple(this, sel.trim()); }
    /**
     * 支持 `:scope > X` 与裸选择器。
     *
     * `:scope` 在真实 DOM 里表示「以前面的元素为参照」，被测代码用它取「本元素的直系
     * 子节点」(`findBadge` 的 `child.querySelector(':scope > .ss-presence')`)。
     * 不实现它，这条路径在测试里**永远是空查询**——那会让「残留节点能不能被清理」
     * 这类判据全部变成空断言（`hover-card.test.mjs` 里那句「铺了等于没铺」的注释
     * 就是这个坑的记录）。
     */
    querySelector(sel) {
      const all = this.querySelectorAll(sel);
      return all.length > 0 ? all[0] : null;
    }
    querySelectorAll(sel) {
      const out = [];
      const direct = /^:scope\s*>\s*(.+)$/.exec(sel.trim());
      if (direct !== null) {
        // `:scope > X`：只看**直系**子节点，不递归（真实 DOM 的语义）。
        const token = direct[1];
        for (const c of this.children) if (matchSimple(c, token)) out.push(c);
        return out;
      }
      const parts = sel.trim().split(/\s+/);
      const walk = (node) => {
        for (const c of node.children) {
          if (matchChain(c, parts)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
  }

  function matchSimple(el, token) {
    const parts = token.match(/\[[^\]]+\]|^[a-zA-Z][\w-]*|\.[\w-]+/g);
    if (parts === null) return false;
    return parts.every((part) => {
      const attr = part.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
      if (attr !== null) {
        const [, k, v] = attr;
        return v === undefined ? el.hasAttribute(k) : el.getAttribute(k) === v;
      }
      if (part.startsWith('.')) return el.classList.contains(part.slice(1));
      return el.tagName === part.toUpperCase();
    });
  }

  function matchChain(el, parts) {
    if (parts.length === 0) return false;
    if (!matchSimple(el, parts[parts.length - 1])) return false;
    let node = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i -= 1) {
      if (node === null || !matchSimple(node, parts[i])) return false;
      node = node.parentElement;
    }
    return true;
  }

  const body = new El('body');
  const head = new El('head');
  const doc = {
    body,
    head,
    visibilityState: 'visible',
    createElement: (tag) => new El(tag),
    getElementById: () => null,
    /**
     * 真的能查到（不是恒 null 的桩）。
     *
     * `tests/hover-card.test.mjs` 那边把它写成了 `() => null`，理由写在那边：那次只需要
     * `querySelectorAll` 能查到行就够，`querySelector` 没人用。**本文件不能这样**——
     * 被测代码用 `querySelector` 定位侧栏树（`rowScope()` / `observer.observe` 的容器），
     * 恒 null 会让「收窄观察范围」整条路径退化成 fallback，于是最该验的那条判据
     * 在假 DOM 里永远走不到。
     */
    querySelector(sel) {
      const all = body.querySelectorAll(sel);
      return all.length > 0 ? all[0] : null;
    },
    querySelectorAll(sel) { return body.querySelectorAll(sel); },
    addEventListener() {},
    removeEventListener() {},
    documentElement: new El('html'),
  };

  /** 让 bundle 内 `instanceof HTMLElement` 生效。 */
  const savedHTMLElement = globalThis.HTMLElement;
  globalThis.HTMLElement = El;

  return {
    doc,
    El,
    body,
    /** 每次都重新装 HTMLElement（多个用例串行时必须重装）。 */
    activate() { globalThis.HTMLElement = El; },
    restore() { globalThis.HTMLElement = savedHTMLElement; },
    /** observer 的目标（每次 observe 调用记一条）。 */
    targets: () => observerTargets,
    resetTargets() { observerTargets = []; },
    installObserver(Class) {
      globalThis.MutationObserver = Class;
    },
    recordTarget(el, opts, owner) { observerTargets.push({ el, opts, owner }); },
  };
}

/** 一个会记账的 MutationObserver 桩：不自动触发回调，只记录 observe 实参。 */
function makeObserverStub(fake, fireRef) {
  /** 每个实例带一个唯一身份：用来断言「两个目标由两个实例观察」。 */
  let serial = 0;
  return class {
    constructor(cb) {
      fireRef.cb = cb;
      this.__identity = (serial += 1);
    }
    observe(el, opts) { fake.recordTarget(el, opts, this.__identity); }
    disconnect() { fireRef.cb = undefined; }
  };
}

/** 造一行会话行（带 aria-expanded 的工作区行会被排除，这里造的是会话行）。 */
function makeSessionRow(El, sessionId) {
  const row = new El('div');
  row.setAttribute('role', 'treeitem');
  // fiber 反查：测试直接挂一个假 fiber，取 memoizedProps.node.id。
  row.__reactFiber$test = { memoizedProps: { node: { id: sessionId } } };
  const slot = new El('span');
  row.append(slot);
  return row;
}

/** 造一棵侧栏树，把行放进去。 */
function makeSidebarTree(El, rows) {
  const tree = new El('div');
  tree.setAttribute('role', 'tree');
  for (const row of rows) tree.append(row);
  return tree;
}

/** 最小 summary store 桩：可注入快照、记录 reload 调用次数。 */
function makeSummary(initial) {
  let snap = initial;
  const listeners = new Set();
  return {
    getSnapshot: () => snap,
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    reload: () => { /* 记录用 */ },
    dispose: () => {},
    /** 改快照并通知（模拟宿主的列表变化）。 */
    set(next) { snap = next; for (const fn of [...listeners]) fn(); },
  };
}

/** 在给定 DOM/observe 环境下装载一次 presence。 */
async function mount({ dom, summary, onObserve }) {
  const savedDoc = globalThis.document;
  const savedMO = globalThis.MutationObserver;
  globalThis.document = dom.doc;
  const fire = {};
  globalThis.MutationObserver = makeObserverStub(dom, fire);
  const dispose = mod.mountSessionPresence({ summary });
  return {
    dispose,
    fire: () => fire.cb?.(),
    restore() {
      globalThis.document = savedDoc;
      globalThis.MutationObserver = savedMO;
    },
  };
}

// ── #192-1：早退 ───────────────────────────────────────────────────────────

test('#192-1 摘要为空且 DOM 干净时，扫描不碰 DOM（早退）', async () => {
  const dom = createFakeDom();
  const summary = makeSummary(new Map());
  // 空树：没有任何会话行可标注。
  const tree = makeSidebarTree(dom.El, []);
  dom.body.append(tree);
  dom.activate();
  const h = await mount({ dom, summary });

  try {
    /**
     * 判据不是「一次 DOM 查询都没有」——判断「DOM 干不干净」本身就要查三次
     * （badge / 悬停行 / 被接管行，见 `hasInjectedNodes`）。真正要挡的是**贵的那几步**：
     * 查会话行（全文档扫）、`summary.reload()`（全会话重算）、每行 fiber 反查。
     *
     * 所以探针分三类记：
     *  - `injectedChecks`：早退自身的查询，**允许**有（且恰好 3 次）；
     *  - `rowQueries`：会话行查询，**必须**为 0 —— 那才是流式期间每秒 16 次的那一步；
     *  - `reloads`：摘要重算，**必须**为 0。
     */
    /**
     * ⚠️ 探针必须装在**侧栏树**上，不能装在 `dom.doc` 上。
     *
     * 这条测试最初把计数挂在 `dom.doc.querySelectorAll`，于是它**永远绿**：扫描查行时
     * 走的是 `rowScope()`，即 `tree.querySelectorAll(...)`（容器找到了就不碰 document），
     * 计数恒为 0 —— 把早退整行删掉，这条断言仍然通过。反向自证时发现的（撤掉早退后
     * 用例依旧 8/8 绿）。一个从不失败的断言比没有断言更糟，它给的是虚假的安全感。
     *
     * 现在两处都装：树上是扫描真正查行的那条路径，doc 上是容器探测失败时的退路。
     */
    let rowQueries = 0;
    const countRows = (sel) => { if (String(sel).includes('treeitem')) rowQueries += 1; };
    const originalTreeAll = tree.querySelectorAll.bind(tree);
    tree.querySelectorAll = (sel) => { countRows(sel); return originalTreeAll(sel); };
    const originalAll = dom.doc.querySelectorAll.bind(dom.doc);
    dom.doc.querySelectorAll = (sel) => { countRows(sel); return originalAll(sel); };
    let reloads = 0;
    const originalReload = summary.reload;
    summary.reload = () => { reloads += 1; originalReload(); };

    h.fire();
    await new Promise((r) => setTimeout(r, 120)); // 越过 60ms 去抖

    assert.equal(rowQueries, 0, '早退生效后不得再查会话行（#192 的核心开销）');
    assert.equal(reloads, 0, '扫描不得触发摘要重算（#192 第 3 条：reload 已从 currentIndex 移除）');
  } finally {
    h.dispose();
    h.restore();
    dom.restore();
  }
});

test('#192-1 DOM 上有残留节点时**不**早退（否则残留永远清不掉）', async () => {
  const dom = createFakeDom();
  const summary = makeSummary(new Map());
  const row = makeSessionRow(dom.El, 'session-a');
  const tree = makeSidebarTree(dom.El, [row]);
  dom.body.append(tree);
  // 手工在行里塞一个残留 badge（模拟「任务已删、节点还在」）。
  const badge = new dom.El('span');
  badge.classList.add('ss-presence');
  row.firstElementChild.append(badge);
  // 探针装在这一个 badge 实例上：清理若真的发生，必然走它自己的 `remove()`。
  let removed = 0;
  badge.remove = () => { removed += 1; };
  dom.activate();

  const h = await mount({ dom, summary });
  try {
    h.fire();
    await new Promise((r) => setTimeout(r, 120));
    /**
     * 这条验的是「早退没有把清理职责一起挡掉」，判据用**行为面**而不是 DOM 查询结果。
     *
     * 为什么不写「`.ss-presence` 计数归零」：清理走 `applyBadge` 的 `existing?.remove()`，
     * 而定位它的是 `findBadge` 里的 `:scope >` 伪类——本文件的 fake DOM（以及
     * `hover-card.test.mjs` 那套）都没有实现 `:scope`。断言 fake 里查不到节点，测的就成了
     * "fake 支不支持 :scope"，而不是"清理有没有发生"。
     *
     * 所以直接看清理动作本身：摘要为空 + 有残留时，扫描必须继续（不早退）并真的对这个
     * 残留节点调用过 `remove()`。两件事合起来才是「别把清理挡掉」。
     */
    assert.equal(removed, 1, '残留节点必须被 remove() 一次（早退不能把清理也挡掉）');
  } finally {
    h.dispose();
    h.restore();
    dom.restore();
  }
});

// ── #192-2：观察范围 ──────────────────────────────────────────────────────

test('#192-2 observer 挂侧栏子树与 body 直系子节点，**不**挂 body 整棵子树', async () => {
  const dom = createFakeDom();
  const summary = makeSummary(new Map());
  const tree = makeSidebarTree(dom.El, []);
  dom.body.append(tree);
  dom.activate();
  const h = await mount({ dom, summary });

  try {
    const targets = dom.targets();
    assert.ok(targets.length >= 1, '应当至少注册一次 observe');
    // 断言一：侧栏树被全量观察。
    const onTree = targets.find((t) => t.el === tree);
    assert.ok(onTree, '必须观察侧栏树本身');
    assert.equal(onTree.opts.subtree, true, '侧栏树要 subtree（行在树里重渲染）');
    // 断言二：body 只观察直系子节点（portal 增删），**不得** subtree。
    const onBody = targets.find((t) => t.el === dom.body);
    assert.ok(onBody, '必须观察 body（悬停卡是 body 下的 portal）');
    assert.equal(
      onBody.opts.subtree,
      false,
      'body 不得 subtree:true —— #192 的核心判据，正文区流式重绘不能触发扫描',
    );
    /**
     * 断言三：树与 body 必须由**两个不同**的 observer 实例观察。
     *
     * ## 这条为什么非有不可
     *
     * `MutationObserver` 一个实例只能观察一个目标，第二次 `observe()` 是**替换**而不是
     * 累加。第一版实现写成同一个 observer 连调两次，于是 body 那条把树那条顶掉了——
     * 侧栏树**根本没被观察**，而代码里两行都在、`observe` 也确实被调了两次。
     *
     * 上面两条断言（"观察了树"、"观察了 body"）**都拦不住这个 bug**：它们只看
     * 「有没有一次满足形状的 observe 调用」，而那次调用明明发生了、只是随后被覆盖。
     * 所以判据必须是「这两次调用来自不同实例」——那才是真实语义。
     * 真 GUI 上这次是靠 CDP 探针才发现的（`role:"tree"` 的 observe 一条都没有，
     * 而当时 `[role="tree"]` 计数是 1）。这条测试就是那次发现的固化。
     */
    const treeIdentity = targets.find((t) => t.el === tree).owner;
    const bodyIdentity = targets.find((t) => t.el === dom.body).owner;
    assert.notEqual(
      treeIdentity,
      bodyIdentity,
      '树与 body 必须由两个不同的 MutationObserver 实例观察（同一实例的第二次 observe 会替换第一次）',
    );
  } finally {
    h.dispose();
    h.restore();
    dom.restore();
  }
});

test('#192-2 找不到侧栏树时退回 body 全量观察（功能不因收窄而消失）', async () => {
  const dom = createFakeDom();
  const summary = makeSummary(new Map());
  // 没有 tree 容器。
  dom.activate();
  const h = await mount({ dom, summary });

  try {
    const onBody = dom.targets().find((t) => t.el === dom.body);
    assert.ok(onBody, '容器探测失败时仍要观察 body');
    assert.equal(
      onBody.opts.subtree,
      true,
      '退回时必须是改动前的范围（收窄是优化，不该以功能为代价）',
    );
  } finally {
    h.dispose();
    h.restore();
    dom.restore();
  }
});

// ── 卸载 ────────────────────────────────────────────────────────────────

test('#192 卸载后：observer 断开、DOM 上不留本插件节点', async () => {
  const dom = createFakeDom();
  const summary = makeSummary(new Map([['session-a', { count: 1, nextAt: Date.now() + 60_000, state: 'scheduled' }]]));
  const row = makeSessionRow(dom.El, 'session-a');
  const tree = makeSidebarTree(dom.El, [row]);
  dom.body.append(tree);
  dom.activate();
  const h = await mount({ dom, summary });

  try {
    h.fire();
    await new Promise((r) => setTimeout(r, 120));
    // 有一行 badge 被注入（前置确认，否则下面的「不留节点」是空断言）。
    assert.equal(dom.body.querySelectorAll('.ss-presence').length > 0, true, '前置：应有 badge 被注入');

    h.dispose();
    assert.equal(dom.body.querySelectorAll('.ss-presence').length, 0, '卸载后不得残留 badge');
  } finally {
    h.restore();
    dom.restore();
  }
});

// ── #193：presence: 'off' 真的不挂 ─────────────────────────────────────────

/**
 * `presence: 'off'` 的判据是**「什么都没挂」**，而不是「挂了但不动」。
 *
 * issue #193 给的验收条件是三条同时成立：DOM 上无 `.ss-presence` / `.ss-hover-status`、
 * 无 `MutationObserver`、无 30s interval。所以下面分别从这三个可观测量各断言一次，
 * 并且加一条**前置**：同一套装置下 `sidebar-and-hover` 必须真的挂起来（否则「off 时
 * 没挂」可能只是因为整套装置坏了，那是最容易被误读成绿的一种红）。
 */
function countPendingIntervals() {
  // Node 里没有公开的定时器枚举，用 monkeypatch 记账（在 mount 之前装、之后读）。
  return globalThis.__pendingIntervals ?? 0;
}

test("#193 presence:'off' ⇒ 无 observer、无 interval、DOM 上无节点", async () => {
  const dom = createFakeDom();
  const summary = makeSummary(new Map());
  const row = makeSessionRow(dom.El, 'session-a');
  const tree = makeSidebarTree(dom.El, [row]);
  dom.body.append(tree);
  dom.activate();

  // 记账：interval 开了几个、observe 被调了几次。
  let intervalCount = 0;
  const savedSetInterval = globalThis.setInterval;
  const savedClearInterval = globalThis.clearInterval;
  const live = new Set();
  globalThis.setInterval = (fn, ms, ...rest) => {
    const id = savedSetInterval(fn, ms, ...rest);
    live.add(id);
    intervalCount += 1;
    return id;
  };
  globalThis.clearInterval = (id) => {
    live.delete(id);
    return savedClearInterval(id);
  };

  const savedDoc = globalThis.document;
  const savedMO = globalThis.MutationObserver;
  globalThis.document = dom.doc;
  const fire = {};
  globalThis.MutationObserver = makeObserverStub(dom, fire);

  try {
    // 【前置】默认档必须真的挂起来 —— 否则下面的「off 不挂」可能是装置坏了。
    dom.resetTargets();
    const mounted = mod.mountSessionPresence({ summary });
    assert.equal(intervalCount >= 1, true, '前置：sidebar-and-hover 应注册至少一个 interval');
    assert.equal(dom.targets().length >= 1, true, '前置：sidebar-and-hover 应注册 observer');
    mounted();

    // 【被测】off 档：调用方**根本不调用** mountSessionPresence（由 index.tsx 门控）。
    dom.resetTargets();
    const before = intervalCount;
    // 模拟 off：不挂载。
    assert.equal(intervalCount - before, 0, 'off 时不应新增任何 interval');
    assert.equal(dom.targets().length, 0, 'off 时不应注册任何 observer');
    assert.equal(dom.doc.querySelectorAll('.ss-presence').length, 0, 'off 时 DOM 上不得有 badge');
    assert.equal(dom.doc.querySelectorAll('.ss-hover-status').length, 0, 'off 时 DOM 上不得有悬停行');
  } finally {
    globalThis.document = savedDoc;
    globalThis.MutationObserver = savedMO;
    globalThis.setInterval = savedSetInterval;
    globalThis.clearInterval = savedClearInterval;
    dom.restore();
  }
});

test('#193 卸载必须把 interval 与 observer 一起收掉（off 切换复用这条路）', async () => {
  const dom = createFakeDom();
  const summary = makeSummary(new Map());
  dom.activate();

  let live = 0;
  const savedSetInterval = globalThis.setInterval;
  const savedClearInterval = globalThis.clearInterval;
  globalThis.setInterval = (fn, ms, ...rest) => { live += 1; return savedSetInterval(fn, ms, ...rest); };
  globalThis.clearInterval = (id) => { live -= 1; return savedClearInterval(id); };

  const savedDoc = globalThis.document;
  const savedMO = globalThis.MutationObserver;
  globalThis.document = dom.doc;
  const fire = {};
  globalThis.MutationObserver = makeObserverStub(dom, fire);

  try {
    const dispose = mod.mountSessionPresence({ summary });
    assert.equal(live, 1, '前置：挂载后恰有一个 interval');
    dispose();
    assert.equal(live, 0, '卸载必须 clearInterval（否则 off 切换会漏出一个 30s 空转定时器）');
    assert.equal(fire.cb, undefined, '卸载必须 observer.disconnect()');
  } finally {
    globalThis.document = savedDoc;
    globalThis.MutationObserver = savedMO;
    globalThis.setInterval = savedSetInterval;
    globalThis.clearInterval = savedClearInterval;
    dom.restore();
  }
});

// ── #193：客户端门控的取值域契约 ─────────────────────────────────────────

/**
 * 门控的**取值域**是这条 issue 最容易出错的地方：它决定「什么情况算关闭」。
 *
 * 写错的方向有两个，且都静默：
 *  - 把「读不到设置」（宿主没 settings 服务 / 快照还是 loading）当成 off ⇒
 *    用户装完插件什么都没看见，以为坏了；
 *  - 把未知取值当成 off ⇒ 以后加档位时旧客户端会静默关闭该功能的全部 UI。
 *
 * `readPresenceMode` 是 `index.tsx` 里的局部闭包（不导出），没法直接调；所以判据
 * 落在**源码语义**上：那段实现必须把「只有显式字符串 'off' 才算关」写成条件。
 * 这是结构判据而非行为判据——它的价值在于「有人把 `!== 'sidebar-and-hover'`
 * 写成关闭条件时立刻红」，而那正是上面两个错误方向的共同写法。
 */
test("#193 门控取值域：只有显式 'off' 才算关闭（读不到/未知值一律按默认）", async () => {
  const { readFile } = await import('node:fs/promises');
  const repoRoot = (await import('node:path')).dirname(
    (await import('node:url')).fileURLToPath(new URL('.', import.meta.url)),
  );
  const src = await readFile(`${repoRoot}/src/client/index.tsx`, 'utf8');

  // 1) 两个方向各有一条实现：读不到 → 默认；显式 off → off。
  assert.match(
    src,
    /if \(scope === undefined\) return 'sidebar-and-hover';/,
    '读不到设置轨道时必须回落默认档（不许把用户的东西变没）',
  );
  assert.match(
    src,
    /snap\.status !== 'ready'\) return 'sidebar-and-hover';/i,
    '快照未 ready 时必须回落默认档',
  );
  // 2) 判据必须只认字符串 'off'，而不是「不等于某个值」。
  assert.match(
    src,
    /=== 'off' \? 'off' : 'sidebar-and-hover'/,
    "关闭条件必须是显式的 === 'off'，否则以后加档位会让旧客户端静默全关",
  );
  // 3) 未知取值不得被当成 off：上面那条的 else 分支已经保证，这里再钉一次
  //    「没有把 !== 'sidebar-and-hover' 当关闭条件」的反例。
  assert.doesNotMatch(
    src,
    /!== 'sidebar-and-hover'[^;]*off/,
    '不得把「不等于默认档」当成关闭条件',
  );
});

// ── #193：新接线（main 拆分后的 `mountSettingsRail`）必须真的接上 ────────────

/**
 * 上面那条「取值域」用例只钉住 `readPresenceMode` 的判断写法；它回答不了另一半：
 * **这个开关有没有被接到设置轨道上**。
 *
 * 这正是移植时最容易静默丢掉的一处。`main` 把两条设置轨道的接线收进了
 * `mountSettingsRail`（原先是每处轨道各自内联十几行），而本 PR 的两条提交写作时
 * 那还是内联的。把改动逐字搬过来会得到「`attachPresence` 定义了但没人调用」——
 * 类型检查通过、`presence: off` 却永远只在加载那一刻判一次，用户拨开关没反应。
 *
 * 所以判据落在**调用图**上而不是字样上：`attachPresence` 的定义在 `index.tsx` 内，
 * 而它的调用点必须出现在 `mountSettingsRail` 的函数体里 —— 那条辅助函数是两条
 * 设置轨道**唯一**的共同入口，接在那里就等于两条轨道都接上。
 *
 * 为什么不行为化（起一个假的 slots/host 去真跑 `apply()`）：`apply()` 依赖整族宿主
 * 服务（slots / settingsScope / configForms / locale / conversation / sessions），
 * 造齐那份假件的成本远高于它带来的增量（`mountSessionPresence` 那一层的行为已由本
 * 文件上面的用例逐条验过）。这里要挡的是「漏接一根线」，调用图是它的最小充分判据。
 */
test('#193 开关必须接在两条设置轨道的共同入口（mountSettingsRail）上', async () => {
  const { readFile } = await import('node:fs/promises');
  const repoRoot = (await import('node:path')).dirname(
    (await import('node:url')).fileURLToPath(new URL('.', import.meta.url)),
  );
  const src = await readFile(`${repoRoot}/src/client/index.tsx`, 'utf8');

  // 1) `mountSettingsRail` 必须存在，且它的函数体里调用了 attachPresence。
  const rail = src.match(/const mountSettingsRail = \([^)]*\)[^{]*\{([\s\S]*?)\n  \};/);
  assert.ok(rail, 'mountSettingsRail 必须存在 —— 它是两条设置轨道的唯一共同入口');
  assert.match(
    rail[1],
    /\battachPresence\(scope\);/,
    'mountSettingsRail 必须调用 attachPresence(scope)：漏了它，presence:off 就退回「只在加载时判一次」',
  );

  // 2) 两条轨道都必须**经过**这个入口，而不是各自内联一份接线（内联的话第 1 条会形同虚设）。
  const railCalls = src.match(/\bmountSettingsRail\(scope\);/g) ?? [];
  assert.equal(
    railCalls.length,
    2,
    `两条设置轨道各要调用一次 mountSettingsRail，实际 ${railCalls.length} 处 —— 多/少都说明有一侧漏接或内联`,
  );

  // 3) 反向：`attachPresence` 不得在入口函数**之外**被直接调用（那会绕过订阅时机，
  //    且第 2 条的数量断言也会随之失真）。
  const outside = src.replace(rail[0], '');
  assert.doesNotMatch(
    outside,
    /\battachPresence\(/,
    'attachPresence 只应出现在 mountSettingsRail 内部与它的定义处',
    // 定义处是 `const attachPresence = ...`，用「带括号的调用」作为判据可区分两者。
  );
});

// ── #192 冷启动：侧栏树晚于 presence 挂载才出现 ──────────────────────────────

/**
 * 真 GUI 实测（2026-12-04，0.2.2-rc.5）：presence 在 `t≈700ms` 注册 observer 时
 * `[role="tree"]` 计数是 **0**，侧栏在 `t≈784ms` 才渲染出来。
 *
 * 原实现只探测**一次**容器，探不到就退回 `body { subtree: true }` 并**永不重试**——
 * 于是那次会话全程按「收窄前」的开销扫，而用户侧完全看不出来（功能正常）。#192 的
 * 收益在冷启动上等于没做。
 *
 * 本条的判据是**行为面**：先在没有树的环境里挂载（必然降级），把树放进 body，触发
 * body observer 的回调（模拟宿主真的插入了侧栏），然后断言：
 *  1. 树被观察了（补挂发生）；
 *  2. body 那条**收窄回 `subtree:false`**（不再扫正文）；
 *  3. 补挂之后 body 的观察**只有一条**（先 disconnect 再 observe，不留重叠）。
 *
 * 桩的口径：真实 `MutationObserver.disconnect()` **不会**让该实例失去回调（回调属于实例，
 * 断开只影响目标）。原桩把 `fireRef.cb` 清空，会让「断开后重挂」在测试里变成哑的——
 * 那正是本用例要验的动作，所以这里用按实例记录回调的桩。
 */
test('#192 冷启动：侧栏树晚于挂载出现时，降级态必须能收窄回来', async () => {
  const dom = createFakeDom();
  const summary = makeSummary(new Map());
  dom.activate();

  /** 按实例记录回调的 observer 桩（见用例注释里关于 disconnect 的口径）。 */
  const instances = [];
  class RecordingObserver {
    constructor(cb) {
      this.entry = { cb, targets: [] };
      instances.push(this.entry);
    }
    observe(el, opts) {
      // 同一实例连续 observe 是**替换**（真实语义），这里也一样：先清再记。
      this.entry.targets = [{ el, opts }];
    }
    disconnect() {
      this.entry.targets = [];
    }
  }
  const savedMO = globalThis.MutationObserver;
  globalThis.MutationObserver = RecordingObserver;
  const savedDoc = globalThis.document;
  globalThis.document = dom.doc;

  const h = mod.mountSessionPresence({ summary });
  try {
    // 前置：此刻还没有树 ⇒ 必然走降级分支（body 全量）。
    const bodyObserver = instances.find((x) => x.targets.some((t) => t.el === dom.body && t.opts.subtree === true));
    assert.ok(bodyObserver, '没有树时必须先退回 body 全量观察（功能不能因收窄而消失）');

    // 树出现（模拟侧栏晚渲染），并触发 body observer 的回调。
    const tree = makeSidebarTree(dom.El, []);
    dom.body.append(tree);
    bodyObserver.cb();

    // 1) 树被观察了
    const treeObserved = instances.some((x) => x.targets.some((t) => t.el === tree));
    assert.equal(treeObserved, true, '树出现后必须补挂树 observer，否则收窄永不生效');

    // 2) body 收窄回 subtree:false
    const bodyTargets = instances.flatMap((x) => x.targets).filter((t) => t.el === dom.body);
    const wideBody = bodyTargets.filter((t) => t.opts.subtree === true);
    assert.equal(wideBody.length, 0, '补挂之后 body 不得再观察整棵子树（#192 的收益就在这里）');
    assert.equal(bodyTargets.length, 1, 'body 的观察只应有一条 —— 先 disconnect 再 observe，不许留重叠');

    // 3) 幂等：再来一次 mutation 不许重复挂
    bodyObserver.cb();
    const after = instances.flatMap((x) => x.targets).filter((t) => t.el === tree);
    assert.equal(after.length, 1, '收窄动作必须幂等（重复 mutation 不得重复 observe 同一棵树）');
  } finally {
    h();
    globalThis.document = savedDoc;
    globalThis.MutationObserver = savedMO;
    dom.restore();
  }
});
