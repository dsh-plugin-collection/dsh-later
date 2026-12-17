/**
 * `docs/README.md` 索引 ↔ `docs/ui/` 编号页的双向守卫。
 *
 * ## 为什么需要它
 *
 * `docs/ui/` 的编号页（09–41）是设计过程的对照预览，CHANGELOG 与契约按编号引用
 * （`docs/ui/38`、`docs/ui/41`），但索引一度只登记了 4 篇 md：33 篇 HTML 从首页
 * 永远找不到。2026-12 那轮补索引时先是一条 WIP stash（只登记了 30–37），后来才
 * 补全——补全本身没有守卫的话，下一篇编号页入库时照样会漏登记，索引再次漂移。
 *
 * 与 `tests/docs-architecture-tree.test.ts` 同一思路：判据不是另一份手写清单，
 * 而是**文件系统的实际内容**。两个方向各钉一条：
 *
 *  1. **不漏**：`docs/ui/` 顶层每个 `.md` / `.html` 都在 README 里以 `./ui/<名>` 出现；
 *  2. **不坏**：README 里每个 `./ui/…` 链接都对应磁盘上真实存在的顶层文件
 *     （搬走 / 改名 / 手误都会红）。
 *
 * `screenshots/` 与 `.png` 不在判据内：它们是插图素材，不是「要登记的文档」。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const uiDir = path.join(repoRoot, 'docs', 'ui');
const readmePath = path.join(repoRoot, 'docs', 'README.md');

/** `docs/ui/` 顶层要登记的文档（md + html；screenshots/ 与 png 不算）。 */
function indexedFiles(): string[] {
  return readdirSync(uiDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(md|html)$/.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

/** README 里指向 `docs/ui/` 顶层的全部链接名。 */
function linkedNames(readme: string): string[] {
  return [...readme.matchAll(/\]\(\.\/ui\/([^)\s]+)\)/g)].map((m) => m[1] as string);
}

/** 两条判据抽成函数，供末尾的内存变异自证复用。 */
function checkIndex(readme: string): void {
  const files = indexedFiles();
  assert.ok(files.length > 0, 'docs/ui/ 下应至少有一篇编号页');

  // ① 不漏：每篇文档都要在 README 里以链接出现。
  const linked = new Set(linkedNames(readme));
  const missing = files.filter((name) => !linked.has(name));
  assert.deepEqual(
    missing,
    [],
    `docs/README.md 缺这些编号页的链接：${missing.join('、')}——` +
      '索引按「新增编号页必须登记到对应分组」的约定维护，漏登记就等于从首页消失',
  );

  // ② 不坏：每个链接都指向真实存在的顶层文件。
  const onDisk = new Set(files);
  const dead = [...linked].filter((name) => !onDisk.has(name));
  assert.deepEqual(
    dead,
    [],
    `docs/README.md 里有链接指向不存在的顶层文档：${dead.join('、')}——` +
      '搬走 / 改名 / 手误都会让读者点空；screenshots/ 下的素材不走这条判据',
  );
}

test('docs/ui 编号页全部登记进 docs/README.md，且链接不指空', () => {
  checkIndex(readFileSync(readmePath, 'utf8'));
});

test('变异自证：漏登记一条或链错一个名字，判据必须变红', () => {
  const readme = readFileSync(readmePath, 'utf8');
  const files = indexedFiles();

  // ① 删掉某一篇的链接（这里取编号最大的那页），「不漏」判据必须抓到。
  const last = files[files.length - 1] as string;
  const withoutLink = readme.replace(new RegExp(`\\]\\(\\./ui/${last.replace(/\./g, '\\.')}\\)`), '](#)');
  assert.notEqual(withoutLink, readme, '变异锚点没命中：README 的写法变了');
  assert.throws(() => checkIndex(withoutLink), '漏登记一篇编号页时判据必须红');

  // ② 把一个链接改到不存在的名字上，「不坏」判据必须抓到。
  const deadLink = readme.replace(new RegExp(`(\\]\\(\\./ui/)[^)]+(\\))`), '$1does-not-exist.html$2');
  assert.notEqual(deadLink, readme, '变异锚点没命中');
  assert.throws(() => checkIndex(deadLink), '链接指空时判据必须红');
});