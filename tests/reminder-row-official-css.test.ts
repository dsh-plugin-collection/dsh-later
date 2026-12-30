/**
 * 到点提醒行与官方 `TurnTriggerNodeView` 的对齐看守（issue #20）。
 *
 * 缺陷本体：`.ss-later-reminder*` 那三条规则当年只抄对了「卡片壳」（边框 / 圆角 /
 * 背景令牌），另外四处是各写各的 ——
 *
 * | # | 官方 | 旧写法 | 用户看得见什么 |
 * |---|---|---|---|
 * | 1 | 常态 `label-tertiary`，悬停才升 `label-secondary`；`.icon { color: inherit }` | 常态写死 hover 档，图标又单独定成 tertiary | 这行永远像被悬停着，且图标与文字不同色 |
 * | 2 | `.root:hover` 换 `turn-trigger-bg-hover` + 100ms 过渡 | 没有任何 hover | 少了「曾是张可展开卡片」的暗示 |
 * | 3 | 时刻靠右（`margin-left:auto`）+ `--dsw-font-xxs-12` | 时刻混在正文里、跟正文字号 | 扫读时找时间更慢，与会话里其它行不一致 |
 * | 4 | `.title` 不设 `line-height`（继承正文） | 硬编 `calc(22px + delta)` | 用户调大正文字号时挤行 |
 *
 * 判据为什么是**纯文本**（与 `dock-official-css` / `styles-ghost-tokens` 同口径）：宿主
 * CSS 不进本仓依赖，theme 包逐代各一份，没有 CSSOM 环境可断言 computed style；能钉住的
 * 就是「插件这一侧写出的声明」。取值口径见 `tests/helpers/css-rules.ts`（注释不算规则、
 * 保留 `@media` 嵌套）。
 *
 * 唯一有意保留的偏离：`border-radius` 带 `20px` 兜底而官方没带 —— #227 的口径，老代次
 * 一个 radius token 都没有，不带兜底就全变直角。本文件把它当**断言**钉住，免得下次被
 * 「对齐官方」顺手抹平。
 *
 * 末尾一组内存变异自证：把每条对齐改回旧写法，对应判据必须当场变红。
 * @module tests/reminder-row-official-css
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cssFrom, parseRules, norm, declOf, type Rule } from './helpers/css-rules.ts';

const styles = readFileSync(new URL('../src/client/styles.ts', import.meta.url), 'utf8');

/** 取某条规则（选择器 + 媒体前导都必须逐字命中）。 */
function ruleOf(rules: Rule[], selector: string, media: string | null): Rule {
  const hits = rules.filter((r) => r.selector === selector && r.media === media);
  assert.equal(hits.length, 1, `选择器 ${selector}（@media ${media}）应有且只有 1 条规则，实到 ${hits.length} 条`);
  const first = hits[0];
  assert.ok(first !== undefined);
  return first;
}

/** 全部判据。`css` 是 {@link cssFrom} 的输出；任何一条不成立就抛。 */
function checkAligned(css: string): void {
  const rules = parseRules(css);

  // 1) 卡片壳：边框 / 圆角（带兜底）/ 背景令牌与官方 `.root` 同值。
  const root = ruleOf(rules, '.ss-later-reminder', null);
  assert.equal(declOf(root.body, 'border'), '0.5px solid var(--dsw-alias-border-l1)');
  assert.equal(declOf(root.body, 'border-radius'), 'var(--dsw-radius-xl, 20px)',
    '圆角必须带 20px 兜底（#227）：官方没带，但老代次一个 radius token 都没有');
  assert.equal(declOf(root.body, 'background'),
    'var(--dsw-alias-turn-trigger-bg, var(--dsw-alias-markdown-code-block))');
  assert.equal(declOf(root.body, 'gap'), '10px');
  assert.equal(declOf(root.body, 'padding'), '12px 16px');

  // 2) 颜色档位：常态是 label-tertiary（官方 `.header`），不是悬停档。
  assert.equal(declOf(root.body, 'color'), 'var(--dsw-alias-label-tertiary)',
    '常态色必须是 label-tertiary：写 label-secondary 等于把这行永久停在官方的悬停态');
  assert.match(declOf(root.body, 'transition') ?? '', /background-color\s+100ms/,
    '过渡与官方 `.root` 同为 100ms background-color');

  // 3) 行高交回继承：官方 `.title` 不设 line-height，硬编 22px 会在大字号下挤行。
  assert.equal(declOf(root.body, 'line-height'), undefined, '卡片壳不该设行高');
  const text = ruleOf(rules, '.ss-later-reminder-text', null);
  assert.equal(declOf(text.body, 'line-height'), undefined,
    '正文行高必须继承：`calc(22px + delta)` 那个写法官方只用在 secondary 档');
  assert.equal(declOf(text.body, 'font-size'), 'var(--dsh-content-font-size, 14px)');
  assert.equal(declOf(text.body, 'flex'), '1');
  assert.equal(declOf(text.body, 'min-width'), '0');
  assert.equal(declOf(text.body, 'overflow-wrap'), 'anywhere');

  // 4) 图标与文字同色（官方 `.icon { color: inherit }`）。
  const icon = ruleOf(rules, '.ss-later-reminder-icon', null);
  assert.equal(declOf(icon.body, 'color'), 'inherit',
    '图标必须 inherit：单独定色就会与正文不同色（官方是 inherit）');

  // 5) 时刻靠右 + 降字号（官方 `.time`）。
  const time = ruleOf(rules, '.ss-later-reminder-time', null);
  assert.equal(declOf(time.body, 'margin-left'), 'auto');
  assert.equal(declOf(time.body, 'font'), 'var(--dsw-font-xxs-12)');
  assert.equal(declOf(time.body, 'color'), 'inherit');
  assert.equal(declOf(time.body, 'flex'), 'none');

  // 6) hover：底与升档都在 `@media (hover: hover)` 里（#228：触屏点完底色残留）。
  const hover = ruleOf(rules, '.ss-later-reminder:hover', 'hover: hover');
  assert.equal(declOf(hover.body, 'background'),
    'var(--dsw-alias-turn-trigger-bg-hover, var(--dsw-alias-interactive-bg-hover))');
  assert.equal(declOf(hover.body, 'color'), 'var(--dsw-alias-label-secondary)');
  assert.equal(
    rules.filter((r) => r.selector === '.ss-later-reminder:hover' && r.media === null).length,
    0,
    'hover 规则不许同时存在顶层版本（否则触屏点按即命中、底色残留）',
  );

  // 7) reduced-motion：关掉过渡（官方同名媒体查询）。
  const reduced = ruleOf(rules, '.ss-later-reminder', 'prefers-reduced-motion: reduce');
  assert.equal(declOf(reduced.body, 'transition'), 'none');
}

test('提醒行的颜色档位、hover、时刻排布与行高全部对齐官方 TurnTriggerNodeView', () => {
  checkAligned(cssFrom(styles));
});

test('变异自证：把四处对齐改回旧写法，对应判据必须变红', () => {
  const base = cssFrom(styles);
  /**
   * 在拼接后的 CSS 上做一次替换。锚点必须**唯一**命中：0 处说明写法已经漂移，
   * ≥2 处说明 `replace` 可能改到别的规则上（第一版就栽在 `.ss-select-chevron`
   * 与本行同形：改错了地方，判据照样绿，等于一次有效变异都没发生）。
   */
  const mutate = (from: string, to: string): string => {
    const hits = base.split(from).length - 1;
    assert.equal(hits, 1, `变异锚点应唯一命中，实到 ${hits} 处：${from}`);
    return base.replace(from, to);
  };
  const mustFail = (css: string, why: string): void => {
    assert.throws(() => checkAligned(css), undefined, why);
  };

  // 1) 常态色退回悬停档
  mustFail(
    mutate(
      'code-block)); color: var(--dsw-alias-label-tertiary); transition:',
      'code-block)); color: var(--dsw-alias-label-secondary); transition:',
    ),
    '抓不到「常态色写回 label-secondary」',
  );
  // 2) 图标重新单独定色
  mustFail(
    mutate('.ss-later-reminder-icon { display: inline-flex; flex: none; color: inherit; }',
      '.ss-later-reminder-icon { display: inline-flex; flex: none; color: var(--dsw-alias-label-tertiary); }'),
    '抓不到「图标脱离 inherit」',
  );
  // 3) hover 挪出媒体查询
  mustFail(
    mutate(
      '@media (hover: hover) { .ss-later-reminder:hover { background: var(--dsw-alias-turn-trigger-bg-hover, var(--dsw-alias-interactive-bg-hover)); color: var(--dsw-alias-label-secondary); } }',
      '.ss-later-reminder:hover { background: var(--dsw-alias-turn-trigger-bg-hover, var(--dsw-alias-interactive-bg-hover)); color: var(--dsw-alias-label-secondary); }',
    ),
    '抓不到「hover 规则被挪出 @media (hover: hover)」',
  );
  // 4) 时刻不再靠右
  mustFail(
    mutate('margin-left: auto; color: inherit; font: var(--dsw-font-xxs-12);', 'color: inherit; font: var(--dsw-font-xxs-12);'),
    '抓不到「时刻丢掉 margin-left: auto」',
  );
  // 5) 行高被硬编回去
  mustFail(
    mutate(
      '.ss-later-reminder-text { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: var(--dsh-content-font-size, 14px); }',
      '.ss-later-reminder-text { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: var(--dsh-content-font-size, 14px); line-height: calc(22px + var(--dsh-content-font-delta, 0px)); }',
    ),
    '抓不到「正文行高被硬编回 22px」',
  );
  // 6) 圆角兜底被「对齐官方」抹平
  mustFail(
    mutate('border-radius: var(--dsw-radius-xl, 20px)', 'border-radius: var(--dsw-radius-xl)'),
    '抓不到「圆角兜底被抹平」（老代次会变直角）',
  );
});

test('注释不是规则：就地注释里写出旧写法不算改到', () => {
  // 本文件上方与 styles.ts 的注释都提到 `label-secondary` / 22px 等旧值；提取口径必须
  // 把它们剥掉，否则「注释里提到过就算绿」。
  const css = cssFrom(styles);
  assert.doesNotMatch(css, /\/\*/, '剥注释后不该还剩注释定界符');
  const rules = parseRules(css);
  const root = rules.find((r) => r.selector === '.ss-later-reminder' && r.media === null);
  assert.ok(root !== undefined);
  assert.equal(norm(root.body).includes('label-secondary'), false,
    '卡片壳的常态色不得是 label-secondary（注释里的旧值不该混进规则体）');
});
