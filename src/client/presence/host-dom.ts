/**
 * 宿主 DOM 结构知识 + fiber 反查：**本插件对宿主实现的全部假设**都在这里。
 *
 * 为什么单独一个模块：这些假设原先散在 `session-presence.ts` 的注入循环里，跨宿主代次
 * 排查时极易漏看（2026-10-28 那次真漂移就是「选择器还押着 `draggable`」藏在一行里）。
 * 现在行 badge（`badge.ts`）、悬浮卡片（`hover-card.ts`）、漂移自检（`drift.ts`）三个
 * 消费方读的是**同一份**结构与同一套反查，改一处假设不会只改到其中一侧。
 *
 * 语义零改动：本文件只是把 `session-presence.ts` 的 `HOST_DOM` 块与
 * `sessionIdOf*` / `sessionIdOfNode` 原样搬出来，注释一并搬走（见下方 `HOST_DOM` 的
 * 逐条理由）。改动其中任何一条都必须同步 `tests/presence-drift.test.mjs`。
 *
 * @module dsh-later/client/presence/host-dom
 */

/** fiber 探测的最大上溯层数（实测深度 3；留余量到 8）。 */
const FIBER_MAX_DEPTH = 8;

/**
 * ## 宿主 DOM 结构耦合：唯一清单
 *
 * 本模块靠结构探测定位宿主的会话行与悬浮卡片，**以下每一项都是一处对宿主实现
 * 的假设**（散落在函数里时跨宿主代次排查极易漏看，故集中于此）。语义一律不变，
 * 这里只是「搬家」：改动任何一条都必须同步 tests/presence-drift.test.mjs。
 *
 * 探测不到的处置是安静跳过（绝不误标），代价由 {@link reportSidebarDrift} 的
 * 漂移告警兜住——会话行那一条至少有信号，其余各条仍会静默降级。
 */
export const HOST_DOM = Object.freeze({
  /**
   * 侧栏树里的行：会话行与工作区行都会命中，靠下面的 `workspaceRowAttr` 区分。
   *
   * ⚠️ 这里原来还要求 `[draggable="true"]`，**那个假设已经被实测证伪**：0.1.7 起宿主把
   * 会话行改成 `draggable="false"`，于是只剩工作区行命中、再被排除规则剔干净，badge 在
   * 6 个受支持代次里的 4 个上整块不出现（2026-10-28 真 GUI 矩阵：selectorRows=11 /
   * badgeable=0 / badges=0，而同轮 indexSize=1 说明数据面根本没漂——纯 DOM 假设过期）。
   *
   * 现在只押**一个**假设：`aria-expanded` 区分会话行与工作区行，它在全部 6 代都成立。
   * 被删掉的 `draggable` 正是断掉的那一个。放宽后可能误命中的其它 treeitem 由
   * `sessionIdOfRow` 的 fiber 反查自然过滤——拿不到会话 id 就不标注，宁可不标也不误标。
   */
  sessionRow: '[role="treeitem"]',
  /**
   * 工作区行带这个属性、会话行不带：用它把工作区行排除掉。
   * ⚠️ 这是**排除**规则，命中即 `continue`，不是筛选条件。
   */
  workspaceRowAttr: 'aria-expanded',
  /** 行首 slot 内的「进行中」orb 图标：存在即 badge 插到 slot 之后，否则塞进 slot。 */
  slotIcon: 'svg',
  /**
   * 状态点的前导属性：`aria-hidden="true"` **且带 `data-state`** 才是宿主的状态点。
   *
   * ⚠️ 这里原来还要求 `dot.tagName === statusDotTag`（`'SPAN'`），**已被真 DOM 证伪**
   * （issue #153，2026-11-11，0.2.2-rc.1 真 GUI）：宿主 `StateDot` 是**按档位换元素**的——
   * 空闲出 `SPAN[data-state="idle"]`，进行中的那两条出的是 **`svg[data-state="ongoing"]`**
   * （spinner）。按标签筛的后果是：进行中的卡片里一条状态行都"认不出"，插件行连**追加**
   * 都不会发生。所以读侧只看属性，不看标签名；`statusDotTag` 这个键保留是给产出侧
   * （我们自己的点）与 `tests/presence-drift.test.mjs` 的断言用的，**不再参与识别**。
   */
  statusDotTag: 'SPAN',
  statusDotAttr: 'aria-hidden',
  statusDotValue: 'true',
  /**
   * 状态点携带档位的属性名（结构化判据，见 {@link hostRowState}）。
   * 实测取值：`idle` / `ongoing` / `warning` / `done`（宿主 `sessionStatuses` 的闭合链）。
   */
  statusDotStateAttr: 'data-state',
  /** 「空闲」那一档的结构化值：判空闲**只认它**，文案白名单是属性缺席时的退路。 */
  idleStateValue: 'idle',
  /**
   * 从 body 直系浮层往下最多钻几层去找状态行容器。
   *
   * 实测层级（issue #153）：浮层 → 卡片壳 → `hoverContent`（状态行的父容器）= 2 层。
   * 留到 5 是给宿主以后多包一层留余量，同时保证「扫不到卡片就安静跳过」——
   * 深度上限是**防御**，不是把猜测范围扩大。
   */
  statusHostMaxDepth: 5,
  /**
   * 宿主 `status.idle` 的文案白名单：**只在 `data-state` 缺席时兜底**（见 {@link isIdleRow}）。
   *
   * 首选判据是结构化的——真 DOM 实测（2026-11-11 真 GUI）空闲行的状态点是
   * `SPAN[data-state="idle"]`，档位写在属性上，与界面语言无关，所以中文宿主、英文宿主
   * 走同一条判据。这份白名单存在的唯一理由是：宿主早先的代次（以及 StateDot 若哪天去掉
   * `data-state`）拿不到档位，那时只能退回文案。
   *
   * ⚠️ **这条退路有多脆弱就怎么写清楚**：八种语言的值是从宿主 bundle 的 locale 表里逐条
   * 抄下来的（`"status.idle"` 的全部取值），宿主改字、加语言、或把「空闲」换成语境不同的
   * 近义词，白名单就认不出来——后果是**退回追加**（宿主原行 + 插件行并列，即 #153 修复前
   * 的形状），属安全侧：宁可少合并，也不会把「进行中」误当空闲替换掉。
   * 反过来它也有误判面：若宿主某档位的**文案**恰好等于这里某个值而档位不是 idle，我们会
   * 替换掉不该替换的行——所以白名单只在 `data-state` 完全拿不到时启用，有属性就不看文案。
   */
  idleLabels: [
    '空闲', 'Idle', '待機中', 'inactivo', 'Inactif', 'Leerlauf', 'Простой', 'Inativo',
  ] as readonly string[],  /**
   * 侧栏树的容器：`querySelectorAll` 与 `MutationObserver` 都挂到它上面，**不挂 `document.body`**。
   *
   * ## 为什么必须收窄（issue #192）
   *
   * 挂在 `document.body { childList: true, subtree: true }` 上，等于把**整个应用**的
   * 每一次 DOM 变化都变成一次扫描请求：流式输出期间宿主 React 反复重建文本节点，
   * `childList` mutation 是连续的，60ms 去抖窗口必然被填满 ⇒ **每秒约 16 次全量扫描**，
   * 而扫描本身是「全文档 `querySelectorAll` + 每行 fiber 反查 + 摘要重算」。
   * badge 要标注的行只在侧栏里，正文区的任何变化都与它无关。
   *
   * ## 为什么是 `[role="tree"]` 而不是某个类名
   *
   * 类名是宿主内部实现（随时改名），`role` 是无障碍语义的一部分，宿主自己也要靠它
   * 让读屏认识这棵树。实测（2026-12-02 真 GUI 0.2.2-rc.5）：侧栏 `nav "Global panels"`
   * 下就是 `tree "Sessions"`，会话行是它的 `treeitem` 子节点 —— 与 `sessionRow` 的
   * `[role="treeitem"]` 同属一套语义，**不是猜的**。
   *
   * ⚠️ 但「用 `[role="tree"]` 收窄」建立在一个新假设上：这棵树的 DOM 变化覆盖了
   * badge 需要感知的全部变化。宿主若把行挪出树、或换容器语义，收窄就会**漏扫**
   * （比扫多了更糟：badge 静默不更新）。所以：
   *   - 找不到容器时**不注册 observer**（退回既有 30s tick + 订阅驱动，行为等同收窄前
   *     但只是低频），并复用 `reportSidebarDrift` 的告警通道；
   *   - `tests/presence-perf-and-off.test.mjs` 钉住「观察目标是容器而非 body」。
   */
  sidebarTree: '[role="tree"]',
  /** fiber 反查：React 内部 key 的前缀与会话 id 的前缀。 */
  fiberKeyPrefix: '__reactFiber$',
  sessionIdPrefix: 'session-',
});

/** React fiber 节点的结构化子集（内部字段，仅读）。 */
interface FiberNodeLike {
  readonly return?: FiberNodeLike;
  readonly memoizedProps?: { readonly node?: { readonly id?: unknown } };
}

/**
 * 会话行 → sessionId：向上 ≤8 层 fiber，取 `memoizedProps.node.id`（session- 前缀）。
 */
export function sessionIdOfRow(row: Element): string | undefined {
  return sessionIdOfNode(row);
}

/**
 * 悬浮卡片 → sessionId。
 *
 * 卡片是 `document.body` 下的 portal，与宿主会话行没有 DOM 祖先关系，只能靠
 * fiber 反查；实测从卡片根上溯第 4 层即 `SessionNode`（携带 node.id），与行
 * 元素同源。探测失败返回 undefined（安静跳过，绝不误标）。
 */
export function sessionIdOfHoverCard(card: Element): string | undefined {
  return sessionIdOfNode(card);
}

/** 共享的 fiber 反查：向上 ≤8 层取 `memoizedProps.node.id`（session- 前缀）。 */
function sessionIdOfNode(element: Element): string | undefined {
  const host = element as unknown as Record<string, unknown>;
  const fiberKey = Object.keys(host).find((key) => key.startsWith(HOST_DOM.fiberKeyPrefix));
  if (fiberKey === undefined) return undefined;
  let fiber = host[fiberKey] as FiberNodeLike | undefined;
  for (let depth = 0; fiber !== undefined && depth < FIBER_MAX_DEPTH; depth += 1, fiber = fiber.return) {
    const node = fiber.memoizedProps?.node;
    const id = node?.id;
    if (typeof id === 'string' && id.startsWith(HOST_DOM.sessionIdPrefix)) return id;
  }
  return undefined;
}
