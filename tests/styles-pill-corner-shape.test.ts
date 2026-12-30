/**
 * 胶囊必须**成对**退出全局 superellipse（契约 `docs/ui/37-official-style-contract.md` §5，
 * Gitea issue #238）。
 *
 * ## 为什么这条只能在断言里守
 *
 * 宿主从 `0.1.2-rc.1` 起就有这条全局规则（`dsh-client-ui-theme/src/styles/corner-shape.css`）：
 *
 * ```css
 * @supports (corner-shape: superellipse(1.5)) {
 *   *, *::before, *::after { corner-shape: var(--dsw-corner-shape); }
 * }
 * ```
 *
 * `corner-shape` **不继承**，而 `*` 把**所有**圆角都改成 1.5 超椭圆。1.5 超椭圆会把圆形压成
 * 方圆形 —— 对"有效半径无上限"的形状（`999px` / `50%` / `100%`，即胶囊与圆）来说，两端会被
 * **压成方角**。所以每条这样的规则都必须在**自己块内**写 `corner-shape: round`。
 *
 * 这条缺陷的隐蔽性在于：只在**支持 `corner-shape` 的引擎**（较新 Chromium）上可见 —— 不支持
 * 的引擎整条忽略，截图与常规回归都看不出差别。所以肉眼走查发现不了，只能靠静态断言。
 *
 * ## 为什么判据必须按"规则块"而不是按"文件里有没有这串字符"
 *
 * 这是本文件最关键的一条。`corner-shape` 不继承，写成这样**等于没写**：
 *
 * ```css
 * .ss-dot { width: 6px; height: 6px; border-radius: 999px; }
 * corner-shape: round;      // 块外：这条声明不属于 .ss-dot，绝不会作用到它
 * ```
 *
 * 只查 `styles.includes('corner-shape: round')` 的断言在这里照样绿。所以判据必须：
 *  1. 把 CSS 拆成**规则块**（花括号配对，不是逐行状态机 —— `@keyframes` 帧体也有花括号）；
 *  2. 逐块取自己的 `border-radius` 声明；
 *  3. 要求同一块的声明体里也有 `corner-shape: round`。
 *
 * 伪元素（`::after` / `::before`）各自是独立规则块，一并覆盖：`.ss-hover-status-dot::after`
 * 与 `.ss-toggle-switch::after` 这两条就是按类名扫查时最容易漏掉的（按类名只查得到
 * `.ss-hover-status-dot`，而那条根本没有 `border-radius`）。
 *
 * ## 提取口径
 *
 * 与 `tests/dock-official-css.test.ts` 一致：只取 `styles.ts` 里**数组元素**拼成浏览器真正
 * 注入的那段 CSS，再剥掉注释块。理由是注释里会合法地引用规则文本 —— 若在原文上跑正则，
 * "只在注释里写了 `corner-shape: round`"也会被判成绿，那正是最像通过的失败。
 *
 * 末尾有一组**内存变异自证**：删掉一条、把一条挪到块外、把一条只写进块内注释里、新增一条
 * 未配对的胶囊规则 —— 四种都必须让判据当场抛错。自证不成立时，前面那排绿也不可信。
 * @module tests/styles-pill-corner-shape
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const styles = readFileSync(new URL('../src/client/styles.ts', import.meta.url), 'utf8');

/** 取 `styles.ts` 里 CSS 数组的字符串元素，拼成注入浏览器的 CSS，并剥掉注释块。 */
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

/** 一条规则块：选择器（逗号组已拆开）、声明体、所在 `@media` 前导（顶层为 `null`）。 */
interface Rule {
  selector: string;
  body: string;
  media: string | null;
  /**
   * 声明块编号：**一个花括号块**一个编号。
   *
   * `.a::before, .a::after { border-radius: 50%; corner-shape: round; }` 拆成两条选择器后
   * 共享同一个块编号 —— 它们共用一份声明体，所以"成对"这件事按**块**计数（契约 §5 的 13 条
   * 也是按块数出来的），逐选择器拆分只用于"这条选择器是否被覆盖"的判断。
   */
  block: number;
}

/** 最内层的 `@media` 前导（`@media (hover: hover)` → `hover: hover`）。 */
function lastMedia(containers: string[]): string | null {
  for (let i = containers.length - 1; i >= 0; i -= 1) {
    const value = containers[i];
    if (value !== undefined && !value.startsWith('@')) return value.replace(/^\(|\)$/g, '').trim();
  }
  return null;
}

/**
 * 把 CSS 拆成 {@link Rule} 列表，**保留 `@media` 嵌套关系**。
 *
 * 花括号配对扫描：逐行状态机在 `@keyframes` 的帧体（`from { … }`）上会先把帧收成顶层规则，
 * 再让后面真实规则的块边界整体错位 —— 而"块边界错位"恰好能让本文件的判据失效。
 */
function parseRules(css: string): Rule[] {
  const rules: Rule[] = [];
  const containers: string[] = [];
  let open: { selectors: string; bodyStart: number; media: string | null } | null = null;
  let segmentStart = 0;
  let block = 0;

  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === '{') {
      const prelude = css.slice(segmentStart, i).trim();
      if (/^@media/i.test(prelude)) {
        containers.push(prelude.replace(/^@media\s*/i, '').trim());
        open = null;
      } else if (prelude.startsWith('@')) {
        containers.push(prelude);
        open = null;
      } else {
        open = {
          selectors: prelude,
          bodyStart: i + 1,
          media: containers.length > 0 ? lastMedia(containers) : null,
        };
      }
      segmentStart = i + 1;
    } else if (ch === '}') {
      if (open !== null) {
        const body = css.slice(open.bodyStart, i).trim();
        block += 1;
        for (const selector of open.selectors.split(',')) {
          rules.push({ selector: selector.trim(), body, media: open.media, block });
        }
        open = null;
      } else {
        containers.pop();
      }
      segmentStart = i + 1;
    }
  }

  assert.equal(containers.length, 0, 'styles.ts 的 CSS 花括号未闭合（解析器取不到完整规则表）');
  assert.equal(open, null, 'styles.ts 的 CSS 有未闭合的规则体（解析器取不到完整规则表）');
  return rules;
}

/** 规则声明体的空白归一。 */
const norm = (body: string): string => body.replace(/\s+/g, ' ').trim();

/** 一条规则块的**全部**声明值（`prop: v;` → `['v', …]`），同名重复声明也逐条给出。 */
function declsOf(body: string, prop: string): string[] {
  return [...body.matchAll(new RegExp(`${prop}:\\s*([^;]+);`, 'g'))].map((m) => (m[1] ?? '').trim());
}

/**
 * "有效半径无上限"的半径值：胶囊（`999px`）与圆（`50%` / `100%`）。
 *
 * 按**半径分量**匹配（不是 `includes` 子串）：`border-radius: 0 999px` 这类复合简写也算，
 * 而 `border-radius: 9999px` 或注释里的一串数字不会误命中。分开写是因为
 * `border-radius: 50% 50%` 这种多分量写法在按整串比较时会被漏掉。
 */
const PILL_RADIUS = /(?:^|[,]|\s)(?:999px|50%|100%)(?:$|[,]|\s)/;

/**
 * 逐块核对"胶囊成对"（契约 §5）。抽成函数是为了末尾的**内存变异自证**能直接拿它跑：
 * 把任一修复改回旧写法，这里必须抛错。
 */
function checkPillCornerShapes(sourceCss: string, expectedCount: number): void {
  const parsed = parseRules(sourceCss);

  // 逐块扫：**不按类名白名单**，任何规则块只要自己有胶囊半径就必须自己带 corner-shape。
  // 这条是判据的骨架 —— 换掉它等于让"块外声明"重新变绿。
  const pills = parsed.filter((rule) =>
    declsOf(rule.body, 'border-radius').some((value) => PILL_RADIUS.test(value)),
  );

  const cornerShapes = (rule: Rule): string[] => declsOf(rule.body, 'corner-shape');

  const pillBlocks = new Set(pills.map((rule) => rule.block));

  assert.equal(
    pillBlocks.size,
    expectedCount,
    `styles.ts 的胶囊规则块（border-radius 含 999px / 50% / 100%，按**声明块**计）应为 ${expectedCount} 条，` +
      `实到 ${pillBlocks.size} 条：${pills.map((r) => r.selector).join('、')}。\n` +
      '计数变了必须同步契约 §5 与 docs/ui/06-design-tokens.md —— 那份契约原先写"14 条 / 缺 12 条"' +
      '并包含已不存在的 `.ss-task-status`，正是没跟着代码走的后果（#238）',
  );

  for (const rule of pills) {
    const shapes = cornerShapes(rule);
    assert.equal(
      shapes.length,
      1,
      `${rule.selector} 这条胶囊规则块内应**有且只有一条** corner-shape 声明，实到 ${shapes.length} 条。\n` +
        'corner-shape 不继承，所以必须写在**这个规则块自己的声明体里**：' +
        '写在块外（单独一条顶层声明、或包一层 @supports）都不会作用到该选择器，' +
        '而判定"写没写"若只看文件里有无这串字符，就会把"块外"误判成已修。\n' +
        '宿主 0.1.2-rc.1 起的全局规则 `* { corner-shape: var(--dsw-corner-shape) }` 会把' +
        '999px／50% 的胶囊两端压成方角，且只在支持 corner-shape 的引擎上可见',
    );
    assert.equal(
      shapes[0],
      'round',
      `${rule.selector} 的 corner-shape 必须是 \`round\`（实到 \`${shapes[0] ?? ''}\`）：` +
        '官方写法是 `corner-shape: round` —— round 本就是该属性的初始值，所以这是逐字对齐而非视觉修复',
    );
  }

  // 伪元素规则必须真的进了这份清单，而不是被解析器"压平"掉。
  // 这两条是"按类名扫查会漏"的典型：`.ss-hover-status-dot` 自己没有任何 border-radius，
  // 胶囊声明在 `.ss-hover-status-dot::before, .ss-hover-status-dot::after` 那条块里。
  for (const selector of ['.ss-hover-status-dot::after', '.ss-toggle-switch::after']) {
    assert.ok(
      pills.some((rule) => rule.selector === selector),
      `${selector} 没有出现在胶囊规则清单里 —— 伪元素规则块必须被一并核对（`+
        '按类名匹配时这类规则会被漏掉，而它们的胶囊半径正是宿主 superellipse 会压方的那一类）',
    );
  }

  // 失效类名守卫：契约 §5 曾登记 `.ss-task-status`，该类名在仓库里早已不存在。
  // 谁把它加回来（或再次把契约抄进代码）都要在这里停一下。
  assert.ok(
    !parsed.some((rule) => rule.selector.includes('.ss-task-status')),
    'styles.ts 里出现了 `.ss-task-status`：契约 §5 的旧清单里登记过这个类名，但它早已不存在，' +
      '别再按那份旧清单"补"任何东西（#238）',
  );
}

/**
 * 实测基线：契约 §5 修正后的数字（12 条胶囊**规则块**，全部成对；含下拉里进度条
 * classic 预览的胶囊轨）。
 *
 * 从 13 降到 12 的两种变化都是本轮对齐官方带来的，不是漏配：
 *  - `.ss-task-del` 的 999px 改 6px（官方 `ScheduleCatalogAction .deleteButton`）；
 *  - `.ss-hover-status-dot` 的 `::before` 光晕整条删掉（官方 `StateDot` 自 0.1.7-rc.1
 *    起只有 `::after`）—— 那两条选择器原本共用一个规则块，所以按块计只少 1。
 */
const PILL_RULE_COUNT = 12;

const css = cssFrom(styles);

test('#238 每条胶囊规则都在**自己的规则块内**成对声明 corner-shape: round', () => {
  checkPillCornerShapes(css, PILL_RULE_COUNT);

  // 用例清单一览（失败时能直接从报错里看出是哪条，而不是只知道"共 N 条里有一条不对"）。
  const names = parseRules(css)
    .filter((r) => declsOf(r.body, 'border-radius').some((v) => PILL_RADIUS.test(v)))
    .map((r) => r.selector);
  assert.deepEqual(
    names.sort(),
    [
      '.ss-card-badge',
      '.ss-dock-action',
      '.ss-dock-bar',
      '.ss-dock-bar-fill',
      '.ss-dot',
      '.ss-hover-status-dot::after',
      '.ss-panel-close',
      '.ss-pv-bar[data-bar-style="classic"]',
      '.ss-sched-btn',
      '.ss-section-beta',
      '.ss-toggle-switch',
      '.ss-toggle-switch::after',
    ],
    '胶囊规则清单与契约 §5 的实测清单不一致 —— 两类都错过的后果：' +
      '旧契约把 `.ss-later-mark[data-tip]:hover::after`（半径 8px，**不是**胶囊）误登记进来，' +
      '同时漏掉了真正缺配对的 `.ss-sched-btn`；清单必须跟着代码走',
  );
});

/* ===================== 变异自证：这组判据不是永真 ===================== */

/**
 * 内存变异自证（`docs/notes/dock-alignment.md` §8 第 7 条：最贵的一课是"变异脚本自己有 bug →
 * 一排 ✅ → 一次有效变异都没发生"）。
 *
 * 四个变异体覆盖四种"看起来修了其实没修"的写法，每个都必须让 {@link checkPillCornerShapes} 抛错。
 * 每条变异还断言 `mutated !== css`：锚点没命中时（等于什么都没改）也要报出来，
 * 否则"变异后仍然绿"会被误读成"判据有洞"。
 */
test('变异自证：删掉 / 挪出块外 / 只写进块内注释 / 新增未配对胶囊，四条都必须转红', () => {
  const mutate = (from: string, to: string): string => {
    assert.ok(
      css.includes(from),
      `变异锚点没命中：\n${from}\n（styles.ts 的写法变了，本组变异等于没做，别当成判据有洞）`,
    );
    const mutated = css.replace(from, to);
    assert.notEqual(mutated, css, `变异未生效：${from} → ${to}（替换前后相同）`);
    return mutated;
  };

  /** 当前 CSS 必须先是绿的，否则下面的"变异后转红"证明不了任何事。 */
  checkPillCornerShapes(css, PILL_RULE_COUNT);

  // ① 删掉一条（.ss-dot 的 corner-shape）—— 最直白的回归。
  const deleted = mutate(
    '.ss-dot { width: 6px; height: 6px; border-radius: 999px; corner-shape: round; flex: none; }',
    '.ss-dot { width: 6px; height: 6px; border-radius: 999px; flex: none; }',
  );
  assert.throws(
    () => checkPillCornerShapes(deleted, PILL_RULE_COUNT),
    '判据抓不到「删掉一条 corner-shape」',
  );

  // ② **把声明挪到规则块外面** —— 本 issue 最关键的一条。
  //    `corner-shape` 不继承，块外那条声明只匹配到"无选择器"，对 .ss-dot 零作用；
  //    同理放进一个 @supports 包裹里也是一样。只查"文件里有没有这串字符"的断言在这里会绿。
  const movedOut = mutate(
    '.ss-dot { width: 6px; height: 6px; border-radius: 999px; corner-shape: round; flex: none; }',
    'corner-shape: round;\n' +
      '.ss-dot { width: 6px; height: 6px; border-radius: 999px; flex: none; }',
  );
  assert.throws(
    () => checkPillCornerShapes(movedOut, PILL_RULE_COUNT),
    '判据抓不到「corner-shape 被挪到规则块外面」—— 这等于没写（不继承），' +
      '但只查文件包含的断言会误判为绿',
  );

  // ②b 同一个变异体的另一种写法：包一层 @supports，声明在块外。
  const wrappedOut = mutate(
    '.ss-dot { width: 6px; height: 6px; border-radius: 999px; corner-shape: round; flex: none; }',
    '@supports (corner-shape: round) {\n  corner-shape: round;\n}\n' +
      '.ss-dot { width: 6px; height: 6px; border-radius: 999px; flex: none; }',
  );
  assert.throws(
    () => checkPillCornerShapes(wrappedOut, PILL_RULE_COUNT),
    '判据抓不到「用 @supports 包裹一条块外声明」—— 包裹不改变"没有作用到该选择器"这个事实',
  );

  // ③ 只把声明写进块内注释里。
  //    这个变异体必须作用在**源码**上再走一遍提取口径：`css` 已是剥过注释的文本，
  //    往它里面插注释就绕过了提取这一步，测到的是"解析器读不读注释"，不是"注释算不算声明"。
  const SOURCE_DOT =
    "'.ss-dot { width: 6px; height: 6px; border-radius: 999px; corner-shape: round; flex: none; }',";
  assert.ok(styles.includes(SOURCE_DOT), '变异锚点没命中：.ss-dot 那条规则已不是预期文本');
  const inComment = styles.replace(
    SOURCE_DOT,
    "'.ss-dot { width: 6px; height: 6px; border-radius: 999px; /* corner-shape: round; */ flex: none; }',",
  );
  assert.notEqual(inComment, styles, '.ss-dot 注释变异未生效');
  assert.throws(
    () => checkPillCornerShapes(cssFrom(inComment), PILL_RULE_COUNT),
    '判据抓不到「只在块内注释里写 corner-shape: round」—— 注释不是声明，注入浏览器的 CSS 里没有它；' +
      '提取口径若改成在原文上跑正则，这种写法会被当成已修',
  );

  // ④ 新增一条未配对的胶囊规则（计数与逐块判据都要能抓；只钉死"清单相等"时这里的计数会变）。
  const added = mutate(
    '.ss-card-badge {\n',
    '.ss-new-pill { border-radius: 999px; }\n.ss-card-badge {\n',
  );
  assert.throws(
    () => checkPillCornerShapes(added, PILL_RULE_COUNT),
    '判据抓不到「新增一条未配对的胶囊规则」—— 计数与逐块判据都应先红',
  );

  // ⑤ 同一个选择器的重复规则块里漏配（伪元素那条拆成两块、后一块不带 corner-shape）。
  //    本轮 `.ss-hover-status-dot::before` 那圈光晕已删（官方 StateDot 没有），所以这条
  //    变异改成「重复块」形态：判据按块计，后一块缺配对照样要红。
  const pseudoSplit = mutate(
    '.ss-hover-status-dot::after {\n' +
      '  content: ""; position: absolute; border-radius: 50%; corner-shape: round; background: currentColor;\n' +
      '  inset: 2px;\n}',
    '.ss-hover-status-dot::after {\n' +
      '  content: ""; position: absolute; border-radius: 50%; corner-shape: round; background: currentColor;\n' +
      '  inset: 2px;\n}\n' +
      '.ss-hover-status-dot::after {\n' +
      '  content: ""; position: absolute; border-radius: 50%; background: currentColor;\n' +
      '  inset: 2px;\n}',
  );
  assert.throws(
    () => checkPillCornerShapes(pseudoSplit, PILL_RULE_COUNT),
    '判据抓不到「伪元素规则被拆开后其中一条缺 corner-shape」—— 伪元素各自是独立规则块，' +
      '按类名匹配会先漏掉这一整类',
  );
});
