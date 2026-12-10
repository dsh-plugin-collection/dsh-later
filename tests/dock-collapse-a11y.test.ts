/**
 * dock 折叠与编辑态的结构契约测试（Gitea issue #31）。
 *
 * 与仓库既有的 client 测试同风格：**源码级**断言，不引入 DOM/渲染库。锁的是几条
 * 一旦回退就没人会立刻看见的性质：
 *
 *  1. 折叠头与列表之间的 ARIA 关联（`aria-controls` ↔ `id`），以及列表常驻 DOM；
 *  2. 交互进行中（编辑 / 命令在途）强制展开并禁用折叠头——这正是 #31 那个
 *     「编辑中收起 → 编辑器卸载 → 草稿残留 → 再展开复活旧输入」缺陷的根因；
 *  3. `editingId` 的四条退出路径都有归宿，不留活口；
 *  4. 折叠态要播报「未确认」，且优先级高于「处理中」——收起恰恰发生在用户不想看
 *     细节的时候，最需要看见的东西不能只在展开时可见；
 *  5. 折叠复位不再用 `schedules.length <= 1` 那条旧 effect（与宿主归一条件不一致）；
 *  6. 折叠态摘要在 `styles.ts` 里**有自己的规则**——JSX 挂上 class 不代表样式存在，
 *     本轮就出现过 `.ss-dock-status` 只有 JSX、CSS 里零定义的情况。
 *
 * 断言范围纪律同 `dock-actions.test.mjs`：计数类只在对应切片内做，全域禁令只留给
 * 本次明确废除的写法。
 * @module tests/dock-collapse-a11y
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel: any) => readFileSync(new URL(`../src/${rel}`, import.meta.url), 'utf8');

const component = read('client/components/ScheduleDock.tsx');
// dock UI 词条搬家：`client/strings.ts` 现在只放 CLIENT_ERR 令牌，字典在
// `client/locales/ui.ts`（8 门各一份）。读数路径变了，下面「zh/en 各一条」的判据不变。
const strings = read('client/locales/ui.ts');
const styles = read('client/styles.ts');

/** 数一下 `needle` 出现的次数。 */
const count = (haystack: any, needle: any) => haystack.split(needle).length - 1;

/** 取一个源码切片：从 `marker` 起，到下一个顶格声明止。 */
const sliceFrom = (source: any, marker: any, label: any) => {
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `缺少 ${label}（${marker}）`);
  const rest = source.slice(start);
  const nextTop = /\n(?:function |const |export |\/\* =)/.exec(rest.slice(1));
  return nextTop ? rest.slice(0, nextTop.index + 1) : rest;
};

/** 组件返回的 JSX 根（`ss-dock-root`）到文件里 DockActions 之前的那一段。 */
/*
 * issue #250：根节点的 class 变成模板串（`ss-dock-root` + 条件追加 `ss-dock-attach-above`），
 * 旧的字面量锚点 `className="ss-dock-root"` 不再存在。改锚在根元素的起点上 —— 它仍然是
 * 「组件返回的 JSX 根」这个位置，只是不再依赖 class 属性的拼法。
 */
const root = sliceFrom(component, '    <div\n      ref={rootRef}', 'dock 根节点');

test('折叠头与列表建立 ARIA 关联，列表常驻 DOM（#31）', () => {
  assert.match(component, /const listId = useId\(\);/, '需要一个稳定 id 关联 header 与列表');
  assert.match(root, /aria-controls=\{listId\}/, '折叠头必须指向它控制的那个列表');
  assert.match(root, /<ul\s+id=\{listId\}/, '列表要带可被指向的 id');
  // 用 hidden 保 DOM（宿主同款），不是条件卸载——否则折叠时 aria-controls 指向空引用。
  assert.match(root, /hidden=\{!expanded\}/, '列表应常驻 DOM，用 hidden 控制可见性');
  assert.doesNotMatch(root, /\{expanded && <ul/, '不得退回「折叠即卸载列表」的旧写法');
  /*
   * 相位补偿（issue #202 改写）。这条原先是**写法**断言——要求源码里有
   * `key={expanded ? 'open' : 'closed'}`。它的问题不是判据太严，而是判据落在了错误的层面：
   * 任何用别的机制达成同一效果的正确实现（比如显式的相位版本号）都会先被它判红，
   * 于是「改守护测试」变成了修 bug 的前置条件，而它本该保护的行为反而没人测。
   *
   * 而且它对**注释**也生效：组件里解释「为什么不再用 key」的那段注释原样引用了旧写法，
   * 一条只改注释的改动就能让它继续保持绿色。守护断言要经得起「实现换了、行为没变」。
   *
   * 现在分工：
   *  - 这里只钉「代码里不再用 key 当重挂载命令」（key 是 React 的身份字段，拿它当命令会顺带
   *    把每行的 DOM、滚动位置、正在跑的动画一起重建）；
   *  - 行为断言在 `tests/dock-phase-nonce.test.mjs`：展开后进度条的 `--ss-bar-delay`
   *    必须按当下时刻重取，而收起期间的 tick 不得改变它。
   */
  // 只看 `<ul …>` 这个开标签本身：切片用标签的起止，不牵扯环绕它的注释
  // （组件里解释「为什么不再用 key」的注释会原样引用旧写法，整段扫描会打在注释上）。
  const ulStart = root.indexOf('<ul');
  assert.notEqual(ulStart, -1, '应能找到列表的开标签');
  const ulTag = root.slice(ulStart, root.indexOf('>', ulStart) + 1);
  assert.doesNotMatch(ulTag, /\bkey=/, '列表开标签不得再带 key：相位重取应由显式版本号负责');
  assert.match(component, /phaseNonce/, '相位重取得走显式版本号（行为断言见 tests/dock-phase-nonce.test.mjs）');
});

test('编辑或命令在途时强制展开，并禁用折叠头（#31 根因）', () => {
  assert.match(
    component,
    /const interactionActive = editingId !== null \|\| busy;/,
    '交互进行中 = 正在编辑 或 有命令在途（宿主同一条判据）',
  );
  assert.match(
    component,
    /const expanded = schedules\.length === 1 \|\| !collapsed \|\| interactionActive;/,
    '交互进行中必须强制展开，否则编辑器随收起被卸载',
  );
  assert.match(root, /disabled=\{interactionActive\}/, '折叠头在交互进行中要禁用');
  assert.match(root, /aria-expanded=\{expanded\}/, 'aria-expanded 要说真实可见态，不是 collapsed 取反');
});

test('editingId 的四条退出路径都收干净，不留旧草稿（#31）', () => {
  /*
   * 切在两条清理 effect 上：起点是它们的文档注释，终点是紧随其后的「折叠态复位口径」
   * 注释。不能用「下一个顶格声明」当边界——清理区之后还有一堆缩进的 const（含
   * `cancelEdit`），会把它们的 `setEditingId(null)` 也算进来，计数就假高了。
   */
  const start = component.indexOf('   * `editingId` 的清理');
  const end = component.indexOf('   * 折叠态复位口径');
  assert.notEqual(start, -1, '缺少 editingId 清理的文档注释');
  assert.notEqual(end, -1, '缺少折叠态复位口径的文档注释（清理区的边界）');
  assert.ok(end > start, '两个边界注释的顺序变了，清理区切片失效');
  const cleanup = component.slice(start, end);

  // 路径①：该行从投影消失。判据用渲染源 `schedules`，与宿主一致。
  assert.match(
    cleanup,
    /if \(schedules\.some\(\(item\) => item\.id === editingId\)\) return;/,
    '行不在渲染源里时必须立刻退出编辑态',
  );
  // 路径②：切换会话——投影换了一整套行，旧草稿不属于这个会话。
  assert.match(cleanup, /\}, \[sessionId\]\);/, '会话切换要有独立的清理 effect');
  // 两条路径都要清全四样：只清 editingId 会留下脏的草稿文本 / 行内错误 / 保存中。
  assert.equal(count(cleanup, 'setEditingId(null);'), 2, '消失与切换两条路径各清一次');
  assert.equal(count(cleanup, 'setEditingText('), 2, '草稿文本不得残留');
  assert.equal(count(cleanup, 'setEditErr('), 2, '行内错误不得残留');
  assert.equal(count(cleanup, 'setSaving('), 2, '保存中标记不得残留');
  // 路径③④：保存成功与取消都走 cancelEdit（函数归 dock-editor，这里只验它确实清了 id）。
  assert.match(
    component,
    /const cancelEdit = \(\): void => \{\s*\n\s*setEditingId\(null\);/,
    'cancelEdit 必须清 editingId',
  );
});

test('折叠态播报未确认，优先级高于处理中（#31）', () => {
  assert.match(
    root,
    /steerUnconfirmed\.size > 0 \&& \(\s*<span className="ss-dock-status" role="status">/,
    '折叠时也要把「未确认」喊出来',
  );
  // 未确认优先于在途：两者同时存在时只播未确认。
  assert.match(root, /steerUnconfirmed\.size === 0 && busy &&/, '未确认与处理中互斥，未确认优先');
  assert.equal(count(root, 'role="status"'), 2, '两条摘要共用播报位，各一条');
  // 词条双语齐全（注册源是 client/locales/ui.ts，见 issue #28 的双出口）。
  //
  // 字典扩到 DSH 的 8 门后，同一个 key 在文件里共出现 8 次（原先只有 zh/en 两门）。
  // 计数精确到「zh 一条 + en 一条」，而不是继续要求整文件恰好 2 次——那样加语言就会被
  // 误判成回归，而真正要锁的是「中英都有、各一份、措辞逐字」。另 6 门的齐全性由
  // `src/client/locales/ui.ts` 的映射类型在编译期保证，这里不重复数。
  const zhBlock = strings.slice(strings.indexOf('export const zh = {'), strings.indexOf('} as const;'));
  const enBlock = strings.slice(strings.indexOf('const en: { [K in keyof typeof zh]: string } = {'));
  assert.equal(count(zhBlock, 'statusUnconfirmed:'), 1, 'zh 字典里 statusUnconfirmed 恰好一条');
  assert.equal(count(enBlock, 'statusUnconfirmed:'), 1, 'en 字典里 statusUnconfirmed 恰好一条');
  assert.match(zhBlock, /statusUnconfirmed: '\{n\} 条未确认'/);
  assert.match(enBlock, /statusUnconfirmed: '\{n\} unconfirmed'/);
});

test('折叠复位口径与宿主一致，旧的 length<=1 effect 不得复活（#31/#32）', () => {
  assert.doesNotMatch(
    component,
    /if \(schedules\.length <= 1\) setCollapsed\(true\);/,
    '那条 effect 与宿主的归一条件不同：单条本就强制展开，多条时反而会抹掉用户展开的状态',
  );
  // 列表为空时整块返回 null（卸载），复位由下次挂载的初始值完成——与宿主同形。
  assert.match(component, /if \(schedules\.length === 0 \|\| sessionId === undefined\) return null;/);
});

test('折叠态摘要必须有自己的 CSS 规则，逐值对齐宿主 .status（#31/#32）', () => {
  // 闭合用 `'},` 而不是 `}`：styles.ts 里 CSS 是数组元素，规则的收尾行带引号。
  // 早先 panelRule() 就是因为找 `\n\}` 而一路吃到文件末尾，把断言作用域整虚了。
  const rule = /\.ss-dock-status \{([\s\S]*?)\n'}/.exec(styles);
  assert.ok(rule !== null, 'styles.ts 要有 .ss-dock-status——缺了它摘要按继承样式渲染，等于没设计');
  const body = rule[1] ?? '';
  assert.match(body, /color: var\(--dsw-alias-label-tertiary\)/, '色档对齐宿主 .status');
  assert.match(body, /font: var\(--dsw-font-xs-13\)/, '字号对齐宿主 .status');
  assert.match(body, /white-space: nowrap; flex: none;/, '不换行，否则窄输入框下会顶高 36px 的 header');
});
