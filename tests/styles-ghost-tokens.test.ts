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
