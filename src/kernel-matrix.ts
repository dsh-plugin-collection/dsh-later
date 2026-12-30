/**
 * 内核代次矩阵：`KERNEL_GENERATIONS` 台账，以及由它推导的 peer / engines 范围串。
 *
 * ## 为什么从 `upstream-compat.ts` 拆出来
 *
 * 这个模块只被两类读者消费：`scripts/sync-peer-matrix.mjs`（把台账同步进 package.json）
 * 与代次护栏测试（`tests/upstream-compat.test.mjs` / `peer-range-fold` / `readme-facts` …）。
 * 宿主运行期**从不按代次分支**——它只读 Session 形状与内核版本号（见
 * `session-surface.ts` / `kernel-version.ts`）。把台账留在兼容层里，等于让「谁在读代次」
 * 这个问题永远答不出来：一张 300 行注释的数据表与运行期探测器挤在同一份 import 里。
 *
 * ## 与 `upstream-compat.ts` 的关系（别把门面删了）
 *
 * 本模块的导出仍是 `lib/upstream-compat.js` 导出面的一部分，经门面的 `export *` 再导出
 * （`tests/` 与 `scripts/` 里有大量 `import … from '../lib/upstream-compat.js'`）。
 * 门面那三条再导出同时满足 `scripts/lib-reachability.mjs` 的判据：它从 `lib/index.js`
 * 做静态 import BFS，把 `export * from './x.js'` 当成一条普通的 `from '…'` 边，
 * 于是 `lib/kernel-matrix.js` 落进闭包。所以**不需要**（也不应该）在 `index.ts` 里
 * 另接一条只为过门禁的引线——那会让「宿主真的用到了代次矩阵」变成一句假话。
 *
 * 台账注释本身不变：入表标准、逐代实证、以及 `engines` 与 peer 为什么是两种形状，
 * 全部原样留在 `KERNEL_GENERATIONS` 与 `enginesDshRange` 上。
 *
 * @module dsh-later/kernel-matrix
 */
import { compareVersions } from './kernel-version.js';

/**
 * 已验证的内核代次（peer 枚举的唯一事实来源）。
 *
 * 入表的标准是**两面都过**：装配/功能（`verify-across-kernels.mjs`）与**跨代类型编译**
 * （把整条 `dsh-*` 依赖线换成该代次后 tsc 双项目零错）。只有后者才拦得住「旧内核没有这个
 * 能力 / 这个符号改了名」——issue #95 就是这么把 0.1.1 / 0.1.2 / 0.1.5 三代请出表的。
 *
 * - `id`：semver 精确版本（发布 tag）
 * - peer 条款由 `genPeerRange(id)` 从 id 推导：`>=<id> <该段上界>`（逐代枚举 + 各带上界；
 *   上界默认是该段下一 patch 的 `-0`，**末代可用 `ceiling` 字段显式放宽**，见 issue #257）
 * - `ceiling`（可选）：该代所在 tuple 的显式排他上界，覆盖「下一 patch `-0`」的推导值。
 *   `0.3.0` 段的五代（`rc.1` 至 `rc.5`）逐代都带它（`0.5.0-0`）：0.3.x 的补丁线一次收掉，
 *   不必等内核出了 `0.3.1` 再重走一遍「登记 + 放开上界 + 重发」；`0.4.0-alpha.1` 这类
 *   0.4 线预发布也不再被 `<0.4.0-0` 挡在外面（issue #17）。**末代 tuple 已经是 `0.4.0`**，
 *   它同样声明 `0.5.0-0`：不声明的话推导值是 `0.4.1-0`，比 0.3.0 段更窄，会凭空多出一条
 *   被前者整个包含的条款。
 * - `sessionApi`：Session 读日志的形状（见 readOwnEvents / readInheritedEventCount）。
 *   现在表里**没有任何一代用 `legacy-events`**（0.1.1 已出表）；该取值与 read* 的兜底分支
 *   保留为防御——第三方伪造 Session、或未来某代悄悄改形状时，失败要可诊断而不是抛 undefined。
 */
export const KERNEL_GENERATIONS = [
  {
    /**
     * `0.1.2-rc.1` 代次：Session 形状已是 `ownEvents()` + `inheritedEventCount`（0.1.1 的
     * `.events` + `header.seedLength` 到这里已经改成新形状）。
     *
     * 与 0.1.7+ 的差异是**能力/命名**而不是 Session：UI 原语缺 `FileTypeIcon`/`fileSizeText`、
     * 图标用尺寸后缀名、`Tooltip` 没有 `portal`、`CommandInputDescriptor` 没有 `attachments`、
     * `dsh-llm` 没有 `FileBlock`、`ContentBlock` 没有 `file` 变体。这些全部收在
     * `src/client/primitives-compat.ts`、`src/client/workspace-path-compat.ts` 与宿主侧
     * 的兼容层里（见 issue #95 / #101），跨代 tsc 两个项目都是 0 条错误。
     */
    id: '0.1.2-rc.1',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.1.5` 线：**列 rc.3，不列 rc.1**（实测结论，见下）。
     *
     * Session 形状未变（仍 `ownEvents()` + `inheritedEventCount`）；`dsh-schedule` 的导出面与
     * 0.1.7-rc.1 **逐符号相同**（`renderEveryReminderBatchFraming` / `allocateScheduleId` 两边都在），
     * 所以**符号判据区分不了这两代**，只能读版本号（issue #75）。
     *
     * 为什么 id 是 rc.3：`@deepseek-ai/dsh@0.1.5-rc.1` 的内部依赖写的是 `^0.1.5-rc.1`，
     * 按默认安装会把整条插件线解析到 **rc.3**（实测 lockfile 里 238 个 `@deepseek-ai/dsh*`
     * 有 237 个不是 rc.1）——也就是说这一代用户实际拿到的是**统一的 rc.3**，能验证的形态也只有它。
     *
     * ⚠️ 早先这里写的是「rc.1 启动器 + rc.3 组件混装**装不起来**」，那是**误判**，别再照着它做
     * 决定。逐插件补全 peer 后同一棵树能 mount（投递 spliced=1 / dispatch=Y / at 5/5）。当时的
     * RED 来自 `scripts/verify-across-kernels.mjs` 自己的两个装配口径：① 写死顶层
     * `dsh-app-boot` 路径，而纯 rc.1 安装会把它嵌到 `dsh/node_modules` 下；② 用
     * `--legacy-peer-deps` 跳过 peer，而 `ensureBootPeers` 只补 app-boot 一棵线——
     * `dsh-session-persistence-jsonl` 是靠 **peer** 拿 `dsh-session-persistence` 的，于是报
     * `Cannot find package`。这两个洞应当修在脚本里；在此之前，脚本对 rc.1 的 RED **不构成**
     * 「该代不支持」的证据。
     *
     * 该代还有一处 schemastery 差异：`s.object(...).volatile()` 在它装的 **3.18.2** 上不存在
     * （整条插件加载失败，`…volatile is not a function`）—— 已在 `src/index.ts` 里做能力探测降级。
     *
     * UI 侧差异（图标尺寸后缀名、`Tooltip` 无 `portal`、`fileMediaUrl` 缺失）由
     * `primitives-compat.ts` / `workspace-path-compat.ts` 兜住；它本身有 `FileTypeIcon`/`fileSizeText`。
     */
    id: '0.1.5-rc.3',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.1.7-rc.1`：**必须单列的组合代**（issue #75）。
     *
     * 上游两个破坏性变更不在同一个 rc 落地：
     *  - **本代已删** 消息 `source.kind:'plugin'`——实测它的
     *    `@deepseek-ai/dsh-session-format-v3-to-v4` 在写入时刻对 `kind === 'plugin'`
     *    直接 throw `format v4 message requires a producer-owned source kind`；
     *  - **本代未改** `renderEveryReminderBatchFraming` 的名字（改名到 rc.2 才发生），
     *    `allocateScheduleId` 也**仍在**导出（rc.2 才删）。
     *
     * 于是任何按 `dsh-schedule` 符号存在性做的分代在这里必然判错：rc.1 的导出面与
     * 0.1.5 **逐符号相同**（两版都在 registry，实测 `renderEveryReminderBatchFraming`
     * 与 `allocateScheduleId` 两边都有）。区分它们只有版本号，见
     * `schedule-compat.ts:messageSourceDecision()`。
     *
     * 选错的后果是静默的：提醒到点 100% 不投递，会话日志里既没有
     * `schedule/change operation:dispatch`、也没有那句校验报错（它在宿主 stdout），
     * 用户只看到「超时未确认」。实测（devkit `func-later --case drive-gates`）：
     * rc.1 上 `fold` 由 active 1 → 0（窗口过期，不是消费），`agent/inbox/spliced`=0。
     *
     * `sessionApi` 仍是 `own-events`：Session 形状这一面本代未变，变的只是消息准入。
     */
    id: '0.1.7-rc.1',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.1.7` 代次（此处指 rc.2 起）：Session 形状仍未变（`ownEvents()` + `inheritedEventCount`）；
     * `dsh-schedule` 的三处破坏性变更（`allocateScheduleId` 删除、
     * `renderEveryReminderBatchFraming` 改名 `renderRecurringReminderBatchFraming`、
     * `createAfterScheduleRecord` 新增必填 `title`）**全部收敛在
     * `schedule-compat.ts`**——调用点 `user-tools.ts` / `runtime.ts` 不含版本分支。
     *
     * 三条差异在 bridge 里按「存在性择一」（framing）或「统一用新语义」
     * （UUID id、title 派生）处理，两代行为一致，故可安全同时声明这两个范围。
     *
     * ⚠️ 但「与 0.1.5 行为一致」这条**对消息 source kind 不成立**：`plugin` kind 的淘汰
     * 落在 rc.1，比这里登记的 rc.2 早一个 rc，所以 source kind 一律走
     * `schedule-compat.ts` 的版本判定，不走符号存在性（issue #75）。
     *
     * 不单列 0.1.6-alpha.*：alpha 线无独立兼容面，且 0.1.7 已覆盖其功能面。
     */
    id: '0.1.7-rc.2',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.2.0` 代次：内核跨了次版本号（0.1 → 0.2），但本插件依赖的 API 面
     * **全部保持**。逐项核对（见 docs/verification.md「0.2.0 兼容核对」）：
     *
     * - Session：形状未变（`ownEvents()` + `inheritedEventCount`）
     * - dsh-schedule：0.1.7 的三处破坏性变更即为 0.2.0 现状；`foldScheduleEvents`
     *   / `renderReminderFraming` / `resolveEveryOccurrence` / `decodeScheduleChange`
     *   / `scheduleView` / `ScheduleId` 导出面完整，且
     *   `renderRecurringReminderBatchFraming` 仍在 —— `schedule-compat.ts` 无需改动
     * - dsh-llm：`createUserMessage` / `boundContextSummary` 仍在；`MessageSourceMap`
     *   已无 `plugin` kind，仅剩 user/model/tool/system-prompt，而 dsh-schedule
     *   声明的 `schedule` kind 经 module augmentation 并入 —— 0.1.7 分支继续适用
     * - dsh-agent：`followup()`（next-turn）与 `steer()`（next-step）语义未变
     * - dsh-tools：`defineTool` 仍在
     *
     * 实证：以 0.2.0-rc.2 类型面对 `src/**`（host 端）跑 `tsc --noEmit` **零错误**，
     * 且本地 183 项测试全绿。
     *
     * 附带影响：0.2.0 内核开始**强制**校验本范围（peer 不满足即整插件不加载，
     * 此前只是警告）。故这一代次的缺失曾让插件在 0.2.0 上完全失效。
     */
    id: '0.2.0-rc.2',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.2.1` 代次：版本号只跳了补丁位，但**不是零差异**，逐项核对如下
     * （详见 docs/verification.md「0.2.1 兼容核对」）：
     *
     * - Session：形状未变 —— `ownEvents(): readonly SessionEvent[]` 与
     *   `inheritedEventCount: SessionLogOffset` 仍在（0.2.1-rc.2 类型声明实测），
     *   `readOwnEvents` / `readInheritedEventCount` 原样可用
     * - dsh-schedule：`renderRecurringReminderBatchFraming` 仍在导出，
     *   `scheduleMessageSource()` 的版本判定继续命中 `kind:'schedule'`（判定方式已从
     *   符号存在性换成内核版本，issue #75；本代两种口径结论一致），
     *   不新增分支；`createAfterScheduleRecord` arity 仍为 5；其余依赖的导出面完整
     * - 唯一差异：`ScheduleInputError` 多一个 `subagent_session` 码。它由上游
     *   `create` 对「委派子代理 Session」的拒绝产生，而本插件自己 append
     *   `schedule/change`、不经过该服务，故只需在 `user-tools.ts` 的错误码联合里
     *   登记（翻译器直通），业务逻辑无分支
     * - dsh-llm / dsh-tools：`createUserMessage` / `boundContextSummary` /
     *   `defineTool` 均在
     *
     * 实证：devDependencies 全量固定到 0.2.1-rc.2 后，host + client 两条
     * `tsc --noEmit` 零错误，`npm test` 407 项全绿。
     */
    id: '0.2.1-rc.2',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.2.1-rc.3` / `0.2.1-rc.4` 两代：上游只往前走了 rc 号，实测四个面与 rc.2 无差异。
     *
     * 实证（2026-10-28，本机 `~/dsh-versions/<代>` 树，`--no-install` 复用）：
     * - mount + function：各起**独立进程**跑，GREEN；`同源=same`（同源守卫通过）、真投递
     *   `agent/inbox/spliced` 命中、`schedule/change dispatch` 在、`at` 五形状 5/5。
     * - type：换线 19 处后 host + client 两个 tsconfig 均通过。
     * - gate：用**该代自己的** `evaluatePluginCompatibility` 判 pass，最新语义亦 pass。
     *
     * 为什么单独登记而不是"反正 engines 的 `0.2.1` 段上界已经放行"：登记 peer 侧是必需的
     * ——`0.2.1-rc.3/rc.4` 运行时读 engines，但同段的更晚版本、以及**别的**读 peer 的运行时
     * 都可能在混合部署里出现；更重要的是这张表是「已完整验证」的台账，跑过就得记，
     * 否则下一次有人问「rc.4 到底验没验」，答案又只能靠猜。
     *
     * ⚠️ 入表的连带后果：`sync-peer-matrix` 把 devDependencies 固定到**表里最后一代**，
     * 因此本地编译与回归的基准代次随之前移到 `0.2.1-rc.4`。
     */
    id: '0.2.1-rc.3',
    sessionApi: 'own-events' as const,
  },
  {
    /** 见上一条 `0.2.1-rc.3` 的实证说明；同样四面全绿。本代是 `0.2.1` tuple 的最后一代。 */
    id: '0.2.1-rc.4',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.2.2` 代次（首个预发布 `0.2.2-alpha.2`，issue #118）。
     *
     * **本次适配的形状是「声明面缺失 + 运行时契约变化」，不是「修一个已经炸掉的编译错误」。**
     * issue 里那条「`src/domain.ts` 的 StateMap 声明在 alpha.2 上会让 tsc 报错」的前提实测
     * 不成立：module augmentation 允许新增一个**不存在**的 interface，所以 tsc 一个错都不报。
     * 静默无效比报错更危险——那块声明没有任何代码在读，只是看起来像兼容。
     *
     * 逐项核对（实证见 docs/verification.md「0.2.2-alpha.2 兼容核对」）：
     *
     * 1. **`SessionProjectionStateMap` 移除**：alpha.2 的类型包里该接口已不存在
     *    （`grep -c SessionProjectionStateMap lib/types/*.d.ts` 两个文件都是 0；rc.2 上是
     *    7 + 1 处）。落点：删除 `src/domain.ts` 的整个 augmentation 分支（**保留**
     *    `SessionProjectionMap`，客户端 wire 视图类型仍靠它）。状态类型改由投影单元自身的
     *    `stateSchema` 泛型承载，跨代边界收敛在 `src/projection-registration.ts`。
     *
     * 2. **`register()` 返回契约变更**：≤0.2.1 返回同步 disposer（`() => void`）；
     *    alpha.2 起返回 `Promise<ProjectionHandle<S>>`，契约明确要求
     *    *Callers must await registration before publishing consumers*。⚠️ alpha.2 实际返回的是
     *    `Object.assign(dispose, { then, catch, finally, [Symbol.toStringTag]: 'Promise' })`
     *    ——**可调用且是 thenable**，所以形状判定必须 thenable 优先，否则会命中兜底 disposer
     *    并静默丢掉 await（`dsh-session-projection/lib/index.js:80-109`）。落点：
     *    `src/projection-registration.ts`（投影注册唯一的 `as never` 边界 + 形状判定）与
     *    `src/index.ts` 的异步 effect body（cordis 4.0.1 的 `Effect` 接受
     *    `Promise<Disposable>`，在 fiber 激活前 await 它）。老代次走同一入口，不新增版本分支。
     *
     * 3. `registry.stateOf(session, key)` 标 `@deprecated`（改读 awaited 注册拿到的
     *    `handle.stateOf(session)`）：本插件**未直接调用**过它（`grep -n stateOf src/` 无命中），
     *    知悉即可，不改调用点。
     *
     * 4. **`wire.summary?: boolean` / `SessionProjectionSummaryExcluded<T>` 本次不采纳**
     *    （有意识的「不做」，不是漏了）。理由两条：
     *    - 类型层跨代不可表达：`SessionProjectionSummaryExcluded<T>` 只在 alpha.2 才有，
     *      把 map 条目包成它会让更早的 8 个代次（表内共 9 条）在对端 tsc 上全部报
     *      「找不到名字」——TypeScript 没有「某代次没有就退化成 `T`」的写法，除非在
     *      `upstream-shims.ts` 另造一个 `LookupSummaryExcluded<T>` 条件类型；而**运行时**
     *      `summary:false` 又会被老代次当未知字段忽略，两边语义不对等。
     *    - 现状即目标状态：alpha.2 的擦除层是 `wire.summary !== false`
     *      （`lib/index.js:121`），本插件不写该字段 ⇒ 等价 `true`，wire 形状与本代之前完全一致。
     *      真要排除 summary 再单开 issue，连老代次语义一起处理。
     *
     * 5. Session 读日志的形状**未变**：`ownEvents(): readonly SessionEvent[]` 与
     *    `inheritedEventCount: SessionLogOffset` 都在（alpha.2 `dsh-session` 类型声明实测），
     *    故 `sessionApi` 仍是 `own-events`，`readOwnEvents` / `readInheritedEventCount` 原样可用。
     *
     * 本次入表**不移动 devDependencies 基线**：`sync-peer-matrix` 只在「值缺失或仍是范围串」
     * 时才把 dev 改写成最新代次，而这里已是具体版本（0.2.1-rc.2），保持稳定的本地编译基线，
     * alpha 不进 dev。所以新增这一代只改 `engines.dsh` 与 8 枚 kernel-scoped peer 的范围串。
     *
     * 实证：见 docs/verification.md（四面 mount/function/type/gate 的结论由 verify-kernels 回填）。
     */
    id: '0.2.2-alpha.2',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.2.2-alpha.3` 代次（GitHub issue #12）——**dsh-schedule 的导出面破坏**。
     *
     * 这一代把整套事件溯源 API 换成了 domain / task 模型：`decodeScheduleChange`、
     * `foldScheduleEvents`、`scheduleView`、`SCHEDULE_CHANGE_VERSION` 四个符号**被移除**。
     * 而本插件原来在 `projection.ts` / `user-tools.ts` 里**具名导入**了其中三个，
     * ESM 链接期硬失败 ⇒ 整条 fiber 不激活、命令和面板全不可用（`1.12.0` 及更早全部中招）。
     *
     * 修复不是本表（本表只管「声明 + 逐代验证」），而是把那三处改成 namespace 访问 +
     * 缺失时用本仓等价实现（见 `schedule-compat.ts` 的 `decodeScheduleChangeCompat` 与
     * `user-tools.ts` 的 `scheduleViewCompat` / `foldScheduleEventsCompat`）。
     *
     * **仍在的符号**（实测 alpha.3 / rc.1 的 `export {}`）：`resolveEveryOccurrence`、
     * `renderReminderFraming`、`ScheduleId`、`ScheduleInputError`、`decodeScheduleRecord`、
     * `scheduleDomain`、`ScheduleService`。所以「周期任务第几次该发」与提醒文案可以继续用上游。
     *
     * session 形状未变（`ownEvents()` + `inheritedEventCount`），故 `sessionApi` 仍为
     * `own-events`；类型面由 `dsh-schedule` 的 `ScheduleChange` 等仍存在，逐代 tsc 覆盖。
     */
    id: '0.2.2-alpha.3',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.2.2-rc.1` 代次：与 alpha.3 的 dsh-schedule 导出面**逐符号相同**（同为 32 个导出，
     * 同样缺那四个旧符号），所以修复面无需再改，只是把一个新的 rc 纳入实测与声明。
     */
    id: '0.2.2-rc.1',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.2.2-rc.2` 代次（issue #158 / 后续 roots() 兼容）：四面实测全绿。
     *
     * 这一代对本插件有两处破坏性变更，都已收敛：
     *  - **primitives 删掉 `useAnchoredPosition`**（面板锚定）→ 客户端改走 CSS 锚点定位，
     *    见 `src/client/primitives-compat.ts` 的 `PANEL_ANCHOR_BACKEND`；
     *  - **`AgentRegistry.roots()` 被删**（store entry 无 owner，只剩 get/list）→ 本文件的
     *    `isRootAgent` / `liveRootAgents` 按会话头 `delegationDepth` 补位。
     *
     * 实证（`node scripts/verify-across-kernels.mjs --versions 0.2.2-rc.2 --steps
     * mount,function,type,gate`）：`同源=same`、投递 `spliced=1 dispatch=Y`、
     * 已关闭会话 `spliced=1 dispatch=Y`、`at 形状 5/5`、type 换线 19 处两个 tsconfig 通过、
     * gate 本代与最新都 pass。修复前这一代是 RED（投递 spliced=0、tsc 4 条 `roots` 报错）。
     */
    id: '0.2.2-rc.2',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.2.2-rc.3` 代次（issue #168 的前置验证）：五面实测全绿。
     *
     * 这一代是内核**三轨分发**（`latest`=0.2.2-rc.1、`next`=0.2.2-rc.3、
     * `alpha`=0.2.2-alpha.3）之后的第一枚验证过的 `next` 轨版本。对本插件**没有**
     * 新的破坏性变更：`dsh-schedule` 的 `createAtScheduleRecord` /
     * `createAfterScheduleRecord` / `resolveEveryOccurrence` / `canonicalize` 都在，
     * `dsh-client-ui-primitives` 与 rc.2 一样没有 `useAnchoredPosition`（CSS 锚点
     * 兼容层继续生效，见 `src/client/primitives-compat.ts` 的 `PANEL_ANCHOR_BACKEND`），
     * `sessionApi` 也仍是 `own-events`（`inheritedEventCount` 仍在）。
     *
     * 实证（`node scripts/verify-across-kernels.mjs --versions 0.2.2-rc.3 --steps
     * mount,function,type,gate`）：`同源=same`、投递 `spliced=1 dispatch=Y`、
     * 已关闭会话 `spliced=1 dispatch=Y`、子会话(depth=1) 不该投=Y、`at 形状 5/5`、
     * type 换线 19 处两个 tsconfig 通过、gate 本代与最新都 pass。
     * UI 面另有 `npm run verify:ui -- --versions 0.2.2-rc.3`：按钮/dock/面板/badge 齐全、
     * `错误=0 警告=0`，截图确认面板与快捷项渲染正常。
     *
     * ⚠️ 入表标准没有放宽：本代**先**跑完五面才写进来。反过来「先打 tag 再补验证」
     * 是本轮明确否决过的做法（那会造出「声明验证过、实际没验」的假元数据）。
     */
    id: '0.2.2-rc.3',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.2.2-rc.4` 代次：内核 `next` 轨从 rc.3 前进到 rc.4 后的跟进验证，五面全绿。
     *
     * 与 rc.3 逐包 diff（`dsh-schedule` / `dsh-client-ui-primitives` / `dsh-agent` /
     * `dsh-commands` / `dsh-session` / `dsh-settings`）运行时产物**零差异**（仅
     * sourcemap/样式/文档不同），对本插件无新破坏性变更，`sessionApi` 仍 `own-events`。
     *
     * 实证（`--versions 0.2.2-rc.4 --steps mount,function,type,gate`）：`同源=same`、
     * 投递 `spliced=1 dispatch=Y`、已关闭会话同样、子会话(depth=1) 不该投=Y、
     * `at 形状 5/5`、type 换线 19 处两 tsconfig 通过、gate 本代与最新都 pass。
     * UI 面 `verify:ui -- --versions 0.2.2-rc.4`：按钮/dock/面板/badge 齐全、`错误=0 警告=0`。
     *
     * 代码零改动即可支持本代（peer 范围同段已覆盖），故**不需要发新插件版**；
     * 但 `next` 通道要跟随 rc.4，须把本代登记进 `VERIFIED_ON['1.14.0']`（已真实验证）。
     */
    id: '0.2.2-rc.4',
    sessionApi: 'own-events' as const,
  },
  {
    /**
     * `0.2.2-rc.5` 代次：内核 `next` 轨再前进一代（rc.4 → rc.5），五面全绿。
     *
     * 逐包 diff 的口径比 rc.4 那次更硬：rc.4 是对比「运行时产物」，这次直接比对
     * **tarball 解包后的全部文件**——8 个 kernel-scoped 包（agent / commands / llm /
     * schedule / session / session-projection / settings / tools）除 `package.json`
     * 的版本号与内部依赖指针外**零文件差异**；主包 `dsh` 的 `lib/` 也零差异，唯一
     * 有实质内容的是文档（新增 `docs/upgrade-guide/v0.2.2-rc.4/` 一篇讲
     * web 搜索默认提供方变更，与本插件无关）。
     *
     * 实证（`--versions 0.2.2-rc.5 --steps mount,function,type,gate`）：`同源=same`、
     * 投递 `spliced=1 dispatch=Y`、已关闭会话同样、子会话(depth=1) 不该投=Y、
     * `at 形状 5/5`、type 换线 19 处两 tsconfig 通过、gate 本代与最新都 pass。
     * UI 面 `verify:ui -- --versions 0.2.2-rc.5`：按钮/dock/面板/badge 齐全、`错误=0 警告=0`。
     *
     * 代码零改动即可支持本代（peer 与 engines 同段已覆盖），故**不需要发新插件版**；
     * 但 `next` 通道要跟随 rc.5，须把本代登记进 `VERIFIED_ON['1.14.0']`（已真实验证）。
     */
    id: '0.2.2-rc.5',
    sessionApi: 'own-events' as const,
  },
  {
   /**
    * `0.3.0-rc.1` 代次：**0.2.3 线整体改名后的换线代**（issue #255）。
    *
    * 上游把只发了 4 个 alpha（alpha.1~alpha.4，11-22 → 12-05）的 `0.2.3` 线整体跳过、
    * 直接改叫 `0.3.0`：`alpha` = `0.3.0-alpha.1`（12-11）、`next` = `0.3.0-rc.1`（12-12），
    * 而 `latest` 仍停在 `0.2.2-rc.5`（11-18 起冻结）。本仓的上界 `<0.2.3-0` 于是
    * **同时挡住 0.2.3 与 0.3.0 两条线**：实测本代 gate 面判 `reject`，内核把插件行直接
    * disable（日志原文 `Plugin dsh-later@1.17.0 is incompatible with dsh 0.3.0-rc.1`），
    * 用户侧表现为**插件整块消失**，而不是少一个功能。这一代要做的正是放开那个上界。
    *
    * ## 代码零适配，逐项核过（不是"跑起来没报错"）
    *
    *  - **依赖面变宽但没变名**：主包 `dsh` 的 dependencies + peerDependencies
    *    从 91 个包变成 99 个。新增 10 个（`dsh-timeline` / `dsh-session-persistence-sqlite` /
    *    `dsh-cua-mcp` / `dsh-read-aloud-bundle` / `dsh-session-auto-resume` /
    *    `dsh-client-ui-connectors` / `dsh-office-frame-forwarding-bundle` / `dsh-sdk-preset` /
    *    `dsh-latest-reminder` / `dsh-client-ui-exec-host`），移除 2 个
    *    （`dsh-personalized-recommendations` / `dsh-deepseek-chat-import`）。
    *    这 12 个包名在 `src/` 里**逐个 grep 均 0 命中**——新包不是我们的依赖，旧包的删除也没删到谁。
    *  - **删掉的 6 个子路径入口本仓都没用**：`dsh-session` 的 `./fork`·`./surface`、
    *    `dsh-llm`·`dsh-commands`·`dsh-jobs` 的 `./brand`、`dsh-tools` 的 `./presentation`
    *    （另有 `dsh-session` 的 `./locale/*.json`）。全仓 grep 零引用：`dsh-tools/presentation`
    *    已由 #214 改走主入口，`dsh-session/surface` 由 #240 修掉。**文件本身还在、主入口仍
    *    re-export 同名符号**（实测 `dsh-session` 的 `lib/types/index.d.ts` 第 15 / 23-24 行仍导出
    *    `buildForkSeed` 与 surface 那一组），所以删的是入口、不是能力。
    *  - **`SessionOrigin` 是放宽而不是沿用**（issue 正文写的是"沿用 `'subagent' | 'side'`"，
    *    实测口径要更准）：`0.2.2-rc.5` 的会话头写的是 `origin?: 'subagent'`，本代是
    *    `'subagent' | 'side' | 'rewind'`（`lib/types/types.d.ts:116`，`rewind` = 顶替源会话的
    *    回放子会话）。`isRootAgentShape`（`src/session-surface.ts:277`）的判据是
    *    `origin !== 'subagent' && depth === 0`，于是 `side`（用户自己在用的旁挂会话）与
    *    `rewind` 都判 root ⇒ 会收到定时消息，语义正确**无需改**；本仓按 `unknown` 读 origin，
    *    联合变宽不产生类型面影响（type 面实测两个 tsconfig 均 0 条）。
    *  - `sessionApi` 仍 `own-events`：`ownEvents()` 与 `inheritedEventCount` 都还在
    *    （`lib/types/session.d.ts:27`）。
    *
    * ## 0.2.2 → 0.3.0 之间的四处破坏性变更，逐条核过对本插件无影响
    *
    * 这四条是 GitHub 侧 issue #14 / PR #15（@Turroise）先提出来的，本仓复核后收进台账。
    * 它们与上面那组「依赖面 / 子路径 / SessionOrigin」是**两个不同的问题**：那组答的是
    * 「我们引用的东西还在吗」，这组答的是「上游改了的机制我们碰不碰」。两组都过，
    * 「代码零适配」才不是运气。
    *
    *  - **session 拆包**（0.2.3-alpha.3 起）：`@deepseek-ai/dsh-session` **不再是插件**——
    *    实测 `0.3.0-rc.1` 那棵树的 `dsh-session/lib/index.js` 里 `export const|function|default`
    *    **0 命中**，只剩类型与纯函数；`ctx.sessions` 改由 `dsh-session-store` 提供、
    *    数据层由 `dsh-session-data` 提供（后者的 `lib/types/data.d.ts:13` 声明
    *    `sessionData: SessionDataService`）。本仓对 `dsh-session` 的 8 处引用**全是
    *    `import type`**（`grep '^import ' | grep dsh-session | grep -v 'import type'` 为空），
    *    而 `Session` / `SessionStore` 接口仍留在 `dsh-session` 的主入口 ⇒ 类型层零改动。
    *  - **Session 状态改由 `ctx.sessionData` 承载**（0.2.3-alpha.4）：`evaluateState` 等被删。
    *    本仓**从不调用**它（`grep -rn evaluateState src/` 0 命中）；投影注册走
    *    `projection-registration.ts` 的 thenable 优先判定，alpha.2 起就兼容
    *    `Promise<ProjectionHandle>`，本代沿用同一入口。
    *  - **`conversation.session.panel.indicator` 槽位删除**（0.2.3-alpha.3）：本仓不注册该槽、
    *    不引用 `SessionPanelIndicatorOwnerProps`（`src/` 0 命中；该符号在 `0.3.0-rc.1` 树里
    *    只出现在 `docs/upgrade-guide/v0.2.3-alpha.3/session-panel-indicator-removed/` 那两篇
    *    升级指南里——正好是这条变更的书面证据）。
    *  - **客户端运行时升 React 19**（0.2.3-alpha.2）：本仓客户端本就以带参 `useRef<T>(…)`
    *    书写，`@types/react` 也已是 `^19.2.18`，client 项目 tsc 通过。
    *
    * 另核一条**没有**新破坏：`dsh-schedule` 的导出面在 `0.2.2-rc.x` → `0.3.0-rc.1` 之间对本仓
    * 用到的符号（`resolveEveryOccurrence` / `renderReminderFraming` / `decodeScheduleRecord` /
    * `createAtScheduleRecord` / `createAfterScheduleRecord`）逐个仍在，`schedule-compat.ts`
    * 无需新增分支。
    *
    * 实证（`node scripts/verify-across-kernels.ts --versions 0.3.0-rc.1 --steps mount,function,type,gate`）：
    * 放开上界**之前**是 RED，且红因只有一处——门禁把插件行 disable（`/user-schedule-create`
    * 因此不存在、命令回执为空），gate 面本代与最新语义双双 `reject`；放开上界后同一条命令
    * **四面全绿**：同源=same、投递 `spliced` dispatch=Y、已关闭会话同样、子会话(depth=1)
    * 不该投=Y、`at` 形状 5/5、type 换线 19 处两个 tsconfig 通过、gate 本代与最新都 pass。
    * 全量 16 代同轮重跑：**绿 16 / 红 0 / 未判定 0**
    * （`.verify/across-kernels-2026-12-14T01-45-28-731Z.json`）。
    * UI 面 `npm run verify:ui -- --versions 0.3.0-rc.1`：按钮=Y、dock=1 行、面板=Y、badge=1、
    * 错误=0 警告=0（真 GUI 实例）。
    *
    * ⚠️ **本代报 `spliced=2`，其余 15 代都是 1——这不是投了两次。** 第二条来自
    * `dsh-agent-loop` 的 `returnClaims()`：回合在开步之前就因错误结束、内核把已认领的那条
    * 消息退回 next-turn 队头，两条 `agent/inbox/spliced` 的荷载逐字相同、消息 `id` 也相同。
    * 0.2.2 线没有这个符号（整套 claim/queues 机制是 0.3.0 才有的）。回归探针的会话没有
    * provider/model、回合一律 error，所以它每代稳定出现；真实 GUI 里回合成开步，只有一条。
    * 判据是 `> 0`，两种计数都算投出去——但**别把它当成回归**，也别把它当成"提醒重复了"。
    */
    id: '0.3.0-rc.1',
    sessionApi: 'own-events' as const,
    /**
     * 末段上界 override（issue #257，2026-12-15）：本 tuple 的上界从推导值 `<0.3.1-0`
     * 放宽到 `<0.4.0-0`，`engines.dsh` 与 8 枚 peer 经 {@link segmentCeiling} 同步生效。
     *
     * 动机是市场普查 + org 对齐：top-120 里 34 家写 `<0.4.0-0`，org 其余四枚插件的顶段
     * 也都已是 `>=0.3.0-rc.1 <0.4.0-0`；内核若先出 `0.3.1` / `0.3.2` 补丁线，旧的
     * `<0.3.1-0` 会直接挡掉（门禁 reject、插件整行消失）。同 tuple 内向后放行本来就是
     * engines 的既定政策（见 {@link enginesDshRange}），0.3.x 的未验证补丁本就在这个
     * 政策的语义里。
     *
     * **2026-12-25 再放宽到 `<0.5.0-0`**：`<0.4.0-0` 恰好把 `0.4.0-alpha.1` 关在门外——
     * semver 里 `0.4.0-alpha.1 > 0.4.0-0`，于是 issue #17 的用户在 0.4 上被整行 disable。
     * 下载量前 25 的插件里 15 家已放行 0.4（宽上界 `<0.5.0-0` / `<0.4.0`，或显式钉
     * `0.4.0-alpha.1`），停在 0.3 的只剩个别。跨线（0.4.x）的登记成本没有消失，只是从
     * **声明面**推到了**验证面**：本台账此刻仍止于 `0.3.0-rc.5`，0.4 线尚未逐代实证。
     *
     * **验证面没变，变的只是声明宽度**：`VERIFIED_ON` 与本台账都不因此改动。
     */
    ceiling: '0.5.0-0',
  },
  {
   /**
    * `0.3.0-rc.2` 代次：0.3.0 线的第二个 rc。
    *
    * **代码零适配，逐项核过**：rc.1 → rc.2 两棵已装树逐包 `diff -rq` —— 8 枚
    * kernel-scoped 包、主包与全部 client-ui 包里唯一的代码差异是**注释改写与
    * doc-note 路径迁移**（`proposed/` → `implemented/`、`implemented/` →
    * `archived/` 等），其余是 README / docs 与版本串；功能面与 rc.1 逐字同代。
    *
    * 当时**没入表**是因为那几轮改动（#262 接缝、#263 进度条官方同步）都是适配
    * 「声明宽度 / 客户端形态」，rc.2 只作为 live GUI 与 gate 树被用到
    * （`docs/verification.md` #257 一节、`docs/notes/dock-stack-contract.md` §6）。
    * 2026-12-17 随 rc.3 一起补登记：代次表是回归清单的唯一来源，已发布的 rc
    * 留在表外等于回归探针永远扫不到它。
    *
    * 实证（`--versions 0.3.0-rc.2 --steps mount,function,type,gate`）：四面全绿，
    * 逐面记录见 `docs/verification.md`「0.3.0-rc.2 / 0.3.0-rc.3」一节；UI 面
    * `npm run verify:ui -- --versions 0.3.0-rc.2` 同样通过（badge=1、错误=0）。
    */
    id: '0.3.0-rc.2',
    sessionApi: 'own-events' as const,
    /** 末代 tuple 的每一代都带同一声明（`tests/upstream-compat.test.ts` 逐代断言）。 */
    ceiling: '0.5.0-0',
  },
  {
   /**
    * `0.3.0-rc.3` 代次：登记时 npm `latest` 与 `next` 双通道都指向它
    * （`alpha` 仍停在 `0.3.0-alpha.1`），当时也是 live GUI（`127.0.0.1:3080`）跑的那代。
    *
    * **代码零适配，逐项核过**（rc.2 → rc.3 两棵已装树逐包 `diff -rq`）：
    *
    *  - 8 枚 kernel-scoped 包（agent / commands / llm / schedule / session /
    *    session-projection / settings / tools）除 `dsh-tools` 的 README 三件外
    *    **零文件差异**；
    *  - 主包 `dsh` 的 `lib/` 零差异（变的是 `docs/`：capability-seams /
    *    config-catalog / computer-use / user-questions 与 upgrade-guide 三篇新文档）；
    *  - 插件客户端内联面（`dsh-client-ui-primitives` / `theme` / `settings-*` /
    *    `renderer` / `conversation` / `locale`）零差异 —— 样式引用的 token 与图标
    *    形状因此逐字不变；
    *  - 有实质变更的包都不在本插件面上：`dsh-cua` / `dsh-cua-animations` /
    *    `dsh-cua-windows`（computer-use 默认开）、`dsh-user-questions` /
    *    `dsh-client-ui-user-questions`（hold / watch timeout）、`dsh-app-cast`、
    *    `dsh-working-directory(-context)`、`dsh-tool-registry-native`
    *    （web 预设放行 web_search / web_fetch）、`dsh-client-ui-approval`；
    *  - `dsh-timeline` 的 `lib/client.js` 只差内嵌版本串；`dsh-api-remotes` 多的
    *    是 userQuestions 的 holdTimeout / watchTimeout 两个服务声明。
    *
    * 实证（`--versions 0.3.0-rc.3 --steps mount,function,type,gate` 与
    * `npm run verify:ui -- --versions 0.3.0-rc.3`）：见 `docs/verification.md`
    * 「0.3.0-rc.2 / 0.3.0-rc.3」一节；live GUI 侧另有本会话设置卡 / dock 的
    * 真机截图（rc.3 上拍的）。
    */
    id: '0.3.0-rc.3',
    sessionApi: 'own-events' as const,
    /** 末代 tuple 的每一代都带同一声明（`tests/upstream-compat.test.ts` 逐代断言）。 */
    ceiling: '0.5.0-0',
  },
  {
   /**
    * `0.3.0-rc.4` 代次：登记时 npm `latest` 与 `next` 双通道都指向它
    * （`alpha` 仍停在 `0.3.0-alpha.1`）；`next` 自 rc.5 起已转向，`latest` 仍停在它，
    * live GUI（`127.0.0.1:3080`）跑的也是它。
    *
    * **代码零适配，逐项核过**（rc.3 → rc.4 两棵已装树逐包 diff）：
    *
    *  - 8 枚 kernel-scoped 包（agent / commands / llm / schedule / session /
    *    session-projection / settings / tools）、主包 `dsh` 与插件客户端内联面
    *    （`dsh-client-ui-primitives` / `theme` / `settings-*` / `renderer` /
    *    `conversation` / `locale`）除 `package.json` 的版本号外**零文件差异**；
    *  - 其余变化只有内嵌版本串/构建串（`dsh-client-ui-sidebar`、`dsh-client-modules`、
    *    `dsh-timeline`、`dsh-exec-host`、`dsh-client-ui-settings-account` 等）；
    *  - 有实质变更的包都不在本插件面上：`dsh-tool-bash` / `dsh-client-ui-tool`
    *    （bash 工具 `description` 运行时可选化，回移 #10715）与 `dsh-cua-windows`
    *    （Windows 原生二进制）。上游 tag 区间 `dsh-v0.3.0-rc.3...dsh-v0.3.0-rc.4`
    *    只有 4 个提交：这次回移加版本发布。
    *
    * 实证（`--versions 0.3.0-rc.4 --steps mount,function,type,gate`）：四面全绿
    * （`spliced=2` 为 0.3.0 线既有形状，非重复投递）；UI 面
    * `npm run verify:ui -- --versions 0.3.0-rc.4` 通过；详见 `docs/verification.md`
    * 「0.3.0-rc.4」一节。
    */
    id: '0.3.0-rc.4',
    sessionApi: 'own-events' as const,
    /** 末代 tuple 的每一代都带同一声明（`tests/upstream-compat.test.ts` 逐代断言）。 */
    ceiling: '0.5.0-0',
  },
  {
    /**
    * `0.3.0-rc.5` 代次：npm `next` 通道当前指向它（`latest` 仍是 `0.3.0-rc.4`，
    * `alpha` 仍是 `0.4.0-alpha.1`）；live GUI（`127.0.0.1:3080`）跑的仍是 rc.4。
    *
    * **代码零适配，逐项核过**（rc.4 → rc.5 两棵已装树逐包 `diff -rq`，各 389 个包）：
    *
    *  - 378 个包有差异，其中 **368 个只差 `package.json` 的版本号**；
    *  - 8 枚 kernel-scoped 包（agent / commands / llm / schedule / session /
    *    session-projection / settings / tools）、主包 `dsh` 与插件客户端内联面
    *    （`dsh-client-ui-primitives` / `theme` / `renderer` / `conversation` /
    *    `locale`）全落在前一类，**零文件差异**；
    *  - 其余差异只有内嵌版本串/构建串（`dsh-timeline`、`dsh-exec-host`、
    *    `dsh-client-ui-connectors`、`dsh-client-ui-sidebar`、
    *    `dsh-client-ui-settings-account` / `-general`，以及 `dsh-client-modules`
    *    的内嵌 commit `63fc956` → `2166715`）；
    *  - 有实质变更的三处都不在本插件面上：`dsh-tool-pwsh`（`description` 改为
    *    执行期可省、模型 schema 仍严格）、`dsh-client-ui-tool`（终端卡片识别
    *    pwsh 转后台的 marker）、`dsh-cua-windows`（Windows 原生二进制）。
    *    上游 tag 区间 `dsh-v0.3.0-rc.4...dsh-v0.3.0-rc.5` 共 7 个提交：上述两处
    *    修复 + 两条测试/快照对齐 + 发布与合并。
    *
    * 实证（`--versions 0.3.0-rc.5 --steps mount,function,type,gate`）：四面全绿
    * （同源=same、投递 `spliced=1 dispatch=Y`、已关闭会话 `spliced=2 dispatch=Y`、
    * 子会话不该投=Y、`at` 形状 5/5、type 换线 19 处两个 tsconfig 通过、
    * gate 本代=pass 最新=pass）；UI 面
    * `npm run verify:ui -- --versions 0.3.0-rc.5` 通过（按钮=Y、dock=1 行、
    * 面板=Y、badge=1、错误=0 警告=0）。详见 `docs/verification.md`
    * 「0.3.0-rc.5」一节。
    */
    id: '0.3.0-rc.5',
    sessionApi: 'own-events' as const,
    /** 末代 tuple 的每一代都带同一声明（`tests/upstream-compat.test.ts` 逐代断言）。 */
    ceiling: '0.5.0-0',
  },
  {
   /**
    * `0.4.0-alpha.1` 代次：**换线**——0.3.x 之后的第一条新线，npm `alpha` 通道指向它
    * （`latest` 仍是 `0.3.0-rc.4`，`next` 是 `0.3.0-rc.5`）。
    *
    * 与 rc.4 → rc.5 那种补丁线不同，这一代**不是「零文件差异」**：rc.5 → 0.4.0-alpha.1
    * 两棵树逐包 `diff -rq`，381 个共有包里 **326 个有实质文件差异**，只有 55 个是纯版本号；
    * 包集合本身也变了——掉 8 个（`dsh-tool-ralph` / `dsh-workflow` / `dsh-tool-workflow` /
    * `dsh-tool-exec-host` / `dsh-agent-tool-presentation` / `dsh-client-ui-workflow-run` /
    * `dsh-experimental-ralph-bundle` / `dsh-workflow-ptc`），进 6 个
    * （`dsh-auxiliary-model` / `dsh-client-ui-code-viewer` / `dsh-client-ui-worktree` /
    * `dsh-exec-host-policy` / `dsh-progress-updates` / `dsh-session-environment`）。
    *
    * 但**插件用到的面没被改到**，逐项核过：
    *
    *  - 8 枚 kernel-scoped 包里 **7 枚的顶层符号集完全相同**（schedule / session / tools /
    *    llm / commands / settings / session-projection）；唯一变的是 `dsh-agent`——
    *    `CreateAgentFromDataOptions` 改名成 `AgentStartOptions` 并新增 `AgentStartRequest`，
    *    而本插件一个都没引用（`src/` 与 `tests/` 零命中）。类型面换线后两个 tsconfig
    *    零错，也从另一头证明没有引到消失的符号。
    *  - 客户端内联面差异不小（primitives 80 处、conversation 58 处、theme 12 处），
    *    但 UI 矩阵四项判据全过：定时按钮在、dock 出 1 行、面板能展开、侧栏 badge=1、
    *    控制台错误 0。
    *  - 掉的 8 个与进的 6 个包都不在插件的 peer / 依赖面上。
    *
    * 实证（`--versions 0.4.0-alpha.1 --steps mount,function,type,gate`）：四面全绿
    * （同源=same、投递 `spliced=1 dispatch=Y`、已关闭会话 `spliced=2 dispatch=Y`、
    * 子会话不该投=Y、`at` 形状 5/5、type 换线 19 处两个 tsconfig 通过、
    * gate 本代=pass 最新=pass）；UI 面 `npm run verify:ui -- --versions 0.4.0-alpha.1`
    * 通过。详见 `docs/verification.md`「0.4.0-alpha.1」一节。
    *
    *
    * `ceiling: '0.5.0-0'`：**不是放宽，是对齐**。本段的推导值是 `0.4.1-0`，比 0.3.0 段
    * 已声明的 `0.5.0-0` 更窄——不写的话 `engines.dsh` 会同时挂着 `>=0.3.0-rc.1 <0.5.0-0`
    * 与 `>=0.4.0-alpha.1 <0.4.1-0` 两条，后者被前者整个包含，读起来像「0.4 段更严」。
    * 写成同值后 peer 侧还会被 `foldSegmentClauses` 折成一条（同段同界、下界更高即吞掉）。
    */
   id: '0.4.0-alpha.1',
   sessionApi: 'own-events' as const,
   ceiling: '0.5.0-0',
  },
  {
   /**
    * `0.4.0-alpha.3` 代次：0.4.0 线的补丁预发布（2026-12-26）。
    *
    * 逐包源码对照：`0.4.0-alpha.1 → alpha.2/.3/rc.1` 关键面均未改——`dsh-client-ui-slots`
    * 与 renderer 逐字节相同，`conversation.chat.node` 的 user/steering/context/turn-trigger
    * 与 `user-actions` / `user.content` 工厂原样，`TurnTriggerNodeView`、`turn-trigger.ts`、
    * `conversation-nodes/message.ts` 零 diff；`dsh-schedule` / `dsh-llm` / `dsh-session`
    * 只有 import 路径与可选字段变化（详见 `docs/verification.md`）。
    * `alpha.2` 不作为独立代次入表：当时不是任何 dist-tag，源码与 alpha.3/rc.1 一致。
    *
    * 实证（2026-12-28）：四面 `--versions 0.4.0-alpha.3 --steps mount,function,type,gate`
    * 全绿；`verify:ui` 通过；`verify:interop`（+ dsh-rewind-plugin 0.30.0-alpha.4）全过。
    */
   id: '0.4.0-alpha.3',
   sessionApi: 'own-events' as const,
   ceiling: '0.5.0-0',
  },
  {
   /**
    * `0.4.0-rc.1` 代次：0.4.0 线首个 RC，也是当前 npm `latest` / `next` 通道指向的版本。
    *
    * `alpha.3 → rc.1` 在抽样的 28 个插件相关包上源码零差异（只有 cordis/schemastery
    * 依赖范围升级与版本号）；chat 侧唯一 diff 是移除我们未使用的 `batchStart` prop。
    *
    * 实证（2026-12-28）：四面全绿、UI 矩阵通过、verify:interop 全过（同 alpha.3）。
    */
   id: '0.4.0-rc.1',
   sessionApi: 'own-events' as const,
   ceiling: '0.5.0-0',
  },
  {
   /**
    * `0.4.0-rc.2` 代次：0.4.0 线第二个 RC，也是当前 npm `latest` / `next` 通道指向的版本
    * （2026-12-29 发布）。
    *
    * `rc.1 → rc.2` 逐包对照：392 个包里 376 个逐字节相同或只差版本号；16 个有实质变化，
    * 且都不在插件的导入面上 —— 官方升级指南唯一一条是「新文本文件默认 0644」
    * （`dsh-util-file-operations` / `dsh-exec-host` daemon / `dsh-fs` README）；
    * `dsh-client-ui-chat` 只改 turn-tail 分支行为与注释（`branchUnavailable` 语义、
    * max-tokens 通知位置）；`dsh-client-ui-conversation` / `layout` / `sidebar` 是
    * `--dsh-frame-leading-clearance` 的壳层 CSS；其余为 web-frontend 重建与 Windows DLL。
    * 插件直接导入的 12 个包（schedule / llm / agent / session / projection / settings /
    * commands / tools / attachment / primitives / cordis / schemastery）全部零差异。
    *
    * 实证（2026-12-30）：四面绿、UI 矩阵通过、verify:interop 全过。
    */
   id: '0.4.0-rc.2',
   sessionApi: 'own-events' as const,
   ceiling: '0.5.0-0',
  },
  {
   /**
    * `0.4.1-alpha.1` 代次：0.4.1 线的首个预发布，npm `alpha` 通道指向的版本
    * （2026-12-29 发布）。**跨 tuple 登记**：0.4.1 段此前不在台账里，本条是它的开段一代；
    * `ceiling` 与 0.3.0 / 0.4.0 段对齐成 `0.5.0-0`（推导值本是 `0.4.2-0`，不声明会比
    * 前两段更窄，见 0.4.0-alpha.1 条的同款论证）。
    *
    * `rc.2 → 0.4.1-alpha.1` 换线，但插件用到的面没有断口：12 个导入包里 `dsh-agent`
    * 新增 InboxSettlement / AdmittingState 类型（纯增量）、`cordis` 4.3.0 → 4.3.1-alpha.1
    * （`fiber.isReady` 取代 `FiberState.ACTIVE`，变化落在 `dsh-settings` /
    * `dsh-session-projection` 内部）、`dsh-client-ui-primitives` 新增 DisclosureAccessory、
    * `dsh-schedule` 移除 cleanup-failure 类型并改 typert 产物 —— 插件均未引用这些；
    * 其余 6 包源码零差异。新增 3 个包（dsh-tool-cua / dsh-shell-local /
    * dsh-deepseek-account-notifications）不在插件面上。
    *
    * 实证（2026-12-30）：四面绿、UI 矩阵通过、verify:interop 全过。
    */
   id: '0.4.1-alpha.1',
   sessionApi: 'own-events' as const,
   ceiling: '0.5.0-0',
  },
] as const;

/**
 * 随内核代次一起 bump 的 peer 包（宿主 hoisting 变化会波及这些运行时 import）。
 * cordis / schemastery 等独立 semver 包**不**列入——它们不随内核 rc 枚举。
 */
export const KERNEL_SCOPED_PACKAGES = [
  '@deepseek-ai/dsh-agent',
  '@deepseek-ai/dsh-commands',
  '@deepseek-ai/dsh-llm',
  '@deepseek-ai/dsh-schedule',
  '@deepseek-ai/dsh-session',
  '@deepseek-ai/dsh-session-projection',
  '@deepseek-ai/dsh-settings',
  '@deepseek-ai/dsh-tools',
] as const;

/** dsh-commands 在 0.1.1 之前还有一代 rc.0/0.0.1 线，peer 需额外并上（存**代次 id**，形状统一由 genPeerRange 推导）。 */
const EXTRA_PEER_GENERATIONS: Readonly<Record<string, readonly string[]>> = {
  '@deepseek-ai/dsh-commands': ['0.0.1-rc.1'],
};

/**
 * 某 tuple 里**显式声明**的排他上界（台账 `ceiling` 字段，issue #257）。
 *
 * 同一 tuple 可能有多代（如 0.2.1-rc.2/rc.3/rc.4），声明挂在任意一代上都算该 tuple 的；
 * 现状是 `0.3.0` 段的 `rc.1` 至 `rc.5`、以及末代 `0.4.0` 段，都带 `ceiling: '0.5.0-0'`
 * ——后者的推导值是 `0.4.1-0`，不声明就会比 0.3.0 段更窄。找不到声明时返回 undefined，
 * 由 {@link segmentCeiling} 落回「下一 patch `-0`」的推导值。
 */
function declaredSegmentCeiling(base: string): string | undefined {
  let found: string | undefined;
  for (const gen of KERNEL_GENERATIONS) {
    if (gen.id.split('-')[0] !== base || !('ceiling' in gen)) continue;
    found ??= gen.ceiling;
  }
  return found;
}

/**
 * 该版本段的**排他**上界。默认 `下一 patch-0`（semver §11 下 `-0` 低于该段任何正式版与
 * 预发布）；台账带 `ceiling` 声明的 tuple 用声明值（现状：`0.3.0` 段 → `0.5.0-0`，
 * issue #257 把 0.3.x 补丁线一次收掉，2026-12-25 再放行 0.4 线，见 issue #17；
 * `0.4.0` 段同样声明 `0.5.0-0`，其推导值本是 `0.4.1-0`）。
 */
function segmentCeiling(base: string): string {
  const declared = declaredSegmentCeiling(base);
  if (declared !== undefined) return declared;
  const [major, minor, patch] = base.split('.').map((part) => Number(part)) as [number, number, number];
  return `${major}.${minor}.${patch + 1}-0`;
}

/**
 * 单代的 peer 条款：`>=<id> <该段下一 patch>-0`。
 *
 * **为什么不写成 `^<id>`**：caret 带预发布时展开为
 * `>=0.1.2-rc.1 <0.2.0-0`，即**整条 minor 都命中**。于是六枚逐代 caret 的并集照样放行
 * `0.1.3-alpha.2` / `0.1.6-alpha.1` / `0.1.7-alpha.1` / `0.1.5-rc.1` —— 拿真内核评估器对
 * 当前 manifest 实测，四条全 pass。而这几个运行时**恰好只读 peer、不读 `engines.dsh`**
 * （0.2.1 起才反过来），所以收紧 engines 对它们毫无作用：peer 是它们唯一的门。
 * 只修 engines 等于把门修在了没人走的那一侧。
 *
 * 这里给出的是**单代**的区间；`peerRangeFor` 再按段合并（同段内下界冗余，见
 * {@link foldSegmentClauses}），段间空洞一律保留。形状由 id **推导**而不是手抄：
 * 手抄一定会漂，engines 与 peer 上一轮就是这样各说各话的。上界同理由台账推导
 * （{@link segmentCeiling}，含末代 `ceiling` 声明），两侧永远同一句话。
 */
export function genPeerRange(id: string): string {
  return `>=${id} <${segmentCeiling(id.split('-')[0]!)}`;
}

/**
 * 把同一个版本段内的多条 peer 条款合成一条：`>=a <C || >=b <C` → `>=a <C`。
 *
 * 只有当 `b` 落在 `>=a <C` 之内时才能合，合出来是**同一个区间**，可安装面逐点相同。
 * 这里用 semver §11 的版本比较判断（`compareVersions(b, a) > 0` 且 `b < C`），
 * 不按字符串猜。段外、或下界不连续的两段之间留着空洞，不跨越合并。
 *
 * **还要求两者同 tuple**（`major.minor.patch` 相同）。跨 tuple 时「落在区间之内」这个
 * 数值判断会骗人：semver 默认不把预发布算进普通范围，除非某条比较子的 tuple 与目标
 * 相同。`>=0.3.0-rc.1 <0.5.0-0` 数值上当然包含 `0.4.0-rc.1`，但默认语义下它**不放行**
 * `0.4.0-rc.1`（没有 tuple 为 `0.4.0` 的比较子），而 `>=0.4.0-alpha.1 <0.5.0-0` 放行。
 * 于是把后者折进前者会悄悄削掉预发布的可安装面——0.4.0-alpha.1 入表时正是这样被
 * `tests/peer-range-fold.test.ts` 的逐点等价判据抓出来的。
 *
 * 用它的原因：11 段条款表达的实际区间只有 6 段，同一段里几个 rc 各写一条是噪声，
 * 且每加一个同段 rc 都要重发一次插件才能改这一行。
 */
function foldSegmentClauses(clauses: ReadonlyArray<{ floor: string; ceiling: string }>): string[] {
  const out: string[] = [];
  for (const clause of clauses) {
    const previous = out.at(-1);
    const parts = previous === undefined ? null : /^>=(\S+) <(\S+)$/.exec(previous);
    const inside =
      parts !== null &&
      parts[2] === clause.ceiling &&
      parts[1]!.split('-')[0] === clause.floor.split('-')[0] &&
      (compareVersions(clause.floor, parts[1]!) ?? -1) > 0;
    if (inside) continue;
    out.push(`>=${clause.floor} <${clause.ceiling}`);
  }
  return out;
}

/**
 * 由 KERNEL_GENERATIONS 拼出的 peer 范围串（`a || b`）。
 *
 * 形状：**每个版本段一条**，段内同 tuple 的 rc 合并到该段最早的已验证下界之上
 * （见 {@link foldSegmentClauses}）。合并只是去掉同段内冗余的下界，区间本身不变，
 * 所以可安装面与逐代枚举**并集完全一致**；证据与探针覆盖见
 * `tests/peer-range-fold.test.mjs`。
 */
export function peerRangeFor(packageName: string): string {
  const extras = EXTRA_PEER_GENERATIONS[packageName] ?? [];
  const clauses = [...extras, ...KERNEL_GENERATIONS.map((g) => g.id)].map((id) => {
    const [floor, ceiling] = genPeerRange(id).split(' ');
    return { floor: floor!.slice(2), ceiling: ceiling!.slice(1) };
  });
  return foldSegmentClauses(clauses).join(' || ');
}

/** 全部需逐代枚举的 `{ package, range }`（sync-peer-matrix / 矩阵测试共用）。 */
export function peerMatrixEntries(): ReadonlyArray<{ packageName: string; range: string }> {
  return KERNEL_SCOPED_PACKAGES.map((packageName) => ({
    packageName,
    range: peerRangeFor(packageName),
  }));
}

/**
 * 由 KERNEL_GENERATIONS 推导 `engines.dsh` 的范围串（**逐 tuple 上界**写法）。
 *
 * ## 为什么 engines 与 peer 用两种形状
 *
 * peer 侧按段收口，段内下界取该段最早的已验证代次（同段更晚的 rc 由区间一并放行，
 * 见 {@link peerRangeFor}）。engines 侧要解决的是另一个
 * 问题：node-semver **不把预发布算进普通范围**，所以 `>=0.1.2-rc.1 <0.2.0-0` 这种写法
 * 会把别的 tuple 上的预发布也放进来（实测 `0.1.3-alpha.2`、`0.1.6-alpha.1`、
 * `0.1.7-alpha.1`、`0.2.2-alpha.2`、`0.1.5-rc.1/rc.2` 全判「支持」，而这些当时一次都没跑过；
 * 其中 `0.2.2-alpha.2` 已在 issue #118 里四面跑通并正式入表，故现在**确实**该被支持——
 * 这句留的是当时的判定历史，别拿它当「alpha.2 该被拦住」的依据）。
 * 逐代 `^id` 拼进 engines 同样不行：`^0.2.1-rc.2` 本身就吃下整个 0.2.1 tuple。
 * 所以这里按 tuple 收口：**下界 = 该 tuple 里最早已验证的那一代，上界 = 下一个 patch 的 `-0`**。
 *
 * `-0` 这个上界是刻意的：按 semver §11，`X.Y.Z-0` 低于 `X.Y.Z` 的**任何**预发布，
 * 于是 `<0.2.2-0` 既排除 `0.2.2`，也排除 `0.2.2-alpha.2`；而本仓库自带的
 * `compareVersions` 就是按 §11 实现的，判定与内核的 `semver.satisfies(..., {includePrerelease:true})`
 * 一致（实测对照见 `tests/support-surface.test.mjs`）。
 *
 * ## 这个写法明确做不到的一件事（别当它做到了）
 *
 * range 语法**表达不出「只认这几个已验证版本」**：`0.1.5-rc.1/rc.2` 与已验证的 `0.1.5-rc.3`
 * 同 tuple，任何范围都会一起放行；同理各 tuple 的正式版也在范围内。要精确只能改成
 * 逐版本 `\|\|` 列表，代价是每个新 rc 都得重发插件——那条路我们不走，并把代价写在这儿：
 * **engines 是「同 tuple 内向后放行」，不是「白名单」。**
 *
 * 顺带一条真实效力边界（实测逐代 grep 门禁函数得出）：`engines.dsh` **单独决定**判定只在
 * 0.2.1-rc.2 及以后；0.1.7-rc.1 ~ 0.2.0-rc.2 只看 peerDependencies，**不读 engines**；
 * 0.1.2-rc.1 与 0.1.5-rc.3 两代根本没有门禁。所以收紧这一行并不等于全线生效——
 * 另一半靠 peer 范围兜。
 *
 * ## 末段例外（issue #257）
 *
 * 顶段 `0.3.0` 的上界是台账里**显式声明**的 `0.5.0-0`（`ceiling` 字段），不是
 * 「下一 patch `-0`」的推导值：内核若先出 `0.3.1` / `0.3.2` 补丁线，旧上界会把门禁
 * reject 掉、插件整行消失；`<0.4.0-0` 还会把 `0.4.0-alpha.1` 一起挡掉（#17）。
 * 低段仍逐 tuple 收紧不动——那几段拦的是真没跑过的 tuple。
 */
export function enginesDshRange(): string {
  /** tuple（`major.minor.patch`）→ 该 tuple 内最早已验证的代次 id。 */
  const floors = new Map<string, string>();
  for (const gen of KERNEL_GENERATIONS) {
    const base = gen.id.split('-')[0]!;
    const held = floors.get(base);
    if (held === undefined || (compareVersions(gen.id, held) ?? 0) < 0) floors.set(base, gen.id);
  }
  return [...floors.entries()]
    .sort((a, b) => (compareVersions(`${a[0]}-0`, `${b[0]}-0`) ?? 0))
    .map(([base, floor]) => `>=${floor} <${segmentCeiling(base)}`)
    .join(' || ');
}
