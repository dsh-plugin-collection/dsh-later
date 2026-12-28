/**
 * `scripts/ui-matrix/` 的口径契约（issue #95 之后补的 UI 面）。
 *
 * 这条链只在"有窗口的机器"上跑得起来（要 playwright、要真内核树），所以它能被 CI 覆盖的
 * 只有**纯逻辑**：启动器形态判定、模块回退清单补写、矩阵页渲染、以及"采集件不许静态依赖
 * playwright"这条结构约束。真 GUI 的三处判据由 `npm run verify:ui` 在现场产出。
 * @module tests/ui-matrix-harness
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyLauncher,
  createInstance,
  ensureModuleFallbackManifest,
  instanceSummary,
} from '../scripts/ui-matrix/instance.mjs';
import { buildEvidenceManifest, renderMatrixHtml } from '../scripts/ui-matrix/run.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

test('classifyLauncher：软链指 JS → node；实体 shell 脚本 → 直接执行（混用会 SyntaxError）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ui-launcher-'));
  // ① 软链（npm 树的形态）
  const jsTarget = join(dir, 'bin.js');
  writeFileSync(jsTarget, '#!/usr/bin/env node\nconsole.log("ok");\n');
  const link = join(dir, 'dsh-link');
  symlinkSync(jsTarget, link);
  assert.equal(classifyLauncher(link), 'node');

  // ② 实体 shell 脚本（pnpm 树的形态）—— 这就是把 `node .bin/dsh` 喂出
  //    `SyntaxError: Invalid or unexpected token` 的那份文件
  const shell = join(dir, 'dsh-sh');
  writeFileSync(shell, '#!/bin/sh\n# Resolve $0 through symlinks so basedir is the shim\'s real directory.\nexec node "$basedir/../x/bin.js" "$@"\n');
  chmodSync(shell, 0o755);
  assert.equal(classifyLauncher(shell), 'exec');

  // ③ 实体 JS（少见）
  const js = join(dir, 'dsh-js');
  writeFileSync(js, '#!/usr/bin/env node\nconsole.log(1);\n');
  assert.equal(classifyLauncher(js), 'node');

  // ④ 没有
  assert.equal(classifyLauncher(join(dir, 'nope')), 'missing');
});

test('ensureModuleFallbackManifest：补 `<dsh 包>/node_modules/package.json`，已有则不动', () => {
  const root0 = mkdtempSync(join(tmpdir(), 'ui-tree-'));
  const pkgDir = join(root0, 'node_modules', '@deepseek-ai', 'dsh');
  mkdirSync(pkgDir, { recursive: true });
  writeFileSync(join(pkgDir, 'package.json'), '{"name":"@deepseek-ai/dsh"}\n');

  assert.equal(ensureModuleFallbackManifest(root0), true, '第一次应补上');
  const manifest = join(pkgDir, 'node_modules', 'package.json');
  assert.equal(readFileSync(manifest, 'utf8').trim(), '{}', '占位清单是合法的空对象');
  assert.equal(ensureModuleFallbackManifest(root0), false, '第二次不应重复写');
});

test('renderMatrixHtml：成功的行给图 + 四处判据，失败的行说明原因（不假装截到了）', () => {
  const html = renderMatrixHtml([
    {
      version: '0.2.1-rc.2', ok: true, buttonFound: true, dockRows: 5, panelOpened: true, badges: 2, errors: [],
      shots: {
        composer: '/tmp/x/0.2.1-rc.2-1-composer.png',
        dock: '/tmp/x/0.2.1-rc.2-2-dock.png',
        panel: '/tmp/x/0.2.1-rc.2-3-panel.png',
        badge: '/tmp/x/0.2.1-rc.2-4-badge-PASS.png',
      },
    },
    { version: '0.0.9-rc.1', ok: false, error: '版本树不存在：/x/0.0.9-rc.1' },
  ], { pluginVersion: '1.7.0' });
  assert.match(html, /0\.2\.1-rc\.2-2-dock\.png/, '成功的行必须引用截图');
  assert.match(html, /0\.2\.1-rc\.2-4-badge-PASS\.png/, 'badge 那张也必须进矩阵页');
  assert.match(html, /按钮：在　dock 行：5　面板：打开　侧栏 badge：2　控制台错误：0　警告：0/);
  assert.match(html, /未能启动：版本树不存在/);
  assert.match(html, /（未截到）/, '失败的行不能伪造图片格');
  assert.match(html, /1\.7\.0/);
});

/**
 * 表头与格数必须一致。
 *
 * 这条是补的：`badge` 那一面进判据、进 manifest、进每行格子都做了，唯独**没进表头** ——
 * 于是矩阵页上第四张图挂在一个没有列名的格里，读者看到的表是「4 列表头 + 5 列数据」。
 * 原来的测试只断言「哪些图/文字出现」，不断言列数；而只要判据在长新面，这类漏改就会重演。
 * 所以按结构断言：表头列数 === 每行格数，且 badge 必须在表头里。
 */
test('renderMatrixHtml：表头列数与每行格数一致（badge 不能只进格子不进表头）', () => {
  const html = renderMatrixHtml([
    {
      version: '0.2.1-rc.2', ok: true, buttonFound: true, dockRows: 5, panelOpened: true, badges: 2, errors: [],
      shots: {
        composer: '/tmp/x/a.png', dock: '/tmp/x/b.png', panel: '/tmp/x/c.png', badge: '/tmp/x/d.png',
      },
    },
  ], { pluginVersion: '1.7.0' });
  // 不用正则切 HTML（`</tr>` 里的斜杠会把字面量的 flags 弄崩），按标记定位即可。
  // 从 `<thead>` 之后开始切：`<thead>` 自己以 `<th` 开头，算进去会多一节。
  const headStart = html.indexOf('<thead>');
  const headEnd = html.indexOf('</thead>');
  const head = html.slice(headStart, headEnd).replace('<thead>', '');
  const headCells = head.split('<th').length - 1;
  const bodyStart = html.indexOf('<tbody>');
  const firstRowEnd = html.indexOf('</tr>', bodyStart);
  const firstRow = html.slice(bodyStart, firstRowEnd);
  const rowCells = firstRow.split('<td').length - 1 + firstRow.split('<th').length - 1;
  assert.equal(rowCells, headCells, `表头 ${headCells} 列、数据行 ${rowCells} 列，二者必须相等`);
  assert.match(head, /侧栏 badge/, 'badge 是判据的一面，表头必须给它一列');
});

/**
 * badge 此前**根本不在判据里**：它在 4 个代次整块不出现，矩阵仍然 `exit 0`。
 * 这条把"badge 为 0 就是不通过"钉死。结论只有一份（rowVerdict），HTML / manifest /
 * 退出码都走它——同一个结论算两次就一定会漂成两个结论，这次就是退出码那侧漏的。
 */
test('rowVerdict：badge 为 0 就是不通过，哪怕其余三面全好', async () => {
  const { rowVerdict } = await import('../scripts/ui-matrix/run.mjs');
  const base = { version: '0.2.1-rc.2', ok: true, buttonFound: true, dockRows: 5, panelOpened: true, errors: [] };

  assert.equal(rowVerdict({ ...base, badges: 1 }).pass, true, '该有的形状被判成不通过');
  const noBadge = rowVerdict({ ...base, badges: 0 });
  assert.equal(noBadge.pass, false, 'badge 缺失必须判红 —— 这就是当初漏掉四代的那个洞');
  assert.match(noBadge.bits.join(' '), /侧栏 badge：0/);
  // 自检报过警时结论仍不通过，但要能区分"漂了且说话了"与"无声消失"
  const drifted = rowVerdict({ ...base, badges: 0, driftWarns: ['badge 未注入'] });
  assert.equal(drifted.pass, false);
  assert.match(drifted.bits.join(' '), /自检已报宿主 DOM 漂移/);
  // 其余三面各自都能单独判红
  assert.equal(rowVerdict({ ...base, badges: 1, buttonFound: false }).pass, false);
  assert.equal(rowVerdict({ ...base, badges: 1, dockRows: 0 }).pass, false);
  assert.equal(rowVerdict({ ...base, badges: 1, errors: ['boom'] }).pass, false);
});

/**
 * 内核侧的已知噪声（0.4 的账号面板对未登录实例记一条 console.error）不该把整代判红，
 * 但也不能被藏起来：它要留在 HTML 的结论格里，也要在 matrix.json 里留原样。
 * 这张表是"以后不算我们的账"的登记处，所以**没登记过的错误一律照红**。
 */
test('rowVerdict：已知内核侧错误不判红，未登记的照红', async () => {
  const { rowVerdict, splitConsoleErrors } = await import('../scripts/ui-matrix/run.mjs');
  const base = { version: '0.4.0-alpha.1', ok: true, buttonFound: true, dockRows: 1, panelOpened: true, badges: 1 };
  const known = '[deepseek-account] account read failed {field: profile}';

  // 只有已知那条 → 判绿，且结论格里写明"另已知内核侧 1"，不是伪装成 0 错误
  const only = rowVerdict({ ...base, errors: [known] });
  assert.equal(only.pass, true, '已知内核侧错误不该把这一代判红');
  assert.match(only.bits.join(' '), /控制台错误：0（另已知内核侧 1）/);
  assert.match(only.bits.join(' '), /已知内核侧错误：/);

  // 已知 + 未知混在一起 → 照红，且只报未知的条数
  const mixed = rowVerdict({ ...base, errors: [known, 'boom'] });
  assert.equal(mixed.pass, false);
  assert.match(mixed.bits.join(' '), /控制台错误：1（另已知内核侧 1）/);

  // 一条都没有时，格式必须与从前逐字相同（HTML 那侧的断言钉着同一串）
  assert.match(rowVerdict({ ...base, errors: [] }).bits.join(' '), /控制台错误：0 警告：0/);

  // 拆分函数本身：未知的进 unexpected，已知的连依据一起交出来
  const split = splitConsoleErrors([known, 'boom']);
  assert.deepEqual(split.known, [known]);
  assert.deepEqual(split.unexpected, ['boom']);
  assert.equal(split.whys.length, 1);
  assert.deepEqual(splitConsoleErrors([]), { known: [], unexpected: [], whys: [] });
});

test('结构：badge 与 warning 必须进采集结论（否则"0 错误"会掩盖漂移告警）', () => {
  const capture = readFileSync(join(root, 'scripts', 'ui-matrix', 'capture.ts'), 'utf8');
  assert.match(capture, /m\.type\(\) === 'warning'/, 'console warning 要收进结果');
  assert.match(capture, /driftWarns/, 'badge 漂移自检那条要单独挑出来');
  assert.match(capture, /\.ss-presence/, 'badge 必须被观测');
  const run = readFileSync(join(root, 'scripts', 'ui-matrix', 'run.ts'), 'utf8');
  assert.match(run, /process\.exit\(rows\.every\(\(r\) => rowVerdict\(r\)\.pass\)/, '退出码必须用同一份结论');
});

test('结构：采集件不许静态依赖 playwright（CI 里没有它，静态 import 会让门禁直接红）', () => {
  const capture = readFileSync(join(root, 'scripts', 'ui-matrix', 'capture.ts'), 'utf8');
  assert.doesNotMatch(capture, /^import .*from 'playwright'/m, 'playwright 必须是动态解析');
  // issue #208 卫生第 4 条之后：裸解析与 PLAYWRIGHT_MODULE 都搬进了共享 loader，
  // 这里断言的是「采集件仍然经由它加载」，而不是「每个文件各自写一份解析顺序」。
  assert.match(capture, /loadPlaywrightModule/, '要走 scripts/lib/playwright-loader.mjs，不要再自己拼解析顺序');
});

/**
 * playwright 解析只许有一个家（issue #208 卫生第 4 条）。
 *
 * 原先四处 .mjs 各抄一遍「env → 裸包名 → 提示」，而 `scripts/seam-check/capture.mjs`
 * 那一份**连 env 兜底都没有**（本机上必然失败）。分叉的代价不是重复几行，是同一条排障
 * 提示在各脚本里给出不同结论：按 A 的提示修好、跑 B 照样失败。这条断言把「读环境变量」
 * 这件事限定在一个文件里 —— 谁再手抄一份解析顺序，这里直接红。
 */
test('结构：只许 playwright-loader 读 PLAYWRIGHT_MODULE（四处 .mjs 不得再各写一遍）', () => {
  const files = [
    // 迁移期这些文件是 `.ts` 本体 + 一行 `.mjs` shim；判断「有没有手抄解析顺序」
    // 必须看**本体**（shim 里只有一条 `export *`，读它永远绿 —— 等于这条断言失效）。
    'scripts/seam-check/capture.ts',
    'scripts/seam-check/capture-demo.ts',
    'scripts/seam-check/capture-b3-scenes.ts',
    'scripts/ui-matrix/capture.ts',
  ];
  for (const rel of files) {
    const body = readFileSync(join(root, rel), 'utf8');
    assert.doesNotMatch(
      body,
      /process\.env\.PLAYWRIGHT_MODULE/,
      `${rel} 里又出现了 process.env.PLAYWRIGHT_MODULE：解析顺序只允许在 scripts/lib/playwright-loader.ts 里`,
    );
    assert.match(body, /playwright-loader\.ts/, `${rel} 必须经由共享 loader 加载 playwright`);
  }
  // 反向锚点：那个模块自己当然要读，否则上面几条会把它也判红却没有替代实现。
  const loader = readFileSync(join(root, 'scripts', 'lib', 'playwright-loader.ts'), 'utf8');
  assert.match(loader, /PLAYWRIGHT_MODULE/, 'loader 必须自己读环境变量');
  assert.match(loader, /import\('playwright'\)/, '裸包名这条路要留在 loader 里');
  assert.match(loader, /npm i -D playwright/, '统一提示要给出装法（别只说「找不到」');
});

/**
 * loader 的行为：env 指认优先于裸解析，两条都不通抛 PlaywrightNotInstalledError。
 *
 * 用**假包**（临时目录里一个 `playwright/index.js`）验证，不装真 playwright、不起浏览器 ——
 * 这也是 issue #208 卫生第 8 条的要求：采集面只做结构/纯逻辑断言。
 */
test('行为：loader 按 env → 裸包名解析，env 指错了要报出原因而不是悄悄退回', async () => {
  const { loadPlaywrightModule, loadChromium, PlaywrightNotInstalledError } = await import('../scripts/lib/playwright-loader.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'pw-loader-'));
  try {
    const fake = join(dir, 'playwright');
    mkdirSync(fake);
    writeFileSync(join(fake, 'package.json'), '{"name":"playwright","version":"0.0.0","main":"index.js"}\n');
    writeFileSync(join(fake, 'index.js'), 'module.exports = { chromium: { fake: true }, tag: "fake" };\n');

    const viaEnv = await loadPlaywrightModule({ envValue: fake, scriptName: 'node x.mjs' });
    assert.equal(viaEnv.tag, 'fake', 'env 指认的副本必须被用上（本机 playwright 就装在 @playwright/mcp 下面）');
    assert.equal((await loadChromium({ envValue: fake })).fake, true, 'loadChromium 只管取 chromium');

    // env 指到不存在的目录：**不许**悄悄退回裸解析并假装成功 —— 那样「指错了」永远看不见。
    await assert.rejects(
      () => loadPlaywrightModule({ envValue: join(dir, 'nope'), scriptName: 'node scripts/seam-check/capture-demo.mjs' }),
      (error) => {
        assert.ok(error instanceof PlaywrightNotInstalledError, '必须是这个类型：CLI 靠 instanceof 翻退出码');
        assert.match(error.message, /capture-demo\.mjs/, '提示里要带上调用方脚本名，读者才知道改哪条命令');
        assert.match(error.message, /nope/, '要说清 env 指向的那个路径加载失败了');
        return true;
      },
    );

    // 显式指认是**只认这一份**：指一个「目录存在但里面没有 playwright」的路径，
    // 不许沿着 node_modules 链向上摸到别处的 playwright（实测踩过：指 /tmp 下的假包，
    // 结果向上撞到 /tmp/node_modules/playwright 真包，于是「指了 A、跑的是 B」不可见）。
    mkdirSync(join(dir, 'empty'), { recursive: true });
    await assert.rejects(
      () => loadPlaywrightModule({ envValue: join(dir, 'empty'), scriptName: 'node x.mjs' }),
      (error) => {
        assert.ok(error instanceof PlaywrightNotInstalledError, '指错了必须报错，不能猜');
        assert.match(error.message, /empty/, '要说清是哪个路径');
        return true;
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('结构：实例引导必须处理两处跨代次差异（否则老代次起不来）', () => {
  const inst = readFileSync(join(root, 'scripts', 'ui-matrix', 'instance.ts'), 'utf8');
  assert.match(inst, /classifyLauncher\(/, '启动器形态要判');
  assert.match(inst, /ensureModuleFallbackManifest\(/, '模块回退清单要补');
  assert.match(inst, /\.credentials\.yaml/, '凭据要软链（否则 API 全 401、插件按钮不渲染）');
  assert.match(inst, /seedWorkspaceStore/, '工作区清单要铺（否则 composer 禁用、按钮不渲染）');
});

test('结构：package.json 有 verify:ui 入口，且默认跑 KERNEL_GENERATIONS', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['verify:ui'], 'node scripts/ui-matrix/run.mjs');
  const run = readFileSync(join(root, 'scripts', 'ui-matrix', 'run.ts'), 'utf8');
  assert.match(run, /KERNEL_GENERATIONS/, '代次清单取自 lib/upstream-compat.js，不另写一份');
  assert.match(run, /\.verify/, '产物落在 gitignore 的 .verify 下');
});

test('instanceSummary：能给诊断用的结构摘要（不启动实例）', () => {
  const home = mkdtempSync(join(tmpdir(), 'ui-inst-'));
  mkdirSync(join(home, 'profiles', 'ui', 'node_modules'), { recursive: true });
  writeFileSync(join(home, 'profiles', 'ui', 'package.json'), JSON.stringify({ dsh: { profile: { bundles: ['@deepseek-ai/dsh-base'] } } }));
  const summary = instanceSummary(home);
  assert.equal(summary.hasProfile, true);
  assert.deepEqual(summary.bundles, ['@deepseek-ai/dsh-base']);
});

test('buildEvidenceManifest：清单钉住「哪次运行 / 什么结论 / 哪个文件 / 文件 sha256」', () => {
  const manifest = buildEvidenceManifest([
    { version: '0.2.1-rc.2', ok: true, buttonFound: true, dockRows: 5, panelOpened: true, badges: 2, strictErrors: [], shots: { dock: '/x/0.2.1-rc.2-2-dock.png' } },
    { version: '0.0.1-rc.1', ok: false, error: '版本树不存在' },
  ], {
    pluginVersion: '1.7.0',
    commit: 'abc1234',
    capturedAt: '2026-10-26T17:00:00.000Z',
    files: { '0.2.1-rc.2-dock.png': { bytes: 41234, sha256: 'deadbeef' } },
  });
  assert.equal(manifest.commit, 'abc1234');
  assert.equal(manifest.frames.length, 2);
  const ok = manifest.frames[0];
  assert.equal(ok.verdict, 'PASS');
  // badge 与 warning 计数必须进清单：只有"截图存在"的清单会再次把红报成绿。
  assert.equal(ok.badges, 2);
  assert.equal(ok.consoleWarnings, 0);
  assert.deepEqual(ok.evidence, { file: '0.2.1-rc.2-dock.png', bytes: 41234, sha256: 'deadbeef' });
  const bad = manifest.frames[1];
  assert.equal(bad.verdict, 'FAIL');
  assert.equal(bad.evidence, null, '没有图就不许编一个文件名');
  assert.match(bad.error, /版本树不存在/);
  assert.match(manifest.howToRegenerate, /--evidence/);
});

test('结构：证据落盘必须缩图（26M 原件不进仓）且与 matrix.html 同源', () => {
  const run = readFileSync(join(root, 'scripts', 'ui-matrix', 'run.ts'), 'utf8');
  assert.match(run, /downscale\(/, '进仓的是缩略图，不是 DPR=2 原始截图');
  assert.match(run, /900/, '缩略图宽度写在代码里');
  assert.match(run, /matrix\.html/, '拼图对 matrix.html 截图 —— 图与结论同源');
  assert.match(run, /createHash\('sha256'\)/, '清单要给 sha256');
});

test('结构：记录文档在 docs 里，且第 5 节是可追加的结论表', () => {
  const doc = readFileSync(join(root, 'docs', 'notes', 'ui-matrix.md'), 'utf8');
  assert.match(doc, /## 1\. 一条命令复跑/);
  assert.match(doc, /## 2\. 每代拍什么、判什么/);
  assert.match(doc, /## 5\. 历次结论（append-only）/);
  assert.match(doc, /6\/6 通过/);
  assert.match(doc, /PLAYWRIGHT_MODULE/, '要写清 playwright 怎么来（CI 里没有）');
});

test('createInstance：插件副本跟着 package.json 的 files 白名单走（不再手写第二份清单）', () => {
  // 这条是补 bug 的：副本清单原先手写四条（package.json/cordis.patch.yml/icon.svg + 三个目录），
  // 于是 `files` 加了 SKILL.md 之后，隔离实例里根本没有它 —— provider 读盘必失败，
  // skill 在矩阵与所有实例里静默缺席。用假版本树跑真 createInstance，判据落在**副本里有没有**。
  const home = mkdtempSync(join(tmpdir(), 'dsh-later-instance-'));
  const versionsRoot = mkdtempSync(join(tmpdir(), 'dsh-later-versions-'));
  try {
    // 版本树只要"看起来完整"：createInstance 判存在 + 逐条软链，不执行宿主代码。
    mkdirSync(join(versionsRoot, 'node_modules', '@deepseek-ai', 'dsh'), { recursive: true });
    const version = join(versionsRoot, 'fake-0.0.0');
    mkdirSync(join(version, 'node_modules', '@deepseek-ai', 'dsh'), { recursive: true });
    createInstance({ version: 'fake-0.0.0', versionsRoot, pluginDir: root, home, profile: 'ui' });

    const copy = join(home, 'profiles', 'ui', 'node_modules', 'dsh-later');
    const declared = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).files;
    assert.ok(Array.isArray(declared) && declared.length > 0, 'package.json 要有 files 白名单');
    for (const entry of declared) {
      // 负向模式（"!lib/types"）描述「排除」：副本必须与 npm pack 一致地**不含**它。
      if (entry.startsWith('!')) {
        assert.ok(!existsSync(join(copy, entry.slice(1))), `files 排除的 ${entry} 不应进副本`);
      } else {
        assert.ok(existsSync(join(copy, entry)), `files 里的 ${entry} 没进副本`);
      }
    }
    // 点名这两份：它们是 provider 每次读盘要用的东西，缺了不报错、只是静默没 skill。
    assert.ok(existsSync(join(copy, 'SKILL.md')), 'SKILL.md 必须在副本里');
    assert.ok(existsSync(join(copy, 'SKILL.en.md')), 'SKILL.en.md 必须在副本里');
    assert.ok(existsSync(join(copy, 'lib', 'skill.js')), 'provider 产物必须在副本里');
    /**
     * `package.json` **不在** `files` 里（npm 发布时自动带上，所以没人需要列），但它必须在副本里。
     *
     * 缺了它会怎样（2026-10-30 在 `0.2.2-alpha.2` 上实测）：宿主 `dsh-app-boot` 解析不到该
     * profile bundle → 日志 `skipping profile bundle "dsh-later": cannot resolve profile bundle`
     * → 插件压根不加载 → UI 面量到「按钮=N dock=0 面板=N」。那看起来像**插件在这一代坏了**，
     * 实际是矩阵自己没把包装对。所以白名单只能决定「发布物复制哪些」，不能决定
     * 「宿主解析 bundle 需要哪些」——`package.json` 属于后者，无条件复制。
     */
    assert.equal(
      declared.includes('package.json'),
      false,
      '前置：files 本来就不含 package.json（npm 会自动带），所以它必须靠「无条件复制」进来',
    );
    assert.ok(
      existsSync(join(copy, 'package.json')),
      'package.json 必须进副本：缺它宿主会 cannot resolve profile bundle 并整插件 skip',
    );
    assert.equal(
      JSON.parse(readFileSync(join(copy, 'package.json'), 'utf8')).name,
      'dsh-later',
      '副本里的 package.json 要是本插件那份（不是空文件或占位）',
    );
    // 副本必须是实体文件：软链仓库目录会让插件解析到自己那份宿主包（矩阵失真的老根因）。
    assert.equal(
      [...readFileSync(join(copy, 'SKILL.md'), 'utf8')].length > 0,
      true,
      'SKILL.md 要有实际内容',
    );
  } finally {
    rmSync(home, { recursive: true, force: true });
    rmSync(versionsRoot, { recursive: true, force: true });
  }
});
