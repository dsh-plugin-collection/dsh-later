/**
 * 时刻后面的**残片**必须报错，不能静默变成正文。
 *
 * ## 这条在防什么
 *
 * 相对时长那条路径有边界检查（`[0-9a-z]` 紧跟时间写法就拒），而**绝对时刻**那条没有。
 * 于是这些输入被"成功"解析成一条内容被污染的提醒：
 *
 *   15:32:10 开会     →  15:32，正文 ":10 开会"
 *   9点30分30秒 开会   →  09:30，正文 "30秒 开会"
 *   15:32pm 开会      →  15:32，正文 "pm 开会"
 *
 * 用户以为排了 15:32:10，实际收到的是 15:32 加一条写着 ":10" 的乱码提醒。
 * `DANGLING_TIME_RE` 原本只认 `*`/`x`/`+`/`..` 四种残片（相对时长那条路径的漏洞），
 * 绝对时刻的这几种漏在外面。现在按「时间写法后面还跟着一段没被吃掉的东西」统一收口。
 *
 * ## 判据的边界（刻意保守）
 *
 * 只拦**看起来就是时间残片**的形状（冒号+数字、`NN分/NN秒`、裸 am/pm 标记）。
 * 正文里合法出现 `x`、省略号、单个数字的写法**不受影响** —— 误杀正文比漏拦残片更贵：
 * `/later +90s x`（正文就叫 "x"）是既有用例，必须继续通过。
 * @module tests/dangling-time-fragment
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput } from '../lib/commands.js';

const NOW = Date.parse('2026-10-13T06:00:00.000Z');
const TZ = 'Asia/Shanghai';

/** 解析，返回 `{ ok, content, error }`。 */
function run(spec: string): any {
  return parseScheduleInput(spec, NOW, TZ);
}

test('残片：时刻后面的时间碎片一律报「没有生效」，不静默进正文', () => {
  const cases = ['15:32:10 开会', '15:32pm 开会', '9点30分30秒 开会', '15:32 '+'：10 开会'];
  for (const spec of cases) {
    const result = run(spec);
    assert.equal(result.ok, false, `「${spec}」应被拒，实际正文 ${JSON.stringify(result.ok ? result.content : '')}`);
    assert.match(result.error, /没有生效/, `「${spec}」应报残片，实际：${result.ok ? '' : result.error}`);
  }
});

test('残片：正文里合法出现的字符不受影响（不误杀）', () => {
  // 这些都是既有行为，新守卫不能把它们判红。`x` / 省略号 / 单个数字都是正常正文。
  const ok = [
    ['+90s x 开会', 'x 开会'],
    ['15:32 x 开会', 'x 开会'],
    ['+1h … 记得带伞', '… 记得带伞'],
    ['+30m 喝水', '喝水'],
    ['9点30分 开会', '开会'],
    ['15:32 开会', '开会'],
  ];
  for (const [spec, expected] of ok as Array<[string, string]>) {
    const result = run(spec);
    assert.equal(result.ok, true, `「${spec}」应当解析成功：${result.ok ? '' : result.error}`);
    assert.equal(result.content, expected, `「${spec}」的正文`);
  }
});

test('残片：既有四种收口形状仍然收口（回归）', () => {
  // `*3` / `x3` / `+数字` / `..数字` 是原来就拦住的四种，新正则不能把它们放走。
  for (const spec of ['+1h*3号楼 开会', '+1h+15:32 开会', '+1h..3h 开会']) {
    const result = run(spec);
    assert.equal(result.ok, false, `「${spec}」应被拒`);
    assert.match(result.error, /没有生效/);
  }
});

test('残片：序列/锚点序列本身不受影响（`+` 是合法分隔符）', () => {
  const chained = run('15:32+16:32 开会');
  assert.equal(chained.ok, true, '`+` 后接时刻是合法序列，不该被当成残片');
  assert.equal(chained.targets.length, 2);
});
