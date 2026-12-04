/**
 * 文档守卫：`docs/architecture.md` 的目录树必须与 `src/` 的实际文件集合一一对应。
 *
 * ## 这条守卫挡的是哪一种事故（不是"防手滑"）
 *
 * `docs/architecture.md` 是「改代码前先看」的第一入口。它漂了不会报错，只会让人按着
 * 一份不存在的结构读代码：本次架构评审（2026-12-03）核对时，树列了约 30 行模块，
 * 而 `src/` 当时已有 **89 个源文件**（`node --test` 里 `sourceFiles()` 的实测口径：
 * 81 个 `.ts` + 7 个 `.tsx` + 1 个 `.d.ts`）——表里的 `runtime-registry.ts`、
 * `ownership-store.ts`、`due.ts`、`expiry-sweeper.ts`、`projection-registration.ts`、
 * `locales/` 与 `presence/` 两组整目录**都不在树上**。
 * 三种读者各自付出代价：新人以为找不到的那个模块不存在；维护者按树去改一处早已被拆走的
 * 逻辑；评审拿树当"模块清单"把已经上线的模块漏掉。**文档的错和代码的错一样要有人负责**，
 * 但文档没有编译期。
 *
 * 所以这里把"树 == `src/`"变成一条可执行的断言。它挡的不是某个具体缺陷，是**漂移本身**：
 * 谁新增/删除/改名一个源文件而没动树，这条就红，并在消息里点名是哪个文件。
 *
 * ## 为什么"读源码文本 + 正则"在这里是正当用法（而不是又一个脆弱守卫）
 *
 * 本仓有几十条同类结构性断言，其中一部分确实脆弱（钉住措辞、钉住行号）。这一条不同：
 *  - 被断言的东西**本来就是文本**。目录树没有 AST、没有类型、没有运行期表现，它的全部
 *    语义就是"哪些路径被写进了这份文档"；
 *  - 判据是**文件系统的实际内容**，不是另一份手写清单。所以它不会因为"代码重构"而误红，
 *    只会在文档与磁盘不一致时红 —— 而那正是缺陷本身；
 *  - 对比面是**全集**而不是抽样：每个 `.ts` / `.tsx`（含 `.d.ts`）都必须被提到，树上也不许
 *    出现磁盘上没有的路径。两个方向都查，才挡得住"加了新文件没补树"与"删了模块没删树"。
 *
 * ## 提取口径（都是踩出来的，改之前先读）
 *
 *  - 只认 `## 目录结构` 这一节的**围栏代码块**。整篇扫会把正文里作为说明出现的
 *    `src/client/styles.ts`、`src/locales/locale-id.ts` 也算进"树"，于是断言对树上缺的行
 *    失明（正文提到过就"绿"），这正是最容易被误以为通过的形态；
 *  - 路径一律写成**仓库相对**的 `src/…`。树里只写文件名的话，`index.ts`（`src/` 与
 *    `src/locales/` 各一个）与 `strings.ts`（`src/` 与 `src/client/` 各一个）无法消歧，
 *    "提到了"会变成"同名文件随便挑一个就算"；
 *  - 认 `.d.ts`：`src/client/runtime-augment.d.ts` 是真实的类型面文件，与 `.ts` 同属源文件
 *    集合，正则不能把它排除；
 *  - 分组标题必须还在。树的价值一半在"按职责分组"，塌回一张平铺清单会失去可读性，
 *    而"文件齐了但结构塌了"不该算通过。
 * @module tests/docs-architecture-tree
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARCH_DOC = 'docs/architecture.md';
const TREE_HEADING = '## 目录结构';

/** 递归列出 `src/` 下的源文件（`.ts` / `.tsx`，含 `.d.ts`），返回仓库相对 POSIX 路径。 */
function sourceFiles(dir = 'src'): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(path.join(repoRoot, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...sourceFiles(rel));
    else if (/\.tsx?$/.test(entry.name)) out.push(rel);
  }
  return out.sort();
}

/** 取 `## 目录结构` 之后、下一个二级标题之前的**围栏代码块**正文；形状不符就明确失败。 */
function treeBlock(doc: string): string {
  const start = doc.indexOf(TREE_HEADING);
  assert.notEqual(start, -1, `architecture.md 缺少「${TREE_HEADING}」一节：目录树只能靠人猜了`);
  const rest = doc.slice(start + TREE_HEADING.length);
  const fenceStart = rest.indexOf('```');
  assert.notEqual(fenceStart, -1, `${TREE_HEADING} 一节里没有围栏代码块`);
  const fenceBody = rest.slice(fenceStart + 3);
  const fenceEnd = fenceBody.indexOf('\n```');
  assert.notEqual(fenceEnd, -1, `${TREE_HEADING} 一节的代码块没有闭合`);
  return fenceBody.slice(0, fenceEnd);
}

/**
 * 树里出现的 `src/…` 路径集合。
 *
 * 正则要求**仓库相对**且以 `.ts` / `.tsx` 结尾：`.d.ts` 落在 `.ts` 上，不必单列。
 * 末尾排除 `,`、`、`、`)` 等收尾字符，避免把标点带进路径。
 */
function mentionedPaths(block: string): string[] {
  return [...new Set(block.match(/src\/[A-Za-z0-9_./-]+\.tsx?/g) ?? [])].sort();
}

/** 树必须保留的职责分组（措辞可微调，但组不能消失或合并成平铺清单）。 */
const REQUIRED_GROUPS = [
  '宿主入口',
  '领域与调度',
  '存储与索引',
  '跨代兼容',
  '客户端',
  '语言资源',
];

const doc = readFileSync(path.join(repoRoot, ARCH_DOC), 'utf8');
const block = treeBlock(doc);
const mentioned = mentionedPaths(block);

test('目录树里出现的每个 src 路径都真实存在（不许画不存在的模块）', () => {
  const known = new Set(sourceFiles());
  const ghosts = mentioned.filter((rel) => !known.has(rel));
  assert.deepEqual(
    ghosts,
    [],
    `architecture.md 的目录树提到了磁盘上没有的路径：\n  ${ghosts.join('\n  ')}\n` +
      '要么把它从树上删掉，要么先把文件补上——树不能描述一个不存在的结构',
  );
});

test('src 下每个源文件都在目录树里被提到（新增/改名必须同步树）', () => {
  const covered = new Set(mentioned);
  const missing = sourceFiles().filter((rel) => !covered.has(rel));
  assert.deepEqual(
    missing,
    [],
    `architecture.md 的目录树漏了 ${missing.length} 个源文件：\n  ${missing.join('\n  ')}\n` +
      '补树时按职责分组，不要平铺；每个文件给一句话职责',
  );
});

test('目录树仍按职责分组（六个分组标题一个都不能少）', () => {
  const gone = REQUIRED_GROUPS.filter((group) => !block.includes(group));
  assert.deepEqual(
    gone,
    [],
    `目录树丢了分组标题：${gone.join('、')}。文件齐了但塌成平铺清单同样会失去可读性`,
  );
});

test('提取器不是空转：它真的解析出了几乎全部源文件', () => {
  // 判据失效的形态是"正则匹配不到东西 → 两个方向都空 → 永远绿"。
  // 下限**故意不写具体数字**：源文件数会随代码增长而变，写死它就变成第二个会漂的事实源。
  // 这里只要求"看起来是个完整的 src/"（远超十几个文件），再核对三个必须能消歧的探针。
  const actual = sourceFiles().length;
  assert.ok(actual > 40, `只数到 ${actual} 个源文件，src/ 明显不完整`);
  assert.ok(mentioned.length >= actual - 4, `只从树里解析出 ${mentioned.length} 个路径（实际 ${actual}）`);
  for (const probe of ['src/index.ts', 'src/client/index.tsx', 'src/client/runtime-augment.d.ts']) {
    assert.ok(mentioned.includes(probe), `树里必须出现 ${probe}（同名文件靠完整路径消歧）`);
  }
});

test('反向自证：从树里删掉一行，漏报必须立刻出现（防判据恒真）', () => {
  const probe = 'src/ownership-store.ts';
  assert.ok(mentioned.includes(probe), `自证依赖树里有 ${probe}`);
  // 在内存里删掉那一行，不改磁盘：与 client-class-guard 的反向自证同一手法。
  const stripped = block
    .split('\n')
    .filter((line) => !line.includes(probe))
    .join('\n');
  assert.notEqual(stripped, block, `没从树里删掉 ${probe}，自证无效`);
  const stillCovered = new Set(mentionedPaths(stripped));
  const missing = sourceFiles().filter((rel) => !stillCovered.has(rel));
  assert.ok(missing.includes(probe), `删了 ${probe} 那行却抓不到 → 这条守卫是摆设`);
});
