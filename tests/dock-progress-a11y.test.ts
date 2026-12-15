/**
 * 进度条的无障碍播报契约（本轮新增）。
 *
 * 为什么单开一个文件：dock 里每行都有一根 `role="progressbar"`，而这块此前
 * `grep progressbar tests/` **零命中** —— 几何有锁（`bar-geometry.test.ts`），
 * 播报侧一条都没有。三条性质一旦回退，**代码看不出来、截屏也看不出来**，
 * 只有开读屏器的人会撞上：
 *
 *  1. **`aria-label` 必须逐行不同**。旧实现传全局的 `t('panelTitle')`
 *     （"定时提醒"），N 行连读 N 遍一模一样的名字，用户无从判断念的是哪一条。
 *  2. **未走完时不得报 100**。`Math.round(0.995 * 100)` = 100，而 `ratio < 1`
 *     表示这条还在排队（overdue 时正是「已到点、等会话空闲」）。读屏器念
 *     "100" 会被当成已完成 —— 与事实相反。官方 `Progress.tsx` 因此钳到
 *     `100 - 10**-decimals`。
 *  3. **`aria-valuetext` 要带行内那句人话**（倒计时 /「即将发送」/「已暂停」），
 *     否则「满格但未送出」与「已送达」在播报上无法区分。
 *
 * 断言是**源码级**的（与仓库既有 client 测试同风格，不引 DOM/渲染库）：
 * 用纯函数 `ariaValueNow` 做行为断言，用 aria 块做形状断言。
 * @module tests/dock-progress-a11y
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const component = readFileSync(
  new URL('../src/client/components/ScheduleDock.tsx', import.meta.url), 'utf8',
);
const ui = readFileSync(
  new URL('../src/client/locales/ui.ts', import.meta.url), 'utf8',
);

/**
 * 剥掉注释再断言。
 *
 * 本仓踩过这个坑（见 `docs/notes/dock-alignment.md` §8 第 6 条）：源码级正则断言
 * 直接跑在原文上时，**注释里的同名字符串会提前命中**。本轮实例：aria 块上方那段
 * 注释里正好写着 `role="progressbar"`，于是 `indexOf` 命中注释、把紧随其后的
 * `MultiBar` 调用点当成 aria 块，valuetext 断言便以"不存在"的方式失败。
 */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

const code = stripComments(component);

/**
 * 取 aria 属性所在的 JSX 块：从 `role="progressbar"` 到该元素闭合的 `>`。
 *
 * 注意**不能**截到 `aria-label` 就停 —— 属性顺序是 `aria-valuenow` →
 * `aria-valuetext` → `aria-label`，截到 label 会把 valuetext 整段丢掉，
 * 于是「valuetext 存在」这条断言会以"不存在"的方式失败（本轮踩过）。
 */
function ariaBlock(source: string): string {
  const start = source.indexOf('role="progressbar"');
  assert.notEqual(start, -1, '找不到 role="progressbar"，aria 块被删了？');
  const open = source.indexOf('>', start);
  assert.notEqual(open, -1, 'progressbar 元素的起始标签没有闭合');
  return source.slice(start, open);
}

/**
 * 复刻 `ariaValueNow` 的语义（只用于行为断言）。
 *
 * 直接从源码把函数抠出来跑，而不是在测试里重写一遍 —— 后者会与实现漂移，
 * 那种"绿"是自证。做法：截 `function ariaValueNow` 到下一个顶格声明，交给 Function。
 */
function loadAriaValueNow(): (ratio: number) => string {
  const start = component.indexOf('function ariaValueNow(');
  assert.notEqual(start, -1, '找不到 ariaValueNow —— 满格钳制的落点被删了？');
  const rest = component.slice(start);
  const end = rest.indexOf('\n}\n');
  assert.notEqual(end, -1, 'ariaValueNow 没有正常闭合');
  /* 源码是 TS：把 `: number` / `: string` 这类返回与参数注解剥掉再交给 Function。
     只剥本函数里出现的那两种（形参 `ratio: number`、返回 `: string`），
     不写通用 TS→JS 转换器（那是另一种"重写一遍"，会与源码漂移）。 */
  const body = rest.slice(0, end + 2)
    .replace('function ariaValueNow(ratio: number): string {', 'function ariaValueNow(ratio) {')
    .replace(/const clamp[^;]*;/g, (m) => m);
  /* eslint-disable-next-line no-new-func -- 见上面注释：跑真实现，不复制语义 */
  return new Function(`${body}; return ariaValueNow`)() as (ratio: number) => string;
}

const ariaValueNow = loadAriaValueNow();

test('aria-label 逐行唯一：不再传全局 panelTitle', () => {
  /* 旧写法是 `aria-label={t('panelTitle')}` —— 同一 dock 里 N 行同名。
     这条断言锁死"回退到全局名"这个具体形态，而非泛泛禁中文。 */
  const block = ariaBlock(code);
  assert.ok(!/panelTitle/.test(block), 'aria-label 又用回了全局 panelTitle（N 行同名）');
  assert.ok(/aria-label={label}/.test(block), 'aria-label 应绑定逐行传入的 label');
});

test('调用点确实拼出了「时间 + 正文」的逐行 label', () => {
  /* label 的来源：行内已有的 formatHhmm(epoch) 与 item.prompt。 */
  assert.ok(/label=\{`\$\{formatHhmm\(epoch, detectTimeZone\(\)\)\} \$\{item\.prompt\}`\}/.test(code),
    'label 不再是「时间 + 正文」，逐行唯一性失去保证');
});

test('aria-valuetext 存在，且取行内倒计时人话', () => {
  const block = ariaBlock(code);
  assert.ok(/aria-valuetext=/.test(block), 'aria-valuetext 缺失：读屏器只会念百分比');
  assert.ok(/progressText\(t, ariaValueNow\(totalRatio\), valueText\)/.test(block),
    'aria-valuetext 没有带上行内那句人话（valueText）');
  /* valueText 的来源必须是行内已有的 countdownText，不是另算一套。 */
  assert.ok(/valueText={countdownText}/.test(code),
    'valueText 没接 on countdownText —— 播报与视觉会各说一套');
});

test('未走完时永不报 100（官方钳制，本轮的行为核心）', () => {
  /* 逐一验边界：这是旧实现最实质的错，且肉眼完全看不出来。 */
  assert.equal(ariaValueNow(0.995), '99.5', '0.995 必须钳到 99.5，不能四舍五入成 100');
  assert.equal(ariaValueNow(0.9999), '99.9', '越接近 1 越要压住，上限是 99.9');
  assert.equal(ariaValueNow(0.999999), '99.9', '含浮点误差也必须仍被钳住');
  assert.equal(ariaValueNow(1), '100.0', '走完（ratio === 1）才允许 100');
  assert.equal(ariaValueNow(1.2), '100.0', '超过 1 的事件应被钳到 100，不报 120');
});

test('其余边界：0、负值、NaN 都不产生异常读数', () => {
  assert.equal(ariaValueNow(0), '0.0', '刚建好的任务应报 0.0');
  assert.equal(ariaValueNow(-0.5), '0.0', '负比例钳到 0，不报负数');
  assert.equal(ariaValueNow(Number.NaN), '0.0', 'NaN 退化为 0，不抛也不报 NaN');
});

test('播报文案走字典：新增 progressElapsed 在 zh 与 en 都在', () => {
  /* 硬编码中文会被 i18n 门禁拦下（本轮实测被拦过一次）。这条锁住"走字典"这件事。 */
  assert.equal(ui.split('progressElapsed').length - 1, 2,
    'progressElapsed 应在 zh 与 en 两份字典各出现一次');
  assert.ok(/progressElapsed: '已过 \{percent\}%，'/.test(ui), 'zh 词条形状变了');
  /* 组件侧不得再出现裸中文百分比句。 */
  assert.ok(!/已过 \$\{/.test(code), '组件里又硬编码了「已过 ${…}」');
});
