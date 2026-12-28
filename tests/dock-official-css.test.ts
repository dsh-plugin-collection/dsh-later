/**
 * dock 对齐宿主的五条 CSS 契约（Gitea issue #224–#228）。
 *
 * 五条都是**只在低代次宿主或非桌面输入设备上才暴露**的缺陷，常规回归与截图全绿时它们照样在：
 *
 * | issue | 缺陷 | 只在什么条件下暴露 |
 * |---|---|---|
 * | #224 | 动作区间距 10px（宿主 `.actions` 是 8px） | 永远暴露，但没人量过 —— 靠肉眼对不齐 |
 * | #225 | 折叠头缺 `:disabled { cursor: default }` | 「编辑中 / 命令在途」那一瞬间 |
 * | #226 | 焦点环 7 条不合规（5 条用 `brand-primary` 填充色当环色、2 条写死 2px） | 键盘 Tab 时，且低代次宿主上整条简写失效 → 完全没有环 |
 * | #227 | 15 处 `var(--dsw-radius-*)` 无兜底 | 0.1.2-rc.1 / 0.1.5-rc.3 / 0.1.7-rc.1 三代（一条 radius token 都没有）→ 全变直角 |
 * | #228 | hover 底没包 `@media (hover: hover)` | 触屏：点完底色残留，看起来像按钮卡住 |
 *
 * ## 为什么这些断言必须「能红」才算数
 *
 * 本仓最贵的一课（`docs/notes/dock-alignment.md` §8 第 7 条）是「变异脚本自己有 bug → 一排 ✅ →
 * 一次有效变异都没发生」。这类「计数 / 正则扫全量」的断言尤其容易写成**永远通过**：
 * 正则写宽了（`var(--dsw-radius` 后不要求逗号）等于没断言，写窄了（钉住整条规则文本）会在
 * 无关改动里误红。所以本文件除逐条判据外，末尾还有一组**内存变异自证**：把每条修复改回旧写法，
 * 对应判据必须当场抛错。自证不成立时，前面那一排绿也不可信。
 *
 * ## 提取口径
 *
 * 与 `dock-tube-seam.test.ts` 一致：只取 `styles.ts` 里**数组元素**（带引号的行）拼成浏览器真正
 * 注入的那段 CSS，再剥掉 `/* *\/` 注释块。理由是注释里合法地会引用规则文本（本文件改的几条
 * 都就地写了说明），在原文上跑正则会「凡是注释提到过就算绿」——那正是最像通过的失败。
 *
 * 解析器另外要保一件事：**`@media` 嵌套要能读出来**。#228 的判据是「这条规则在不在
 * `@media (hover: hover)` 里面」，压平成一排规则就永远读不到这个事实（判据会退化成
 * 「文件里有没有这串字符」—— 那种写法在把规则挪出媒体查询后照样绿）。
 * @module tests/dock-official-css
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

/** 一条规则：选择器（单条选择器）、声明体、以及它所在的 `@media` 前导（顶层是 `null`）。 */
interface Rule {
  /** 单条选择器（逗号分隔的选择器组会被拆成多条同名规则）。 */
  selector: string;
  /** 声明体（原样，未归一空白）。 */
  body: string;
  /** 所在 `@media` 的前导文本（如 `hover: hover`）；不在媒体查询里则为 `null`。 */
  media: string | null;
}

/**
 * 把 CSS 拆成 {@link Rule} 列表，**保留 `@media` 嵌套关系**。
 *
 * 用花括号配对扫描而不是逐行状态机：`@keyframes` 的帧体里也有花括号（`from { … }`），
 * 逐行写法的「关闭行含 `}` 就收规则」会先把 keyframes 的帧收成顶层规则，再让后面的
 * 真实规则错位。花括号配对没有这层歧义。
 */
function parseRules(css: string): Rule[] {
  const rules: Rule[] = [];
  /** 未闭合的容器（`@media` / `@keyframes` 等 at-rule）前导栈。 */
  const containers: string[] = [];
  /** 当前规则：选择器 + 体起点 + 建立时所在的媒体前导。 */
  let open: { selectors: string; bodyStart: number; media: string | null } | null = null;
  /** 上一个 `{` / `}` 之后的位置，用于取当前规则的「前导」（选择器或 at-rule）。 */
  let segmentStart = 0;

  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === '{') {
      const prelude = css.slice(segmentStart, i).trim();
      if (/^@media/i.test(prelude)) {
        containers.push(prelude.replace(/^@media\s*/i, '').trim());
        open = null;
      } else if (prelude.startsWith('@')) {
        // `@keyframes` / `@supports` 一类：内容不是我们要的规则，整段跳过匹配。
        containers.push(prelude);
        open = null;
      } else {
        open = { selectors: prelude, bodyStart: i + 1, media: containers.length > 0 ? lastMedia(containers) : null };
      }
      segmentStart = i + 1;
    } else if (ch === '}') {
      if (open !== null) {
        const body = css.slice(open.bodyStart, i).trim();
        for (const selector of open.selectors.split(',')) {
          rules.push({ selector: selector.trim(), body, media: open.media });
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

/** 最内层的 `@media` 前导（`@media (hover: hover)` → `hover: hover`）。 */
function lastMedia(containers: string[]): string | null {
  for (let i = containers.length - 1; i >= 0; i -= 1) {
    const value = containers[i];
    if (value !== undefined && !value.startsWith('@')) return value.replace(/^\(|\)$/g, '').trim();
  }
  return null;
}

const css = cssFrom(styles);
const rules = parseRules(css);

/** 选择器**逐字**等于 `selector` 的规则（可再按媒体前导筛）。 */
function rulesOf(selector: string, media: string | null = null): Rule[] {
  return rules.filter((r) => r.selector === selector && r.media === media);
}

/** 断言某选择器（在指定媒体前导下）有且仅有 1 条规则，返回它。 */
function ruleOf(selector: string, media: string | null = null): Rule {
  const hits = rulesOf(selector, media);
  assert.equal(
    hits.length,
    1,
    `选择器 ${selector}${media === null ? '' : `（@media ${media} 内）`} 应有且只有 1 条规则，实到 ${hits.length} 条`,
  );
  const first = hits[0];
  assert.ok(first !== undefined, `选择器 ${selector} 的规则必须存在`);
  return first;
}

/** 规则声明体的空白归一（`a: b;  c: d` → `a: b; c: d`）。 */
const norm = (body: string): string => body.replace(/\s+/g, ' ').trim();

/** 取某条声明的值（`gap: 10px;` → `10px`）；没有该声明则返回 `undefined`。 */
function declOf(body: string, prop: string): string | undefined {
  const match = new RegExp(`${prop}:\\s*([^;]+);`).exec(body);
  return match?.[1]?.trim();
}

/* ===================== #224 动作区间距 8px ===================== */

/**
 * 官方 `base.css` 的 radius 兜底表（§227 的判据基准）。
 * 值取自 `@deepseek-ai/dsh-client-ui-theme` 的 `src/styles/base.css`：xs 4 / sm 8 / md 12 / lg 16 / xl 20。
 */
const RADIUS_FALLBACK: Record<string, string> = {
  xs: '4px',
  sm: '8px',
  md: '12px',
  lg: '16px',
  xl: '20px',
};

/** 官方 `focus.css` 的 `--dsw-focus-ring-width: 2px`（§226 的兜底宽度）。 */
const FOCUS_RING_FALLBACK = '2px';

/** 契约 §4 唯一写法（`outline` 的值部分，逐字）。 */
const CANONICAL_OUTLINE =
  'var(--dsw-focus-ring-width, 2px) solid ' +
  'var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary))';

test('#224 动作区间距 = 8px（宿主 .actions 同值），且不误改 row / header 的 10px', () => {
  const actions = ruleOf('.ss-dock-actions');
  assert.equal(
    norm(actions.body),
    'display: flex; align-items: center; gap: 8px; flex: none;',
    '`.ss-dock-actions` 的间距必须与宿主 QueueDock 的 `.actions { gap: 8px }` 同值；' +
      '写成 10px 时，编辑行的保存/取消与其旁边四枚按钮的间隙比原生队列行宽一截，' +
      '而这正是两条 dock 同屏时最容易被看见的错位',
  );

  // 反向守卫：这两处的 10px 是宿主同值，不许「顺手统一」成 8px。
  assert.equal(
    declOf(ruleOf('.ss-dock-row').body, 'gap'),
    '10px',
    '`.ss-dock-row` 的 gap 是宿主 `.row { gap: 10px }` 的同值，必须保持 10px —— ' +
      '#224 只改动作区，别把另外两处「统一」掉',
  );
  assert.equal(
    declOf(ruleOf('.ss-dock-header').body, 'gap'),
    '10px',
    '`.ss-dock-header` 的 gap 是宿主 `.header { gap: 10px }` 的同值，必须保持 10px',
  );
});

test('行高与 lead 图标对齐官方：两行内容收竖直内边距到总高 36px，行首时钟 14px', () => {
  // 官方单条行是 36px 高（.row min-height:36px + 4px 上下 padding，单行 preview 20px）。
  // 我们的行是两行（20px 文本 + 4px gap + 8px 官方轨道 = 32px），若照抄 4px 竖直内边距
  // 就是 40px+，叠在官方队列行下面会明显高一截。改成 2px：32 + 2*2 = 36。
  const row = ruleOf('.ss-dock-row');
  assert.equal(declOf(row.body, 'min-height'), '36px', '行高下限仍与官方 .row 同为 36px');
  assert.equal(declOf(row.body, 'padding'), '0 5px 4px 12px',
    '竖直内边距上 0 / 下 4：进度条是行的最后一个孩子，下方 2px 呼吸位看着贴底边（#42），' +
      '在 36px 预算内重新分配（0 + 32 + 4），行高与轨道高都不动；横向 12/5 与官方 .row 不变');
  assert.equal(declOf(row.body, 'gap'), '10px', '行内 gap 与官方 .row 同为 10px');

  // 行首 glyph：官方 .lead 里的 IconQueueOutlineRegular 默认 14px（artwork size:14），
  // 行内动作按钮（编辑/删除 → 14，发送默认 artwork size:14）全是 14px。
  // 我们此前用 16px 时钟 + 16px 的暂停/恢复/插话，视觉上比官方大一圈。
  const dock = readFileSync(new URL('../src/client/components/ScheduleDock.tsx', import.meta.url), 'utf8');
  const clockSizes = [...dock.matchAll(/<IconClock size=\{(\d+)\}/g)].map((m) => m[1]);
  assert.deepEqual(clockSizes, ['14', '14', '14'], '三处行首/折叠头时钟都应为 14px，对齐官方 lead');
  for (const name of ['IconPlay', 'IconPause', 'IconSend', 'IconEdit', 'IconTrash']) {
    const sizes = [...dock.matchAll(new RegExp(`<${name} size=\\{(\\d+)\\}`, 'g'))].map((m) => m[1]);
    assert.ok(sizes.length > 0 && sizes.every((v) => v === '14'),
      `${name} 必须统一 14px（官方行内动作图标均为 14px；此前 16px 与同排 14px 的编辑/删除混用）`);
  }
});

/* ===================== #225 折叠头禁用态游标 ===================== */

test('条外边距 -2/0/+2：文本↔条 2px、条下 6px，行高 36 与轨道 8 都不动（#42 定稿）', () => {
  const bars = ruleOf('.ss-dock-bars');
  assert.equal(declOf(bars.body, 'margin'), '-2px 0 2px',
    '`.ss-dock-bars` 的外边距是行内竖直预算的搬运杆：上 -2 把条提进 gap（4→2），' +
      '下 +2 补呼吸位（4→6），合计仍 36px；改成 0 就把「贴底边」又搬回来，改成正值行高会破 36');
  // 反向守卫：行内边距与轨道几何不许被「顺手统一」回来
  const row = ruleOf('.ss-dock-row');
  assert.equal(declOf(row.body, 'padding'), '0 5px 4px 12px');
  assert.equal(declOf(row.body, 'min-height'), '36px');
});

test('#225 折叠头 :disabled 游标回 default（宿主 .header:disabled 逐字同形）', () => {
  const disabled = ruleOf('.ss-dock-header:disabled');
  assert.equal(
    norm(disabled.body),
    'cursor: default;',
    '宿主 `QueueDock.module.css` 的 `.header:disabled { cursor: default; }` 这条必须逐字在册：' +
      '折叠头在「编辑器打开 / 命令在途」时被 `disabled={interactionActive}` 禁用，' +
      '缺这条时游标仍是 pointer —— 而那一瞬间游标恰好停在用户刚点的按钮上，' +
      '形状不变会被读成「我是不是没点上」而再点一次',
  );
  // 反向守卫：基础态必须仍是 pointer（禁止把 cursor 从基类删掉来「实现」禁用态）。
  assert.equal(
    declOf(ruleOf('.ss-dock-header').body, 'cursor'),
    'pointer',
    '`.ss-dock-header` 基础规则的 `cursor: pointer` 不得被删 —— 可点的折叠头必须显示可点',
  );
});

/* ===================== #226 焦点环统一 ===================== */

/**
 * 逐条核对焦点环（#226）。抽成函数是为了末尾的**内存变异自证**能直接拿它跑：
 * 把任一条改回旧写法，这里必须抛错。
 */
function checkFocusRings(sourceCss: string): void {
  const parsed = parseRules(sourceCss);

  // ① 全文 `outline:` 只允许两种形态：`none`（两个输入控件的有意写法）与契约 §4 那一条。
  const ALLOWED_NONE = new Set(['.ss-input:focus-visible', '.ss-dock-edit-input']);
  for (const rule of parsed) {
    const outline = declOf(rule.body, 'outline');
    if (outline === undefined) continue;
    if (outline === 'none') {
      assert.ok(
        ALLOWED_NONE.has(rule.selector),
        `${rule.selector} 用了 outline: none —— 只有 .ss-input:focus-visible（改用 border-color 表焦点）` +
          '与 .ss-dock-edit-input（编辑器自持焦点样式）这两处可以这样做；' +
          '其它控件写 none 等于键盘用户看不到焦点',
      );
      continue;
    }
    assert.equal(
      outline,
      CANONICAL_OUTLINE,
      `${rule.selector} 的 outline 不是契约 §4 的唯一写法。\n` +
        `  实到：${outline}\n  应为：${CANONICAL_OUTLINE}\n` +
        '两种旧写法各有具体后果：用 `--dsw-alias-brand-primary` 时环色是按钮**填充**色（近黑/近白），' +
        '不是官方焦点色；写死 `2px` 则绕过了 `--dsw-focus-ring-width`，官方改宽度时这里不跟',
    );
  }

  // ② 兜底宽度：任何 `var(--dsw-focus-ring-width` 都必须带 `, 2px`。
  //    缺兜底时（0.1.7-rc.2 之前没有这个 token）整条 `outline` 简写**无效** →
  //    `outline-style: none` → 完全没有焦点环，而不是"用默认环"。
  for (const match of sourceCss.matchAll(/var\(--dsw-focus-ring-width([^)]*)\)/g)) {
    assert.equal(
      (match[1] ?? '').trim(),
      ', 2px',
      `var(--dsw-focus-ring-width${match[1] ?? ''}) 缺兜底宽度：必须写成 ` +
        '`var(--dsw-focus-ring-width, 2px)`（与官方 focus.css 的 `--dsw-focus-ring-width: 2px` 同值）',
    );
  }

  // ③ 环色不得是按钮填充色。
  assert.doesNotMatch(
    sourceCss,
    /outline[^;]*var\(--dsw-alias-brand-primary/,
    '--dsw-alias-brand-primary 是按钮**填充**色，不得出现在任何 outline 声明里：' +
      '官方焦点色是 --dsw-alias-state-business-primary（唯一例外是 TurnNavigator .mark 的强调用法，' +
      '本插件不适用）',
  );

  // ④ 全仓 `outline:` 不再有 `2px solid …` 这种手写形态（漏网的旧写法）。
  assert.doesNotMatch(
    sourceCss,
    /outline:\s*2px/,
    '仍有写死 2px 的 outline —— 宽度必须走 `var(--dsw-focus-ring-width, 2px)`',
  );

  // ⑤ outline-offset 各控件自持，不许统一。
  //    官方 focus.css 注释原文：「Components own offsets; dense tables and toolbars may keep a 1px ring」。
  //    这里逐条钉住现值：把 offset 统一成某个数（例如全 1px）时这条会红。
  const OFFSETS: Array<[string, string | undefined]> = [
    ['.ss-sched-btn:focus-visible', '-2px'],
    ['.ss-dock-header:focus-visible', '-2px'],
    ['.ss-dock-action:focus-visible', '-2px'],
    ['.ss-panel-close:focus-visible', '-2px'],
    ['.ss-quick-chip:focus-visible', '1px'],
    ['.ss-task-del:focus-visible', undefined],
    ['.ss-confirm:focus-visible', '1px'],
    ['.ss-help-btn:focus-visible', '-1px'],
    ['.ss-toggle-switch:focus-visible', '2px'],
    ['.ss-card-discard:focus-visible', '1px'],
  ];
  for (const [selector, expected] of OFFSETS) {
    const rule = parsed.find((r) => r.selector === selector && r.media === null);
    assert.ok(rule !== undefined, `焦点环清单缺 ${selector}（§226 的 7 条改动范围被动过）`);
    assert.equal(
      declOf(rule.body, 'outline-offset'),
      expected,
      `${selector} 的 outline-offset 应保持各控件自己的 ${expected ?? '（省略，用默认 0）'}` +
        '——契约要求组件自持 offset，统一成某个值是错的',
    );
  }
}

test('#226 焦点环统一为契约 §4 写法，且偏移量各控件自持', () => {
  checkFocusRings(css);
});

/* ===================== #227 radius 兜底 ===================== */

/**
 * 逐条核对 radius 兜底（#227）。同样抽成函数供内存变异自证使用。
 */
function checkRadiusFallbacks(sourceCss: string): void {
  // `var(--dsw-radius-<档>)` 必须写成 `var(--dsw-radius-<档>, <官方值>)`。
  const refs = [...sourceCss.matchAll(/var\(--dsw-radius-(xs|sm|md|lg|xl)([^)]*)\)/g)];
  assert.equal(
    refs.length,
    16,
    `styles.ts 里 var(--dsw-radius-*) 应有 16 处（契约 §2：原 17 处，issue #19 删掉自绘操作行 / 兜底气泡的 2 处、新增提醒行 1 处），实到 ${refs.length} 处；` +
      '新增/删除引用时请同步契约 §2 的计数',
  );
  for (const match of refs) {
    const tier = match[1] ?? '';
    const fallback = (match[2] ?? '').trim();
    assert.equal(
      fallback,
      `, ${RADIUS_FALLBACK[tier] ?? ''}`,
      `var(--dsw-radius-${tier}) 缺兜底（实到 "${fallback}"）：` +
        `--dsw-radius-* 从 0.1.7-rc.2 才有，0.1.2-rc.1 / 0.1.5-rc.3 / 0.1.7-rc.1 三代一条都没有，` +
        `缺 token 时整条 border-radius 声明无效、回退成 0（直角）。兜底值须与官方 base.css 同值：` +
        `xs=4px sm=8px md=12px lg=16px xl=20px`,
    );
  }
}

test('#227 16 处 radius token 全部带官方兜底值', () => {
  checkRadiusFallbacks(css);

  // 复合简写：面板顶圆角两个分量都要带兜底（只给第一个是常见的半修）。
  const body = ruleOf('.ss-dock-body');
  assert.equal(
    declOf(body.body, 'border-radius'),
    'var(--dsw-radius-lg, 16px) var(--dsw-radius-lg, 16px) 0 0',
    '面板顶圆角是复合简写，**每个分量**都要带兜底：' +
      '`border-radius: var(--dsw-radius-lg) var(--dsw-radius-lg) 0 0` 在低代次上整条无效 → 四角全直角',
  );
});

/* ===================== #228 hover 媒体查询 ===================== */

/** 逐条核对 hover 包裹（#228）。抽成函数供内存变异自证使用。 */
function checkHoverMediaQuery(sourceCss: string): void {
  const parsed = parseRules(sourceCss);
  const wrapped = parsed.filter(
    (r) => r.selector === '.ss-dock-action:hover:not(:disabled)' && r.media === 'hover: hover',
  );
  assert.equal(
    wrapped.length,
    1,
    '`.ss-dock-action:hover:not(:disabled)` 必须通过 `@media (hover: hover) { … }` 包住 ' +
      `（宿主 QueueDock 同形），实到 ${wrapped.length} 条在媒体查询里`,
  );
  assert.equal(
    norm(wrapped[0]?.body ?? ''),
    'background: var(--dsw-alias-interactive-bg-hover);',
    '媒体查询里的 hover 底仍是宿主同款 `--dsw-alias-interactive-bg-hover`',
  );

  // 反向守卫：顶层（不在任何媒体查询里）不得再有这条 hover 规则。
  const bare = parsed.filter(
    (r) => r.selector === '.ss-dock-action:hover:not(:disabled)' && r.media === null,
  );
  assert.equal(
    bare.length,
    0,
    '顶层还有裸的 `.ss-dock-action:hover:not(:disabled)`：触屏上点一下会同时命中 :hover，' +
      '底色残留到下次点击别处为止，看起来像按钮卡在 hover 态。桌面上看不出差别，' +
      '常规回归和截图都发现不了',
  );

  // 只包这一条：同一控件的 :focus-visible / :disabled 仍在顶层。
  for (const selector of ['.ss-dock-action:focus-visible', '.ss-dock-action:disabled']) {
    assert.equal(
      parsed.filter((r) => r.selector === selector && r.media === null).length,
      1,
      `${selector} 不该被卷进 @media (hover: hover)：它不属于 hover 语义`,
    );
  }
}

test('#228 动作按钮 hover 底包进 @media (hover: hover)，其余状态不受影响', () => {
  checkHoverMediaQuery(css);
});

/* ===================== 变异自证：这五条判据不是永真 ===================== */

/**
 * 内存变异自证（`docs/notes/dock-alignment.md` §8 第 7 条）。
 *
 * 只断言「现在全绿」证明不了什么：正则写宽了（例如 `var(--dsw-radius-sm` 后不要求逗号）时，
 * 无论实现怎么改都绿。这里把每条修复**改回旧写法**，跑同一个判据函数，要求它当场抛错。
 * 抛出即算通过 —— 若某次改动让判据变成永真，这一组会先红，而不是等到线上才发现。
 *
 * 每条变异都断言 `mutated !== css`：变异锚点没命中时（等于什么都没改）也要报出来，
 * 否则「变异后仍然绿」会被误读成「判据有洞」。
 */
test('变异自证：把 #224/#226/#227/#228 的修复改回去，对应判据必须变红', () => {
  /** 做一次替换并要求真的改到了东西。 */
  const mutate = (from: string, to: string): string => {
    assert.ok(
      css.includes(from),
      `变异锚点没命中：${from}\n（styles.ts 的写法变了，本组变异等于没做，别当成判据有洞）`,
    );
    const mutated = css.replace(from, to);
    assert.notEqual(mutated, css, `变异未生效：${from} → ${to}（替换前后相同）`);
    return mutated;
  };

  // #224：动作区改回 10px
  const gapBack = mutate('gap: 8px; flex: none;', 'gap: 10px; flex: none;');
  assert.throws(
    () => {
      const rule = parseRules(gapBack).find((r) => r.selector === '.ss-dock-actions');
      assert.equal(norm(rule?.body ?? ''), 'display: flex; align-items: center; gap: 8px; flex: none;');
    },
    '#224 的判据抓不到「动作区改回 10px」',
  );

  // #225：删掉折叠头的 :disabled 规则（refresh，即「折叠头 :disabled 有且仅有 1 条且游标为 default」）
  const disabledBack = mutate(".ss-dock-header:disabled { cursor: default; }", '');
  assert.throws(
    () => {
      const hits = parseRules(disabledBack).filter((r) => r.selector === '.ss-dock-header:disabled');
      assert.equal(hits.length, 1);
      assert.equal(norm(hits[0]?.body ?? ''), 'cursor: default;');
    },
    '#225 的判据抓不到「折叠头 :disabled 被删」',
  );

  // #226：环色改回 brand-primary（填充色当焦点色）
  const brandBack = mutate(
    '.ss-sched-btn:focus-visible {\n  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px;',
    '.ss-sched-btn:focus-visible {\n  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px;',
  );
  assert.throws(() => checkFocusRings(brandBack), '#226 的判据抓不到「环色改回 brand-primary」');

  // #226：宽度兜底被去掉（低代次上整条简写失效 → 没有环）
  const widthBack = mutate('var(--dsw-focus-ring-width, 2px)', 'var(--dsw-focus-ring-width)');
  assert.throws(() => checkFocusRings(widthBack), '#226 的判据抓不到「宽度兜底被去掉」');

  // #226：offset 被统一
  const offsetBack = mutate('outline-offset: 1px;', 'outline-offset: -2px;');
  assert.throws(() => checkFocusRings(offsetBack), '#226 的判据抓不到「offset 被统一」');

  // #227：兜底被删掉（一处）
  const radiusBack = mutate('border-radius: var(--dsw-radius-xs, 4px);', 'border-radius: var(--dsw-radius-xs);');
  assert.throws(() => checkRadiusFallbacks(radiusBack), '#227 的判据抓不到「兜底被删」');

  // #227：兜底值写错（12px → 8px）—— 只查「有没有逗号」的断言在这里会漏
  const wrongValue = mutate('border-radius: var(--dsw-radius-md, 12px);', 'border-radius: var(--dsw-radius-md, 8px);');
  assert.throws(() => checkRadiusFallbacks(wrongValue), '#227 的判据抓不到「兜底值与官方 base.css 不一致」');

  // #228：hover 规则挪出媒体查询
  const hoverBack = mutate(
    "@media (hover: hover) {\n  .ss-dock-action:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }\n}",
    ".ss-dock-action:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }",
  );
  assert.throws(() => checkHoverMediaQuery(hoverBack), '#228 的判据抓不到「hover 挪出媒体查询」');
});

/**
 * 注释里出现规则文本不得让判据变绿（提取口径的守卫）。
 *
 * `styles.ts` 的就地注释会引用本文件断言的写法（例如 #224 那段注释里就写了 `gap: 8px`）。
 * 若哪天有人把提取口径改回「在原文上跑正则」，这条会说明它为什么错：注释不是规则。
 */
test('注释不是规则：只在注释里写出 8px 不算改到动作区', () => {
  const commented = styles.replace(
    "'.ss-dock-actions { display: flex; align-items: center; gap: 8px; flex: none; }',",
    "/* .ss-dock-actions { display: flex; align-items: center; gap: 8px; flex: none; } */\n" +
      "'.ss-dock-actions { display: flex; align-items: center; gap: 10px; flex: none; }',",
  );
  assert.notEqual(commented, styles, '变异锚点没命中：动作区那条规则已不是预期文本');
  const mutatedCss = cssFrom(commented);
  const rule = parseRules(mutatedCss).find((r) => r.selector === '.ss-dock-actions');
  assert.equal(
    norm(rule?.body ?? ''),
    'display: flex; align-items: center; gap: 10px; flex: none;',
    '剥注释后应读到真实规则（10px），而不是注释里被误当成规则的 8px',
  );
});
