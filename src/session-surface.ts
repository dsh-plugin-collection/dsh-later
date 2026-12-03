/**
 * Session 读取面与 root agent 判定：兼容层里**宿主运行期真正需要**的那一半。
 *
 * ## 为什么单独成文件
 *
 * 这里的每个函数都是运行期判据——投递、fold、调度器武装每轮都要逐次调用。
 * 它们与 `kernel-matrix.ts` 的代次台账是两种东西：台账随发版漂、被脚本消费；
 * 读取器随内核形状漂、被投递路径消费。拆开之后，「这一代 Session 长什么样」
 * 的答案只在本文件一处，改新 rc 时不必再在一张数据表里翻。
 *
 * ## 跨代双轨：鸭子类型，按方法存在性分流
 *
 * 不拿上游的 `Session` / `AgentRegistry` 当**判据**类型：它们随代次漂
 * （0.2.2-rc.2 就删掉了 `AgentRegistry.roots()`），而这里要判的恰恰是「这一代有没有它」。
 * 于是每个函数都只读最小面（见各函数上的接口），单纯靠方法在不在分流，
 * 读失败一律降级，不向外抛。
 *
 * ## 与其他两个新模块的分工
 *
 * - 代次台账与 peer / engines 范围：`kernel-matrix.ts`
 * - 内核版本号读取与 semver 比较：`kernel-version.ts`
 * - 导出面仍是 `lib/upstream-compat.js`（门面再导出），调用点不用改。
 *
 * @module dsh-later/session-surface
 */
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session';

/** Session 读日志的最小结构（鸭子类型；两代公有面）。 */
export interface SessionLogSurface {
  readonly header?: { readonly seedLength?: unknown } | undefined;
  readonly events?: readonly SessionEvent[] | undefined;
  readonly ownEvents?: (() => readonly SessionEvent[]) | undefined;
  readonly inheritedEventCount?: unknown;
  readonly seq?: unknown;
}

/**
 * 读取「本会话自有」事件日志（不含 fork 继承前缀时由调用方配合 offset）。
 *
 * - 0.1.2+：`session.ownEvents()`（推荐；仅 live 段）
 * - 0.1.1：`session.events`（含 seed；配合 seedLength 切片）
 */
export function readOwnEvents(session: SessionLogSurface | Session): readonly SessionEvent[] {
  const surface = session as SessionLogSurface;
  if (typeof surface.ownEvents === 'function') {
    return surface.ownEvents();
  }
  return surface.events ?? [];
}

/**
 * 读取「fork 继承前缀长度」——`foldScheduleEvents` 第二参数。
 *
 * - 0.1.2+：`session.inheritedEventCount`（SessionLogOffset 品牌数字，运行时仍是 number）
 * - 0.1.1：`session.header.seedLength`（等价物；此前实现漏了这条回退）
 * - 均缺失：0（新建会话 / 测试假 Session）
 *
 * 统一以裸 `number` 返回：cache key 可用 `===`；传入 foldScheduleEvents 时
 * 0.1.2 的 brandshape 校验接受 safe integer。
 */
export function readInheritedEventCount(session: SessionLogSurface | Session): number {
  const surface = session as SessionLogSurface;
  const modern = surface.inheritedEventCount;
  if (typeof modern === 'number' && Number.isSafeInteger(modern) && modern >= 0) {
    return modern;
  }
  const seed = surface.header?.seedLength;
  if (typeof seed === 'number' && Number.isSafeInteger(seed) && seed >= 0) {
    return seed;
  }
  return 0;
}

/**
 * 会话日志的**廉价游标**：`{ 继承前缀长度, 尾号 }`，用来回答「这条会话变过没有」。
 *
 * 为什么需要它，而不是直接拿 `readOwnEvents()` 的返回值做缓存键：
 * `ownEvents()` 内部是 `snapshotEvents(inheritedEventCount)`，而内核只在
 * `fromSeq === 0 && toSeqExclusive === log.length` 时才返回 memoized 的整表快照；
 * fork / 子代理会话的 `inheritedEventCount > 0`，于是每次都走
 * `Object.freeze(log.slice(...))`——**每次调用都分配一份新数组**。任何「比较数组引用」
 * 的缓存判据在这类会话上恒不命中：缓存等于不存在，而且每次判定本身还要先拷一份全量
 * 日志。表内**各代**（`0.1.2-rc.1` 起，直到 `0.2.2-alpha.2`）都同时有 `seq` 与
 * `inheritedEventCount`，实测一致。这里刻意**不写代数**：那个数字每入表一代就漂一次
 * （issue #118 那轮从「六代」变成 9 条，注释里的旧数字当时就成了假现状）。
 *
 * `seq` 与 `inheritedEventCount` 都是 getter 级读取、零分配；日志 append-only，
 * 两者不变就不可能意味着内容变过——这比「引用没变」是**更强**的判据（引用比较只是
 * 它的一个近似，还只在非 fork 会话上成立）。
 *
 * 回落面：拿不到 `seq`（不是内核 Session，比如测试里的假 session，或 0.1.1 那代的
 * `.events`）时退回 `readOwnEvents().length`，语义与旧判据的长度那一条一致。
 */
export interface LogCursor {
  readonly offset: number;
  readonly tail: number;
}

export function readLogCursor(session: SessionLogSurface | Session): LogCursor {
  const surface = session as SessionLogSurface;
  const offset = readInheritedEventCount(session);
  const seq = surface.seq;
  if (typeof seq === 'number' && Number.isSafeInteger(seq) && seq >= 0) {
    return { offset, tail: seq };
  }
  return { offset, tail: readOwnEvents(session).length };
}

/**
 * 给 `foldScheduleEvents` 备一份**成对**的输入：日志数组 + 该传的前缀长度。
 *
 * 为什么这两者必须一起决定、不能各查各的：
 *
 * 上游契约写的是 `@param events - Complete ordered session log`，第二参数是
 * 「继承前缀长度」，函数体里就是 `events.slice(inheritedEventCount)`，并且
 * `inheritedEventCount > events.length` 直接抛 `ScheduleLogError`
 * （dsh-schedule/lib/index.js:918-926）。内核自己唯一的调用是
 * `foldScheduleEvents(session.ownEvents())`——**不带第二参数**
 * （dsh-schedule/lib/index.js:2034）。
 *
 * 而 `ownEvents()` 返回的**已经是去掉继承前缀的自有段**
 * （`snapshotEvents(inheritedEventCount)` → `log.slice(inheritedEventCount)`）。
 * 所以「自有段 + 非零 offset」= 前缀被排除两次：
 *  - 自有段比前缀短 → 上游抛错 → 该会话每个 `user_schedule_*` 都变
 *    `internal_error`，调度器每次 drive 都在 fold 处 return，**一条提醒都不触发**；
 *  - 自有段比前缀长 → 静默跳过最早的那几条自有事件，用户建好的提醒既不出现也不响。
 *
 * 这里把配对规则收成一处：走 `ownEvents()` 就传 0，走旧代含 seed 的 `.events`
 * 整表才传前缀长度。调用方不再自己拼这两个值，也就没法再拼错。
 */
export function readFoldInput(
  session: SessionLogSurface | Session,
): { events: readonly SessionEvent[]; inheritedEventCount: number } {
  const surface = session as SessionLogSurface;
  if (typeof surface.ownEvents === 'function') {
    // 自有段：前缀已经被内核切掉，再切一次就是双重排除。
    return { events: surface.ownEvents(), inheritedEventCount: 0 };
  }
  // 旧代 `.events` 含 seed 全长，前缀由 fold 自己切。
  return { events: surface.events ?? [], inheritedEventCount: readInheritedEventCount(session) };
}

/**
 * 按**绝对 seq** 读单条事件（零分配，配合 {@link readLogCursor} 做增量扫描）。
 *
 * 表内各代都导出 `eventAt(seq)`，实测一致；它是内核推荐的面（`ownEvents()` 已被标
 * `@deprecated`，理由正是「同步读整份日志」）。
 *
 * 回落面的索引口径要分清，否则会读错一条：
 * - 内核有 `eventAt` → 参数是绝对 seq，内核自己处理继承前缀
 * - 只有 `ownEvents()`（假 session）→ 它返回的是**不含前缀**的自有段，所以要
 *   `seq - offset` 才能对上
 * - 只有 `.events`（0.1.1 那代）→ 数组含 seed 全长，绝对 seq 直接索引
 */
export function readEventAt(
  session: SessionLogSurface | Session,
  seq: number,
): SessionEvent | undefined {
  const surface = session as SessionLogSurface & {
    eventAt?: (at: number) => SessionEvent | undefined;
  };
  if (typeof surface.eventAt === 'function') {
    return surface.eventAt(seq);
  }
  const events = readOwnEvents(session);
  const index = typeof surface.ownEvents === 'function'
    ? seq - readInheritedEventCount(session)
    : seq;
  return index >= 0 ? events[index] : undefined;
}

/** 探测到的 sessionApi 代次（诊断 / 测试用；不参与业务分支）。 */
export function detectSessionApi(session: SessionLogSurface | Session): 'own-events' | 'legacy-events' {
  return typeof (session as SessionLogSurface).ownEvents === 'function'
    ? 'own-events'
    : 'legacy-events';
}

// ── root agent 判定（0.2.2-rc.2 删掉 AgentRegistry.roots() 之后的跨代收敛点）──────────

/**
 * 宿主 agent 注册表在本插件眼里的最小面（鸭子类型，两代并集）。
 *
 * 刻意**不** import `AgentRegistry` 类型：它随代次漂（rc.2 已无 `roots`），而这里要判的
 * 恰恰是「这一代有没有它」。调用方传进来的 `ctx.agents` 结构上就满足这个接口。
 */
export interface AgentRegistrySurface<A> {
  /** 0.2.2-rc.1 及更早：`[...store.values()].filter(e => e.owner === undefined).map(e => e.agent)`。rc.2 起不存在。 */
  readonly roots?: (() => readonly A[]) | undefined;
  /** 全部 live agent（**含子代理**）。两代都在。 */
  readonly list?: (() => readonly A[]) | undefined;
}

/** root 判定需要读的 agent 面：会话头里的委托深度，以及宿主内部那个运行期深度字段。 */
type RootProbeAgent = {
  readonly session?: { readonly header?: { readonly delegationDepth?: unknown; readonly origin?: unknown } | undefined } | undefined;
  readonly options?: { readonly subagentDepth?: unknown } | undefined;
};

/**
 * 非负有限数才算深度；其余（`undefined` / NaN / 负数 / 非数字）一律归一成 **0**。
 *
 * ## 为什么脏数据归一成 0（判 root），而不是判非 root
 *
 * 这条取舍是**刻意**的，别按「类型不对就该拒绝」的直觉改回去——两个方向的代价严重不对称：
 *
 *  - 把**真 root 判丢** ⇒ 该会话的调度器挂不上 ⇒ 提醒到点不响、dock 里有行但永远无声。
 *    这是**静默故障**：用户看不到任何错误，只会发现"提醒又没响"，而本仓历史上最贵的
 *    事故全都是这一类（见本文件头「错得很安静」那段）。
 *  - 把**脏数据的子代理误判成 root** ⇒ 至多多挂一份 runtime（幂等、可回收），而且工具层
 *    还有自己的深度守卫兜底，并且会留下可见痕迹。
 *
 * 另有一层背景：`delegationDepth` 是宿主的**持久化**字段，正常路径不可能写出字符串；
 * 真出现脏值就说明会话头已经损坏。会话头一旦损坏，本插件能做的只是选一个失败方向——
 * 「宁可多挂」比「静默不响」更符合本仓一贯的取舍。
 *
 * 正因如此，判据一侧的比较必须写成「归一化后 > 0」（等价于 `(x ?? 0) === 0` 那侧为 root），
 * 绝不能写成 `depth === 0`：那样 `undefined !== 0` 会让**所有真正的顶层会话被判丢**，
 * 正好落进上面那个静默故障分支。见 `tests/roots-compat.test.mjs` 的两条对应用例。
 */
function finiteDepth(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

/**
 * 一个 agent 的**委托深度**：会话头 `delegationDepth` 与运行期 `options.subagentDepth` 取较大者。
 *
 * 为什么两个来源都要读：会话头那份是**持久化**的（dsh-session 的 SessionHeader 文档：
 * 「absent (zero) for a top-level session, parent depth + 1 for a subagent child. Persisted
 * so a recursion budget survives restart and resume」），宿主内部另有一个运行期字段
 * `options.subagentDepth`——它与上游 `delegationDepthOf` 同义，且在「头部还没落盘 / 假件」
 * 这两种情况下是唯一可读的那个。取较大者是最保守的读法：任一侧说是子代理就算子代理。
 *
 * 两侧各自的「脏值」都经 {@link finiteDepth} 归一成 0（判 root），理由见那里的注释——
 * 一句话：丢 root 是静默故障，误挂一份 runtime 不是。
 */
export function readDelegationDepth(agent: unknown): number {
  const surface = (agent ?? {}) as RootProbeAgent;
  return Math.max(
    finiteDepth(surface.session?.header?.delegationDepth),
    finiteDepth(surface.options?.subagentDepth),
  );
}

/**
 * 单个 agent 是否 root（顶层 agent）。**任何异常都不向外抛**：读失败返回 false。
 *
 * ## 判据：`origin !== 'subagent' && (delegationDepth ?? 0) === 0`
 *
 * 这与生态里的官方写法同形（dsh-plugin-recommendations 用
 * `header.origin === 'subagent'` 判 not-live-root），这里把两个条件都收进来，
 * 理由有两层：
 *
 *  - `origin` 是文档指定的「是不是子代理」的判据（「Presence alone does not classify a
 *    Session as a subagent; use `origin` for that distinction」）——所以 `parentSession`
 *    一律**不看**：普通 fork 也会带它，用它判会误杀 fork 会话。
 *  - 但 `origin` 缺席不等于顶层（老日志 / 未落头的会话可能只带 `delegationDepth`），
 *    所以 `delegationDepth` 这一侧必须补上。**它是 optional，"缺省即 0"**，因此比较必须
 *    是「归一化后是否 > 0」，绝不能写成 `depth === 0`：那样 `undefined !== 0` 会让
 *    **所有真正的顶层会话被判丢**（症状是 rc.2 上一个 root 都挂不上）。
 *
 * ## 为什么不用上游的 `delegationDepthOf`
 *
 * 它在非安全整数 `subagentDepth` 上会抛 TypeError——枚举里一个坏 agent 就能毁掉整次
 * 判定。这里只直接读 header 原始字段（外加宿主内部那个运行期字段，见
 * {@link readDelegationDepth}），并把它归一化成非负有限数，单条脏数据最多让它自己
 * 判错，不会让整轮枚举抛出去。
 *
 * ## 与 {@link isRootAgent} 的分工
 *
 * 这个函数**只读会话面**，不碰注册表——它回答的是「这个 agent 本身是不是顶层」。
 * 而「它此刻还在不在注册表里、且仍被登记为顶层」要连注册表一起看，那是 {@link isRootAgent}。
 */
export function isRootAgentShape(agent: unknown): boolean {
  try {
    if (readDelegationDepth(agent) > 0) return false;
    const origin = ((agent ?? {}) as RootProbeAgent).session?.header?.origin;
    return origin !== 'subagent';
  } catch {
    return false;
  }
}

/**
 * `agent` 此刻是否是一个**活着的 root agent**（本插件所有「只认 root」判定的唯一实现）。
 *
 * 两代共用的判据链：
 *
 *  1. **宿主有 `roots()`**（≤ 0.2.2-rc.1）→ **直接用它的结果**，逐字保持旧行为。
 *     这一侧不叠加任何本地判据：那一代的 `roots()` 是「注册表里的实时关系」
 *     （创建时有没有 owner context），权威度高于会话头里的 `delegationDepth`，
 *     叠加只会让 rc.1 上出现旧版本没有的拒绝面。
 *     —— 顺带解释了为什么不能反过来「先读深度、深度为 0 再问 roots()」：`resume` 出来的
 *     fork 子会话可以带着 `delegationDepth > 0` 被重新登记为顶层 root（宿主文档
 *     「a resumed fork may still be a root」），先读深度会把它误判成子代理。
 *  2. **没有 `roots()`**（0.2.2-rc.2 起，注册表只剩 `get(id)` / `list()`，store entry
 *     已无 `owner` 字段）→ 用 {@link isRootAgentShape} 的深度判据补位。注册表的
 *     owner 关系在这一代不可见，会话头里的 `delegationDepth` 是上游为这件事留下的
 *     持久化字段，于是它成为唯一可用的判据。
 *
 * 两代都**不向外抛**：`roots()` 或 `list()` 抛错一律按「不是 root」处理——现有调用点都在
 * try/catch 里，这一层把同样的性质收进来，免得每个调用点各写一份。
 *
 * @param agents - 宿主 agent 注册表（`ctx.agents`；可能尚未就绪 —— undefined 时返回 false）。
 * @param agent - 待判定的 agent。
 * @returns 是活着且为顶层 agent 时 true。
 */
export function isRootAgent<A>(agents: AgentRegistrySurface<A> | undefined, agent: A): boolean {
  if (agents === undefined || agents === null || agent === undefined || agent === null) return false;
  try {
    const roots = agents.roots;
    if (typeof roots === 'function') {
      // 逐字行为：老代的权威面说了算。
      return roots.call(agents).includes(agent);
    }
    const list = agents.list;
    if (typeof list !== 'function') return false;
    // 「live」这一半由 list() 回答（它只含活体 agent），「root」那一半由会话头回答。
    return list.call(agents).includes(agent) && isRootAgentShape(agent);
  } catch {
    return false;
  }
}

/**
 * 当前全部 live root agent（{@link isRootAgent} 的列表版，供 runtime 注册表的
 * `roots(): readonly A[]` 注入面使用）。
 *
 * rc.2 上没有 `roots()` 时只能自己从 `list()` 过滤；过滤判据与单点判定同源，
 * 不另写一份——两处一旦分叉，就会出现「注册表认为它是 root、冷唤醒拒绝它」这种
 * 自相矛盾的组合。
 *
 * @param agents - 宿主 agent 注册表（可能尚未就绪）。
 * @returns 新的数组（调用方可以随便改）；`agents` 缺席或抛错时为空数组。
 */
export function liveRootAgents<A>(agents: AgentRegistrySurface<A> | undefined): readonly A[] {
  if (agents === undefined || agents === null) return [];
  try {
    const roots = agents.roots;
    if (typeof roots === 'function') return [...roots.call(agents)];
    const list = agents.list;
    if (typeof list !== 'function') return [];
    return list.call(agents).filter((candidate) => isRootAgentShape(candidate));
  } catch {
    return [];
  }
}
