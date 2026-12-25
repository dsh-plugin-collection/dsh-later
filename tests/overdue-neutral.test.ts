/**
 * 长轮次等待期间的 overdue 呈现：中性等待，不再渲染成 error 红。
 *
 * 回归背景：dsh-later 的 due 投递走 followup + waitForIdle；常驻长轮次保持 turn 打开，
 * 提醒会持续处于 "到点但未发送"。旧样式把该状态标成 error 红色并在 tooltip 写"已到期"，
 * 把正常等待误报成故障。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const styles = readFileSync(new URL('../src/client/styles.ts', import.meta.url), 'utf8');
const locales = readFileSync(new URL('../src/client/locales/ui.ts', import.meta.url), 'utf8');

test('overdue 样式使用中性 secondary 色，不再使用 error-primary', () => {
  for (const line of styles.split('\n')) {
    if (!line.includes('data-state="overdue"')) continue;
    assert.doesNotMatch(line, /error-primary|#f25a5a/, `overdue 行不得用错误红：${line}`);
  }
  assert.match(styles, /'\.ss-presence\[data-state="overdue"\] \{ color: var\(--dsw-alias-label-secondary\); \}'/);
  assert.match(
    styles,
    /'\.ss-hover-status\[data-state="overdue"\] \.ss-hover-status-dot \{ color: var\(--dsw-alias-label-secondary, #adb2b8\); \}'/,
  );
  assert.match(styles, /'\.ss-dot\.overdue \{ background: var\(--dsw-alias-label-secondary\); \}'/);
});

test('overdue 文案表述为等待当前长轮次/会话空闲，而非失败或已到期', () => {
  assert.match(locales, /presenceOverdueTooltip: '[^']*当前长轮次或会话空闲[^']*'/);
  assert.match(locales, /presenceOverdueTooltip: '[^']*current long turn or an idle session[^']*'/);
  assert.doesNotMatch(locales, /presenceOverdueTooltip: '[^']*已到期[^']*'/);
  assert.match(locales, /relPhraseOverdue: '待发送'/);
  assert.match(locales, /relPhraseOverdue: 'waiting to send'/);
});
