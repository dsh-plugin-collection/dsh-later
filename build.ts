/**
 * 构建脚本：
 *  1. tsc 编译 host 端（src/ → lib/，tsconfig.json 已排除 src/client）
 * 1b. client 端 tsc --noEmit（不过就中止构建，见下方注释；`npm publish` 也走这里）
 *  2. esbuild 打包 client 端单文件并包进 __ModuleLoader__.load 模板
 *  3. 显式部署：`--deploy` 时把 lib/ 重链进各 profile（默认跳过，见第 4 步的注释）
 *
 * 产物：lib/index.js（host）+ lib/client.js（浏览器端）。
 *
 * 没有「把共享模块同步进 lib/shared」这一步：host 与 client 共用的模块
 * （smart-window / time-utils / domain）就留在 `src/` 根目录，由 `tsc` 直接编译成
 * `lib/<模块>.js`，client 端 esbuild 再把同一份源码内联进 `lib/client.js`。两侧因此
 * 共用一份源码，不存在第二份拷贝需要同步。
 */
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import {
  shouldAllowFallback,
  FALLBACK_REFUSED_NOTICE,
  FALLBACK_ALLOWED_NOTICE,
} from './scripts/build-fallback-policy.ts';
import { runTypecheck } from './scripts/typecheck-all.ts';

// 1. host 端：tsc（**默认失败即中止**，issue #56）
//    `--noEmitOnError` 是关键：tsc 默认即使有类型错误也会照常 emit，那样「非零
//    退出」的同时 lib/ 已经被悄悄改写了一半。加上它，失败时 lib/ 保持原样。
//
//    降级 esbuild 只在显式开闸时发生。优先级与既有重链策略
//    （`--no-deploy` > `--deploy` > `DSH_LATER_RELINK`）**同构**：
//      `--no-fallback` > `--allow-fallback` > `DSH_LATER_BUILD_FALLBACK` > 默认关。
//    决策逻辑在 scripts/build-fallback-policy.mjs（纯函数，可测）。
let hostFallbackUsed = false;
try {
  execSync('npx tsc -p tsconfig.json --noEmitOnError', { stdio: 'inherit' });
} catch (error) {
  const argv = process.argv.slice(2);
  if (!shouldAllowFallback(argv)) {
    // 默认路径：不兜底、不改写 lib/、非零退出（掩埋真信号才是本 issue 的病灶）。
    console.error(FALLBACK_REFUSED_NOTICE);
    process.exit(1);
  }
  console.warn(FALLBACK_ALLOWED_NOTICE);
  hostFallbackUsed = true;
  // 兜底路径的入口清单。presence / schedule-summary / schedule-summary-store 住在
  // `src/client/`（只被客户端用，host 从不加载），这里**故意不列**它们：兜底产物是 host
  // 产物，把这些模块内联进来只会让 lib/ 多出宿主永远不执行的文件，并被
  // `npm run check:lib-reach` 判红。
  const entries = ['src/index.ts', 'src/domain.ts', 'src/user-tools.ts', 'src/commands.ts', 'src/runtime.ts', 'src/projection.ts', 'src/smart-window.ts', 'src/time-utils.ts', 'src/upstream-compat.ts', 'src/kernel-identity.ts', 'src/skill.ts'];
  for (const entry of entries) {
    const name = entry.replace('src/', '').replace('.ts', '.js');
    const result = await build({
      entryPoints: [entry],
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node22',
      write: false,
      logLevel: 'error',
      external: ['@deepseek-ai/cordis', '@deepseek-ai/schemastery', '@deepseek-ai/dsh-tools', '@deepseek-ai/dsh-schedule', '@deepseek-ai/dsh-agent', '@deepseek-ai/dsh-session', '@deepseek-ai/dsh-session-projection', '@deepseek-ai/dsh-commands', '@deepseek-ai/dsh-llm', '@deepseek-ai/dsh-settings', 'zod'],
    });
    const out = result.outputFiles[0];
    if (out === undefined) throw new Error(`esbuild 没有为 ${entry} 产出文件`);
    writeFileSync(`lib/${name}`, out.text);
  }
}

// 1b. client 端类型检查（noEmit；避免类型错误溜进浏览器产物）
//     **非零退出即中止构建**。原先这里 catch 掉非零退出不外抛，只打一行 ⚠️，然后照常产出
//     lib/client.js，而 `prepublishOnly` = `npm run build`：类型错误换一行警告就能带着它发布。
//     比 host 侧 #56 更隐蔽，因为那行是 ⚠️ 而非 ❌，构建末尾还会打 ✅。
//
//     这里**仍然不套** #56 的兜底闸门，理由原样成立：client 产物无论类型检查通过与否都是
//     同一个 esbuild bundle，不存在「逐文件 tsc → 单文件 bundle」的形态漂移。不兜底在这里的
//     含义就是：失败直接退出，不降到更弱的检查、也不「跳过一个项目继续」。
//
//     复用 scripts/typecheck-all.mjs 的 runTypecheck，而不是再写一遍 `npx tsc`：
//     「什么算红」只能有一处定义（#96 的教训），而且它已经解决了「仓库自带 tsc 优先、PATH
//     兜底」与 `--pretty false` 计数。跨代次依赖类型差异走 `npm run verify:kernels`
//     （它 import 同一个 runTypecheck 并按 kernel 版本汇总），不该由 build 放宽标准。
//
//     退出码沿用 typecheck-all 的约定：2 = 找不到 tsc（环境/依赖问题），1 = 类型回归。
const clientCheck = runTypecheck({ projects: ['tsconfig.client.json'] });
if (clientCheck.tsc === undefined) {
  console.error('❌ client 类型检查没跑：找不到 tsc（仓库未装 typescript，PATH 上也没有）。');
  console.error('   这是依赖/环境问题，不是类型错误：先 `pnpm install`。跳过检查就是一条空转的门禁。');
  process.exit(2);
}
if (clientCheck.missing.length > 0) {
  console.error(`❌ client 类型检查没跑：${clientCheck.missing.join('、')} 不存在。`);
  console.error('   esbuild 不读 tsconfig 的类型结论，仍会产出 lib/client.js。门禁失明比红更贵。');
  process.exit(1);
}
if (!clientCheck.ok) {
  const item = clientCheck.projects[0];
  if (item === undefined) throw new Error('clientCheck.projects 为空：runTypecheck 的汇总与它自己的约定不一致');
  console.error(`❌ client tsc 失败：${item.errors} 条错误，退出码 ${item.status}。构建中止。`);
  console.error('   不再「warn 后继续」：lib/client.js 这一步不会被写出。');
  console.error('   注意 host 产物（lib/）已由上一步 tsc 写出，本次构建只到 client 检查为止。');
  process.stdout.write(item.output);
  process.exit(1);
}
console.log('✓ client 类型检查通过（tsconfig.client.json, tsc --noEmit）');

// 2. client 端：esbuild 打包（type-only imports 剥离；react 从宿主运行时解析）
const result = await build({
  entryPoints: ['src/client/index.tsx'],
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  write: false,
  logLevel: 'warning',
  loader: { '.tsx': 'tsx', '.ts': 'ts' },
  // 中文字面量按 UTF-8 原样写出，不转成 \uXXXX。默认 charset 是 'ascii'：界面文案里每个汉字
  // 变成一个 6 字节转义（实测：改前 lib/client.js 里 5177 处 \uXXXX，其中 5074 处在中日韩
  // 区间；237,314B → 214,231B）。
  //
  // 为什么安全：产物本身以 UTF-8 写出，宿主按 `content-type: text/javascript; charset=utf-8`
  // 送出（见下方注释的宿主取证），浏览器按这个 charset 解码，因此源文本里的非 ASCII 字面量
  // 走的是正常 UTF-8 解码路径。前提是这条链路不断：任何人改了送出侧的类型头，这里要先跟着改。
  //
  // esbuild 文档（https://esbuild.github.io/api/#charset）列的两条边界：
  //  · 不处理正则字面量里的非 ASCII：esbuild 根本不解析正则内容，所以正则里的汉字仍会写成
  //    转义（正则转义与字面量等价，不影响匹配）。本仓的实证：改后产物里剩下的 3 处 \uXXXX
  //    全来自同一个正则字面量 `/[\u0000-\u001f\u007f]/u`（isAbsoluteWorkspacePath 的路径
  //    校验），是控制字符，源码里本来也只能这么写；
  //  · 不作用于注释：注释里的非 ASCII 不按这个选项处理，而本仓的注释主要留在 src/，产物里
  //    由 tsc 的 removeComments 与 esbuild 的 tree shake 去掉，不进入这条取舍。
  charset: 'utf8',
  // 体积：曾试 minify:true（client 256.9→160.9KB、tarball -26KB），但本仓有 4 个
  // 「读 lib/client.js 文本」的守护测试（CSS 一致性、状态行形状、合并标记、#141 占位符），
  // minify 会使其变红。这些判据刻意依赖可读产物，故**不 minify**——可读性是守护契约的一部分。
  // 真正的无副作用瘦身见 package.json files 排除 lib/types（仅开发用声明）。
  // 与 DSH 官方 client 插件一致：JSX 走 react/jsx-runtime（automatic），
  // 由 __ModuleLoader__ 的 require 从宿主解析；不用 transform 模式（会生成
  // 全局 React.createElement，宿主无全局 React 导致渲染崩溃）。
  jsx: 'automatic',
  // react / react-dom 由 __ModuleLoader__ 的 require 从宿主解析（前端运行时提供）。
  // @deepseek-ai/dsh-client-ui-primitives 是宿主 seed 模块表基线（PLATFORM_MODULES），
  // 必须保持 external：内联会复制一份官方组件实例（模块身份/主题漂移），
  // require 到宿主 seed 表才能拿到官方同一份（issue #19）。
  // 宿主取证：dsh-client-modules 在 `/plugins/<id>/client.js` 等各条资源响应里一律给
  // `content-type: text/javascript; charset=utf-8`（node_modules/@deepseek-ai/dsh-client-modules/lib/index.js
  // 的 compose() 与 chunkResponse()），前端静态服务对 `.js` 也是同一串（dsh-host-frontend-static/lib/index.js 的 MIME 表）。
  // 即「产物是 UTF-8、MIME 也声明 UTF-8」，与上面 charset: 'utf8' 的前提一致。
  external: ['react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom', 'react-dom/*', '@deepseek-ai/dsh-client-ui-primitives'],
});

const outFile = result.outputFiles[0];
if (outFile === undefined) throw new Error('esbuild 没有为 client 端产出文件');
const body = outFile.text;
const wrapped = `window.__ModuleLoader__.load({
	id: "dsh-later",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
${body}
		return module.exports;
	}
});
`;

mkdirSync('lib', { recursive: true });
writeFileSync('lib/client.js', wrapped);

// 4. 部署同步（**默认关闭**，issue #46）：各 profile 里安装的本插件与工作区是
//    **硬链接**关系，tsc/esbuild 重写文件时可能替换 inode（unlink+create），悄悄
//    断链导致 profile 端拿到旧代码——重链就是为了解决这个。但它原先是 build 的
//    **默认副作用**，代价更大：未合并分支只要 build 一次就进到运行中的 host；
//    多个 worktree 还会经 profile 共享 inode、彼此静默覆盖（实测发生过）。
//    因此改为显式部署：`npm run deploy` / `--deploy` / `DSH_LATER_RELINK=1`。
//    决策逻辑抽在 scripts/relink-policy.mjs（纯函数，可测且不碰文件系统）。
import { shouldRelink, RELINK_SKIP_NOTICE } from './scripts/relink-policy.ts';
import { readdirSync, statSync, linkSync, existsSync, rmSync } from "node:fs";
import { homedir } from 'node:os';
import { resolve as resolvePath, dirname as parentOf } from 'node:path';

if (!shouldRelink(process.argv.slice(2))) {
  console.log(RELINK_SKIP_NOTICE);
} else try {
  const localLib = resolvePath(process.cwd(), 'lib');
  const profilesRoot = resolvePath(homedir(), '.dsh/profiles');
  const targets = [];
  if (existsSync(profilesRoot)) {
    for (const name of readdirSync(profilesRoot)) {
      const lib = resolvePath(profilesRoot, name, 'node_modules/dsh-later/lib');
      if (existsSync(lib) && lib !== localLib) targets.push({ name, lib });
    }
  }
  /** 实际被改写的 profile 名（含链接数），用于末尾的部署回报。 */
  const deployed = [];
  for (const { name, lib: profileLib } of targets) {
    let linked = 0;
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const src = resolvePath(dir, entry.name);
        const dst = profileLib + src.slice(localLib.length);
        if (entry.isDirectory()) {
          mkdirSync(dst, { recursive: true });
          walk(src);
        } else {
          try {
            if (statSync(src).ino !== statSync(dst).ino) {
              rmSync(dst, { force: true });
              linkSync(src, dst);
              linked++;
            }
          } catch {
            mkdirSync(parentOf(dst), { recursive: true });
            rmSync(dst, { force: true });
            linkSync(src, dst);
            linked++;
          }
        }
      }
    };
    walk(localLib);
    if (linked > 0) {
      deployed.push(`${name}(${linked} 文件)`);
      console.log(`🔗 已重链 ${linked} 个文件到 profile:${name}`);
    }
  }
  // 部署是显式触发的，回报也要显式：说清动了哪些 profile、代码来自哪个工作树。
  if (deployed.length > 0) {
    console.log(`🚀 已部署到 ${deployed.join('、')}；来源 ${localLib}`);
  }
} catch (error) {
  console.warn(`⚠️ profile 重链跳过: ${error instanceof Error ? error.message : String(error)}`);
}

// 收尾回报要如实反映 host 产物形态（issue #56）：走了兜底就不能再打绿勾，
// 否则读者会以为拿到的是逐文件 tsc 产物、拿它去跑回归。
if (hostFallbackUsed) {
  console.log('🟥 lib/index.js (host, esbuild 兜底) + lib/client.js (browser, esbuild) 构建完成');
  console.log('   ⚠️ 产物形态与逐文件 tsc 不同，测试结果不可用于判定回归。');
} else {
  console.log('✅ lib/index.js (host, tsc) + lib/client.js (browser, esbuild) 构建完成');
}
