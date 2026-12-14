# UI 面：跨内核代次截图矩阵

> 面向维护者的记录。回答三件事：**怎么测的、怎么判的、历次结论是什么**。
> 与另外两面的分工见 `docs/verification.md`「验证状态」——`verify:kernels` 管装配与到点投递，
> `--steps type` 管类型面，本文件管"画出来、点得动"。

## 1. 一条命令复跑

```bash
npm run build                                   # 脚本与样式先落进 lib/
npm run verify:ui                               # 跑 KERNEL_GENERATIONS 全部代次 → .verify/ui-matrix/
npm run verify:ui -- --versions 0.1.5-rc.3,0.2.1-rc.2
npm run verify:ui -- --evidence docs/media/ui-matrix    # 同时更新进仓证据（拼图 + 缩略图 + 清单）
```

采集件需要 playwright（本仓 devDependencies **没有**它，CI 也**不装**，所以这条链**不进 CI**）：

```bash
PLAYWRIGHT_MODULE=<playwright 包目录> npm run verify:ui     # 指认一份现成的
# 或者本机已装裸 playwright（node 能解析到）时直接跑
```

**浏览器本体还要单独指一次**（`PLAYWRIGHT_CHROMIUM_PATH`）。playwright 的版本与
`~/.cache/ms-playwright` 里现成的 revision 经常对不上：实测本机 playwright 1.54.2 期望
chromium **1181**、缓存里只有 **1248**，不覆盖就报 `Executable doesn't exist`，
**那条错误长得像"UI 面红了"，其实只是没下载对应浏览器**：

```bash
PLAYWRIGHT_MODULE=<playwright 包目录> \
PLAYWRIGHT_CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell \
npm run verify:ui -- --evidence docs/media/ui-matrix
```

## 2. 每代拍什么、判什么

| 截图 | 判据（结构性，不是像素） |
|---|---|
| `1-composer` 作曲行 + 定时按钮 | `[class*=ss-sched-btn]` 存在 —— 证明 client bundle 在该代次**加载成功** |
| `2-dock` 待发送 dock 行 | 发一条 `/later +30m 截图矩阵 <代次> …`（真实命令通道、命令本地处理、不烧模型）后出现**精确类名**为 `ss-dock-row` 的行 —— 正文里带代次，所以截图自己能证明跑的是哪一代（同分钟 + 同倒计时 + 同字体时，两张图可能逐字节相同，只有正文能区分）|
| `3-panel` 面板展开 | 点按钮后 `[class*=ss-panel]` 出现 |

**为什么不设像素阈值**：跨代次的字体渲染、图标风格本来就不同（0.1.2/0.1.5 的图标是尺寸后缀的
点阵风格，0.1.7+ 是描边风格）。像素阈值会把"设计差异"判成"回归"，而真正要拦的是"某一代根本
画不出来 / 点了没反应"——这类问题在结构性判据上一定显形。

控制台错误分两档：**资源 404/401 只记录不判红**（老代次少一两个静态资源不该掩盖 JS 错误），
`pageerror` 与其它 console error 计入 `consoleErrors`，非 0 即该代次不通过。

行数按**精确类名 token** 数（`className.split(/\s+/).includes('ss-dock-row')`）：用子串选择器会把
`ss-dock-row-line` / `-time` / `-countdown` / `-prompt` 一起算上，一行会被数成 5 —— 这个坑
第一次写的时候踩了，清单里出现过"dock 5 行"其实是 1 行。

## 3. 隔离与边界

- 隔离靠 `DSH_HOME` 指向 `.verify/ui-matrix/instances/<版本>`：会话、storages、plugin-state 都落那里。
  **没有** unshare/容器 —— 插件若往 `DSH_HOME` 之外写，这里挡不住。dsh-later 已实测只写 DSH_HOME。
- 凭据（`~/.dsh/.credentials.yaml`）**软链**进来：实例自己生成 secret 的话，页面壳能开、API 全 401，
  插件按钮根本不渲染。
- 工作区清单从 `~/.dsh/storages/workspace.json` **只读复制**一份：缺了 composer 是禁用态，同样测不到插件；
  自己造的记录必须严格合 schema（缺 `createdAt/updatedAt` 会让 `workspaceRegistry` 起不来）。
- 用完必须停实例（`stopInstance` 杀进程组）；`.verify/` 已 gitignore，可随时重跑。

## 4. 三处跨代次差异（都在 `scripts/ui-matrix/instance.mjs` 里处理）

| 差异 | 症状 | 处理 |
|---|---|---|
| `.bin/dsh` 形态 | npm 树是**指向 JS 的软链**，pnpm 树是 **POSIX shell 脚本**；`node .bin/dsh` 喂后者 → `SyntaxError: Invalid or unexpected token` | 软链走 `node <realpath>`，实体脚本**直接执行** |
| 模块回退清单 | `dsh-app-boot` 的 `healProfilesModuleFallback()` 读 `<dsh 包>/node_modules/package.json`，缺了抛 `ENOENT`（0.1.5 的 npm 树） | 补一个 `{}` 占位清单（不改变任何解析结果） |
| `cordis.patch.yml` 的 hmr | 0.1.2 的 `watchUserPatches()` 在 hmr 服务缺失时直接 `Error: user patch-layer watching requires the Cordis HMR service` | 引导里**显式开启** hmr（不写 config） |
| hmr 的**版本** | 开启之后还要 `registerConfig` 存在，否则启动即 `TypeError: hmr.registerConfig is not a function`（`cordis-plugin-hmr` **1.0.18 起删了它**，而 `dsh-app-boot` 的 peer 写的是 `^1.0.17`，caret 会把树带到最新） | 版本树里把 `@deepseek-ai/cordis-plugin-hmr` **pin 到 1.0.17**（2026-12-14 实测：`0.1.2-rc.1` 那棵树漂到 1.1.0，实例直接起不来） |

这三条都是实测出来的，也都进不了"读代码就能发现"的范围 —— 所以它们各有一条结构测试钉住。

## 5. 历次结论（append-only）

| 日期 | 基线 | 代次 | 结论 | 证据 |
|---|---|---|---|---|
| 2026-10-26 | `main@28ca1dc` | 0.1.2-rc.1 / 0.1.5-rc.3 / 0.1.7-rc.1 / 0.1.7-rc.2 / 0.2.0-rc.2 / 0.2.1-rc.2 | **6/6 通过**：按钮在、dock 各 1 行（正文带代次）、面板打开、控制台 0 条真实错误 | [`docs/media/ui-matrix/manifest.json`](../media/ui-matrix/manifest.json) + `matrix.png` + 每代 `-dock.png` |
| 2026-10-28 | `test/ui-face@d4a7895`（插件 1.9.0） | 同上六代 | **结构性三面 6/6 通过**（按钮在、dock 各 1 行、面板打开、`consoleErrors`=0）；**但侧栏 badge 自 0.1.7 起四代全 FAIL**，且本轮新加的漂移自检**一条都没告**（假阴性，见 §7）。退出码按仓内约定应为 **1（有红）**，不是全绿 | [`docs/media/ui-matrix-2026-10-28-realgui/`](../media/ui-matrix-2026-10-28-realgui/README.md)：`matrix.json` + `badge-probe.json` + 每代 PASS/FAIL 图 |
| 2026-10-30 | `test/118-kernel-022@ffb322d`（插件 1.10.0 + issue #118） | `0.2.2-alpha.2` | **1/1 通过**：按钮=Y · dock=1 行（正文含代次） · 面板=Y · badge=1 · `consoleErrors`=0 · 警告=0，官方入口 `npm run verify:ui -- --versions 0.2.2-alpha.2` exit **0**。**但这条绿是在修掉 §10 的副本缺陷之后才拿到的**：修之前同一代是「按钮=N dock=0 面板=N」，看着像插件坏了 | [`docs/media/ui-matrix-2026-10-30-realgui/0.2.2-alpha.2-dock.png`](../media/ui-matrix-2026-10-30-realgui/README.md) + `.verify/ui-matrix/matrix.json`（gitignore，可复跑） |
| 2026-11-02 | `main@33c76b3`（#118 已合并，未发版） | `0.1.2-rc.1` / `0.1.7-rc.2` / `0.2.1-rc.2` | **3/3 通过**：按钮=Y · dock=1 · 面板=Y · badge=1 · `consoleErrors`=0 · 警告=0，`npm run verify:ui -- --versions 0.1.2-rc.1,0.1.7-rc.2,0.2.1-rc.2` exit **0**。这轮**不是新功能的 UI 验证**，而是回归确认：#118 改的是**所有代次共用**的投影注册路径，而上一轮六代 UI 矩阵跑在改动之前，所以挑最早 / 中间 / dev 基线三代重跑，确认注册改成 awaited effect 之后 dock 与面板照旧画得出来。`0.1.5-rc.3` / `0.1.7-rc.1` / `0.2.0-rc.2` / `0.2.1-rc.3` / `rc.4` **未重跑**，它们的 UI 结论仍是 10-28 那轮（改动前） | `.verify/ui-matrix/matrix.json`（gitignore，复跑上面那条命令即得）；副本缺陷见 §10 |

| 2026-11-20 | `main@7a2df88` + `chore/kernel-0-2-2-rc-5@2adb027`（插件 1.14.0） | `KERNEL_GENERATIONS` **全 15 代** | **15/15 通过**：每代 按钮=Y · dock=1 行（正文含代次） · 面板=Y · badge=1 · `consoleErrors`=0 · 警告=0，`npm run verify:ui` exit **0**。这是首次把**全表**跑满的一轮（此前最多 6 代，且 `0.2.2-rc.3/rc.4` 各自单代跑过）。同时用 `--evidence docs/media/ui-matrix` 刷新了进仓证据：拼图 + 15 张 dock 缩略图 + 清单（`pluginVersion 1.14.0 / commit 2adb027`）。**来源是 real-gui**：真内核起 `dsh web`、真会话、真命令通道 | [`docs/media/ui-matrix/manifest.json`](../media/ui-matrix/manifest.json) + `matrix.png` + 每代 `-dock.png`；原始件在 `.verify/ui-matrix/`（gitignore，可复跑） |
| 2026-12-14 | `chore/kernel-0-3-0-rc-1@3b5c42b`（插件 1.18.0，issue #255 的 0.3.0 换线适配） | `KERNEL_GENERATIONS` **全 16 代** | **15/16 通过**：15 代都是 按钮=Y · dock=1 行（正文含代次） · 面板=Y · badge=1 · `consoleErrors`=0 · 警告=0。**唯一不通过的是 `0.1.2-rc.1`，而且不是插件的事**：那棵版本树 12-09 被重新解析过，`cordis-plugin-hmr` 从 1.0.17 漂到 1.1.0（`registerConfig` 已删）→ 实例根本起不来；pin 回 1.0.17 后实例能起，但 `dsh-agent-presets@0.1.2-rc.1` 的 `withinFiber()` 在 cordis **4.1.0** 上顺着 `fiber.parent` 往上走时拿到 `undefined`，`standard` 预设挂载失败 ⇒ 建不出会话 ⇒ composer 停在「选择一个工作区开始」、按钮与 dock 都不出现（5 条警告全是这一条）。**同一棵树在四面（mount / function / type / gate）上是绿的**——只有走 `dsh web` + 开 hmr 的这条 GUI 路径会撞上它 | [`docs/media/ui-matrix/manifest.json`](../media/ui-matrix/manifest.json)（`pluginVersion 1.18.0 / commit 3b5c42b`） + `matrix.png` + 每代 `-dock.png`；`0.1.2-rc.1` 那张是**失败态**（空 composer），与通过项并排留着 |

> 更早一次（2026-10-26 上午）的临时脚本只跑到 **5/6**：0.1.5 的 GUI 起不来（就是上面第 2 条
> 模块回退清单那个 `ENOENT`，加上启动器形态那条）。那次结论没有进仓，因为脚本本身不可复跑；
> 补进仓后同一天完成 6/6。

## 6. 加新代次时要做什么

1. 在 `lib/upstream-compat.js` 的 `KERNEL_GENERATIONS` 加一代（UI 矩阵自动跟着跑）；
2. 本地 `~/dsh-versions/<版本>` 铺好该版本树（`npm i @deepseek-ai/dsh@<版本>`，老代次参考上文第 4 条）；
3. `npm run verify:ui -- --versions <版本>` 看它是否画得出来；
4. 通过后 `npm run verify:ui -- --evidence docs/media/ui-matrix` 刷新证据，并在第 5 节追加一行。

## 7. 2026-10-28 这轮补的扩展判据（结构性三面之外）

`verify:ui` 的三面只回答"画没画出来"，回答不了本轮真正改的那四件事。补的判据与结论：

| 判据 | 结论 | 依据（真 GUI 实测数） |
|---|---|---|
| 无提醒时 dock **不注册**秒级 interval | PASS | `.ss-dock-root` =0；插件归因 1s interval =0（页面全部 1s 也 =0） |
| 有提醒时 tick 起来、倒计时逐秒走 | PASS | 插件归因 1s interval =1（调用栈含 `useNow`）；倒计时 `剩 30:00` →(2.3s) `剩 29:58` |
| 清空提醒后 tick 停摆 | PASS | 归因 =0，页面 1s 总数 0→0 |
| 设置卡·插件详情页 surface | PASS | `.ss-settings-form` =1，5 个 section、10 个 input（含 5 个 `HH:mm`）、6 个 switch；`maxPromptChars` disabled（联动锁在位） |
| 设置卡·保存 | PASS | `workStart` 09:00→07:30，保存后回读 07:30，`pageerror` =0 |
| 设置卡·设置对话框 surface | PASS | 账号菜单 → 设置：`[role=dialog]` =1、`.ss-settings-form` =1、`workStart` =07:30（与详情页同源） |
| hooks 次序（旧缺陷：快照状态翻转时抛 `Rendered more hooks…`） | PASS（运行时未复现）+ 结构判据 | 全轮 0 条该报错；外层组件 hooks 全在早退**之前**（`SchedulerSettingsCard.tsx:278-306`），表单 hooks 在子组件（:343）。⚠️ 真 GUI 里快照首帧就 `ready`，**没观测到 loading 帧**，所以翻转路径本身没被界面触发过 |
| 智能时段设置**真的生效** | PASS | 保存 `workStart=07:30` 后，面板芯片由「明天 09:00」变「明天 07:30」 |
| 暂停/恢复按钮可用态 | PASS | 展开 dock 后两行 `visible=true`：`after` 行 `暂停提醒:enabled`、`at` 行 `暂停提醒:disabled` |
| 侧栏 badge | **FAIL（0.1.7 起四代）** | 见下表 |
| 漂移自检 console.warn | **FAIL（假阴性）** | 见下 |

### 7.1 侧栏 badge 在 0.1.7+ 整块不出现，且自检告不出来

逐代实测（`badge-probe.json`，每代都是真起实例 + 真发一条 `/later` + 等摘要起来后测）：

| 代次 | 会话行 `draggable` | `selectorRows` | 排除后可标注行 | `.ss-presence` | 摘要 `indexSize` | console.warn |
|---|---|---|---|---|---|---|
| 0.1.2-rc.1 | `true` | 12 | 1 | **1** | 1 | 0 |
| 0.1.5-rc.3 | `true` | 12 | 1 | **1** | 1 | 0 |
| 0.1.7-rc.1 | **`false`** | 11 | **0** | 0 | 1 | **0** |
| 0.1.7-rc.2 | `false` | 11 | 0 | 0 | 1 | 0 |
| 0.2.0-rc.2 | `false` | 11 | 0 | 0 | 1 | 0 |
| 0.2.1-rc.2 | `false` | 11 | 0 | 0 | 1 | 0 |

两条独立的结论：

1. **漂了**。`HOST_DOM.sessionRow = '[role="treeitem"][draggable="true"]'` 从 0.1.7 起只命中
   **工作区行**（`YDXeBa_projectRow`，带 `aria-expanded`），会话行（`YDXeBa_sessionRow`）改成了
   `draggable="false"`，于是被 `aria-expanded` 排除规则全部剔掉 → 可标注行恒为 0 → badge 永不注入。
   数据面没漂：同一轮探针里 `indexSize=1`（摘要有这条提醒），所以纯粹是 DOM 假设过期。
2. **新加的漂移自检抓不到它**。`scan()` 的判据用的是**排除前**的 `rows.length`
   （`session-presence.ts:306-323`）：`rows.length>0` 就认定"结构探测仍然对得上"并把
   `sidebarDriftWarned` 复位。而真漂移的形态恰恰是"选择器还命中一堆，但排除后一个都不剩"——
   四代 × 10+ 次扫描，**一条 warn 都没有**。注释里那句「命中过行 = 结构探测仍然对得上」在
   这条路径上是错的。修法（本轮**未改**，只报）：判据改成排除后的可标注行数
   （`badgeable === 0 && index.size > 0` 才告），行选择器另需放宽或加 fiber 反查兜底。

### 7.2b 2026-11-20 这轮补的第三条缺口：浏览器路径

`chromium.launch({ headless: true })` 只认 playwright 自己期望的 revision。本机 playwright
1.54.2 期望 **1181**、`~/.cache/ms-playwright` 里只有 **1208/1232/1237/1248**，于是六代全报
`Executable doesn't exist … chromium_headless_shell-1181`。**那条错误与"插件在该代次画不出来"同形**
（都是「失败：`<错误>`」一行），很容易被当成跨代回归。

已补：`capture.mjs` 与 `run.mjs` 的**两个** `chromium.launch` 都支持
`PLAYWRIGHT_CHROMIUM_PATH` 覆盖（第二个是 `--evidence` 生成拼图时用的，只补一个会只修一半）。

### 7.2 采集件自身的两个缺口（下轮值得补进 `scripts/ui-matrix/`）

- `capture.mjs` 只记 `m.type() === 'error'`，**warning 不进 `matrix.json`** —— 漂移自检发的正是
  `console.warn`，所以六代"控制台 0 错误"完全掩盖了它。
- 三面判据里没有 badge，因此 badge 全红时 `run.mjs` 仍 `process.exit(0)`。**全绿 ≠ 用户看得见**，
  这一轮就是实例。

### 7.3 本轮差点误判的四地方（写下来免得下轮重走）

1. 第一轮扩展判据里 `pause-disabled-for-at` / `smart-window` / `settings-*` 全红，**是驱动的锅不是插件的锅**：
   (a) 没造第二条 `at` 任务就去查"第二行的暂停按钮"；(b) 「无草稿且无提醒」时按钮是 `disabled`，
   点它没反应 → 面板根本没开；(c) 设置卡入口是「插件页 → 已安装插件卡片标题按钮」，按文本匹配会点到侧栏的工作区行。
2. 一张叫 `PASS-pause-states` 的整页截图其实只拍到折叠头（多条时列表带 `hidden`），**图与结论对不上** →
   重拍成"展开 dock + 元素 bounding box 裁切"。
3. `indexSize` 前 8 次扫描都是 0（摘要 store 有分钟级时效），只看前几条会误判成"数据面也漂了"。
4. 跑完后真实 `~/.dsh` 里 `storages/cost-meter/ledger.json`、`storages/workspace.json`、
   `plugin-state/gitea-dispatch/…` 的 mtime 仍在变 —— 用「确认无实例进程后再等 40s 重采样」归因：
   它们由**活着的宿主**持续写，不是本轮写的。

### 7.4 隔离核对（本轮）

- `~/.dsh/.credentials.yaml` sha256 与 mtime **未变**；`sessions/`、`storages/`、`plugin-state/`
  相对基线**无新增条目**。
- 每个实例的会话/存储都落在自己的 `DSH_HOME`（`.verify/…/homes/<版本>/`，各 3–4 个会话目录）。
- 收尾 `pgrep` 无残留实例进程；本轮未在 `/tmp` 造 `fake-dsh-home-*`。`.verify/` 约 80M，已 gitignore。
- 未跑 `--deploy`、未设 `DSH_LATER_RELINK`。

### 7.5 本轮**没能**验证的部分

0.2.1-rc.3 / rc.4（树在本机有，但不在 `KERNEL_GENERATIONS` 表里，矩阵按表跑）；设置卡的
`loading→ready` 翻转路径（真 GUI 首帧即 ready）；悬浮卡片（hover card）的状态行增补；dock 进度条
CSS 动画相位与暂停/恢复的视觉冻结；插话投递的命令往返结果；`prefers-reduced-motion`、焦点管理、
键盘导航；en locale；侧栏收起 / 多工作区折叠等布局分支。

## 8. §7.1 两条缺陷的修复与复验（同日，`fix/badge-drift-detection`）

两条分开修，顺序是刻意的：**先让探测器能说话，再修被探测的东西**。反过来的话，选择器一改
探测器就永远沉默，等于把这次的教训原样留给下一个人。

| 提交 | 改动 |
|---|---|
| `5e4c20b` | 漂移判据从「选择器命中数」改成「**排除工作区行后**可标注行数」 |
| `329289a` | 行选择器去掉 `draggable="true"` 假设（被 0.1.7 证伪的那一个），只押 `aria-expanded` |
| `5485ce7` | 采集件补上 §7.2 两个缺口：console **warning** 进结论；badge 进判据；HTML / manifest / 退出码统一走同一份 `rowVerdict` |

复验用真 GUI，跑三代而不是只跑红的那两代——`0.1.2-rc.1` 原本是**好的**，放宽选择器必须证明
没把它弄坏：

```
0.1.2-rc.1   按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0   matched=12 badgeable=1
0.1.7-rc.1   按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0   matched=12 badgeable=1
0.2.1-rc.2   按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0   matched=12 badgeable=1
汇总：通过 3 / 不通过 0（exit 0）
```

对照 §7.1 修复前在 0.1.7 系上量到的 `selectorRows=11 / badgeable=0 / badges=0`：`matched`
从 11 变 12（会话行重新进入候选集）、`badgeable` 从 0 变 1、badge 实际注入 1 个。
`driftWarns` 为空是**正确**结果——判据现在只在「有提醒且可标注行为 0」时说话，这次是
「有提醒且有可标注行」。

证据：逐代结论在 `docs/media/ui-matrix-2026-10-28-realgui/matrix-after-fix.json`。真 GUI 帧
（三代各一张 PASS + 修复前四张 FAIL，成对保留）**不入库**，留在跑验证的机器
`.verify/ui-matrix/` 下；`0.1.7-rc.1` 那张能直接看到会话行「新会话」上的时钟 badge。
图片为何不入库见该目录 README 开头的说明。

`HTTP 401` 是正常输出不是故障：`instance.mjs:192-200` 把 200/401 都算「服务已起」，鉴权 token
走 URL 查询参数；若真是 401 页，`matched`/`dock`/`badge` 不可能有值。

### 8.1 当时的未判定 → 已由 §9 的全量复跑关闭

那一小节写的时候只复验了三代，剩下五代（0.1.5-rc.3 / 0.1.7-rc.2 / 0.2.0-rc.2 / 0.2.1-rc.3 /
0.2.1-rc.4）仍是"按同族形状推断"，不是实测。随后补了全 8 代的复跑，见 §9。

## 9. 全 8 代复跑（同日，`main` = `53774ac`）

两个面一起跑，且 **mount/function 逐代各起一个独立进程**——这是刻意的：`verify-across-kernels`
在同一进程里连跑多代时，前一代的 cordis / `dsh-*` 实例不会随换树消失，而同源守卫只看**解析
路径**、看不到**已加载实例**，这类污染仍可能报绿（§7.2 记过这条）。逐代一进程直接绕开。

**A. mount + function（8 代，各自独立进程）**

```
0.1.2-rc.1 … 0.2.1-rc.4   全部 GREEN
  内核=<代> · 同源=same · 投递 spliced=1 dispatch=Y · at 形状 5/5
  汇总：绿 8 / 红 0 / 未判定 0（逐代明细 .verify/across-kernels-*.json）
```

**B. UI 面（全 8 代，含此前不在表里的 rc.3 / rc.4）**

```
0.1.2-rc.1   按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0   matched=12 badgeable=1
0.1.5-rc.3   按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0   matched=12 badgeable=1
0.1.7-rc.1   按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0   matched=12 badgeable=1
0.1.7-rc.2   按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0   matched=12 badgeable=1
0.2.0-rc.2   按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0   matched=12 badgeable=1
0.2.1-rc.2   按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0   matched=12 badgeable=1
0.2.1-rc.3   按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0   matched=12 badgeable=1
0.2.1-rc.4   按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0   matched=12 badgeable=1
汇总：通过 8 / 不通过 0
```

对照 §7.1 修复前在 0.1.7+ 量到的 `selectorRows=11 / badgeable=0 / badges=0`：现在
`matched=12`（会话行重新进入候选集）、`badgeable=1`、实际注入 1 个 badge。
`drift=0`（自检不响）是**正确**结果——判据只在「有提醒且可标注行为 0」时说话。

**为什么信这组数而不只信 JSON**（§7.3 的教训：JSON 全绿而界面是空的）：
- 8 个实例目录、8 张 badge 截图 sha256 **各不相同**、mtime 间隔 ~15s，确认是 8 次独立启动；
- 人工看过 0.1.7-rc.1 与 0.2.0-rc.2 两张帧：会话行「新会话」上有时钟 badge，dock 行与面板
  同时在（0.2.0-rc.2 修复前是 FAIL 图）。
- 遗留 `/tmp/fake-dsh-home-*` = 0（§8 之外，`5485ce7` 之后测试不再攒垃圾，这里再次确认）。

证据：`docs/media/ui-matrix-2026-10-28-realgui/matrix-full-8gen.json`（入库）。截图不入库，
PASS/FAIL 成对留在 `.verify/ui-matrix/`；人工核对过的两帧为 `0.1.7-rc.1` 与 `0.2.0-rc.2`。

### 9.1 仍未判定（诚实的剩余部分）
`HTTP 401` 是正常输出（`instance.mjs` 把 200/401 都算服务已起，token 走 URL 参数），但它
意味着**鉴权后的真实用户路径**没有被逐请求核验；§7.5 列的界面分支（hover card 状态行、
进度条 CSS 相位、暂停/恢复视觉冻结、插话命令往返、`prefers-reduced-motion`、焦点与键盘导航、
en locale、侧栏收起/多工作区折叠）本轮**一条都没测**；设置卡 `loading→ready` 翻转路径仍未被
真 GUI 触发过（首帧即 ready），因此 §7 那条"运行时未复现"的定性不变。

## 10. 2026-10-30 修复：插件副本缺 `package.json`（宿主解析不到 bundle）

**现象**：`npm run verify:ui -- --versions 0.2.2-alpha.2` 走**官方入口**时 exit 1，
量到「按钮=N、dock=0、面板=N」。看着像插件在这一代坏了，实际插件根本没被加载 ——
隔离实例的日志里是：

```
dsh: skipping profile bundle "dsh-later": cannot resolve profile bundle
```

**根因在矩阵自己身上**：`scripts/ui-matrix/instance.mjs` 的副本清单在 `9b84101`
（2026-10-27 18:54，「隔离实例的副本跟着 `files` 白名单走」）里改成了
`package.json#files` 驱动的循环，而 `files` **不含 `package.json` 自身**（npm 发布时总自动
带上它，所以没人需要列）。副本缺 `package.json` → 宿主的 `dsh-app-boot` 解析不到该
profile bundle → 整插件 skip。三代的 `dsh-app-boot` 里都有这条 `cannot resolve profile
bundle` 路径（0.1.2-rc.1 / 0.2.1-rc.4 / 0.2.2-alpha.2 各 grep 到 1 处），所以这不是某一代
的问题，是**清单缺项**的问题。

**为什么之前的结论不用翻案**：上一轮全量 UI（2026-10-28，基线 `test/ui-face@d4a7895`）的
代码树**不含** `9b84101`（`git merge-base --is-ancestor 9b84101 d4a7895` 为假），用的还是
「手写四条清单」那版，`package.json` 在副本里；那轮 8/8 绿是**真实加载**的结果。
也就是说缺陷在 10-27 深夜就被引入，只是到本轮才有一次 UI 运行落在含它的树上 ——
本轮新发现的缺陷，不是旧结论要翻案。

**修法**：副本清单变成「**无条件** `package.json` + `files` 白名单 + 两个运行期目录」。
理由写进代码注释：`files` 只描述「发布物有哪些」，不描述「宿主解析 bundle 需要什么」；
后者是不可省略的运行期前提，不该被白名单顺手挡掉。
判据补在 `tests/ui-matrix-harness.test.mjs` 的既有用例里：断言 `package.json` 必须进副本，
并写明它**不是** `files` 成员却必须复制。

**复验**（同日，官方入口，未绕过）：

```
PLAYWRIGHT_MODULE=<…>/playwright npm run verify:ui -- --versions 0.2.2-alpha.2
### 0.2.2-alpha.2 … HTTP 401 按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0
汇总：通过 1 / 不通过 0
exit 0
```

（`HTTP 401` 是正常输出，见 §9.1；`badge=1` 与 `matched=15 / badgeable=1` 说明侧栏注入也在。）
截图入库：[`docs/media/ui-matrix-2026-10-30-realgui/`](../media/ui-matrix-2026-10-30-realgui/README.md)。

**口径变化一句话**：矩阵口径自本轮起包含 `package.json`，此前各代结果**不受影响**
（缺陷只在缺少它时导致宿主 skip；之前没有一代因此被误判为绿 —— 这是本轮新发现的缺陷，
不是旧结论要翻案）。

## 11. 「冷会话」这一维：入库材料里有一次真 GUI 运行，但**结论不可归因**；跨代次**未判定**（2026-11-10，基线 `main@3e6eef1`，插件 1.12.1）

**三档按可信度分开写，不许连读成一句。** #11b = 宿主级到期扫描器（`9c586e5` → PR #133 `f6ac902`，
2026-11-05，随 1.12.0 发布）。

### 11.1 存在这样一次运行（事实，材料在仓里）

`docs/media/verify-1.12.0/issue-11b/`：`result.json` + 两张 real-gui 图。按同目录 README 的 #11b 一节，
流程是建 `/later +2m`（dock 1 行）→ 停进程、同 `DSH_HOME` 重启、**全程不连浏览器** → 过到期点**再开 GUI**。
`result.json` 记 `verdict.coldSpliced = 1`、`coldDispatched = 1`、`pass = true`，step C 另有 `dockRows = 0`
与「页面出现提醒文本」= `true`；`real-gui-2-after-restart-cold-delivered-PASS.jpg` 量到的是**侧栏**出现了
「冷会话投递验证COLDUI11B」这条会话（主区停在另一个会话上，dock 里已投递的行没有入镜）。
**这一档只说「跑过、留了材料」，不等于冷投递已被证明。**

### 11.2 但那次运行的结论**不可归因**（两条硬伤，都可复跑）

**(a) 判据读日志的时机在「开浏览器之后」，而开浏览器本身就会补投。** 打开那条会话会让它的 runtime
当场挂上（`src/index.ts` 的 `agent/created` 回调 + `src/runtime-registry.ts` 的自愈 `ensure()` /
`drive()`），逾期记录随即被 fold 出来补投，写进同一条会话日志的同样是 `agent/inbox/spliced` 与
`schedule/change dispatch`。仓里现成的对照就是 `docs/verification.md`「服务端重启后，没人打开过的会话
不会按时投递」一节记的**修前**行为：同一套流程「打开那条会话，**立刻补发**」（`delivered=1`）。⇒ 「日志里有 dispatch」
分不清是冷扫描器投的还是一打开才补投的；入库材料里**没有**「连浏览器**之前**日志里已存在 dispatch」的
快照（原始日志在 `/tmp/ui11b/`，未入库）。**判据要成立，必须在连浏览器之前先读持久化日志确认 `dispatch`
已经存在**，再开 GUI 看画面。

**(b) 那次跑的是哪个代码状态没钉住，而 1.12.0 的发布物恰好带着「冷唤醒不投递」的缺陷。** 同目录 README
其它 issue 都记了 post 提交（#9 / #10 是 `71db603`、#11a 是 `542aa80`），**唯独 #11b 这一节没记**。
而 `mount()` 成功时返回的是 runtime 而非 `undefined`，所以 #11b 实现里的
`if (mounted === undefined) registry.drive(agent)` **条件恒假** ⇒ 会话被拉起来却从不驱动投递
（`src/index.ts` 的 wake 路径注释写明了这条后果）。两个发布物实测：

| 查的 | 命令 | 量到的 |
|---|---|---|
| 1.12.0 的包 | `npm pack dsh-later@1.12.0` → `package/lib/index.js` | `const mounted = registry.mount(agent);` 紧跟 `if (mounted === undefined) {` ⇒ **恒假 guard 在 1.12.0 发布物内** |
| 1.12.1 的包 | `npm pack dsh-later@1.12.1` → `package/lib/index.js` | 同一处已是无条件 `registry.drive(agent)`（`9867852` 改的，1.12.1 发布 `2026-11-06T05:58:30.624Z`） |
| guard 的引入时刻 | `git log -S'mounted === undefined'` | `8a74442`（2026-11-05 13:21 +0800）带进实现，**早于** 1.12.0 的发布时刻 `2026-11-05T09:30:19.094Z` |

⇒ 若那次跑的是 1.12.0 的包，冷唤醒**根本投不出**，`spliced=1` 只可能来自 (a) 里开 GUI 之后的补投，
正好落回不可归因。材料没钉提交点，这个可能性**排除不掉**。

### 11.3 跨代次的冷会话 UI 面：**未判定**

本文件的矩阵命令 `npm run verify:ui` **不覆盖**这一维。三条可直接复跑的检索：

| 要问的 | 量到的 | 所以 |
|---|---|---|
| 三面等到点了吗 | `scripts/ui-matrix/capture.mjs` 头部的三面清单（`1-composer` / `2-dock` / `3-panel`）用 `/later +30m`，同文件 4 处 `page.screenshot`（composer / dock / panel / badge）全在建完提醒当场拍，没有等到点 | 没有任何一帧涉及到期时刻 |
| 采集件看投递吗 | `grep -rnE 'dispatch\|到期\|spliced' scripts/ui-matrix/` = **1 处命中**，且是 `run.mjs` 的分工注释（明说事件形状归 `verify:kernels`）；代码路径 **0 处** | 矩阵不判投递 |
| 中途重启过实例吗 | `grep -rnE 'restart\|SIGTERM\|resumeSessionId' scripts/ui-matrix/` = **1 处命中**：`instance.mjs` 的 `stopInstance()`，只在**测完收尾**杀进程组 | 「重启后没人打开」这个状态在矩阵里根本不存在 |

另两条边界事实：基线里本文件 `grep -c '冷会话'` = **0**；§5 最后一行是 2026-11-02 的回归确认、§10 是
2026-10-30 的副本缺陷修复，**两轮都早于 #11b**。`docs/media/ui-matrix*` 三个证据目录里没有任何冷会话帧。

**跨代次这一维的证据目前只在非 GUI 面**：`scripts/verify-across-kernels.mjs` 的判据 3（冷会话到点投递，
进程内 `ctx.agents`，不起浏览器、不渲染 DOM）逐代次单列 `冷会话 spliced=N dispatch=Y`。

**同一维度的口径分歧，登记但不在此判定**：判据 3 的形状是 `agents.create(...)` → 命令建提醒 →
`coldHandle?.dispose?.()` → 等到点，量的是**打开过又被关掉**的会话；README「两档承诺」的第二档写的是
**从没被打开过**的会话。所以「`冷会话 spliced=1`」不能被引用成「README 那一档已实测」。改这一维归口在
跨内核脚本那条流（动 `scripts/verify-across-kernels.mjs` 的 `function` 面与本文件之外的
`docs/verification.md`），本文件只记录 UI 面覆盖到哪、差多少。

**要让这一维在本文件变绿需要补什么**（本轮未做，未排期，归 Lead）：把 `verify-1.12.0/issue-11b/` 那次
手工流程落成 `scripts/ui-matrix/` 里的**第四面**，并修掉 11.2 的两条不可归因——建一条 `+2m` 提醒 →
杀进程、同 `DSH_HOME` 重启 → **全程不连浏览器**，到期后**先读持久化日志**确认该会话自己的
`agent/inbox/spliced` 带本次 nonce 且 `schedule/change operation: dispatch` 已存在 → **再**开 GUI，断言
dock 出现这条已投递的行、侧栏 badge 由红回落；并且**钉住 post 提交点**（跑的是哪个 commit 的 `lib/`），
逐代次跑。不该塞进现有三张截图里冒充它们覆盖过。

### 11.4 补上可归因的那一份（2026-11-12，issue #144）

11.2 的两条硬伤已由 `npm run verify:cold`（`scripts/verify-cold-attribution.mjs`）补掉，证据落仓：
`docs/media/cold-attribution-2026-11-12/`。**11.1 / 11.2 的历史材料不改不删**，本节是另一份。

**跑的是什么**：内核 `0.2.1-rc.4`，插件 `1.12.2`（本仓 `lib/` 的实体副本，不是软链）。
同源判据 `auditPluginSources` 实测 **`ok: true, checked: 8, offenders: []`**——八个内核包全部解析在
被测树内。这条现在是硬前提：不同源时脚本直接不作数。

**顺序是闸门，不是注释**（11.2(a) 的正解）：分三个**独立进程**，每阶段只认磁盘上的持久化日志。

| 阶段 | 做了什么 | 结论 |
|---|---|---|
| phase1 | 起内核 → 用真命令建 `+8s` 提醒 → **不关进程**，宿主常驻 | `dispatchAtCreate = 0`（起点干净） |
| phase2 | 等到期点 + 一个兜底 tick 周期（90s）。**全程没有浏览器、没有 `agents.create`**，只读日志 | ⭐ `spliced = 1`、`dispatch = 1` → **OK** |
| phase3 | **仅在 phase2 判绿后**才连浏览器，只产出人眼材料 | 不参与判定 |

闸门实现见 `main()`：`phase2.dispatchBeforeBrowser.ok !== true` 时直接退出码 2 并写明「未连浏览器」。
phase3 第一版**没有产出可用画面**，两轮踩坑都记在这里（都已修）：

1. `browserOpened = false`：宿主 CLI 要求 profile 有 `dsh.profile.bundles` 清单，而起实例时只写了
   `cordis.yml`，`dsh` 直接报 `profile "x" does not exist`（`web.log` 留了原文）。补上清单。
2. 端口通了之后截到的却是一张 **`dsh web authentication required` 认证失败页**：隔离 home 没有
   `~/.dsh/.credentials.yaml`，`mintCookie` 签出的 cookie 验不过。把真实凭据软链进来（只读，
   与 `scripts/ui-matrix/instance.mjs` 同一做法）。

修完本次实测 `guiRendered = true`、`authWallSeen = false`，截图已入库
（`phase3-browser.png`，侧栏可见那条 `Untitled · 1min` 的会话，就是本次从未被打开过的那条）。

**判据也跟着补了**：`phase3.json` 现在记 `guiRendered`，它要求页面**不是**认证墙；
只看 `browserOpened`（端口有 HTTP 响应）会把那张失败页算成"拿到了画面"——这是典型的技术上算通过、
实际什么都没看到。

**这不影响本节的结论**：判定只认 phase2，而 phase2 全程没有浏览器。但 phase3 拿到的画面只是
人眼材料，**不许读成「冷投递的 UI 面已经判过了」**。

**post 提交点**（11.2(b) 的正解）：被测产物是同源审计的同一份 `lib/`；脚本在 `phase1.json` 里记
`sameSource` 与 `version`，不再靠事后猜。

**这一档的诚实边界**：
- 只跑了**一代**（`0.2.1-rc.4`），不是逐代次。§11.3 表里「跨代次未判定」对**本脚本**仍然成立。
- phase3 拿到了真 GUI 画面，但**没有**对「dock 出现已投递行、badge 由红回落」做结构化断言——
  画面是"事后复核"材料，不是判据。那两条仍记为**未验证**。
- 与 11.1 那次的历史材料**不是同一次运行**，两者不能互相引用。

### 11.5 与 `verify:kernels` 的分工（issue #144 第 3 条）

`verify:kernels` 的判据 3 是 `create → dispose → 等`，会话**被打开过**；`verify:cold` 的
phase1 起的是「宿主在跑、但没有任何 agent 挂在该会话上」，到点只靠宿主级扫描器把它拉起来。
两维并列、不替换，已在 `scripts/verify-across-kernels.mjs` 的文件头纪律 4 里写明。
**没有**把 `verify:cold` 塞进 `verify:kernels` 的矩阵：那需要改矩阵的判据面，而矩阵这一轮已经
在「判据 3 覆盖不到」这件事上给过一次假绿，不该再叠一层。
