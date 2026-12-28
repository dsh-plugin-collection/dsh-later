/**
 * 「包一层官方插槽条目」的通用活（issue #19）。
 *
 * ## 为什么不再用 priority 影子条目
 *
 * 0.4 的 `conversation.chat.node` 是 keyed 槽：同 key 只有**最低 priority** 的条目
 * 渲染，官方 `user` / `steering` / `turn-trigger` 都在默认 0，任何以 -10 注册的
 * 条目都会把官方整行挤掉。官方行里挂着**别的插件看不见的加法出口**——比如
 * `conversation.chat.user-actions` 这个 list 槽只有官方 `user` 条目声明并渲染；
 * 行被挤掉后，注册在那个槽里的按钮（dsh-rewind 的 ↶ 就是）没有任何出口，静默消失。
 *
 * 这个文件不注册新条目，只把官方条目的 `component` 换成一层包装：
 *  - 包装组件仍把原始 props 交给官方组件，只是给返回值叠一层我们自己的东西；
 *  - 官方组件仍然是唯一声明并渲染子槽的条目，`user-actions` 等出口原样存在；
 *  - 两个插件都包同一个条目时，后包的那层包住前一层，彼此都能生效（dsh-rewind
 *    对 steering 条目的 `entry.component = wrapper` 就是这个姿势）。
 * 这与 dsh-rewind `installRowAction` 用的是同一个宿主事实；不是本插件发明的。
 *
 * ## 生命周期
 *
 *  - 条目可能晚于本插件注册（宿主异步装 chat）：订阅插槽变化，出现即包；
 *  - 条目被宿主替换/注销：旧记录作废；新条目再包；
 *  - 卸载/关闭时：只有 `entry.component` 仍是本层包装才还原；若期间有别的插件
 *    又包了一层，就把本层标成 inactive（包装组件内部据此直通）而不是硬拆，
 *    以免把外层那层的原始引用打回错的组件；
 *  - 切换只是改一个布尔值时也会 `refresh()`：向宿主注册一个马上撤销的空 key，
 *    借它的版本通知让已挂载的行重新按新组件渲染（与 rewind 的 tick 同招）。
 * @module dsh-later/client/entry-overlay
 */
import type { ClientSlotRegistry, ClientSlotEntry } from './runtime-augment.js';

/** 对官方条目组件做包装；返回 undefined 表示「这次包不了，保持原样」。 */
export type EntryReplacementFactory = (
  original: unknown,
  isActive: () => boolean,
) => unknown;

/** {@link installEntryOverlay} 的入参。 */
export interface EntryOverlayOptions {
  readonly slots: ClientSlotRegistry;
  /** 插槽名（如 `conversation.chat.node`）。 */
  readonly slot: string;
  /** 要包的 key（同一个插槽里的一个或多个 cell）。 */
  readonly keys: readonly string[];
  /** 只包这个 priority 的条目；默认 0（官方条目的默认 priority）。 */
  readonly priority?: number;
  /** 用来触发宿主重新读取条目的临时注册 key（每次挂载唯一即可）。 */
  readonly refreshKey: string;
  /** 造包装组件。 */
  readonly createReplacement: EntryReplacementFactory;
}

/** 一个已挂载的 overlay。 */
export interface EntryOverlay {
  /** 扫一遍当前条目，包住符合条件的；幂等。 */
  readonly sync: () => void;
  /** 退订并还原（能还原的还原，不能的标 inactive）。 */
  readonly dispose: () => void;
}

interface Record {
  readonly entry: ClientSlotEntry;
  readonly original: unknown;
  readonly replacement: unknown;
  readonly active: { value: boolean };
}

/**
 * 包住指定插槽、指定 key、官方 priority 的条目。
 * @param options - 见 {@link EntryOverlayOptions}。
 * @returns overlay 控制面。
 */
export function installEntryOverlay(options: EntryOverlayOptions): EntryOverlay {
  const { slots } = options;
  const priority = options.priority ?? 0;
  const records = new Map<ClientSlotEntry, Record>();
  let unsubscribe: (() => void) | undefined;
  let disposed = false;
  let syncing = false;

  const readEntries = (): readonly ClientSlotEntry[] => {
    if (typeof slots.entries !== 'function') return [];
    try {
      return slots.entries(options.slot) ?? [];
    } catch {
      return [];
    }
  };

  /** 注册一个马上撤销的空条目：只为触发宿主的版本通知，让行重读 `entry.component`。 */
  const refresh = (): void => {
    if (typeof slots.register !== 'function') return;
    try {
      const dispose = slots.register({ name: options.slot, key: options.refreshKey }, () => null);
      if (typeof dispose === 'function') dispose();
    } catch {
      /* 尽力而为：刷新失败不影响已经包好的组件（下次重渲染自会读到） */
    }
  };

  /** 丢掉一条记录；restore 仅在当前 component 仍是我们这层时生效。 */
  const release = (record: Record, restore: boolean): void => {
    record.active.value = false;
    records.delete(record.entry);
    if (!restore) return;
    try {
      if (record.entry.component === record.replacement) {
        record.entry.component = record.original;
      }
    } catch {
      /* 尽力而为：还原失败时 active=false 已让本层直通 */
    }
  };

  const sync = (): void => {
    if (disposed || syncing) return;
    syncing = true;
    try {
      const entries = readEntries();
      for (const [entry, record] of [...records]) {
        if (!entries.includes(entry)) release(record, false);
      }
      let changed = false;
      for (const key of options.keys) {
        const entry = entries.find(
          (candidate) => candidate.options?.key === key
            && (candidate.options?.priority ?? 0) === priority,
        );
        if (entry === undefined || records.has(entry)) continue;
        const active = { value: true };
        let replacement: unknown;
        try {
          replacement = options.createReplacement(entry.component, () => active.value);
        } catch {
          replacement = undefined;
        }
        if (replacement === undefined) continue;
        const original = entry.component;
        try {
          entry.component = replacement;
        } catch {
          continue;
        }
        records.set(entry, { entry, original, replacement, active });
        changed = true;
      }
      if (changed) refresh();
    } finally {
      syncing = false;
    }
  };

  if (typeof slots.subscribe === 'function') {
    try {
      unsubscribe = slots.subscribe(options.slot, () => {
        sync();
      });
    } catch {
      unsubscribe = undefined;
    }
  }

  return {
    sync,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      try {
        unsubscribe?.();
      } catch {
        /* 退订失败不阻断还原 */
      }
      unsubscribe = undefined;
      let changed = false;
      for (const record of [...records.values()]) {
        release(record, true);
        changed = true;
      }
      if (changed) refresh();
    },
  };
}
