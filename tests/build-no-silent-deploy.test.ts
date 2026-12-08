/**
 * issue #46：`npm run build` 不得静默部署到 ~/.dsh/profiles。
 *
 * 原先重链是 build 的**默认副作用**，后果有两层：
 *  1. 未合并分支只要 build 一次，代码就进到运行中的 host；
 *  2. 多个 worktree 经 profile 共享 inode，彼此静默覆盖 —— 实测发生过：
 *     主 worktree 的 build 把未合并的修复写进了另一个会话的工作树。
 *  3. 更糟的是 `watch.mjs` 每次改动都跑 `npm run build`，等于**持续自动部署**。
 *
 * 本文件两层都要钉住：纯策略（快、穷举）+ 端到端（真的用假 HOME 跑一次构建，
 * 证明默认路径碰不到 profile）。
 *
 * ## 端到端为什么跑在**暂存树**里（issue #243）
 *
 * 它原先在**真仓库根**跑 `node build.mjs`，于是 tsc 会就地重写本仓 `lib/index.js` 等
 * 85 个被跟踪产物；而 `node --test` 默认按文件并行，另外 69 个测试文件同时
 * `import '../lib/commands.js'`。读到写了一半的模块就是
 * `SyntaxError: does not provide an export named ...` —— 看起来像「代码坏了」，
 * 实际是两份测试在抢同一份目录。实测 20 轮全量套件有 2 轮因此假红。
 *
 * 换到暂存树不削弱任何判据：这里测的是「**默认 build 会不会碰 profile**」，而不是
 * 「改的是哪棵树里的 lib/」。`build.mjs` 的产物路径与部署源都按 `process.cwd()` 解析
 * （`build.ts:182` 的 `resolvePath(process.cwd(), 'lib')`），所以 `cwd` 是暂存树时
 * 「构建产物 → 部署源」的指向与真仓库完全同构；profile 本来就由假 HOME 隔离。
 * 判据反而更硬：额外钉住两条构建**必须真的成功**，否则「没改写 profile」可能只是
 * 「压根没构建」（见下面两条 `status` 断言）。
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { shouldRelink, RELINK_SKIP_NOTICE } from '../scripts/relink-policy.mjs';
import { canBuild, disposeAll, stageBuildableTree } from './helpers/staged-build.ts';

const repoRoot = realpathSync(new URL('..', import.meta.url).pathname);
const read = (rel: any) => readFileSync(join(repoRoot, rel), 'utf8');

/* ---------------- 1. 策略：默认关，开要显式 ---------------- */

test('默认不重链（这是本 issue 的全部意义，别改成开）', () => {
  assert.equal(shouldRelink([], {}), false);
  assert.equal(shouldRelink([], { DSH_LATER_RELINK: '' }), false);
  assert.equal(shouldRelink(['--silent'], {}), false);
});

test('--deploy / --relink-profiles 显式开启', () => {
  assert.equal(shouldRelink(['--deploy'], {}), true);
  assert.equal(shouldRelink(['--relink-profiles'], {}), true);
  // 同时给出时 --no-deploy 胜出（见下一条：显式拒绝优先级最高）
  assert.equal(shouldRelink(['--no-deploy', '--deploy'], {}), false);
});

test('DSH_LATER_RELINK 环境变量可开启，取值宽松', () => {
  for (const v of ['1', 'true', 'TRUE', ' yes ', 'on']) {
    assert.equal(shouldRelink([], { DSH_LATER_RELINK: v }), true, `${v} 应视为开`);
  }
  for (const v of ['0', 'false', 'no', '', 'banana']) {
    assert.equal(shouldRelink([], { DSH_LATER_RELINK: v }), false, `${v} 应视为关`);
  }
});

test('--no-deploy 优先级最高（可在脚本里强制关掉环境的影响）', () => {
  assert.equal(shouldRelink(['--no-deploy'], { DSH_LATER_RELINK: '1' }), false);
  assert.equal(shouldRelink(['--no-relink-profiles'], { DSH_LATER_RELINK: 'true' }), false);
});

test('跳过部署时必须打印提示，并给出显式路径（否则会被当成「构建没生效」）', () => {
  assert.match(RELINK_SKIP_NOTICE, /npm run deploy/);
  assert.match(RELINK_SKIP_NOTICE, /--deploy/);
  assert.match(RELINK_SKIP_NOTICE, /DSH_LATER_RELINK/);
});

/* ---------------- 2. 接线：build/watch 都必须走同一策略 ---------------- */

test('build.mjs 的重链块由 shouldRelink 把关', () => {
  const src = read('build.ts');
  // 后缀跟着 scripts 的 mjs→ts 迁移走（守的是「重链决策由纯函数策略模块提供」）。
  assert.match(
    src,
    /import \{ shouldRelink, RELINK_SKIP_NOTICE \} from '\.\/scripts\/relink-policy\.(?:mjs|ts)'/,
  );
  assert.match(src, /if \(!shouldRelink\(process\.argv\.slice\(2\)\)\)/, '重链必须挂在策略后面');
  // linkSync 只能出现在被把关的那个分支里
  const gate = src.indexOf('if (!shouldRelink(');
  const link = src.indexOf('linkSync(src, dst)');
  assert.ok(gate > 0 && link > gate, 'linkSync 必须位于策略判断之后');
});

test('watch.mjs 不自建重链，而是复用 npm run build 的策略', () => {
  const src = read('watch.ts');
  assert.doesNotMatch(src, /linkSync|profiles/, 'watch 不得自己重链 profile');
  assert.match(src, /execSync\('npm run build'/, 'watch 必须经由 build 走同一策略');
});

test('package.json 提供显式 deploy 入口', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.build, 'node build.mjs', 'build 保持纯构建');
  assert.equal(pkg.scripts.deploy, 'node build.mjs --deploy');
});

/* ---------------- 3. 端到端：默认构建真的碰不到 profile ---------------- */

/**
 * 本文件建出来的假 HOME。用文件级 `after()` 统一删（见文件末尾）——不是每个用例
 * 自己删，因为**断言失败时用例自己的清理不会跑**，而那正是最容易攒下垃圾的分支：
 * 实测 `/tmp/fake-dsh-home-*` 已积到 200 个，每跑一次 `npm test` 漏 8 个。
 */
const pendingHomes = new Set();

/** 造一个假 HOME，里面放一个装了本插件的 profile。 */
function fakeProfile() {
  const home = mkdtempSync(join(tmpdir(), 'fake-dsh-home-'));
  pendingHomes.add(home);
  const lib = join(home, '.dsh/profiles/web/node_modules/dsh-later/lib');
  mkdirSync(lib, { recursive: true });
  writeFileSync(join(lib, 'index.js'), '// SENTINEL 旧产物，不该被覆盖\n');
  return { home, lib };
}

const buildable = canBuild(repoRoot);

/** 本文件 stage 出来的树，文件级 `after()` 统一删（理由同假 HOME：失败路径上没有清理）。 */
const stagedTrees: ReturnType<typeof stageBuildableTree>[] = [];

/**
 * 在**暂存树**里跑一次真构建，返回 `{ tree, profile, result }`。
 *
 * `tree` 的 `cwd` 就是构建的工作目录，所以 `build.mjs` 的产物路径与部署源
 * （`process.cwd()/lib`）都落在暂存树里，真仓库的 `lib/` 完全不参与 —— 这正是 issue #243
 * 要消掉的那份竞争。profile 仍由假 `HOME` 隔离，判定口径与原先逐字相同。
 *
 * @param argv - 追加给 `build.mjs` 的参数（如 `['--deploy']`）。
 * @returns 暂存树、假 profile 与构建结果。
 */
function buildInStagedTree(argv: string[] = []) {
  const tree = stageBuildableTree(repoRoot, 'silent-deploy');
  stagedTrees.push(tree);
  const profile = fakeProfile();
  const result = tree.runBuild(argv, { HOME: profile.home });
  return { tree, profile, result };
}

/** 一次真构建的代价（秒级），两个断言分支共用这一份判定，各自跑自己的构建。 */
const defaultBuild = buildable ? buildInStagedTree() : null;
const deployBuild = buildable ? buildInStagedTree(['--deploy']) : null;

test('端到端：构建本身必须成功（否则「没改写 profile」可能只是没构建）', { skip: !buildable }, () => {
  assert.ok(defaultBuild && deployBuild, '夹具应已就绪');
  for (const [label, run] of [['默认', defaultBuild], ['--deploy', deployBuild]] as const) {
    assert.equal(run.result.signal, null, `${label}构建被信号打断：${run.result.signal}`);
    assert.equal(
      run.result.status,
      0,
      `${label}构建退出码应为 0，实际 ${run.result.status}：${run.result.stderr}`,
    );
    // 构建真的写出了产物：否则下面两条 profile 断言在「构建啥也没产出」时也可能成立。
    assert.equal(
      run.tree.read('lib/index.js').length > 0,
      true,
      `${label}构建没有产出 lib/index.js`,
    );
  }
});

test('端到端：默认 npm run build 不改写 profile', { skip: !buildable }, () => {
  assert.ok(defaultBuild, '夹具应已就绪');
  assert.equal(
    readFileSync(join(defaultBuild.profile.lib, 'index.js'), 'utf8').includes('SENTINEL'),
    true,
    '默认构建不得改写 profile 产物',
  );
});

test('端到端：--deploy 才改写 profile（且写入的就是本次产物）', { skip: !buildable }, () => {
  assert.ok(deployBuild, '夹具应已就绪');
  const deployed = readFileSync(join(deployBuild.profile.lib, 'index.js'), 'utf8');
  assert.equal(
    deployed.includes('SENTINEL'),
    false,
    '--deploy 应把产物同步进 profile',
  );
  // 「被替换」必须是被**本次构建的产物**替换：只断言哨兵消失，换成空文件或别的旧文件
  // 也照样通过。
  assert.equal(
    deployed,
    deployBuild.tree.read('lib/index.js'),
    '--deploy 写进 profile 的必须就是这次构建产出的 lib/index.js',
  );
});

/**
 * 收尾：删掉本文件建出来的假 HOME 与暂存树。
 *
 * 删假 HOME 之前有一道**自检**：路径必须在 `os.tmpdir()` 下、且 basename 以 `fake-dsh-home-` 开头。
 * 少写这道判断的 `rmSync(..., {recursive:true})` 一旦收到被污染的路径就是不可逆的递归删除，
 * 而这个清理恰恰跑在"用例已经失败"的路上——那时最不该再制造第二个破坏。
 * 不合格的路径跳过并打一行，让问题可见，而不是静默或动手。
 *
 * 暂存树交给 helper 的 `disposeAll`（它对 `rmSync` 的失败只吞异常、不改写断言结论）。
 */
after(() => {
  disposeAll(stagedTrees);
  const base = realpathSync(tmpdir());
  for (const home of pendingHomes as Set<string>) {
    const rel = `fake-dsh-home-`;
    const underTmp = home.startsWith(base + '/');
    const namedLikeOurs = home.slice(base.length + 1).split('/')[0] === rel ||
      home.slice(base.length + 1).startsWith(rel);
    if (!underTmp || !namedLikeOurs) {
      console.log(`ℹ️ 跳过非本文件形状的临时目录，不删：${home}`);
      continue;
    }
    rmSync(home, { recursive: true, force: true });
    pendingHomes.delete(home);
  }
});
