/**
 * 宿主 DOM 漂移自检：**安静跳过策略的代价**由这里兜住。
 *
 * 本模块的行 badge（`./badge.ts`）靠结构探测把 badge 注入宿主会话行，探测不到就安静
 * 跳过（绝不误标）。这个策略本身是对的，但代价是宿主改版时 badge 整块消失、且没有任何
 * 信号——看起来与「用户就是没有提醒」无法区分。这里补上那个信号：
 * 摘要里有提醒、而会话行选择器命中 0 行时，按 `console.warn` 提示一次
 * 「宿主 DOM 可能已改版」（每轮漂移一次，命中即复位）。
 *
 * 全部宿主结构字符串见 `./host-dom.ts` 的 `HOST_DOM` 块。
 *
 * @module dsh-later/client/presence/drift
 */
import { HOST_DOM } from './host-dom.js';

/**
 * 漂移告警是否已在本轮发出（**模块级**：跨 mount 共享，宿主热重载插件也不会再刷一条）。
 * 恢复时由扫描循环置回 false，见 {@link reportSidebarDrift} 的恢复条件。
 */
let sidebarDriftWarned = false;

/**
 * 有提醒却一行都不能标注 → 宿主 DOM 漂移告警（每轮漂移只报一次）。
 *
 * **判据**（两个条件同时成立才报）：
 * 1. `remindedSessions > 0`——摘要索引里确实有带定时提醒的会话，排除「用户就是没有提醒」
 *    这一最常见也最无害的解释；
 * 2. **排除工作区行之后**可标注行为 0。注意是"排除后"，不是"选择器命中 0"：
 *    2026-10-28 那次真漂移就是选择器命中 11 行（全是工作区行）、排除后 0 行，
 *    用"命中 0 行"当判据正好错过它。
 *
 * 两者同时成立几乎只有一种解释：宿主侧栏改版，badge 整块静默消失。这正是本模块
 * 「探测不到就安静跳过」策略唯一的盲区（其余降级仍静默，见 HOST_DOM 块说明）。
 *
 * **只报一次**：扫描由 60ms 去抖的 MutationObserver 驱动，逐次刷屏会打死控制台，
 * 也会把真问题淹在噪音里（同 `group-status-facet` / `schedule-compat` 的克制法）。
 *
 * **恢复条件**：后续任意一次扫描有 ≥1 行可标注即把标志置回 false。于是
 * 「漂移 → 告警 → 修好（或宿主自己回来了） → 再次漂移」这条链上每一轮漂移各告警
 * 一次，而不是整个页面生命周期只告警一次——后者会让第二次改版重新变成静默失效。
 *
 * **已知代价**：侧栏尚未挂载（首屏极早期、侧栏收起）同样命中「有提醒 + 可标注 0 行」，
 * 此时会多出一条告警。刻意不加「树容器必须存在」这类额外前置条件：加了就会稀释上面
 * 那条判据、把真漂移也一起吞掉。权衡后接受——它一次只多一行、文案点名的是具体
 * 选择器与两个计数，而 badge 缺失本就是用户需要知道的降级。
 *
 * **fail-open**：整段包在 try/catch 里（控制台可能被 stub 或抛错），告警失败绝不影响
 * badge 渲染路径；调用点也在渲染循环之外，不改变任何探测语义。
 *
 * @param remindedSessions - 本次摘要索引的条目数（`index.size`）。
 * @param matched - 选择器命中的行数（排除前）。
 * @param badgeable - 排除工作区行后可标注的行数。
 */
export function reportSidebarDrift(remindedSessions: number, matched: number, badgeable: number): void {
  if (sidebarDriftWarned) return;
  sidebarDriftWarned = true;
  try {
    console.warn(
      `dsh-later: 侧栏 badge 未注入——选择器 \`${HOST_DOM.sessionRow}\` 命中 ${matched} 行，`
        + `但排除带 \`${HOST_DOM.workspaceRowAttr}\` 的工作区行后**可标注 0 行**（badgeable=${badgeable}），`
        + `而摘要里有 ${remindedSessions} 个带定时提醒的会话。这不是「用户没有提醒」，`
        + '而是本模块的结构探测对不上宿主 DOM（宿主侧栏很可能已改版）。'
        + `排查只看 src/client/presence/host-dom.ts 顶部的 HOST_DOM 耦合块：逐条核对行选择器与 ${HOST_DOM.workspaceRowAttr} 排除规则。`
        + '（本轮漂移只提示一次；一旦重新有可标注行即复位，下次改版会再提示。）',
    );
  } catch {
    /* 告警出口本身失败不影响渲染；标志保持已置位，不会因此刷屏 */
  }
}

/**
 * 有可标注行 ⇒ 结构探测仍然对得上：复位，让下一轮漂移还能告出来。
 *
 * 抽成函数而不是让扫描循环直接写模块级变量：复位条件与告警判据是同一件事的两面，
 * 摆在一起才不会有人只改一侧。
 */
export function resetSidebarDrift(): void {
  sidebarDriftWarned = false;
}
