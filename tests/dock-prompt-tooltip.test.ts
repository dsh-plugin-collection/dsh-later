/**
 * dock 正文的悬停全文：走官方 `Tooltip`，且**只在被省略号裁掉时**才弹。
 *
 * ## 为什么改（本文件守的东西）
 *
 * 正文 span 原先挂的是原生 `title={text}`（commit 3ff0f9a 留下）。三个问题：
 *  1. **不是 DSH 的气泡**：原生 title 由操作系统画，颜色/圆角/延迟/可否钉住全不受控，
 *     而同一个 dock 里另外 7 处动作按钮用的是 `Tooltip`（官方 `Tooltip.module.css`
 *     `.bubble`）→ 同一块浮层里两种气泡，观感明显不是一族。
 *  2. **与宿主不一致**：宿主 `QueueDock` 的正文 span **没有** title（`css.preview` +
 *     `renderFactorySlot` 直出）；它全仓 6 处 title 全是文件名 / 禁用原因 / 发送中这类
 *     短标签，正文一处都没有。
 *  3. **无条件弹**：即使行没被裁出省略号，一停鼠标就甩一整块全文。
 *
 * 官方对「只有被裁才值得露全文」这件事有现成的判据：
 * `Tooltip({ onlyWhenClipped })` —— `if (onlyWhenClipped && !clipped(el)) return`。
 * 官方自己在两处这么用：`ui-chat/StatsPills.tsx` 的 `FULL_READING_TOOLTIP`
 * （`{ side:'top', portal:true, delayMs:200, onlyWhenClipped:true }`）与
 * `ui-agent-team/TeamBoard.tsx` 的 `task.subject` / owner。
 *
 * ## 为什么 label 不能直接给 `text`
 *
 * 官方文案是**折叠空白后**的正文：`facts: { collapseWhitespace, trimWhitespace }`。
 * 直接给原文等于让气泡里出现原文的换行与连续空格（`Tooltip.module.css` 是
 * `white-space: pre-line`，换行会真的换行）。这里做同一套归一。
 *
 * ## 跨代次代价（必须记账，别当成没发生）
 *
 * `onlyWhenClipped` 是 0.2.2 代才有的 prop。逐代实测（`/home/wujue/dsh-versions` 各代
 * `dsh-web-frontend` shell + `dsh-client-ui-primitives` 的 `lib/index.js`/`lib/types`）：
 * ≤ `0.2.1-rc.4` 一律**没有**，`0.2.2-alpha.2` 起一律有。旧代次的 `Tooltip` 只解构
 * 已知字段（0.1.7-rc.1 实测 `function Tooltip({ label, side, align, delayMs, gap,
 * disabled, portal, maxWidth, children }` —— 没有 rest），多传的键被静默忽略、不漏到
 * DOM，于是那一档退化成「每行悬停都弹全文」。**仍比原生 title 好**（至少是官方气泡、
 * 延迟 500ms、portal 1100），但不是新版行为。所以走 spread，与 `portal` 同一套理由
 * （老代次上直接写会在编译期失败）。
 *
 * @module tests/dock-prompt-tooltip
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const component = readFileSync(new URL('../src/client/components/ScheduleDock.tsx', import.meta.url), 'utf8');
const compat = readFileSync(new URL('../src/client/primitives-compat.ts', import.meta.url), 'utf8');

/** 从 marker 切到下一个 `anchor` 之前；断言切片存在且不短（本仓有过静默切空的教训）。 */
function sliceBetween(marker: string, anchor: string | null, label: string, min = 120): string {
  const start = component.indexOf(marker);
  assert.notEqual(start, -1, `找不到 ${label} 的起点（marker 失配？）`);
  const rest = component.slice(start + marker.length);
  const end = anchor === null ? rest.length : rest.indexOf(anchor);
  assert.notEqual(end, -1, `${label} 的终点锚失配：${anchor}`);
  const body = rest.slice(0, end);
  assert.ok(body.length >= min, `${label} 切片只有 ${body.length} 字符，疑似被静默切空`);
  return body;
}

const prompt = sliceBetween('function DockPrompt({', '\n/* ==========', 'DockPrompt');

test('原生 title 已撤：正文不再挂 title={text}', () => {
  // 反向守卫：这条正是本次改动撤掉的东西。它若复活，说明有人又回到「操作系统画气泡」。
  assert.doesNotMatch(prompt, /title=\{text\}/,
    '正文 span 不得再挂原生 title（那是本次要修掉的观感问题）');
  assert.doesNotMatch(prompt, /title=\{|\.title\b/, 'DockPrompt 内不该再有任何原生 title');
});

test('全文走官方 Tooltip，参数与官方「被裁才弹」那一档同构', () => {
  assert.match(prompt, /<Tooltip\b/, '正文的悬停提示必须是 primitives 的 Tooltip');
  // 官方 FULL_READING_TOOLTIP 的取值：side top + portal + onlyWhenClipped。
  // delayMs 官方给 200（它的上下文计量条），这里给 500 —— 与同一 dock 里另外 7 处
  // 动作按钮一致（宿主 QueueDock 也是 500）；同一浮层里两档延迟反而更像手滑。
  assert.match(prompt, /side="top"/, '正文在输入框上方，气泡应朝上（side top）与官方全文提示一致');
  assert.match(prompt, /delayMs=\{500\}/, '延迟与同一 dock 的其它 Tooltip 对齐（宿主 QueueDock 同值）');
  // `onlyWhenClipped` 本身**不在调用点上**出现，而是在兼容层常量里 —— 这正是「老代次
  // 没这个 prop 时编译不过」的规避方式。所以这条断言分两段：调用点用常量，常量带键。
  assert.match(prompt, /\{\.\.\.tooltipClippedProps\}/,
    'onlyWhenClipped 必须经兼容层 spread 传（老代次没这个 prop，直接写在类型上就编译不过）');
  assert.match(prompt, /\{\.\.\.tooltipPortalProps\}/, 'portal 经兼容层打开（与既有 7 处同一条路径）');
});

test('气泡文案是归一后的正文，不是原文（否则 pre-line 会真的换行）', () => {
  assert.match(prompt, /collapseWhitespace|replace\(/,
    'label 必须折叠空白：Tooltip.module.css 是 white-space:pre-line，原文的换行会真的换行');
  assert.match(prompt, /const label = /, '归一结果单独命名，避免在两个地方各算一遍');
});

test('兼容层新增 onlyWhenClipped 的 spread 常量，并写明跨代次代价', () => {
  assert.match(compat, /export const tooltipClippedProps/,
    '兼容层要有 tooltipClippedProps（与 tooltipPortalProps 同形）');
  // 常量必须是**可空**的 `{ onlyWhenClipped?: true }`：老代次上这个键根本不存在，
  // 类型上写成必填会让「这只是一个 prop」的错觉重新回来。
  assert.match(compat, /tooltipClippedProps: \{ onlyWhenClipped\?: true \}/,
    'onlyWhenClipped 常量必须声明成可选');
  // 老代次的 Tooltip 没有 rest，多传的键被静默忽略 —— 这句必须写在注释里，
  // 否则后人会以为「传了就生效」。
  assert.match(compat, /0\.2\.2/, '注释必须写明这个 prop 从哪一代开始有');
});

test('宿主对照：QueueDock 的正文本来就没有 title（我们改的是朝向宿主，不是背离）', () => {
  // 这条不做文件断言（宿主源码不在本仓），只在上面注释里留证；此处守的是：
  // 我们的正文 span 不得新增任何「原生 title 兜底」的第二条路径。
  assert.doesNotMatch(prompt, /title=/, '连兜底的原生 title 也不要：有 Tooltip 就够了');
});
