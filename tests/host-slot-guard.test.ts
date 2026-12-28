/**
 * 宿主插槽接入的两条硬规则（issue #19 事故后的静态门禁）。
 *
 * ## 防的是什么
 *
 * 1. **负 priority 影子注册**：往宿主 keyed / single 槽（如 `conversation.chat.node`）
 *    注册 priority < 0 的条目会把官方 priority-0 整行挤掉。官方行里声明的子槽
 *    （`conversation.chat.user-actions`）随之失去出口，注册在里面的第三方按钮
 *    （dsh-rewind 的 ↶）静默消失——issue #19 问题一。
 * 2. **直接改写 `entry.component`**：装饰官方条目只允许走 `entry-overlay.ts`
 *    （它同时管「只包 priority 0」「晚到补包」「别的插件又包一层时置 inactive」
 *    「卸载还原」）。散落在业务代码里的 `entry.component = …` 体会绕过这些约束，
 *    也会让 A/B 包两层时互相覆盖——重演 dsh-rewind#93 的互抢。
 *
 * 另附一条轻量断言：气泡标记与提醒行的控制器必须经由 `entry-overlay`，不自己
 * `slots.register` 目标槽。
 *
 * 这些规则成文在 AGENTS.md「宿主插槽与消息 source 的接入规则」。
 * @module tests/host-slot-guard
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** 递归列出 `src/client` 下的 ts/tsx（字典也扫；纯文本不会撞上代码模式）。 */
function clientFiles(dir = 'src/client', out: string[] = []): string[] {
  const abs = path.join(repoRoot, dir);
  for (const entry of readdirSync(abs, { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) clientFiles(rel, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(rel);
  }
  return out;
}

/** 去掉块注释与行注释后再扫，避免文档里举反例的 `priority: -10` 被当成代码。 */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

test('客户端源码不得对宿主插槽用负 priority 做影子注册', () => {
  const hits: string[] = [];
  for (const file of clientFiles()) {
    const text = stripComments(readFileSync(path.join(repoRoot, file), 'utf8'));
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? '';
      if (/priority\s*[:=]\s*-\s*\d/.test(line)
        || /\b[A-Z_]*PRIORITY[A-Z_]*\s*=\s*-\s*\d/.test(line)
        || /shadow/i.test(line) && /priority/i.test(line) && /-\s*\d/.test(line)) {
        hits.push(`${file}:${i + 1}: ${line.trim().slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(
    hits,
    [],
    '发现负 priority 影子注册：请改用加法出口，或用 entry-overlay 包住官方 priority-0 条目（规则见 AGENTS.md）',
  );
});

test('只允许 entry-overlay 改写插槽条目的 component', () => {
  const hits: string[] = [];
  for (const file of clientFiles()) {
    const text = stripComments(readFileSync(path.join(repoRoot, file), 'utf8'));
    if (!/\.component\s*=[^=]/.test(text)) continue;
    if (file === 'src/client/entry-overlay.ts') continue;
    const line = text.split('\n').findIndex((l) => /\.component\s*=[^=]/.test(l));
    hits.push(`${file}:${line + 1}`);
  }
  assert.deepEqual(
    hits,
    [],
    '包装官方条目只能走 src/client/entry-overlay.ts（它负责只包 priority 0、叠加、还原）',
  );
});

test('气泡标记与提醒行控制器经由 entry-overlay，不自己对 conversation.chat.node 注册/改写', () => {
  for (const file of ['src/client/marker-controller.ts', 'src/client/reminder-row-controller.ts']) {
    const src = stripComments(readFileSync(path.join(repoRoot, file), 'utf8'));
    assert.match(src, /installEntryOverlay\(/, `${file} 必须使用 entry-overlay`);
    assert.doesNotMatch(src, /slots\.register\(/, `${file} 不应自己 register 目标槽（刷新探针由 entry-overlay 管）`);
    assert.doesNotMatch(src, /\.component\s*=[^=]/, `${file} 不应直接改写 entry.component`);
  }
});
