/**
 * 气泡标记的注册生命期（issue #112；issue #19 改为包官方条目）。
 *
 * 规则只有一条：**`bubbleMarker` 是 `off` 时不包任何条目**。包装不是装饰，而是
 * 在官方 `user` / `steering` 行外面套一层标记；`off` 必须真的把行还原成官方组件。
 *
 * ## 为什么不再是影子注册（issue #19）
 *
 * 旧实现以 priority -10 注册自己的渲染器接管 `user` / `steering` 整行。0.4 的
 * `conversation.chat.user-actions` 只有官方 `user` 条目声明并渲染，行被挤掉后
 * dsh-rewind 的 ↶ 等按钮全部失去出口、静默消失。现在改用 `entry-overlay` 包住
 * 官方 priority-0 条目（官方行仍是唯一渲染者，挂载它的操作区出口原样存在），
 * 我们只在其返回的元素上叠加标记。
 *
 * 能力门禁（不按版本号猜）：
 *  - `conversation.chat.node` 的 spec 必须是 `keyed`；
 *  - `conversation.chat.user.images` 必须已被声明。后者是 0.2.1 才引入的
 *    `conversation.chat.user.content` factory 的子槽，它的存在就证明「官方气泡工厂 +
 *    renderFactorySlot 席位」这一套在本代次可用。0.2.0 及更早没有它，不包。
 * @module dsh-later/client/marker-controller
 */
import type {
  ClientConfigForm,
  ClientSettingsScope,
  ClientSlotRegistry,
} from './runtime-augment.js';
import { planBubbleMarker, resolveBubbleMarker } from './bubble-marker.js';
import { createLaterRowMarker } from './components/LaterUserMessageView.js';
import { installEntryOverlay, type EntryOverlay } from './entry-overlay.js';
import type { SchedulerSettingsScopeLike } from './hooks/useSchedulerSettings.js';
import type { LocaleFaceLike } from './useSchedT.js';

/** 节点槽（keyed，`user` / `steering` 两个 cell）。 */
const NODE_SLOT = 'conversation.chat.node';
/** 官方用户内容工厂的子槽：0.2.1 起才声明，作为「工厂可用」的能力探针。 */
const CONTENT_PROBE_SLOT = 'conversation.chat.user.images';
/** 官方条目的 priority（默认 0）；我们只包这两条，不抢 cell 的渲染位。 */
const OFFICIAL_PRIORITY = 0;
/** 被包的两个 cell。 */
const NODE_KEYS = ['user', 'steering'] as const;
/** 触发宿主重读 `entry.component` 的临时注册 key。 */
const REFRESH_KEY = 'dsh-later:marker-refresh';

/** 挂载所需的宿主面。 */
export interface BubbleMarkerHost {
  readonly slots: ClientSlotRegistry;
  readonly scope: ClientSettingsScope | ClientConfigForm;
  readonly locale?: LocaleFaceLike;
}

/** 包装失败只告警一次：设置变更/重载会反复走到这里，刷屏会淹掉真问题。 */
let warned = false;
function warnOnce(message: string): void {
  if (warned) return;
  warned = true;
  try {
    console.warn(`dsh-later: 气泡标记未挂载：${message}`);
  } catch {
    /* 告警出口失败不影响渲染 */
  }
}

/** 能读条目、能订阅的宿主才配得上包装方案；老代次缺一样就整体不挂。 */
function canOverlay(slots: ClientSlotRegistry): boolean {
  return typeof slots.entries === 'function' && typeof slots.subscribe === 'function';
}

/**
 * 挂载气泡标记控制器：订阅设置，按档位包住 / 解开官方 `user` + `steering` 渲染器。
 * @param host - slots 注册面、设置 scope、可选 locale。
 * @param host.slots - 客户端插槽服务。
 * @param host.scope - 设置 scope（settingsScope 或 configForms）。
 * @param host.locale - locale 服务（缺失时文案回退中文）。
 * @returns 卸载函数：撤销订阅与全部包装。
 */
export function mountBubbleMarker(host: BubbleMarkerHost): () => void {
  let nodeReady = false;
  let contentReady = false;
  let overlay: EntryOverlay | undefined;
  let disposed = false;

  /** 造一层新的 overlay：包装组件在挂载时造一次，之后只靠 `isActive` 收敛。 */
  const createOverlay = (): EntryOverlay => installEntryOverlay({
    slots: host.slots,
    slot: NODE_SLOT,
    keys: NODE_KEYS,
    priority: OFFICIAL_PRIORITY,
    refreshKey: REFRESH_KEY,
    createReplacement: (original, isActive) => createLaterRowMarker(original, {
      scope: host.scope as unknown as SchedulerSettingsScopeLike,
      ...(host.locale === undefined ? {} : { locale: host.locale }),
      isActive,
    }),
  });

  /** 按当前设置与能力，把「该不该包」收敛到目标状态（决策表在 bubble-marker）。 */
  const sync = (): void => {
    if (disposed) return;
    const snapshot = host.scope.getSnapshot();
    if (snapshot.status !== 'ready') {
      overlay?.dispose();
      overlay = undefined;
      return;
    }
    const spec = host.slots.spec?.(NODE_SLOT);
    const plan = planBubbleMarker({
      style: resolveBubbleMarker(snapshot),
      nodeReady,
      contentReady,
      registered: overlay !== undefined,
      ...(spec === undefined ? {} : { nodeSlotKind: spec.kind }),
    });
    if (plan === 'register') {
      if (!canOverlay(host.slots)) {
        warnOnce('宿主插槽服务不提供 entries/subscribe，无法以非破坏方式叠加标记');
        return;
      }
      try {
        overlay = createOverlay();
        overlay.sync();
      } catch (error) {
        overlay?.dispose();
        overlay = undefined;
        warnOnce(error instanceof Error ? error.message : String(error));
      }
    } else if (plan === 'off') {
      overlay?.dispose();
      overlay = undefined;
    }
  };

  // 两个 inject 都要等：节点槽存在，且用户内容工厂（经由它的子槽）已声明。
  const offContent = host.slots.inject(CONTENT_PROBE_SLOT, () => {
    contentReady = true;
    sync();
    return () => {
      contentReady = false;
      overlay?.dispose();
      overlay = undefined;
    };
  });
  const offNode = host.slots.inject(NODE_SLOT, () => {
    nodeReady = true;
    sync();
    return () => {
      nodeReady = false;
      overlay?.dispose();
      overlay = undefined;
    };
  });
  const offScope = host.scope.subscribe(() => {
    sync();
  });
  // 绑定这一刻设置可能已经 ready，先收敛一次。
  sync();

  return () => {
    disposed = true;
    // 测试桩/旧宿主的 inject/subscribe 可能返回 undefined：清理只认函数，不为空值抛错。
    for (const stop of [offScope, offNode, offContent]) {
      if (typeof stop === 'function') stop();
    }
    overlay?.dispose();
    overlay = undefined;
  };
}
