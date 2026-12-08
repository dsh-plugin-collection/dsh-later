/**
 * 「无幽灵 token」的源码级断言集（Gitea issue #229，契约见 `docs/ui/37-official-style-contract.md` §3/§7）。
 *
 * 缺陷本体：`styles.ts` 曾引用两个宿主**从来没有定义过**的自定义属性 ——
 * `--dsw-alias-line-secondary`（`.ss-dock-bar` 的轨道底色）与 `--dsw-alias-label-error`
 * （`.ss-card-failed` 的文案色）。逐代 grep 宿主 theme 包（`dsh-client-ui-theme/lib/client.js`）
 * 全部 0 命中：`grep -cF -- "--dsw-alias-line-secondary:"` / `"--dsw-alias-label-error:"`。
 *
 * 为什么这不是「颜色略偏」：`var(--x)` 在 `--x` 未定义时**不是取到透明或默认值，而是整条声明
 * 被丢弃**（与 `panel-official-style.test.ts` 里 `resolveCssValue` 那组同一机理，那边已用
 * Chromium 实测确认）。于是进度条轨道透明（只剩填充那一截浮着，看不出总长度）、失败文案继承
 * 正文色（用户看不出这是失败）。
 *
 * 判据为什么是**纯文本**：宿主 token 表不进本仓依赖（theme 包随内核走，13 个代次各一份），
 * 断言里没法 grep 到「最老代次」的那个包；能静态钉住的只有「插件这一侧不许写出这两个名字」。
 * 本仓既有做法见 `tests/panel-official-style.test.ts` 的顶部说明：token 选错极难在渲染断言里
 * 察觉，写死字符串更便宜也更直接。
 *
 * 两半判据，缺一半就会留出逃逸路径：
 *  1. **禁令**：`styles.ts` 里出现这两个名字即红（唯一入口是 `var()`，出现在注释里同样算——
 *     注释里留着旧 token 正是下一次「顺手复制回去」的起点）；
 *  2. **落点**：`.ss-dock-bar` / `.ss-card-failed` 两块规则里必须真的是**替代 token**。
 *     只查禁令不查落点的话，把整条声明删掉也能绿——而删除与「token 缺失」的观感完全一样
 *     （都是透明/继承正文色），等于把缺陷换了个写法留下。
 *
 * 变异自证（本文件末尾）：把任一处改回旧 token，第 1 条判据必须变红。那是仓内可重跑的实验，
 * 结论写在提交正文里。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { capture } from './helpers/source-text.ts';

const styles = readFileSync(new URL('../src/client/styles.ts', import.meta.url), 'utf8');

/** 宿主从未定义过的两个 token（issue #229 的取证结论，13 个代次全 0 命中）。 */
const GHOST_TOKENS = ['--dsw-alias-line-secondary', '--dsw-alias-label-error'];

/** 取某条规则体：styles.ts 里规则体是数组元素，闭合行是 `'}',`，收尾必须含那个前引号。 */
function ruleBody(selector: string): string {
  // 选择器里的 `.` 要转义；`{` 前后允许一个空格（本仓两种写法都有，见 `.ss-dock-edit-input {`）。
  return capture(new RegExp(`${selector} \\{([\\s\\S]*?)\\n'\\}',`), styles, `${selector} 规则`);
}

test('styles.ts 里不得出现宿主从未定义的 token（--dsw-alias-line-secondary / --dsw-alias-label-error）', () => {
  for (const token of GHOST_TOKENS) {
    assert.doesNotMatch(
      styles,
      new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      `${token} 在 13 个代次的宿主 theme 包里都是 0 命中：引用它等于整条声明失效 ` +
        `（轨道透明 / 失败文案继承正文色）。契约 §3 的替代见 §3 的表格，禁止再写回来。`,
    );
  }
});

test('.ss-dock-bar 的轨道底色用 --dsw-alias-interactive-bg-hover（官方 SegmentedControl 凹槽底）', () => {
  const rule = ruleBody('.ss-dock-bar');
  assert.match(rule, /background: var\(--dsw-alias-interactive-bg-hover\)/,
    '轨道底色必须是 13 代全有的 interactive-bg-hover：进度条是「单根长管」，' +
      '轨道不可见时看不出总长度，只剩填充那一截浮着。');
  // 同一块里还必须是**不透明着色**的 background —— 用 transparent / none 绕过去等于换写法留缺陷。
  assert.doesNotMatch(rule, /background:\s*(transparent|none)/,
    '轨道不能透明：那就退回到 #229 的观感（看不出总长度）。');
});

test('.ss-card-failed 的文案色用 --dsw-alias-state-error-primary（与其他错误色同一档）', () => {
  const rule = ruleBody('.ss-card-failed');
  assert.match(rule, /color: var\(--dsw-alias-state-error-primary\)/,
    '失败文案必须是错误色：与 styles.ts 里 .ss-error / .ss-input.ss-inputInvalid / .ss-card-invalid ' +
      '同一档状态色，否则用户看不出这是失败。');
  // 失败态不能回退到正文色（label-primary / label-secondary / label-tertiary）。
  assert.doesNotMatch(rule, /color: var\(--dsw-alias-label-(primary|secondary|tertiary)\)/,
    '失败文案不得使用正文档颜色。');
});

test('替代 token 本身在宿主 theme 包里确实定义过（对照锚点，防止换个名字继续幽灵）', () => {
  // 这条不 grep 磁盘上的包：本仓不依赖 theme（它随内核走）。能钉住的是「替代物不是又一个
  // 自造名字」——两个名字都在契约 §3 的表格里以「13 代全有」登记过，且 issue #229 的取证
  // 里各得 1 命中。写成常量对照，改动替代物时这里必须一起改（防止静默换名）。
  const REPLACEMENTS = {
    '.ss-dock-bar': '--dsw-alias-interactive-bg-hover',
    '.ss-card-failed': '--dsw-alias-state-error-primary',
  } as const;
  for (const [selector, token] of Object.entries(REPLACEMENTS)) {
    assert.ok(ruleBody(selector).includes(`var(${token})`),
      `${selector} 应引用 ${token}（契约 §3 登记的替代物）`);
    assert.ok(!GHOST_TOKENS.includes(token), `${token} 不得出现在替代物名单里`);
  }
});

/* ==================== 硬编码色值：只许出现在兜底位（Gitea issue #241） ==================== */

/**
 * 三个「官方有等价 token」的色值：**只允许**出现在 `var(--token, #hex)` 的
 * **第二个参数**里，不得以裸色值形式出现。
 *
 * ## 判据本身的口径（「硬编码」与「兜底」怎么分）
 *
 * 先把**合法兜底形态**整段抹掉，再看该色值还在不在文本里：
 *
 * ```ts
 * const LEGAL = /var\([^()]*,\s*#adb2b8(?![0-9a-fA-F])\s*\)/i
 * ```
 *
 * - `color: var(--x, #adb2b8);` → 整段被抹掉 ⇒ 剩余里没有它 ⇒ **放行**（兜底）；
 * - `color: #adb2b8;`           → 抹不掉 ⇒ 剩余里还有它 ⇒ **判红**（硬编码）。
 *
 * 为什么不直接写「`color: #hex` 判红」：声明也能写成 `background: #hex`、
 * `border: 1px solid #hex`、或夹在简写里；只钉 `color:` 等于给「换个属性名继续
 * 硬编码」留门。抹掉兜底再查剩余，覆盖所有属性名与任意位置。
 *
 * ## 为什么兜底是**必需**而非可选
 *
 * 契约 §2/§7 的「无裸 token」规则：`--dsw-alias-state-error-primary` 这类 alias token
 * 在最早几代宿主里可能不存在，`var(--x)` 缺失时整条声明被丢弃、颜色**继承正文色**——
 * 那比「浅色主题下 overdue 点红色深一档」严重得多。所以替换必须写成 `var(--token, #原值)`。
 */
const FALLBACK_ONLY_COLORS = ['#adb2b8', '#f59e0b', '#f25a5a'] as const;

/** 插件自有语义色（紫）：**必须保留**，宿主无对应 token（契约 §6 偏离表已登记）。 */
const PLUGIN_OWN_COLOR = '#8b5cf6';

/** 正则里转义一个字面量。 */
function escapeLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 把 `styles.ts` 的 CSS 数组元素拼成真正注入浏览器的 CSS，并剥掉注释块（注释里提到规则不算数）。 */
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

/** 注入浏览器的那段 CSS（`styles.ts` 数组元素），已剥注释。 */
const css = cssFrom(styles);

/**
 * 取某个选择器的规则体（作用于给定的 CSS 文本，故变异自证可以直接拿变异后的文本跑）。
 *
 * 用花括号配对扫描而不是「找到选择器后正则到下一行 `'}',`」：本文件的规则两种写法都有
 * ——`'.ss-hover-status {'` 这种多行块，和 `'… { color: …; }'` 这种**单行**规则。
 * 只认多行写法会让 602/603 这两条单行规则永远取不到（判据变成静默跳过）。
 */
function ruleBodyOf(cssText: string, selector: string): string {
  const start = cssText.indexOf(`${selector} {`);
  assert.ok(start >= 0, `找不到 ${selector} 规则`);
  let depth = 0;
  const bodyStart = start + selector.length + 2; // 跳过 `selector {`
  for (let i = bodyStart - 1; i < cssText.length; i += 1) {
    const ch = cssText[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return cssText.slice(bodyStart, i);
    }
  }
  throw new Error(`${selector} 的规则体没有闭合`);
}

/**
 * 找出某色值**以裸值出现**的行（兜底位不算）。空数组 = 全部落在兜底位，合规。
 *
 * 返回行文本而不是布尔：判红时把「哪一行还在裸写」直接写进消息，不必再 grep 一遍。
 */
function bareColorHits(cssText: string, hex: string): string[] {
  const literal = escapeLiteral(hex);
  // 兜底位：`var(` 与 `)` 之间、逗号右侧就是这个色值。`[^()]*` 覆盖单层 var；
  // 嵌套写法（`var(--a, var(--b, #hex))`）由内层那次匹配先替换掉。
  const fallback = new RegExp(`var\\([^()]*,\\s*${literal}(?![0-9a-fA-F])\\s*\\)`, 'gi');
  const rest = cssText.replace(fallback, 'var(...)');
  const bare = new RegExp(`${literal}(?![0-9a-fA-F])`, 'i');
  return rest.split('\n').filter((line) => bare.test(line)).map((line) => line.trim());
}

/** 判据本体：三个色值都不许以裸值出现。抽成函数是为了变异自证能直接拿它跑。 */
function assertNoBareColor(cssText: string): void {
  for (const hex of FALLBACK_ONLY_COLORS) {
    assert.deepEqual(
      bareColorHits(cssText, hex),
      [],
      `${hex} 只允许出现在 var(--token, ${hex}) 的兜底位：裸写时宿主换主题它不跟着变（#241）。`,
    );
  }
}

/** 落点判据本体：每个色值都挂在对应官方 token 的兜底位上（抽成函数供变异自证）。 */
function assertPlacements(cssText: string): void {
  // 只查禁令不查落点的话，把整条声明删掉也能绿 —— 而「声明缺失」与「token 缺失」的观感
  // 相同（都回落到继承正文色），等于把缺陷换个写法留下。
  const PLACEMENTS: ReadonlyArray<readonly [string, string]> = [
    ['.ss-hover-status', 'color: var(--dsw-static-neutral-bluish-400, #adb2b8)'],
    ['.ss-hover-status-dot', 'color: var(--dsw-static-neutral-bluish-400, #adb2b8)'],
    [
      '.ss-hover-status[data-state="urgent"] .ss-hover-status-dot',
      'color: var(--dsw-alias-state-warn-primary, #f59e0b)',
    ],
    [
      '.ss-hover-status[data-state="overdue"] .ss-hover-status-dot',
      'color: var(--dsw-alias-state-error-primary, #f25a5a)',
    ],
  ];
  for (const [selector, declaration] of PLACEMENTS) {
    const body = ruleBodyOf(cssText, selector);
    assert.ok(
      body.includes(declaration),
      `${selector} 必须写成 ${declaration}：换 token 时兜底值要一起带上（#241）。实际：${body.trim().slice(0, 120)}`,
    );
  }
}

test('判据自检：#241 的「硬编码 vs 兜底」正则确实分得开（裸值红、兜底放行）', () => {
  // 放行侧：兜底写法被抹掉，不产生命中。
  assert.deepEqual(bareColorHits('color: var(--x, #adb2b8);', '#adb2b8'), [], '兜底写法必须放行');
  assert.deepEqual(
    bareColorHits('color: var(--dsw-static-neutral-bluish-400, #adb2b8);', '#adb2b8'), [],
    '真实 token 名的兜底写法同样放行',
  );
  // 判红侧：裸值不许被任何写法蒙混过去。
  assert.notDeepEqual(bareColorHits('color: #adb2b8;', '#adb2b8'), [], '裸 color 必须判红');
  assert.notDeepEqual(bareColorHits('background: #adb2b8;', '#adb2b8'), [], '裸 background 也必须判红');
  assert.notDeepEqual(
    bareColorHits('border: 1px solid #adb2b8;', '#adb2b8'), [],
    '夹在简写里的裸值同样判红',
  );
  // 前缀不能误伤：`#adb2b8` 不得命中更长的十六进制色值（`#adb2b80a` 是另一个颜色）。
  assert.deepEqual(bareColorHits('background: #adb2b80a;', '#adb2b8'), [], '更长的色值不算命中');
});

test('styles.ts 里 #adb2b8 / #f59e0b / #f25a5a 只许做兜底值（#241）', () => {
  assertNoBareColor(css);
});

test('四处替换的落点：色值都挂在对应官方 token 的兜底位上（#241）', () => {
  assertPlacements(css);
});

test('插件自有语义色 #8b5cf6 必须保留（正向断言，防止「顺手清掉」）', () => {
  // 上面三条都是禁令；只查禁令的话，把 `.ss-presence` 的颜色一并删掉照样绿。
  // 紫是插件自有语义（定时专属，宿主无对应 token），契约 §6 的偏离表已登记。
  assert.match(
    ruleBodyOf(css, '.ss-presence'),
    new RegExp(`color:\\s*${escapeLiteral(PLUGIN_OWN_COLOR)}`),
    '#8b5cf6 是插件自有语义色（定时专属，宿主无对应 token），不得被清除；' +
      '契约 §6「可以且应该保留的偏离」表已登记这一行。',
  );
});

/* ===================== 变异自证：这几条判据不是永真 ===================== */

/**
 * 内存变异自证（同 `dock-official-css.test.ts` 末尾那组）：把替换改回旧写法，
 * 判据必须当场抛错。只证明「现在全绿」没有意义 —— 正则写宽了（不要求逗号、
 * 不区分位置）时无论怎么改都绿。
 *
 * 每条变异都先断言锚点命中：锚点没命中等于**什么都没改**，那种「变异后仍绿」
 * 会被误读成「判据有洞」，必须让它自己先红。
 */
test('变异自证：把任一处的 token 改回裸色值，#241 的判据必须变红', () => {
  const mutate = (from: string, to: string): string => {
    assert.ok(
      css.includes(from),
      `变异锚点没命中：${from}（styles.ts 的写法变了，这组变异等于没做，别当成判据有洞）`,
    );
    const mutated = css.replace(from, to);
    assert.notEqual(mutated, css, `变异未生效：${from} → ${to}（替换前后相同）`);
    return mutated;
  };

  // 582：状态行文字改回裸灰
  const lineTextBare = mutate(
    'color: var(--dsw-static-neutral-bluish-400, #adb2b8); font-size: 12px; line-height: 20px;',
    'color: #adb2b8; font-size: 12px; line-height: 20px;',
  );
  assert.throws(() => assertNoBareColor(lineTextBare), '#241 的判据抓不到「582 改回裸 #adb2b8」');

  // 590：状态点基础色改回裸灰
  const dotBare = mutate(
    'width: 10px; height: 10px;\n  color: var(--dsw-static-neutral-bluish-400, #adb2b8);',
    'width: 10px; height: 10px;\n  color: #adb2b8;',
  );
  assert.throws(() => assertNoBareColor(dotBare), '#241 的判据抓不到「590 改回裸 #adb2b8」');

  // 602：urgent 点改回裸琥珀
  const urgentBare = mutate('color: var(--dsw-alias-state-warn-primary, #f59e0b)', 'color: #f59e0b');
  assert.throws(() => assertNoBareColor(urgentBare), '#241 的判据抓不到「602 改回裸 #f59e0b」');

  // 603：overdue 点改回裸红
  const overdueBare = mutate('color: var(--dsw-alias-state-error-primary, #f25a5a)', 'color: #f25a5a');
  assert.throws(() => assertNoBareColor(overdueBare), '#241 的判据抓不到「603 改回裸 #f25a5a」');

  // 兜底被删掉（只剩裸 token）：低代次宿主上整条声明失效 → 颜色继承正文色。
  // 这不是「又一处硬编码」，是 §2/§7「无裸 token」的反向面，一并钉住。
  const fallbackDropped = mutate(
    'color: var(--dsw-alias-state-error-primary, #f25a5a)',
    'color: var(--dsw-alias-state-error-primary)',
  );
  assert.throws(
    () => assertPlacements(fallbackDropped),
    '#241 的落点判据抓不到「兜底值被删」',
  );

  // 正向判据也不能是永真：清掉 #8b5cf6 必须红。
  const violetCleared = mutate(
    '.ss-presence { display: inline-flex; flex: none; color: #8b5cf6; }',
    '.ss-presence { display: inline-flex; flex: none; }',
  );
  assert.throws(() => {
    assert.match(
      ruleBodyOf(violetCleared, '.ss-presence'),
      new RegExp(`color:\\s*${escapeLiteral(PLUGIN_OWN_COLOR)}`),
      '自有语义色必须保留',
    );
  }, '#241 的正向断言抓不到「#8b5cf6 被清掉」');
});

/* ============ 全量规则：任何颜色字面量只许出现在兜底位（Gitea issue #241） ============ */

/**
 * #239 只点名了三个色值（`#adb2b8` / `#f59e0b` / `#f25a5a`），于是 `#fff` 与 `rgba(...)`
 * 从未进过断言口径 —— 而 #241 的缺陷（开关 thumb 写死 `#fff`）正是从这个空白漏出来的：
 * 它在浅色主题下与官方完全等价，只在深色主题的特定状态下可见，肉眼走查与常规回归都抓不到。
 *
 * 所以这里把规则扩到**全量**：`styles.ts` 里任何颜色字面量（`#hex` / `rgba()` / `rgb()` /
 * `hsl()`）都只允许出现在 `var(--token, …)` 的**兜底位**，或者属于下面那张**逐条登记**的
 * 豁免清单（插件自有语义色 / 自研投影，各带理由）。
 *
 * ## 为什么必须写成「抹掉兜底再看剩余」而不是「找 `#fff` 判红」
 *
 * 每个兜底值本身就是字面量：`var(--dsw-alias-switch-thumb, #fff)` 里的 `#fff` 是合法且
 * **必需**的（契约 §2/§7「无裸 token」）。判据要区分的是**位置**，不是色值本身——
 * 同一个 `#fff` 在逗号右边放行、在声明值位置判红。只枚举色值的禁令（#239 的做法）恰好
 * 对 `#fff` 失效：它两态都是合法兜底，所以「改成裸值」与「写在兜底位」在色值上无从区分。
 *
 * ## 豁免为什么必须逐条写死（而不是一个数组里塞色值）
 *
 * 豁免的粒度是「**这个字面量**出现在**这个选择器**里」，不是「这个色值全局放行」。
 * 若按色值豁免，`#8b5cf6` 一旦被复制到别的规则也照样绿；而按选择器钉住时，任何新位置
 * 的裸值都会现形。
 */

/** 颜色字面量的匹配式：`#hex`（3/4/6/8 位）、`rgb()` / `rgba()` / `hsl()` / `hsla()`。 */
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}(?![0-9a-fA-F])|(?:rgb|hsl)a?\([^()]*\)/gi;

/** 一条豁免：某个字面量允许以**裸值**出现在某个选择器的规则体里，理由必须能过审。 */
interface BareLiteralExemption {
  /** 裸值本身。 */
  literal: string;
  /** 它被允许所在的选择器（精确匹配 `ruleBodyOf` 能取到的那一个）。 */
  selector: string;
  /** 为什么它不是遗漏。 */
  reason: string;
}

/**
 * 裸值豁免清单。**每加一条都要在契约 §6 有对应登记** —— 这张表是 §6 的代码镜像。
 *
 * 分两类：
 *  - 插件自有语义色：宿主色板里没有表达它的 token，硬塞进某一档会与宿主语义撞色；
 *  - 自研投影：官方 elevation 三档的投影透明度都在 0.03–0.05 量级，直接换上去气泡会
 *    「浮不起来」，属于形状/材质层面的自研，不是 token 漏换。
 */
const BARE_LITERAL_EXEMPTIONS: ReadonlyArray<BareLiteralExemption> = [
  {
    literal: PLUGIN_OWN_COLOR,
    selector: '.ss-presence',
    reason: '插件自有语义色（紫=「这条会话排了定时任务」）。宿主四态里没有第五档，' +
      '契约 §6 已登记；src/client/schedule-facet.ts 的 FACET_TONE_COLOR.info 用同一个字面量，' +
      '两处必须保持一致。',
  },
  {
    literal: 'rgba(0, 0, 0, .22)',
    selector: '.ss-later-mark[data-tip]:hover::after',
    reason: '气泡标记的自研投影（单层 6px/18px、透明度 .22）。官方 elevation 三档都带描边，' +
      '投影透明度只有 .03–.05（相差一个数量级），换成官方 token 会让气泡贴在深色气泡底上' +
      '几乎看不见；契约 §6 已登记保留。',
  },
];

/**
 * 判据本体：把每一处合法兜底形态抹成 `var(...)`，再看剩余文本里还有没有颜色字面量；
 * 命中的若整条落在豁免清单里则放行。
 *
 * 抽成函数是为了变异自证能直接拿变异后的 CSS 跑（见文件末尾 a/b/c 三条）。
 *
 * @param cssText - 注入浏览器的那段 CSS（已剥注释）。
 * @returns 既不在兜底位、也不在豁免清单里的字面量，形如 `值 @ 选择器 { 声明 }`；空 = 合规。
 */
function bareLiterals(cssText: string): string[] {
  // 兜底位：`var(` 内层**不含括号**、逗号右侧直到 `)` 是字面量。`[^()]*` 故意不跨层 ——
  // 嵌套写法先被内层匹配抹掉，外层那次匹配看到的是已经抹过的 `var(...)`。
  const fallbackAt = new RegExp(`var\\([^()]*?,\\s*(?:${COLOR_LITERAL.source})\\s*\\)`, 'gi');
  // 反复抹，直到不再变化（三级兜底的 `var(--a, var(--b, #fff))` 需要两轮）。
  let rest = cssText;
  let before = '';
  while (rest !== before) {
    before = rest;
    rest = rest.replace(fallbackAt, 'var(...)');
  }
  /** 命中所在规则体的选择器（`{` 之前那一段）。 */
  const selectorAt = (text: string, index: number): string => {
    const open = text.lastIndexOf('{', index);
    if (open < 0) return '';
    const previousClose = text.lastIndexOf('}', open);
    const start = previousClose + 1;
    return text.slice(start, open).replace(/\s+/g, ' ').trim();
  };
  const hits: string[] = [];
  for (const match of rest.matchAll(COLOR_LITERAL)) {
    const at = match.index ?? 0;
    const selector = selectorAt(rest, at);
    const exempt = BARE_LITERAL_EXEMPTIONS.some(
      (ex) => ex.literal === match[0] && ex.selector === selector,
    );
    if (exempt) continue;
    const close = rest.indexOf('}', at);
    const open = rest.lastIndexOf('{', at);
    const snippet = rest
      .slice(Math.max(open + 1, at - 160), close < 0 ? at + 40 : close)
      .replace(/\s+/g, ' ')
      .trim();
    hits.push(`${match[0]} @ ${selector || '(无选择器)'} { ${snippet} }`);
  }
  return hits;
}

/**
 * 已知的**合法兜底位**字面量（逐字形态）。这些不是豁免：它们本来就在兜底位，判据自动放行。
 *
 * 这里再正向钉一次，是为了防「兜底被连根删掉」——`var(--dsw-alias-state-error-primary)` 少了
 * `, #f25a5a` 时字面量规则反而更绿（没有字面量了），但低代次宿主上整条声明会失效。
 */
const KNOWN_FALLBACK_LITERALS = [
  // 三级兜底：0.1.7-rc.2 之前的宿主缺 menu-surface-fill，缺了会让面板整块透明。
  'var(--dsw-menu-surface-fill, var(--dsw-alias-bg-layer-2, #fff))',
  // #230 已核实与官方值等价（两主题下 tooltip-label 都是 #fff）。
  'var(--dsw-alias-tooltip-label, #fff)',
  // #241：开关轨道 / 两态 thumb。
  'var(--dsw-alias-border-l3, rgba(0, 0, 0, .12))',
  'var(--dsw-alias-label-primary-foreground, #fff)',
  'var(--dsw-alias-switch-thumb, #fff)',
  // #239：状态行与状态点。
  'var(--dsw-static-neutral-bluish-400, #adb2b8)',
  'var(--dsw-alias-state-warn-primary, #f59e0b)',
  'var(--dsw-alias-state-error-primary, #f25a5a)',
] as const;

test('全量：styles.ts 里任何颜色字面量只许出现在 var(--token, …) 的兜底位（#241）', () => {
  assert.deepEqual(
    bareLiterals(css),
    [],
    '颜色字面量只许做兜底值（或落在 §6 登记的豁免清单里）：裸写时宿主换主题它不跟着变，' +
      '而这类缺陷只在一种主题的特定状态下可见（#241 的开关 thumb 就是这样漏掉的）。',
  );
});

test('全量判据自检：兜底位放行、裸值判红、豁免按「值 + 选择器」生效（#241）', () => {
  // 放行：同一个 #fff 放在兜底位是设计的一部分。
  assert.deepEqual(bareLiterals('background: var(--x, #fff);'), [], '兜底位的 #fff 必须放行');
  assert.deepEqual(
    bareLiterals('box-shadow: var(--e, rgba(0, 0, 0, .22));'), [],
    '兜底位的 rgba() 必须放行',
  );
  assert.deepEqual(
    bareLiterals('background: var(--a, var(--b, #fff));'), [],
    '两级嵌套兜底必须放行（0.1.7-rc.2 之前的面板底就是这个形态）',
  );
  // 判红：裸值，无论挂在哪个属性、是否夹在简写里。
  assert.notDeepEqual(bareLiterals('background: #fff;'), [], '裸 #fff 必须判红');
  assert.notDeepEqual(bareLiterals('color: #0f1115;'), [], '裸深色字面量同样判红');
  assert.notDeepEqual(
    bareLiterals('box-shadow: 0 6px 18px rgba(0, 0, 0, .22);'), [],
    '裸 rgba() 必须判红 —— 除非它正落在豁免清单钉住的那个选择器里',
  );
  assert.notDeepEqual(bareLiterals('border: 1px solid hsl(210 10% 50%);'), [], '裸 hsl() 必须判红');
  assert.notDeepEqual(
    bareLiterals('background: var(--x) #fff;'), [],
    'token 与裸值并存时裸值仍判红（别用「前面有 var」蒙混）',
  );
  // 豁免是「值 + 选择器」粒度：把同一个字面量搬到别的规则里必须判红。
  assert.notDeepEqual(
    bareLiterals('.ss-other { color: #8b5cf6; }'), [],
    '把 #8b5cf6 复制到别的规则必须判红（豁免只对 .ss-presence 生效）',
  );
  assert.deepEqual(
    bareLiterals('.ss-presence { display: inline-flex; color: #8b5cf6; }'), [],
    '.ss-presence 里的 #8b5cf6 是登记的插件自有语义色，必须放行',
  );
});

/**
 * 正向断言：两态 thumb 各自取官方 token，且**顺序**与官方一致。
 *
 * 只禁 `#fff` 是不够的：这条缺陷的修法里 `#fff` 恰恰是两态的**兜底值**（浅色主题下两态
 * 本来就都是 `#fff`），禁令抓不到「把 `[aria-checked="false"]` 那条删掉」——删掉之后
 * 未勾选态会落到基础规则的 `label-primary-foreground`，深色主题下变成近黑 #0f1115，
 * 与勾选态同色，正是 issue 描述的缺陷本身。所以这里必须钉住两条声明**都在**。
 *
 * @param cssText - 注入浏览器的那段 CSS（变异自证会传入变异后的文本）。
 */
function assertThumbTokens(cssText: string): void {
  // 基础规则给勾选态（官方 `.thumb { background: var(--dsw-alias-label-primary-foreground) }`）。
  assert.ok(
    ruleBodyOf(cssText, '.ss-toggle-switch::after').includes(
      'background: var(--dsw-alias-label-primary-foreground, #fff)',
    ),
    '.ss-toggle-switch::after 必须取 --dsw-alias-label-primary-foreground（官方 .thumb 的默认值）：' +
      '深色主题下它是 #0f1115（近黑），不是白色（#241）。',
  );
  // 未勾选态由 `[aria-checked="false"]` 覆盖（官方同名规则）。
  const unchecked = ruleBodyOf(cssText, '.ss-toggle-switch[aria-checked="false"]::after');
  assert.ok(
    unchecked.includes('background: var(--dsw-alias-switch-thumb, #fff)'),
    '.ss-toggle-switch[aria-checked="false"]::after 必须取 --dsw-alias-switch-thumb：' +
      '深色主题下它是 #adb2b8（灰）。这条**不能删** —— 删掉后未勾选态会落到基础规则的' +
      'label-primary-foreground，与勾选态同色（#241 的缺陷本体）。',
  );
  // 顺序：基础规则必须先于覆盖规则出现，与官方一致（同权重下后者胜）。
  const baseAt = cssText.indexOf('.ss-toggle-switch::after {');
  const falseAt = cssText.indexOf('.ss-toggle-switch[aria-checked="false"]::after {');
  assert.ok(baseAt >= 0 && falseAt >= 0, '两条 thumb 规则都必须存在');
  assert.ok(
    baseAt < falseAt,
    '顺序必须是「基础规则（勾选态）在前、[aria-checked="false"] 覆盖在后」——' +
      '反了的话未勾选态会被基础规则盖掉，深色主题下两态又同色（#241）。',
  );
  // 轨道：官方用 border-l3（半透明凹槽），不是模块底色 bg-module-platform。
  const track = ruleBodyOf(cssText, '.ss-toggle-switch');
  assert.ok(
    track.includes('background: var(--dsw-alias-border-l3, rgba(0, 0, 0, .12))'),
    '.ss-toggle-switch 的轨道底必须取 --dsw-alias-border-l3（官方 .switch 的凹槽色），' +
      '不是 bg-module-platform（模块面底色，深色下明显更实）。',
  );
  assert.ok(
    !track.includes('--dsw-alias-bg-module-platform'),
    '轨道不得再引用 --dsw-alias-bg-module-platform：官方语义里轨道是凹槽，不是模块面（#241）。',
  );

  // #244：勾选态轨道必须是官方 brand-primary（近黑/近白实心胶囊），不是品牌蓝。
  const checkedTrack = ruleBodyOf(cssText, '.ss-toggle-switch[aria-checked="true"]');
  assert.ok(
    checkedTrack.includes('background: var(--dsw-alias-brand-primary, #0f1115)'),
    '.ss-toggle-switch[aria-checked="true"] 的轨道必须取 --dsw-alias-brand-primary（官方 ' +
      '.switch[aria-checked=\'true\'] 的值）：浅色 #0f1115（近黑）/ 深色 #f9fafb（近白），' +
      '即「黑/白实心胶囊」；不是 #fff 那种白，也不是蓝色（#244）。',
  );
  assert.ok(
    !checkedTrack.includes('--dsw-alias-state-business-primary'),
    '勾选态轨道不得再用 --dsw-alias-state-business-primary：那是品牌蓝（浅色 #4176e6 / ' +
      '深色 #7aaaff），与官方 brand-primary 的黑/白实心胶囊是两种观感，不是配色微差（#244）。',
  );

  // #244：禁用态透明度对齐官方 .5（此前是 .4）。
  const disabled = ruleBodyOf(cssText, '.ss-toggle-switch:disabled');
  assert.ok(
    disabled.includes('opacity: 0.5'),
    '.ss-toggle-switch:disabled 必须是 opacity: 0.5（与官方 .switch:disabled 一致，此前是 .4，#244）。',
  );
}

test('正向：开关 thumb 两态与轨道各自取官方 token，且顺序与官方一致（#241）', () => {
  assertThumbTokens(css);
});

test('正向：兜底位字面量逐字钉住（删掉兜底值必须转红，不能靠「没有字面量了」变绿）', () => {
  for (const form of KNOWN_FALLBACK_LITERALS) {
    assert.ok(
      css.includes(form),
      `兜底写法必须逐字保留：${form}。删掉兜底后低代次宿主上整条声明会失效` +
        '（颜色回落到继承正文色），而那比色差严重得多。',
    );
  }
});

/**
 * #241 的三条变异自证。每一条都先断言锚点命中 —— 锚点没命中等于**什么都没改**，
 * 那种「变异后仍绿」会被误读成「判据有洞」，必须让它自己先红。
 */
test('变异自证：thumb 改回裸 #fff / 删掉未勾选态规则 / 字面量出兜底位，都必须转红（#241）', () => {
  const mutate = (from: string, to: string): string => {
    assert.ok(
      css.includes(from),
      `变异锚点没命中：${from}（styles.ts 的写法变了，这组变异等于没做，别当成判据有洞）`,
    );
    const mutated = css.replace(from, to);
    assert.notEqual(mutated, css, `变异未生效：${from} → ${to}（替换前后相同）`);
    return mutated;
  };

  // (a) thumb 改回裸 #fff：全量字面量规则必须转红（旧判据只查 #adb2b8 三色，抓不到这条）。
  const thumbBare = mutate(
    'background: var(--dsw-alias-label-primary-foreground, #fff); transition: transform',
    'background: #fff; transition: transform',
  );
  assert.throws(
    () => assert.deepEqual(bareLiterals(thumbBare), []),
    '#241 的全量判据抓不到「thumb 改回裸 #fff」—— 那正是 issue 本体',
  );

  // (b) 删掉 `[aria-checked="false"]` 那条：两态同色，正向判据必须转红。
  //     注意这条**不是**字面量问题（删掉后没有任何裸值），所以只有正向判据能抓。
  const falseRuleDeleted = mutate(
    '.ss-toggle-switch[aria-checked="false"]::after { background: var(--dsw-alias-switch-thumb, #fff); }\n',
    '',
  );
  assert.throws(
    () => assertThumbTokens(falseRuleDeleted),
    '#241 的正向判据抓不到「未勾选态规则被删」—— 删掉后两态同色，正是 issue 的缺陷',
  );

  // (b2) 两条 thumb 规则顺序颠倒：同权重下基础规则会盖掉覆盖规则，同样两态同色。
  //     这里是**真的调换位置**（不是改选择器名），否则测的是「规则不存在」而不是「顺序错」。
  const FALSE_RULE = '.ss-toggle-switch[aria-checked="false"]::after { background: var(--dsw-alias-switch-thumb, #fff); }\n';
  const baseBlockStart = css.indexOf('.ss-toggle-switch::after {');
  const baseBlockEnd = css.indexOf('}', baseBlockStart);
  assert.ok(baseBlockStart >= 0 && baseBlockEnd > baseBlockStart, '变异锚点：基础 thumb 规则块必须存在');
  const baseBlock = css.slice(baseBlockStart, baseBlockEnd + 1);
  assert.ok(css.includes(FALSE_RULE), '变异锚点：未勾选态规则必须存在');
  const reversed = mutate(
    baseBlock + '\n' + FALSE_RULE,
    FALSE_RULE + baseBlock,
  );
  assert.throws(
    () => assertThumbTokens(reversed),
    '#241 的顺序判据抓不到「覆盖规则跑到基础规则前面」',
  );

  // (c) 颜色字面量挪出兜底位（单独一条 `background: #fff;`）：全量规则必须转红。
  const literalOutOfFallback = mutate(
    '.ss-toggle-switch[aria-checked="false"]::after { background: var(--dsw-alias-switch-thumb, #fff); }',
    '.ss-toggle-switch[aria-checked="false"]::after { background: #fff; }',
  );
  assert.throws(
    () => assert.deepEqual(bareLiterals(literalOutOfFallback), []),
    '#241 的全量判据抓不到「字面量挪出兜底位」',
  );

  // 兜底被连根删掉（`var(--token, #fff)` → `var(--token)`）：声明在低代次宿主上整条失效。
  // 这不是字面量问题，是 §2/§7「无裸 token」的反向面，由正向判据钉住。
  const fallbackDropped = mutate(
    'background: var(--dsw-alias-label-primary-foreground, #fff); transition: transform',
    'background: var(--dsw-alias-label-primary-foreground); transition: transform',
  );
  assert.throws(
    () => assertThumbTokens(fallbackDropped),
    '#241 的正向判据抓不到「thumb 兜底值被删」',
  );
});
