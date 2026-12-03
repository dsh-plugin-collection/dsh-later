/**
 * 相对时长的**收尾词**必须被吃干净，否则正文被污染。
 *
 * ## 这条在防什么
 *
 * 中文相对时长的正则曾写成 `\s*(?:之)?后?` —— 「后」是可选的，又没有分支吃「以后」。
 * 于是 `1天以后 开会` 解析成「1 天后」，而 `以后 开会` 整段落进正文：
 *
 *   1天以后 开会  →  after=86400，content="以后 开会"
 *
 * 更糟的是 `commands.ts` 的文档注释（`parseScheduleInput` 的写法列表）**一直**把
 * `1天以后` 列为支持写法 —— 注释承诺、实现半吞，用户拿到的是写着「以后」的提醒。
 * 同形状还有日语/繁体的 `30分後`（`後` 掉进正文）。
 *
 * 判据两层：
 *  1. **收尾词被吃掉**：`后`/`後`/`以后`/`之后`/`之後` 之后正文必须干净；
 *  2. **只吃收尾词本身**：`30分钟后面` 的「面」、`以后再说` 的「再说」属于正文，
 *     不能被顺手吞掉 —— 放宽匹配不能以"多吃正文"为代价。
 * @module tests/relative-suffix-content
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput } from '../lib/commands.js';

/** 固定「现在」：2026-10-13 14:00 上海。 */
const NOW = Date.parse('2026-10-13T06:00:00.000Z');
const TZ = 'Asia/Shanghai';

/** 解析一句「时间 + 内容」，返回 `{ seconds, content }`；失败返回 undefined。 */
function relative(spec: string): { seconds: number; content: string } | undefined {
  const result = parseScheduleInput(spec, NOW, TZ);
  if (!result.ok) return undefined;
  const target = (result as any).targets[0];
  if (target.kind !== 'after') return undefined;
  return { seconds: target.afterSeconds, content: (result as any).content };
}

test('收尾词：后 / 後 / 以后 / 之后 / 之後 都被吃干净', () => {
  const cases = [
    ['30分钟后 开会', 1800],
    ['30分後 开会', 1800],
    ['1天以后 开会', 86400],
    ['半小时之后 开会', 1800],
    ['两小时以後 开会', 7200],
    // 不带收尾词也照旧成立（既有行为）。
    ['30分钟 开会', 1800],
  ];
  for (const [spec, expected] of cases as Array<[string, number]>) {
    const parsed = relative(spec);
    assert.ok(parsed !== undefined, `「${spec}」应当解析成功`);
    assert.equal(parsed.seconds, expected, `「${spec}」的时长`);
    assert.equal(parsed.content, '开会', `「${spec}」的正文必须干净：实际 ${JSON.stringify(parsed.content)}`);
  }
});

test('收尾词：只吃收尾词本身，正文多一个字都不吞', () => {
  // 「面」「再说」「处理」都是正文，不该因为放宽收尾词匹配而被吃掉。
  const cases = [
    ['30分钟后面 开会', '面 开会'],
    ['30分钟以后再说 开会', '再说 开会'],
    ['3天后处理 开会', '处理 开会'],
  ];
  for (const [spec, expected] of cases as Array<[string, string]>) {
    assert.equal(relative(spec)?.content, expected, `「${spec}」的正文应是 ${JSON.stringify(expected)}`);
  }
});

test('收尾词：次数后缀仍接在收尾词之后（`半小时后×3`）', () => {
  const result = parseScheduleInput('半小时后×3 开会', NOW, TZ);
  assert.equal(result.ok, true);
  assert.equal((result as any).targets.length, 3, '应当展开成 3 条');
  assert.equal((result as any).content, '开会');
});

test('收尾词：日本语「時」与「後」的组合不被误吃', () => {
  // 「明日9時」是时刻写法、「30分後」是相对时长，两个机制互不干扰。
  const result = parseScheduleInput('30分後 开会', NOW, TZ);
  assert.equal(result.ok, true);
  assert.equal((result as any).content, '开会');
});
