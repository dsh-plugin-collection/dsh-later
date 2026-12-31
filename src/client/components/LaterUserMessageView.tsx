/**
 * 定时消息（`/later` 代发）的气泡标记渲染器（issue #112；issue #19 改为只叠加标记）。
 *
 * ## 不再整行替换，只包一层
 *
 * 0.4 的 `conversation.chat.node` 是 keyed 槽：同 key 只有最低 priority 的条目渲染。
 * 旧实现以 -10 注册自己的行组件，把官方 `user` / `steering` 整行挤掉——官方行里
 * 声明的 `conversation.chat.user-actions` 因此没了出口，dsh-rewind 的 ↶ 按钮
 * 静默消失（issue #19 问题一）。
 *
 * 现在这个工厂不注册条目，而是由 `marker-controller` 包住官方 priority-0 条目：
 * 拿到官方组件返回的 `<UserStyleBubble>` 元素，只替换它的 `renderFactorySlot`
 * 席位，在官方用户内容工厂的输出外面套一层：
 *  - `left` / `hover`：一条 `ss-later-main` 横排，标记 + 官方气泡栈；
 *  - `meta`：`ss-later-meta-col` 纵排，标记文案 + 官方气泡栈；
 *  - 没有 `source.later` 的消息、或设置是 `off`：原样返回官方元素，一个 DOM 都不动。
 *
 * 官方组件（官方行、内容工厂、时间 + 复制 / 其它插件注册到 `user-actions` 的按钮）
 * 因此原封不动继续渲染；官方自己的操作行、禁用规则、i18n 都由官方维护。
 *
 * 仍复用官方内容工厂 `conversation.chat.user.content`（不自己画气泡）；有附件时
 * 仍按附件行高度把标记下移，对齐气泡首行。
 * @module dsh-later/client/components/LaterUserMessageView
 */
import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { ComponentType, ReactElement, ReactNode } from 'react';
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives';
import { IconClock, tooltipPortalProps } from '../primitives-compat.js';
import { useSchedT, type LocaleFaceLike, type SchedTranslate } from '../useSchedT.js';
import { readLaterMarker, type LaterUserMessageMarker } from '../../later-message-source.js';
// `pad2` 与 `time-utils.ts` 共用一份（host/client 共享模块，只有纯函数）：
// 复刻官方 `formatMessageClock` 时的补零不该在组件里再抄一遍。
import { pad2 } from '../../time-utils.js';
import {
  useSchedulerSettings,
  type BubbleMarkerStyle,
  type SchedulerSettingsScopeLike,
} from '../hooks/useSchedulerSettings.js';

/** 官方用户内容工厂的槽名：标记必须与官方气泡栈同层嵌套，不能另起炉灶。 */
const USER_CONTENT_FACTORY = 'conversation.chat.user.content';

/** 官方 user/steering 节点 data 里本组件用到的子集（客户端不引 dsh-llm 运行时）。 */
interface UserNodeData {
  readonly time?: number;
  readonly content?: readonly unknown[];
  readonly source?: unknown;
}

/** 官方行组件（`UserMessageNodeView`）收到的 props 里我们读的部分。 */
interface RowProps {
  readonly node?: { readonly data?: UserNodeData };
}

/** 官方行组件返回的 `<UserStyleBubble>` 元素上、我们要替换的那个席位。 */
interface RowRenderProps {
  readonly renderFactorySlot?: unknown;
}

type RowComponent = (props: Record<string, unknown>) => ReactNode;

/** `bubbleMarker` 里「真的会画标记」的三档（去掉 `off`）。 */
type MarkerStyle = Exclude<BubbleMarkerStyle, 'off'>;

/** 包一层时需要的宿主面。 */
export interface LaterRowMarkerOptions {
  /** 插件设置 scope（`bubbleMarker` 四档）。 */
  readonly scope: SchedulerSettingsScopeLike | undefined;
  /** 宿主 locale 服务（缺失时回退中文）。 */
  readonly locale?: LocaleFaceLike;
  /** 这层包装是否还生效（disable/别的插件又包了一层时置 false，本层直通）。 */
  readonly isActive?: () => boolean;
}

/** 从条目 `component` 值解出可直接调用的函数组件（宿主官方值是 `memo(fn)`）。 */
function resolveRowComponent(component: unknown): RowComponent | undefined {
  if (typeof component === 'function') return component as RowComponent;
  if (component !== null && typeof component === 'object') {
    const type = (component as { readonly type?: unknown }).type;
    if (typeof type === 'function') return type as RowComponent;
  }
  return undefined;
}

/** 本地零点（毫秒）。 */
function startOfLocalDay(time: number): number {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/**
 * 复刻官方 `formatMessageClock`：当天 `HH:mm`；同年 `M月D日 HH:mm`；跨年 `Y年M月D日 HH:mm`。
 * 月份/日/年的分隔由字典给（zh/en 两套），与官方 chat 的 `clock.md` / `clock.ymd` 逐字一致。
 */
function formatClock(time: number, dayStart: number, tr: SchedTranslate): string {
  const date = new Date(time);
  const clock = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  if (startOfLocalDay(time) === dayStart) return clock;
  const sameYear = new Date(dayStart).getFullYear() === date.getFullYear();
  const params = { y: date.getFullYear(), m: date.getMonth() + 1, d: date.getDate() };
  return `${tr(sameYear ? 'clockMd' : 'clockYmd', params)} ${clock}`.trim();
}

/** 本地日历日：跨过零点后重渲染一次，时间文案才不会一直停在「今天」。 */
function useLocalDay(): number {
  const [day, setDay] = useState(() => startOfLocalDay(Date.now()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = (): void => {
      const now = Date.now();
      setDay(startOfLocalDay(now));
      const next = new Date(now);
      next.setHours(24, 0, 0, 0);
      timer = setTimeout(arm, Math.max(1_000, next.getTime() - now));
    };
    const next = new Date(Date.now());
    next.setHours(24, 0, 0, 0);
    timer = setTimeout(arm, Math.max(1_000, next.getTime() - Date.now()));
    return () => {
      if (timer !== undefined) clearTimeout(timer);
    };
  }, []);
  return day;
}

/** 标记的 aria / tooltip 文案。 */
function markerText(
  marker: LaterUserMessageMarker | undefined,
  clock: string,
  tr: SchedTranslate,
): { readonly aria: string; readonly tip: string } {
  const merged = marker !== undefined && marker.count > 1;
  return {
    aria: tr('laterMarkerAria', { time: clock }),
    tip: merged
      ? tr('laterMarkerTooltipBatch', { time: clock, count: marker.count })
      : tr('laterMarkerTooltip', { time: clock }),
  };
}

/**
 * 把官方 user/steering 行组件包成带定时标记的版本。
 *
 * 返回的组件**必须**由宿主插槽渲染（hooks 依赖 React 渲染上下文）：它先跑自己的
 * hooks，再直接调用官方组件函数拿回元素；官方组件因此仍渲染完整官方行（含所有
 * 子槽出口），我们只在有 `source.later` 且设置非 `off` 时替换 `renderFactorySlot`。
 * @param original - 官方条目的 `component`（函数或 `memo(fn)`）。
 * @param options - 设置 scope / locale / 生效开关。
 * @returns 包装组件；`original` 无法解成函数组件时返回 undefined（调用方保持原样）。
 */
export function createLaterRowMarker(
  original: unknown,
  options: LaterRowMarkerOptions,
): ComponentType<Record<string, unknown>> | undefined {
  const resolved = resolveRowComponent(original);
  if (resolved === undefined) return undefined;
  const renderOriginal: RowComponent = resolved;

  /**
   * 只给带 `source.later` 的消息挂的标记层（普通消息不会创建它，也就没有计时器 /
   * 设置订阅 / DOM 测量的开销）。官方内容工厂的输出作为 children 原样夹在里面。
   */
  function MarkerCover({
    marker, style, time, content, children,
  }: {
    readonly marker: LaterUserMessageMarker;
    readonly style: MarkerStyle;
    readonly time: number | undefined;
    readonly content: readonly unknown[] | undefined;
    readonly children: ReactNode;
  }): ReactNode {
    const { tr } = useSchedT(options.locale);
    const day = useLocalDay();
    const [markOffset, setMarkOffset] = useState(13);
    const mainRef = useRef<HTMLDivElement | null>(null);
    const clock = formatClock(time ?? Date.now(), day, tr);
    const text = markerText(marker, clock, tr);

    /**
     * 有附件时把标记下移到气泡首行：附件行高度 + 栈内 8px 间距 + 气泡 13px 基准。
     * 读不到附件行就保持 13px，只影响观感。
     */
    const measure = useCallback(() => {
      const main = mainRef.current;
      const attachments = main === null ? null : main.querySelector<HTMLElement>('[data-message-attachments]');
      setMarkOffset(attachments === null ? 13 : attachments.offsetHeight + 8 + 13);
    }, []);

    useLayoutEffect(() => {
      measure();
    }, [measure, content, style]);

    useEffect(() => {
      if (style !== 'left' && style !== 'hover') return undefined;
      if (typeof ResizeObserver === 'undefined') return undefined;
      const main = mainRef.current;
      const attachments = main === null ? null : main.querySelector<HTMLElement>('[data-message-attachments]');
      if (attachments === null) return undefined;
      const observer = new ResizeObserver(() => {
        measure();
      });
      observer.observe(attachments);
      return () => {
        observer.disconnect();
      };
    }, [measure, style, content]);

    if (style === 'meta') {
      return (
        <div className="ss-later-meta-col">
          <div className="ss-later-meta">
            <IconClock size={13} />
            {tr('laterMarkerMeta', { time: clock })}
          </div>
          {children}
        </div>
      );
    }

    return (
      <div className="ss-later-main" ref={mainRef}>
        {/* 说明走官方 `Tooltip`：portal 让它不受消息行层叠上下文限制，`openOnClick`
            让触屏也能点开（触屏没有 hover）。`label` 除了全文之外还保留读屏文本，
            故标记本身不再挂 `data-tip`。
            **方向必须是 `left`**：时钟贴在用户气泡的左外侧，`right` 会把气泡放到时钟
            右边 —— 那正是用户自己发出的消息所占的位置，直接压住正文。`left` 才是原来
            手绘气泡的位置（也是本行唯一没有内容的一侧，视口不够时官方会自动翻面）。 */}
        <Tooltip
          label={text.tip}
          side="left"
          delayMs={200}
          maxWidth={320}
          openOnClick
          {...tooltipPortalProps}
        >
          <span
            className="ss-later-mark"
            role="img"
            aria-label={text.aria}
            data-ss-later-mark=""
            data-ss-hover={style === 'hover' ? '1' : undefined}
            /**
             * 可聚焦（但不进 Tab 序）：`openOnClick` 把气泡固定时，点击会让这里拿到焦点，
             * 行的 `:focus-within` 因此成立 —— 时钟才不会在「气泡还开着」时淡出。
             * 没有它就会出现「只有气泡、没有钟」的形态（实测 markOpacity 0 / tipVisible true）。
             * 点到别处时官方 `useDismissOnOutsidePointer` 关气泡、焦点也移走，两者同步收场。
             */
            tabIndex={-1}
            style={{ marginTop: `${markOffset}px` }}
          >
            <IconClock size={16} />
          </span>
        </Tooltip>
        {children}
      </div>
    );
  }

  /** 叠加了定时标记的官方行。 */
  function LaterRowMarker(props: Record<string, unknown>): ReactNode {
    // hooks 必须先于官方组件调用，且每次渲染序列一致：官方组件的 hooks 在
    // `renderOriginal(props)` 里接着跑（与 dsh-rewind 的 rowWithAction 同姿势）。
    const settings = useSchedulerSettings(options.scope);

    const data = (props as RowProps).node?.data ?? {};
    const marker = readLaterMarker(data.source);
    const style: BubbleMarkerStyle = settings.bubbleMarker;
    const markerStyle: MarkerStyle | undefined = style === 'off' ? undefined : style;
    const active = options.isActive === undefined ? true : options.isActive();
    const decorated = active && marker !== undefined && markerStyle !== undefined;

    // 官方行：照常渲染（官方组件内部的 hooks 在这里执行）。
    const row = renderOriginal(props);
    if (!decorated || marker === undefined || markerStyle === undefined || !isValidElement(row)) return row;

    const rowElement = row as ReactElement<RowRenderProps>;
    const baseRenderFactory = rowElement.props.renderFactorySlot;
    if (typeof baseRenderFactory !== 'function') return row;
    const renderFactory = baseRenderFactory as (
      name: string,
      input: unknown,
      opts?: unknown,
    ) => ReactNode;

    /** 只替换官方内容工厂这一处：其它 factory 调用原样转发。 */
    const wrapFactory = (name: string, input: unknown, opts?: unknown): ReactNode => {
      const out = renderFactory(name, input, opts);
      if (name !== USER_CONTENT_FACTORY) return out;
      return (
        <MarkerCover marker={marker} style={markerStyle} time={data.time} content={data.content}>
          {out}
        </MarkerCover>
      );
    };

    return cloneElement(rowElement, { renderFactorySlot: wrapFactory });
  }

  return LaterRowMarker as ComponentType<Record<string, unknown>>;
}
