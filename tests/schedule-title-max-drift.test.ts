/**
 * `SCHEDULE_TITLE_MAX` 与上游 `MAX_TITLE_LENGTH` 的漂移看守。
 *
 * 背景：这个常量**不能** import 上游（0.1.2 / 0.1.5 两代没有 `MAX_TITLE_LENGTH` 导出，
 * 直接 import 会让整条插件在那一代加载失败），所以本仓自持一份。自持的风险是悄悄分家：
 * 上游改了值、插件还按旧的截断，用户看到的是「标题莫名被砍」或「超长标题炸 control」。
 *
 * 判据两头都查：
 *  1. 本地值必须是 120（改动这个数要有意识地改，不是顺手）；
 *  2. 若已装的 `@deepseek-ai/dsh-schedule` 导出了 `MAX_TITLE_LENGTH`，两者必须相等；
 *     该导出缺席（老代次）时跳过第 2 条，不算失败。
 * @module tests/schedule-title-max-drift
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

/** 与上游对齐的上限值。 */
const EXPECTED = 120;

test('SCHEDULE_TITLE_MAX 是 120（本仓自持的那一份）', async () => {
  const mod = await import('../lib/schedule-compat.js');
  assert.equal(mod.SCHEDULE_TITLE_MAX, EXPECTED);
});

test('与已装上游的 MAX_TITLE_LENGTH 同值（该导出缺席时跳过）', async () => {
  const upstream = await import('@deepseek-ai/dsh-schedule').catch(() => undefined);
  const value = (upstream as Record<string, unknown> | undefined)?.['MAX_TITLE_LENGTH'];
  if (typeof value !== 'number') {
    // 老代次（0.1.2 / 0.1.5）没有这个导出，正是本仓自持的理由。
    console.log('上游这一代没有 MAX_TITLE_LENGTH 导出，跳过同值检查');
    return;
  }
  assert.equal(value, EXPECTED, '上游 MAX_TITLE_LENGTH 与本仓 SCHEDULE_TITLE_MAX 分家了：改截断阈值前先确认上游那一代的口径');
});
