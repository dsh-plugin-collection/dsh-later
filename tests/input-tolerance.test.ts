/**
 * 输入的**拼法宽容度**：全角标点/数字、大小写、小数逗号。
 *
 * ## 这条在防什么
 *
 * 这三类都不是"额外功能"，而是同一句输入的另一种拼法。用户看不出区别，因为我们
 * 在错误提示里列的示例是半角小写；于是失败时他只会觉得"我打的和你写的一模一样"：
 *
 *  - `＋30m`（全角加号，从文档里复制过来）→ 「无法识别的时间格式」
 *  - `２０２７－０８－２１ １５：３２`（中文输入法全程全角）→ 同上
 *  - `Tomorrow 9am` / `MORGEN 9 UHR`（句首大写）→ 同上，而提示里就写着 `tomorrow`
 *  - `+1,5h`（逗号当小数点，德语/俄语/法语的习惯）→ 同上，而同一位用户写
 *    `in 1,5 Stunden` 却能过 —— 同一数量级的两条路径不对称
 *
 * ## 判据的边界（同样重要）
 *
 * 归一化只折算**语法用到的字符**，不能全文重写：`/later +30m 注意Ａ股` 的正文必须
 * 原样发出去。所以下面同时钉住「正文里的全角字母/中文逗号不被改」。
 * @module tests/input-tolerance
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput } from '../lib/commands.js';

const NOW = Date.parse('2026-10-13T06:00:00.000Z');
const TZ = 'Asia/Shanghai';

/** 解析，返回结果。 */
function run(spec: string, locale = 'zh'): any {
  return parseScheduleInput(spec, NOW, TZ, undefined, { advancedSyntax: true, locale } as any);
}

test('全角标点/数字：全角加号、连字符、数字、冒号都按半角处理', () => {
  // 全角加号（U+FF0B）
  assert.equal(run('＋30m 开会').ok, true, '全角加号应等价于半角');
  // 全角数字 + 全角连字符 + 全角冒号：中文输入法全程全角
  const fullWidth = run('２０２７－０８－２１ １５：３２ 开会');
  assert.equal(fullWidth.ok, true, `全程全角应能解析：${fullWidth.ok ? '' : fullWidth.error}`);
  assert.equal(fullWidth.targets[0].at.date, '2027-08-21');
  assert.equal(fullWidth.targets[0].at.time, '15:32:00');
  // 破折号（U+2014）：中文输入法长按减号常出这个
  assert.equal(run('2027—08—21 15:32 开会').ok, true, '破折号应等价于连字符');
});

test('大小写：词表里的日词大小写不敏感', () => {
  // 句首大写、全大写、以及语音输入常见的混合写法。
  for (const spec of ['Tomorrow 9am 开会', 'TOMORROW 9AM 开会', 'tOmOrRoW 9am 开会']) {
    const parsed = run(spec, 'en');
    assert.equal(parsed.ok, true, `en 的「${spec}」应能解析：${parsed.ok ? '' : parsed.error}`);
    assert.equal(parsed.targets[0].at.date, '2026-10-14');
  }
  const german = run('MORGEN 9 UHR 开会', 'de');
    assert.equal(german.ok, true, `de 的 MORGEN 应能解析：${german.ok ? '' : german.error}`);
  assert.equal(german.targets[0].at.time, '09:00:00');
});

test('小数逗号：拉丁时长与「in N 单位」两条路径等价', () => {
  // 同一数量级（1.5 小时）在两条路径上必须给同一个值，否则就是"看起来支持小数、
  // 换个写法就不支持"的不对称。
  assert.equal(run('+1,5h 开会').targets[0].afterSeconds, 5400);
  assert.equal(run('+1.5h 开会').targets[0].afterSeconds, 5400);
  assert.equal(run('in 1,5 Stunden 开会', 'de').targets[0].afterSeconds, 5400);
  assert.equal(run('in 1.5 Stunden 开会', 'de').targets[0].afterSeconds, 5400);
  // 天数同理（小数天会拆成"整天 + 瞬时尾巴"）。
  assert.equal(run('+1,5d 开会').targets[0].afterSeconds, 129600);
});

test('归一只折算语法字符，正文必须原样保留', () => {
  // 全角字母 `Ａ` 在正文里不该被折成 `A`；中文逗号 `，` 不该被折成 `,`。
  assert.equal(run('+30m 注意Ａ股 开会').content, '注意Ａ股 开会');
  assert.equal(run('+30m 记住，明天再说').content, '记住，明天再说');
});
