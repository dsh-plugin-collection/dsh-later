/**
 * 繁体中文与时段词（GitHub issue #16）：解析器的**词典化**验收。
 *
 * ## 这个文件在测什么
 *
 * issue #16 报的四个现象，根因都是同一个：旧文法把字形变体复制进正则，
 * `normalizeInput()` 只折全角标点，于是
 *
 *   明天10點 續訂      → 无法识别（`點` 不在 `[点时時]` 里）
 *   30分鐘後 提醒我    → 成功但正文变成 `鐘後 提醒我`（`分钟?` 只吃到 `分`）
 *   後天9點 提醒我     → 无法识别（`後天` 不在日词表里）
 *   2小時後            → 无法识别（`小時` 不在单位表里）
 *
 * 现在写法变体住在词典里（`time-words.ts` 的 `forms`），扫描做最长匹配
 * （`分鐘` 是一个完整词条，`分` 抢不到），正文从**原文**切（归一化只用于匹配）。
 * 本文件把 issue 里的每一行输入钉成断言，外加两类新行为：
 *
 *  1. **时段词**（`早上/上午/下午/晚上`）：`明天下午3点` → 15:00；
 *     与 24 小时制打架（`下午15点`）报「数值无效」而不是猜。
 *  2. **正文保真**：`落後檢查` / `鐘聲響起` / 全角字母都原样保留——
 *     归一化改的是匹配视图，不是正文。
 *
 * 语言隔离的边界快照在 `tests/locale-isolation-scope.test.ts`（时段词与汉字
 * 时刻同侧：任何界面语言下都认）。
 * @module tests/traditional-chinese-time
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput, parseScheduleSpec } from '../lib/commands.js';

/** issue #16 的复现点：2026-12-21 10:29（台北）。 */
const NOW = Date.parse('2026-12-21T10:29:00+08:00');
const TZ = 'Asia/Taipei';

/** 解析一句「时间 + 内容」，返回 `{ at?, after?, content }` 或错误文本。 */
function parse(spec: string): { at?: string; time?: string; after?: number; content?: string; error?: string } {
  const result = parseScheduleInput(spec, NOW, TZ);
  if (!result.ok) return { error: result.error };
  const target = result.targets[0];
  if (target.kind === 'at') return { at: target.at.date, time: target.at.time.slice(0, 5), content: result.content };
  return { after: target.afterSeconds, content: result.content };
}

// ── 1. issue #16 的逐行验收 ──────────────────────────────────────────────────

test('繁体时刻与日词：issue #16 表格里的每一行', () => {
  assert.deepEqual(parse('明天10點 續訂'), { at: '2026-12-22', time: '10:00', content: '續訂' });
  assert.deepEqual(parse('明天10點10分 續訂'), { at: '2026-12-22', time: '10:10', content: '續訂' });
  assert.deepEqual(parse('後天9點 提醒我'), { at: '2026-12-23', time: '09:00', content: '提醒我' });
  assert.equal(parse('2小時後 喝水').after, 2 * 3600);
  // 旧 bug 的现场：`分钟?` 只吃到 `分`，`鐘後` 掉进正文。
  assert.deepEqual(parse('30分鐘後 提醒我'), { after: 1800, content: '提醒我' });
});

test('繁体单位与数词：大後天 / 兩小時 / 半小時 / 鐘頭 / 週', () => {
  assert.deepEqual(parse('大後天10點 打卡'), { at: '2026-12-24', time: '10:00', content: '打卡' });
  assert.equal(parse('兩小時後 喝水').after, 2 * 3600);
  assert.equal(parse('半小時後 喝水').after, 1800);
  assert.equal(parse('一個鐘頭後 喝水').after, 3600);
  assert.equal(parse('2週後 喝水').after, 2 * 604800);
  assert.equal(parse('十點半 開會').time, '10:30');
});

test('繁体时刻的残片同样收口：`30分鐘 30秒` 不静默进正文', () => {
  const result = parseScheduleInput('30分鐘 30秒 喝水', NOW, TZ);
  assert.equal(result.ok, false);
  assert.match(result.ok ? '' : result.error, /没有生效/);
});

// ── 2. 时段词 ────────────────────────────────────────────────────────────────

test('时段词：上午/下午/晚上 与 12 小时制折叠', () => {
  assert.deepEqual(parse('明天下午3点 喝水'), { at: '2026-12-22', time: '15:00', content: '喝水' });
  // NOW 是 10:29：当天 20:30 还没过，不顺延。
  assert.deepEqual(parse('晚上8点半 喝水'), { at: '2026-12-21', time: '20:30', content: '喝水' });
  // 当天 09:00 已过 → 按既有规则顺延到明天。
  assert.deepEqual(parse('上午9点 喝水'), { at: '2026-12-22', time: '09:00', content: '喝水' });
  assert.deepEqual(parse('早上7點 喝水'), { at: '2026-12-22', time: '07:00', content: '喝水' });
  // 12 点两边都是 12:00（中午），不是 0 点。
  assert.equal(parse('下午12点 喝水').time, '12:00');
  assert.equal(parse('晚上12點 喝水').time, '12:00');
});

test('时段词与 24 小时制打架时报「数值无效」，不猜', () => {
  const result = parseScheduleInput('下午15点 喝水', NOW, TZ);
  assert.equal(result.ok, false);
  assert.match(result.ok ? '' : result.error, /数值无效/);
});

test('时段词没有钟点时不猜默认时间', () => {
  const result = parseScheduleInput('明天下午 喝水', NOW, TZ);
  assert.equal(result.ok, false);
});

// ── 3. 正文保真：归一化只动匹配视图 ──────────────────────────────────────────

test('正文原样保留：繁体字、全角字母、全角数字都不被改写', () => {
  assert.equal(parse('明天10點 落後檢查').content, '落後檢查');
  assert.equal(parse('30分鐘後 鐘聲響起').content, '鐘聲響起');
  assert.equal(parse('３０分鐘後 喝水').after, 1800);
  assert.equal(parseScheduleInput('+30m 注意Ａ股 喝水', NOW, TZ).ok &&
    (parseScheduleInput('+30m 注意Ａ股 喝水', NOW, TZ) as { content?: string }).content, '注意Ａ股 喝水');
});

// ── 4. 兼容入口与序列 ────────────────────────────────────────────────────────

test('parseScheduleSpec（GUI 单次通道）同样吃繁体', () => {
  const at = parseScheduleSpec('明天10點', NOW, TZ);
  assert.equal(at.ok, true);
  if (at.ok && at.kind === 'at') {
    assert.equal(at.at.date, '2026-12-22');
    assert.equal(at.at.time, '10:00:00');
  }
  const after = parseScheduleSpec('30分鐘後', NOW, TZ);
  assert.equal(after.ok, true);
  if (after.ok && after.kind === 'after') assert.equal(after.afterSeconds, 1800);
});

test('繁体锚点序列：`明天10點+1h` 展开成两个时刻', () => {
  const result = parseScheduleInput('明天10點+1h 打卡', NOW, TZ);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.targets.length, 2);
  assert.equal(result.targets[0].kind === 'at' && result.targets[0].at.time.slice(0, 5), '10:00');
  assert.equal(result.targets[1].kind === 'at' && result.targets[1].at.time.slice(0, 5), '11:00');
});

test('日语 `明日9時` 与繁体走同一条路径（ja 复用中文词典）', () => {
  const result = parseScheduleInput('明日9時 喝水', NOW, TZ);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.targets[0].kind === 'at' && result.targets[0].at.date, '2026-12-22');
  assert.equal(result.targets[0].kind === 'at' && result.targets[0].at.time.slice(0, 5), '09:00');
});