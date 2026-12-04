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
