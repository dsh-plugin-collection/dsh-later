/**
 * 定时配置面板（精简单视图）。
 *
 * 结构：标题 → 快捷芯片（相对时长 / 固定时刻 / 自定义展开）→ 已设定任务 → 确认。
 * 内容直接取输入框草稿（PRD 本意：发送当前输入内容），无独立 textarea、
 * 无预览块、无时区选择（自动检测）、无静态时段展示。
 *
 * 外壳（抬升面 + 锚定 + 外部点击关闭）对齐官方 `PickerPopover`：portal 挂到
 * `document.body`、背景 `--dsw-menu-surface-fill` + `--dsw-elevation-*` 描边阴影
 * + 16px 圆角 + `blur(40px)` 毛玻璃、`z-index: 1100`。定位与关闭优先走 primitives
 * 的官方能力，逐代差异全部收在 `primitives-compat.ts`：老代次用宿主的
 * `useAnchoredPosition`，0.2.2-rc.2 起换成一模一样的 CSS 锚点定位（见该文件的
 * `PANEL_ANCHOR_BACKEND`）。
 * @module dsh-later/client/components/SchedPanel
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { JSX } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from '../primitives-compat.js';
import { addLocalDays, epochFromLocal, localDateOf, localFieldsOf, nextSmartAt, DEFAULT_SMART_WINDOW, type SmartWindowConfig } from '../../smart-window.js';
import type { TextLocale } from '../../time-utils.js';
import { canonicalLocalClock, formatAbsolute, formatRelative } from '../../time-utils.js';
import { relPhrases } from '../rel-phrases.js';
import { TaskList } from './TaskList.js';
import { format, type SchedStrings } from '../locales/ui.js';
import { CLIENT_ERR } from '../strings.js';
import { useNow } from '../useCountdown.js';
import {
  PANEL_ANCHOR_BACKEND,
  PANEL_MEASURE_STYLE,
  usePanelAnchorPosition,
} from '../primitives-compat.js';
import type { ClientAtInput, ClientSchedule, CreateCommandPayload } from '../types.js';

export interface SchedPanelProps {
  /** 当前输入框草稿（作为提醒内容）。 */
  defaultPrompt: string;
  /** 当前已设定任务。 */
  schedules: readonly ClientSchedule[];
  timeZone: string;
  busy: boolean;
  /** 文案字典（跟随宿主 locale，由 SchedButton 传入）。 */
  t: SchedStrings;
  /** 当前语言 id（时间文案用）。 */
  lang: TextLocale;
  /** AC-06：草稿变更自动取消的任务 id 集合。 */
  onClose: () => void;
  onCreate: (input: CreateCommandPayload) => Promise<void>;
  onDelete: (id: string) => void;
  /**
   * 兜底定位：面板相对视口的下边距（相对视口）。
   *
   * 仅在 `static` 后端生效（宿主连 `useAnchoredPosition` 与 `useAnchoredMaxHeight`
   * 都没有，见 `primitives-compat.ts` 的 `PANEL_ANCHOR_BACKEND`）——那一档没有锚点
   * 能力可借，只能沿用 SchedButton 传入的 `bottom`。另两档忽略本 prop。
   */
  bottom: number;
  /**
   * 触发元素（输入行上的时钟按钮容器），`hook` 档的几何测量读数来源。
   */
  anchorRef?: React.RefObject<HTMLElement | null>;
  /**
   * 面板自身的 ref 出参。
   *
   * 面板已 portal 到 `document.body`，因此不在按钮的 DOM 子树里——按钮侧的
   * 「点击外面关闭」（官方 `useDismissOnOutsidePointer`）需要靠这个 ref 把面板
   * 也认作「里面」，否则点面板自身就会被判成外部点击而关闭。
   */
  panelRef?: React.RefObject<HTMLDivElement | null>;
  /** 智能时段配置（设置页实时值，已清洗；缺省用内置默认）。 */
  smartWindow?: SmartWindowConfig;
  /** 提示字符上限（设置页实时值；缺省回退 1000）。 */
  promptLimits?: { readonly maxChars: number; readonly allowLong: boolean };
}

/** 一个快捷选项：相对时长（after_seconds）或固定时刻（at）。 */
type QuickOption =
  | { readonly kind: 'after'; readonly seconds: number; readonly label: string }
  | { readonly kind: 'at'; readonly at: ClientAtInput; readonly epoch: number; readonly label: string }
  | { readonly kind: 'smart'; readonly at: ClientAtInput; readonly epoch: number; readonly label: string }
  | { readonly kind: 'custom'; readonly label: string };

/** 今天/明天某时刻的 at 对象。 */
function atOnDay(dayOffset: number, hhmm: string, timeZone: string, now: number): { at: ClientAtInput; epoch: number } | null {
  // 补秒与形状判定都交给 `canonicalLocalClock`（issue #76）：面板自己拼 `${hhmm}:00` 是
  // 第三份「恰好能用」的正则——它今天对，但没人规定它明天还对。共享文法以后 `9:00`
  // 这类手动输入也进得来。
  const time = canonicalLocalClock(hhmm);
  if (time === undefined) return null;
  // 「明天早上 9:00」的**日期**走日历加法，不是 `now + 24h`：后者在夏令时切换那天
  // 会落到后天（春令时当天只有 23 小时），于是面板芯片写着「明天 09:00」而实际排的是
  // 后天 —— 与 `/later 明天9点` 的解析器共用同一份工具，两个入口才对得上。
  const date = addLocalDays(localDateOf(now, timeZone), dayOffset);
  const epoch = epochFromLocal(date, time, timeZone);
  if (epoch === undefined || Number.isNaN(epoch)) return null;
  return { at: { date, time, time_zone: timeZone }, epoch };
}

/** 面板主体（受控渲染：父组件负责 open 与定位）。 */
export function SchedPanel({
  defaultPrompt,
  schedules,
  timeZone,
  busy,
  t,
  lang,
  onClose,
  onCreate,
  onDelete,
  bottom,
  anchorRef,
  panelRef: externalPanelRef,
  smartWindow = DEFAULT_SMART_WINDOW,
  promptLimits,
}: SchedPanelProps): JSX.Element {
  const now = useNow(1000);
  /**
   * 面板 ref：优先用按钮传来的（供其 outside-pointer 判定），否则自持一个。
   *
   * ⚠️ 渲染时必须挂 `panelRef`（合并后的那个），**不能**只挂 `localPanelRef`：
   * 老代次的官方 `useAnchoredPosition` 从 `panelRef.current` 量 `offsetWidth/offsetHeight`
   * 决定「翻到上方」与视口夹取。挂错 ref 时它读到 null → 高度按 0 算 →
   * `top = anchor.top - gap - 0`，面板直接压在触发按钮上并溢出视口底部
   * （实测 653 − 4 = 649px，底边到 933px > 720px 视口）。这个 bug 只在按钮
   * 靠近视口下沿时显形，很容易被当成「锚定就这样」而放过。
   */
  const localPanelRef = useRef<HTMLDivElement | null>(null);
  const panelRef = externalPanelRef ?? localPanelRef;
  /**
   * 锚定位置：按宿主能力后端分派（`hook` / `css-anchor` / `static`，见
   * `primitives-compat.ts` 的 `PANEL_ANCHOR_BACKEND`）。
   *
   * 三档都**始终**调用它，取值时再选分支：它是 hook（内部可能调宿主的
   * `useAnchoredMaxHeight`），按宿主决定调不调会让 hook 序列随宿主跳变。
   * `static` 档返回 null，落到 `bottom` 的静态样式。
   */
  const anchored = usePanelAnchorPosition({
    open: true,
    anchorRef: anchorRef ?? { current: null },
    panelRef,
    side: 'top',
    align: 'start',
    gap: 4,
    margin: 12,
  });
  // `static` 档没有锚点能力，沿用 SchedButton 量好的静态 `bottom`；另两档拿行内几何，
  // 首帧仍为 null 时（`hook` 档宿主尚未测量）先藏起来，避免从视口原点闪一下。
  const panelStyle = PANEL_ANCHOR_BACKEND === 'static'
    ? { bottom }
    : (anchored ?? PANEL_MEASURE_STYLE);
  const [selected, setSelected] = useState<string>('after-600');
  const [customDate, setCustomDate] = useState<string>(() => {
    const f = localFieldsOf(Date.now(), timeZone);
    return `${String(f.year).padStart(4, '0')}-${String(f.month).padStart(2, '0')}-${String(f.day).padStart(2, '0')}`;
  });
  const [customTime, setCustomTime] = useState<string>('18:00');
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<ReadonlySet<string>>(new Set());
  const [delivered, setDelivered] = useState<ReadonlySet<string>>(new Set());
  const deliveredTimers = useRef<number[]>([]);
  const prevIds = useRef<ReadonlySet<string> | null>(null);

  // 已送达闪显：任务从投影消失时绿点标记 3 秒（排除取消中的）。
  useEffect(() => {
    const currentIds = new Set(schedules.map((item) => item.id));
    const previous = prevIds.current;
    prevIds.current = currentIds;
    if (previous === null) return;
    const gone = [...previous].filter((id) => !currentIds.has(id) && !cancelling.has(id));
    if (gone.length === 0) return;
    setDelivered((existing) => new Set([...existing, ...gone]));
    for (const id of gone) {
      const timer = window.setTimeout(() => {
        setDelivered((existing) => {
          const next = new Set(existing);
          next.delete(id);
          return next;
        });
      }, 3000);
      deliveredTimers.current.push(timer);
    }
  }, [schedules, cancelling ]);

  useEffect(
    () => () => {
      for (const timer of deliveredTimers.current) window.clearTimeout(timer);
    },
    [],
  );

  // 快捷选项（每分钟重算一次足够；直接跟随 now 简单可靠）。
  // 「今天晚间」「明天早上」芯片与智能时段均跟随设置页的实时时段配置。
  const quickOptions = useMemo<QuickOption[]>(() => {
    const options: QuickOption[] = [
      { kind: 'after', seconds: 600, label: t.quick10m },
      { kind: 'after', seconds: 3600, label: t.quick1h },
    ];
    const todayEvening = atOnDay(0, smartWindow.workEnd, timeZone, now);
    if (todayEvening !== null && todayEvening.epoch > now) {
      options.push({ kind: 'at', ...todayEvening, label: `${t.today} ${smartWindow.workEnd}` });
    }
    const tomorrowMorning = atOnDay(1, smartWindow.workStart, timeZone, now);
    if (tomorrowMorning !== null && tomorrowMorning.epoch > now) {
      options.push({ kind: 'at', ...tomorrowMorning, label: `${t.tomorrow} ${smartWindow.workStart}` });
    }
    const smart = nextSmartAt(now, timeZone, smartWindow);
    if (smart !== null) {
      options.push({
        kind: 'smart',
        at: { date: smart.date, time: smart.time, time_zone: smart.time_zone },
        epoch: smart.epoch,
        label: t.quickSmart,
      });
    }
    options.push({ kind: 'custom', label: t.quickCustom });
    return options;
  }, [timeZone, now, t, smartWindow]);

  // 当前选中的目标（custom 分支单独计算）。
  const target = useMemo<{ at?: ClientAtInput; after_seconds?: number; epoch: number } | null>(() => {
    if (selected === 'custom') {
      // 同一个 `canonicalLocalClock`：面板输入框给 `09:00` 时补成 `09:00:00`，
      // 手动输入 `9:00` 也认——形状判定不再有两套。
      const time = canonicalLocalClock(customTime);
      if (time === undefined) return null;
      const epoch = epochFromLocal(customDate, time, timeZone);
      if (epoch === undefined || Number.isNaN(epoch) || epoch <= now) return null;
      return { at: { date: customDate, time, time_zone: timeZone }, epoch };
    }
    const option = quickOptions.find((item) => keyOf(item) === selected);
    if (option === undefined || option.kind === 'custom') return null;
    if (option.kind === 'after') return { after_seconds: option.seconds, epoch: now + option.seconds * 1000 };
    return { at: option.at, epoch: option.epoch };
  }, [selected, customDate, customTime, timeZone, now, quickOptions]);

  const targetLabel = useMemo(() => {
    if (target === undefined || target === null) return null;
    return `${formatAbsolute(target.epoch, timeZone, lang)} · ${formatRelative(target.epoch, now, relPhrases(t))}`;
  }, [target, timeZone, now, lang, t]);

  const handleConfirm = async (): Promise<void> => {
    const text = defaultPrompt.trim();
    if (text.length === 0) {
      setError(t.errPromptEmpty);
      return;
    }
    // 与宿主 resolvePromptLimits 对齐的本地预校验（P1-7）：
    // 宿主错误文案不随 locale 变化，能在客户端拦下的就不发往宿主。
    const maxChars = promptLimits?.maxChars ?? 1000;
    if (text.length > maxChars) {
      // issue #141：文案里的上限必须就是这一行校验用的 maxChars——当场插值，
      // 别改回直接取模板或写死数字（取舍说明见 strings.ts 的 errPromptTooLong）。
      setError(format(t.errPromptTooLong, { maxChars }));
      return;
    }
    if (target === null) {
      setError(t.errTimePast);
      return;
    }
    setError(null);
    try {
      await onCreate(
        target.at !== undefined
          ? { prompt: text, at: target.at }
          : { prompt: text, after_seconds: target.after_seconds },
      );
      onClose();
    } catch (cause) {
      const raw = cause instanceof Error ? cause.message : String(cause);
      // hook 抛的是稳定令牌 → 按当前语言翻译；未知内容原样透出。
      const message =
        raw === CLIENT_ERR.NO_SESSION
          ? t.errNoSession
          : raw === CLIENT_ERR.NOT_ACCEPTED
            ? t.errNotAcceptedStashed
            : raw;
      setError(format(t.errCreateFailed, { message }));
    }
  };

  const handleDelete = (id: string): void => {
    setCancelling((current) => new Set(current).add(id));
    try {
      onDelete(id);
    } catch (cause) {
      setError(format(t.errDeleteFailed, { message: cause instanceof Error ? cause.message : String(cause) }));
    }
    window.setTimeout(() => {
      setCancelling((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }, 2500);
  };

  const promptEmpty = defaultPrompt.trim().length === 0;
  const canConfirm = !busy && !promptEmpty && target !== null;

  /**
   * 面板本体：portal 到 `document.body`，祖先的 `overflow` 裁不到它。
   *
   * `onClick` 停止冒泡是配合官方 `useDismissOnOutsidePointer`——它在
   * **pointerdown** 阶段判定，panel 上的 stopPropagation 只防止触发元素那侧的
   * 「点在锚点内」重开逻辑被面板内部点击误触发（与官方 PickerPopover 同款写法）。
   */
  const panel = (
    <div
      ref={panelRef}
      className="ss-panel"
      data-ss-panel=""
      role="dialog"
      aria-label={t.panelTitle}
      /*
       * `tabIndex={-1}` 让面板本身成为可编程焦点目标（issue #204）：没有它，`focus()`
       * 是空操作，屏幕阅读器不会念 dialog 的内容，键盘用户 Tab 也会先走到面板后面的
       * 元素上去。`-1` 而不是 `0`：面板不该进 Tab 序列，用户要走到的是里面的按钮。
       */
      tabIndex={-1}
      style={panelStyle}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="ss-panel-header">
        <span className="ss-panel-title">{t.panelTitle}</span>
        <button type="button" className="ss-panel-close" aria-label={t.close} onClick={onClose}>
          <IconClose size={14} />
        </button>
      </div>

      {/*
        快捷芯片是**动作**（点一下就换目标时间并展开对应区域），而不是一组单选值：真正的
        提交是下面那个「确定」。所以这里用 `role="group"` + 每枚 `aria-pressed` 的开关语义，
        不用 `radiogroup`/`radio`（issue #204 的取舍）：
          · 单选语义要求 roving tabindex 与方向键切换，否则屏幕阅读器会按「1 of 4」念，
            键盘却只能 Tab 走四站，两个模型对不上；
          · 单选语义还要求「已选中」是稳定状态，而这些芯片点第二次并不取消，用户随时可以
            改选其它档——那是切换按钮的行为。
        `aria-label` 也不再借用面板标题（`dialog` 已经有同一个名字），否则读出来是
        「定时提醒 → 定时提醒 组」这种回声。
      */}
      <div className="ss-quick-grid" role="group" aria-label={t.quickGroupLabel}>
        {quickOptions.map((option) => {
          const key = keyOf(option);
          const active = selected === key || (option.kind === 'custom' && selected === 'custom');
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              className={active ? 'ss-quick-chip ss-active' : 'ss-quick-chip'}
              onClick={() => {
                setSelected(key);
                setError(null);
              }}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {selected === 'custom' && (
        <div className="ss-custom-row">
          <input
            type="date"
            className="ss-input"
            aria-label={t.dateLabel}
            value={customDate}
            onChange={(event) => {
              if (event.target.value) setCustomDate(event.target.value);
            }}
          />
          <input
            type="time"
            className="ss-input"
            aria-label={t.timeLabel}
            value={customTime}
            onChange={(event) => {
              if (event.target.value) setCustomTime(event.target.value);
            }}
          />
        </div>
      )}

      {target !== null && targetLabel !== null && (
        <div className="ss-hint" style={{ margin: '6px 0 0' }}>{targetLabel}</div>
      )}

      {error !== null && <div className="ss-error" role="alert" style={{ marginTop: 6 }}>{error}</div>}

      <div className="ss-tasklist-head">
        <span className="ss-hint">{t.taskListTitle}{schedules.length > 0 ? ` (${schedules.length})` : ''}</span>
      </div>
      <TaskList
        items={schedules}
        now={now}
        deliveredIds={delivered}
        cancellingIds={cancelling}
        onDelete={handleDelete}
        timeZone={timeZone}
        t={t}
        lang={lang}
      />

      <div className="ss-footer">
        <button
          type="button"
          className="ss-confirm"
          disabled={!canConfirm}
          onClick={() => void handleConfirm()}
        >
          {busy
            ? t.sending
            : target !== null
              ? format(t.confirmAdd, { time: formatAbsolute(target.epoch, timeZone, lang) })
              : t.confirmAddNoTime}
        </button>
      </div>
      {promptEmpty && <div className="ss-hint" style={{ marginTop: 6 }}>{t.promptFromDraft}</div>}
    </div>
  );

  // 非浏览器环境（如 SSR / 单测直接调用）没有 body：原地渲染，内容不丢。
  if (typeof document === 'undefined') return panel;
  return createPortal(panel, document.body);
}

/** 快捷选项的稳定 key。 */
function keyOf(option: QuickOption): string {
  switch (option.kind) {
    case 'after':
      return `after-${option.seconds}`;
    case 'at':
      return `at-${option.at.date}-${option.at.time}`;
    case 'smart':
      return 'smart';
    case 'custom':
      return 'custom';
  }
}
