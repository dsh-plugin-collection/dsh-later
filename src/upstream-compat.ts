/**
 * 上游内核跨代兼容层：**再导出门面**。
 *
 * ## 这个文件现在只剩一件事：把三个兼容子模块的导出面原样摊开
 *
 * 2026-11 之前它是一个 1095 行的单文件，混装三种读者完全不同的东西：
 *
 *  - **代次矩阵**（`KERNEL_GENERATIONS` 台账 + 由它推导的 peer / engines 范围）
 *    → 搬到 `kernel-matrix.ts`。读者只有 `scripts/sync-peer-matrix.mjs` 与代次护栏测试
 *    （`upstream-compat` / `peer-range-fold` / `readme-facts` / `support-surface` …）。
 *  - **Session 读取器与 root agent 判定**（`readOwnEvents` / `readLogCursor` / `isRootAgent` …）
 *    → 搬到 `session-surface.ts`。这是宿主运行期**逐次投递都要走**的那一半。
 *  - **内核版本探测**（`readKernelVersion` / `versionNearEntry` / semver 比较）
 *    → 搬到 `kernel-version.ts`。`schedule-compat.ts` 与 `attachment-blocks.ts` 靠它判 kind 与附件。
 *
 * 切分依据是「**谁在读它**」，不是「它讲的是哪件事」：前两份读者完全不相交，第三种两边都用。
 * 这样改一个新 rc 时，改台账的人不必再翻运行期探测器，读 Session 形状的人也不必穿过
 * 300 行代次实证注释。
 *
 * ## 硬约束：`lib/upstream-compat.js` 的导出面**逐项不变**
 *
 * `tests/` 与 `scripts/` 里有十几个文件写的是 `import … from '../lib/upstream-compat.js'`
 * （`upstream-compat` / `peer-range-fold` / `support-surface` / `generation-tags` /
 * `channel-tags` / `fold-cache-cursor` / `roots-compat` / `kernel-version-source-kind` …），
 * 还有 `scripts/sync-peer-matrix.mjs`、`scripts/ui-matrix/run.mjs`、
 * `scripts/verify-cold-attribution.mjs`、`scripts/verify-across-kernels.mjs`。
 * 断了任何一个名字就是红一片，所以三条 `export *` **不是**可选的便利写法，是这个
 * 门的**契约**。
 *
 * ⚠️ **别把这个文件删掉、也别把 `export *` 换成按名再导出后漏项**。理由有两条：
 *
 *  1. 导出面契约（上面那段）。按名再导出还多一条隐性风险：新增一个导出时容易忘了加。
 *  2. `scripts/lib-reachability.mjs` 的判据。它从 `lib/index.js` 出发做静态 import BFS，
 *     把 `export * from './x.js'` 解析成一条普通的 `from '…'` 边。上面的三条再导出因此
 *     把 `lib/kernel-matrix.js` / `lib/session-surface.js` / `lib/kernel-version.js`
 *     全部拉进宿主闭包，三个新产物都不会被判成「可达性红」。
 *     ——**这就是本设计不需要在 `src/index.ts` 里另接一条引线的全部原因**。刻意不接：
 *     宿主运行期并不按代次分支，硬接一条会让「宿主真在用代次矩阵」变成假话，而门禁
 *     （`check:lib-reach`）本来就有一条正当的放行路径（经门面的再导出）。
 *
 * ## 支持的下界是 0.1.2-rc.1（issue #95 的结论，issue #101 的兼容层补回 0.1.2/0.1.5）
 *
 * 2026-10-26 用「把整条 `@deepseek-ai/dsh*` 依赖线换成目标代次后跑本仓 tsc」量了一遍，
 * 当时 0.1.1 / 0.1.2 / 0.1.5 三代都是红的，于是先把下界收到 0.1.7-rc.1（PR #98）。
 * 随后按同一份测量把**能兼容的都补回来**（PR #101）：
 *
 *   · `0.1.5-rc.1`：图标在 0.1.7 之前叫尺寸后缀（`IconClockOutline16` / `IconChevronDownOutline14`），
 *     0.1.7 起改成 `…OutlineRegular`；`Tooltip` 的 `portal` prop 也是之后才有；
 *     `fileMediaUrl` 在那代的 `dsh-util-workspace-path` 里没有；`schemastery 3.18.2` 还缺
 *     `Schema.volatile()`（缺了会整条插件加载失败）。这些收进 `primitives-compat.ts` /
 *     `workspace-path-compat.ts` / `index.ts` 的能力探测（新名优先、缺方法则降级）。
 *     该代按 **rc.3** 验证（rc.1 的默认安装会 caret 混装 rc.3 组件、装配即失败，见该代注释）。
 *   · `0.1.2-rc.1`：除上面那些，还缺 `FileTypeIcon` / `fileSizeText`（降级为回形针图标与本地尺寸文案），
 *     宿主侧 `CommandInputDescriptor` 无 `attachments`、`dsh-llm` 无 `FileBlock`、
 *     `ContentBlock` 无 `file` 变体（文件附件降级为 `[附件] 名字` 文本块）。同样两个 tsconfig 0 条。
 *   · `0.1.1-rc.2`：**无法自证** —— `@deepseek-ai/dsh-util-workspace-path@0.1.1-rc.2` 在 registry
 *     未发布（`npm view` 404），依赖装不出；不是代码问题，任何工具都给不出结论。故不入表。
 *
 * 入表标准因此固定为「**装配功能 + 跨代 tsc 两面都过**」，见 `kernel-matrix.ts` 的
 * `KERNEL_GENERATIONS` 注释（台账已整段搬到那里，含每一代的实证记录）。
 *
 * 历史背景（本模块存在的原因）：0.1.1 → 0.1.2 之间有多处不兼容，此前散落在
 * user-tools / index / package.json 各处。上游每发新 rc 需要：
 *   1. package.json peer + dev 各包补一枚举项（node-semver 不把预发布算进范围）
 *   2. Session API 形状若有变化，只改 `session-surface.ts` 的 read* 函数
 *
 * 新 rc 落地 checklist：
 *   - 在 `kernel-matrix.ts` 的 `KERNEL_GENERATIONS` 追加一代（id + sessionApi；peer 条款形状
 *     由 `genPeerRange(id)` 推导，**不手抄**）。**这张表是「已完整
 *     验证」的台账**：`sync-peer-matrix` 只在 devDependencies 的值**缺失或仍是范围串**时
 *     才把它固定到表里最新那一代；值已是具体版本就原样保留（现在是 `0.2.1-rc.2`，见
 *     `tests/upstream-compat.test.mjs` 那条「dev 固定代次允许落后于表里最新一代，但落后必须
 *     显式登记」）。所以入表**不会**自动把本地编译与回归换到新一代：要换得人显式改 dev。
 *     反过来，只跑过 mount（装配 + 真投递）而没跑过 type/gate 面的版本**不要**急着入表
 *     ——这张表是「已完整验证」的台账，入表就是声明四面都过了。
 *   - 跑 `node scripts/sync-peer-matrix.mjs` 重写 package.json：**peer 逐代枚举** +
 *     **`engines.dsh` 由本表按 tuple 上界推导**（两者都别再手抄，见 `enginesDshRange`）
 *   - 跑 `npm test`（含 tests/upstream-compat.test.mjs 矩阵护栏与
 *     tests/support-surface.test.mjs 的支持面护栏）
 *   - 跨代 tsc + 功能面：`node devkit/matrix.mjs --versions <代次> --steps gate,peer,typecheck`
 *     与 `node scripts/verify-across-kernels.mjs --versions <代次>`
 *
 * ## 2026-10-28 补登记：`0.2.1-rc.3` / `0.2.1-rc.4`
 *
 * 这两代此前只跑过 mount/function，所以刻意留在表外；现已补齐 type 与 gate 四面并**正式入表**
 * （逐代实证见 `kernel-matrix.ts` 里对应条目注释）。连带效果：devDependencies 由 sync 固定到
 * 表里最新一代，本地编译与回归基准随之移到 `0.2.1-rc.4` —— 这正是当初推迟入表的理由，
 * 如今已用真换线 tsc 覆盖。
 *
 * ## 为什么这里要读内核版本号（issue #75）
 *
 * 有些代次差异**不能靠符号存在性推断**，因为上游的两个破坏性变更不在同一个 rc 落地：
 * `kind:'plugin'` 在 **0.1.7-rc.1** 就被 v4 准入拒绝了，而 `renderEveryReminderBatchFraming`
 * 的改名要到 **rc.2** 才发生。rc.1 于是是一代「旧符号还在、旧 kind 已死」的组合代——
 * 任何按符号探测的分支都会在这里选错，且**选错是静默的**（提醒到点 100% 不投递，日志里没有
 * 一句能读的话）。0.1.5 与 0.1.7-rc.1 的 `dsh-schedule` 导出面在这两个版本上逐符号相同
 * （registry 里 `@deepseek-ai/dsh-schedule@0.1.5-rc.1` 与 `0.1.7-rc.1` 都存在，实测
 * `renderEveryReminderBatchFraming` / `allocateScheduleId` 两边都在），所以符号判据
 * 结构上不可能区分它们——只有版本号能。
 *
 * 于是规则是：**版本号优先，符号探测退居降级路径**。符号探测仍然留着，因为版本读不到时
 * 它比「猜一个」强；但那条路径必须**可见**（一次 `console.warn`），否则就是回到本次事故
 * 的成因：错得很安静。实现见 `kernel-version.ts`。
 *
 * @module dsh-later/upstream-compat
 */

// 三条 `export *` 是导出面契约 + lib-reach 判据的共同载体，理由见文件头那两段。
// 顺序按「台账 → 读取器 → 版本」：与读者的层次一致，也让产物里的 import 顺序稳定。
export * from './kernel-matrix.js';
export * from './session-surface.js';
export * from './kernel-version.js';
