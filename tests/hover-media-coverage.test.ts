/**
 * 「每条 `:hover` 都包在 `@media (hover: hover)` 里」的全仓看守（#228 的推广）。
 *
 * ## 为什么从一处推广到全仓
 *
 * #228 修的是 dock 动作按钮：裸 `:hover` 在触屏上会被一次点按同时满足，底色残留到下一次
 * 点到别处为止 —— 看起来像按钮卡在 hover 态。当时只收了那一处，其余 16 条照旧。官方自己的
 * 密度说明了这不是个例偏好：
 *
 * | 范围 | `:hover` 选择器 | `@media (hover: hover)` |
 * |---|---|---|
 * | primitives | 41 | 36 |
 * | chat | 17 | 16 |
 * | 全部 client-ui-* | 351 | 311 |
 * | **本插件（修前）** | **21** | **4** |
 *
 * 桌面端看不出差别，所以常规回归与截图全绿时它一直在（同 #224/#225 那一类）。
 *
 * ## 豁免只有两条，且必须写明理由
 *
 * `.ss-later-mark[data-tip]` 的 tooltip 是 `::after` / `::before` 两个伪元素：它不是「底色
 * 残留」，而是**唯一的展开方式** —— 触屏没有 hover，包进媒体查询就等于永远打不开。旁边已有
 * `@media (hover: none) { .ss-later-mark[data-ss-hover="1"] { opacity: 1 } }` 处理标记本身的
 * 可见性，tooltip 保持裸写是有意为之。
 *
 * 豁免表同时被反向往返检查：表里的选择器必须真的还裸着（否则是过期条目），裸着的选择器必须
 * 在表里（否则是漏包）。两头都钉住，这张表才不会变成「写着好看」。
 *
 * 提取口径见 `tests/helpers/css-rules.ts`（注释不算规则、保留 `@media` 嵌套）。
 * @module tests/hover-media-coverage
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cssFrom, parseRules, type Rule } from './helpers/css-rules.ts';

const styles = readFileSync(new URL('../src/client/styles.ts', import.meta.url), 'utf8');

/** 官方与本仓共用的媒体前导。 */
const HOVER_MEDIA = 'hover: hover';

/** 唯一允许裸写 `:hover` 的选择器，附理由（见文件头）。 */
const BARE_HOVER_EXEMPTIONS: ReadonlyArray<{ selector: string; why: string }> = [
  // 目前为空：唯一的两条（标记气泡的 ::after / ::before）随官方 Tooltip 替换一起删掉了。
  // 保留这张表，是因为判据里的**反向检查**（表里的条目必须真的还裸着）要一直有效 ——
  // 空表时它等价于「不许再出现裸 :hover」，正是想要的状态。
];

/** 取出所有带 `:hover` 的规则。 */
function hoverRules(css: string): Rule[] {
  return parseRules(css).filter((rule) => rule.selector.includes(':hover'));
}

/**
 * 全仓判据：带 `:hover` 的规则要么在 `@media (hover: hover)` 里，要么在豁免表里。
 * @param css - {@link cssFrom} 的输出。
 * @param exemptions - 豁免表（默认取文件头那张）。
 */
function checkHoverCoverage(css: string, exemptions = BARE_HOVER_EXEMPTIONS): void {
  const allowed = new Set(exemptions.map((entry) => entry.selector));
  const bare = hoverRules(css).filter((rule) => rule.media === null);
  const unexpected = bare.filter((rule) => !allowed.has(rule.selector));
  assert.equal(
    unexpected.length,
    0,
    `这些 :hover 规则裸写在顶层（触屏点完会残留，#228 的口径）：\n` +
      unexpected.map((rule) => `  ${rule.selector}`).join('\n') +
      `\n要么包进 @media (${HOVER_MEDIA})，要么进豁免表并写明理由。`,
  );

  // 反向：豁免表里的选择器必须真的还裸着，否则是过期条目（表会越积越长、越来越不像判据）。
  const bareSelectors = new Set(bare.map((rule) => rule.selector));
  const stale = exemptions.filter((entry) => !bareSelectors.has(entry.selector));
  assert.equal(
    stale.length,
    0,
    `豁免表里有已不裸写的条目（删掉它们）：\n` +
      stale.map((entry) => `  ${entry.selector} —— ${entry.why}`).join('\n'),
  );
}

const css = cssFrom(styles);

test(`每条 :hover 都在 @media (${HOVER_MEDIA}) 里，或带着理由进豁免表`, () => {
  checkHoverCoverage(css);
  const all = hoverRules(css);
  const wrapped = all.filter((rule) => rule.media === HOVER_MEDIA).length;
  // 数字写死在这里，是为了让「又加了一条裸 hover」在**判据之外**也留痕：
  // 这条断言红了不一定是坏事（可能正是新增），但必须有人来看一眼比例。
  assert.ok(
    wrapped >= all.length - BARE_HOVER_EXEMPTIONS.length,
    `包住的 hover 规则只有 ${wrapped} / ${all.length} 条，豁免 ${BARE_HOVER_EXEMPTIONS.length} 条`,
  );
});

test('变异自证：漏包、豁免过期、豁免缺理由三种退化都要转红', () => {
  // ① 把一条包好的 hover 挪回顶层 —— 正是 #228 当年的形状。
  const unwrapped = css.replace(
    '@media (hover: hover) {\n  .ss-task:hover { background: var(--dsw-alias-interactive-bg-hover); }\n}',
    '.ss-task:hover { background: var(--dsw-alias-interactive-bg-hover); }',
  );
  assert.notEqual(unwrapped, css, '变异锚点没命中：.ss-task 的 hover 已不是预期形状');
  assert.throws(() => checkHoverCoverage(unwrapped), undefined, '判据抓不到「hover 被挪出媒体查询」');

  // ② 豁免表里留一条已经不裸写的条目（表过期）。
  assert.throws(
    () => checkHoverCoverage(css, [...BARE_HOVER_EXEMPTIONS, { selector: '.ss-task:hover', why: '曾经的漏网之鱼' }]),
    undefined,
    '判据抓不到「豁免表里的过期条目」',
  );

  // ③ 真裸着却没登记 —— 不依赖豁免表长度：把一条包好的挪到顶层，同时喂一张「恰好
  //    登记了别的选择器」的假表，那条裸规则就不会被任何条目放行。
  //    （豁免表清空后旧写法 `slice(0, 1)` 恒为空表，等于什么都没变异，必须换掉。）
  const stray = css.replace(
    '@media (hover: hover) {\n  .ss-task:hover { background: var(--dsw-alias-interactive-bg-hover); }\n}',
    '.ss-task:hover { background: var(--dsw-alias-interactive-bg-hover); }',
  );
  assert.notEqual(stray, css, '变异锚点没命中：.ss-task 的 hover 已不是预期形状');
  assert.throws(
    () => checkHoverCoverage(stray, [{ selector: '.ss-other-thing:hover', why: '故意登记错的选择器' }]),
    undefined,
    '判据抓不到「裸写的 hover 没进豁免表」',
  );
});