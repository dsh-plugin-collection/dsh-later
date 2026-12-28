/**
 * dsh-later client 端：会话输入框右侧的「定时提醒」按钮 + 面板。
 *
 * 数据流：
 *  - 读状态：`useProjection('userSchedules')`（宿主会话投影实时推送）。
 *  - 写状态：`session.command('/user-schedule-create ...')` 等 slash 命令
 *    直达宿主（命令 handler 与工具共享同一套 user-tools 领域逻辑）。
 *
 * 零核心改动，纯插件挂载：注册 `conversation.input.right` 插槽条目
 * （order 50，紧跟附件/语音之后、发送按钮之前）。
 *
 * rc.7 兼容性：所需服务通过模块级 `inject` 数组声明（fiber 激活门控），
 * apply 内用 `ctx.get(name)` 读取；缺失时静默跳过（不阻塞会话其他能力）。
 *
 * 设置服务两代双轨：0.1.7 的 settings rewrite 删掉了浏览器端 `settingsScope`，
 * 配置面改由 `configForms` 提供（同名 namespace 的表单，快照/写入形状一致），
 * 设置页卡片插槽也从 `settings.plugin.item` 换到 Plugins 页的
 * `plugins.bundle.config`。两条轨道各注册一次、先到先得，因此 `settingsScope`
 * **不进**顶层 `inject`（否则会在新 harness 下永久 pending），只在嵌套
 * `ctx.inject([...])` 里按需等待。
 *
 * Context 服务类型增强在 `./runtime-augment.d.ts`：声明 `slots`/`sessions`/
 * `settingsScope`/`configForms`/`locale` 的最小契约，避免引入 `@deepseek-ai/dsh-client-*`
 * 这一族浏览器运行时包作为 NPM 依赖（它们是宿主注入产物，pnpm 解析预发布版
 * 会带来 hoisting/range 噪音）。
 * @module dsh-later/client
 */
import type { Context } from '@deepseek-ai/cordis';
// 宿主同款「本地绝对路径 → 媒体 URL」解析器（web: `<base>api/file?path=`，桌面:
// `dsh-app://app/api/file?path=`）。这是本文件开头那条「不引 dsh-client-* 运行时
// 包」例外的**例外**：它是纯字符串工具，没有服务/插槽身份，也不会因复制模块实例
// 而漂移主题——上游自己的 client bundle 同样把它内联进去（dsh-client-ui-chat
// lib/client.js 里有 `function fileMediaUrl` 的定义，而非 require）。走它而不是
// 自己拼 URL，是为了宿主将来收紧规则（如新增 scheme 白名单）时我们自动跟上。
import { fileMediaUrlCompat } from './workspace-path-compat.js';
import type { ClientConfigForm, ClientSettingsScope, LaterDockSeatProbe } from './runtime-augment.js';
import { name } from '../domain.js';
import { dictFor, LOCALE_IDS } from './locales/ui.js';
import { mergedFor, settingsDicts } from './locales/settings.js';
import { injectStyles } from './styles.js';
import { isGroupBadgeVisible } from './schedule-facet.js';
import { mountLaterScheduleFacet } from './group-status-facet.js';
import { SchedButton } from './components/SchedButton.js';
import { ScheduleDock } from './components/ScheduleDock.js';
import { SchedulerSettingsCard } from './components/SchedulerSettingsCard.js';
import type { SchedButtonInjected } from './components/SchedButton.js';
import type { ScheduleDockInjected } from './components/ScheduleDock.js';
import type { ClientAttachment } from './types.js';
import { mountSessionPresence, type ClockIconStyle, type PresenceLocaleLike, type PresenceMode } from './session-presence.js';
import { clockIconStyleForVersion, isClockIconStyle, readBootReleaseVersion, type ResolvedClockIconStyle } from './clock-icon-style.js';
import { mountBubbleMarker } from './marker-controller.js';
import { mountReminderRow } from './reminder-row-controller.js';
import { BUTTON_PLACEMENT_SLOTS, resolveButtonPlacement } from './button-placement.js';
import type { SchedulerSettingsScopeLike } from './hooks/useSchedulerSettings.js';
import type { LocaleFaceLike } from './useSchedT.js';
import {
  createScheduleSummaryStore,
  getScheduleSummaryStore,
  setActiveScheduleSummaryStore,
  type ScheduleSummarySessionsLike,
} from './schedule-summary-store.js';

/** 所需服务：插槽注册 + 会话解析（命令通道需要 session face）。设置服务另走
 *  嵌套 `ctx.inject` 双轨等待，不在此列（见文件头）。 */
const inject = ['slots', 'sessions', 'conversation', 'locale'];

/** Locale 字典命名空间（locale 命名空间允许点分）。 */
const NS = 'settings.plugins.later';

/**
 * 编译期哨兵（issue #28）。
 *
 * dock 的词条能不能取到，取决于 `LocaleNamespaceMap` 的合并值是 **string 联合**
 * 而不是字典形状；写错的后果不是「编译不过」而是 `t` 吃掉所有 key 却返回 never，
 * 所以这里正向要求它为 `true`。断言体与它的局限（本仓无 slots 类型包 ⇒ 镜像断言）
 * 都写在 runtime-augment.d.ts。
 */
const _dockSeatProbe: LaterDockSeatProbe = true;
// 纯类型断言探针：只为让 tsc 校验插槽可赋值性，运行期无意义。
void _dockSeatProbe;

/** Settings 命名空间（必须与 host 端注册的字符串一致：dsh-later）。 */
const SETTINGS_NS = 'dsh-later';

/**
 * profile 里的**条目 id**（`cordis.patch.yml` 的 `id: later`）。
 *
 * 0.1.7+ 的 settings rewrite 用条目 id 而非 namespace 寻址表单：
 * - `configForms.get(entryId)`
 * - `SettingsForms.describe()` 的 `ns: entry.options.id`
 *
 * 用错不会报错，只会让设置页空白 —— 故与 `SETTINGS_NS` 分开命名、各司其职。
 */
const ENTRY_ID = 'later';

/**
 * 「设置对话框里的设置页」的开关键。存 localStorage 而非插件设置：它只是可见性偏好
 * （关掉时连 `slots.inject` 都不发生），写进插件设置会白白触发一次保存副作用。两代
 * harness 读同一个键，故只留一份——曾有两条轨道各抄一遍，改一处忘另一处就静默失灵。
 */
const SHOW_SETTINGS_KEY = 'dsh-later:show-settings-section';

/**
 * 浏览器插件主体。
 * @param ctx - client 根上下文。
 */
function apply(ctx: Context): void {
  const slots = ctx.get('slots');
  const sessions = ctx.get('sessions');
  const locale = ctx.get('locale');
  if (slots === undefined || sessions === undefined) return;

  // 样式注入（卸载清理）。
  ctx.effect(() => injectStyles(), 'dsh-later: styles');

  // 到点提醒的唤醒行（issue #19 问题二）：独立于任何设置，包住官方 turn-trigger 条目即可。
  ctx.effect(
    () =>
      mountReminderRow({
        slots,
        ...(locale === undefined ? {} : { locale: locale as unknown as LocaleFaceLike }),
      }),
    'dsh-later: reminder row',
  );

  // 设置服务两代双轨：获取 clockIconStyle 设置
  // auto 模式根据 DSH 版本自动选择：0.3.0+ 用官方 16 体系描边，0.2.x 用现代 24 体系描边，
  // 0.1.x 用旧版点阵。优先读启动清单的 release.version（0.2.2-rc.2 起可用）；
  // 读不到时退回服务探测：有 configForms 服务 = 0.2.0+（modern），否则 = 0.1.x（classic）。
  const bootVersionStyle = clockIconStyleForVersion(readBootReleaseVersion());
  let detectedVersion: ResolvedClockIconStyle = bootVersionStyle ?? 'classic';
  /** 当前记录 `clockIconStyle` 设置的那条轨道（未绑上时 undefined = 按 auto）。 */
  let clockIconScope: ClientSettingsScope | ClientConfigForm | undefined;

  /**
   * 从某条设置轨道的快照里读 `clockIconStyle`（两代轨道形状一致，故两条轨道共用这**一份**
   * 实现）。
   *
   * 旧写法在 `settingsScope` 与 `configForms` 两个分支里各抄了一遍同样的三行，改一处忘
   * 另一处时会**静默**只修好一半宿主代次——`getClockIconStyle` 的两份定义长得一模一样，
   * 光看 diff 很难发现漏改。抽成一个函数后，两代之间的差异只剩「从哪里取 scope」。
   */
  const readClockIconStyle = (scope: ClientSettingsScope | ClientConfigForm | undefined): ClockIconStyle => {
    if (scope === undefined) return 'auto';
    const snap = scope.getSnapshot();
    if (snap.status !== 'ready') return 'auto';
    const value = (snap.value ?? {}) as Record<string, unknown>;
    const style = value['clockIconStyle'];
    return isClockIconStyle(style) ? style : 'auto';
  };

  /**
   * 时钟图标风格：`auto` 落成宿主代次探测的结果（0.2.0+ 新描边、0.1.x 旧点阵）。
   *
   * 挂在 `mountSessionPresence` 上的是**这个**函数（现读），而不是某一刻的快照值——
   * 扫描路径随时可能被设置订阅、DOM 变化或 30s tick 触发，每次都要读到当时的设置。
   */
  const currentClockIconStyle = (): ResolvedClockIconStyle => {
    const style = readClockIconStyle(clockIconScope);
    return style === 'auto' ? detectedVersion : style;
  };

  /**
   * 侧栏 presence 的档位：`sidebar-and-hover` | `off`（issue #193）。
   *
   * 与 {@link currentClockIconStyle} 同一个读法（同一份 `readClockIconStyle` 式的三行），
   * 但它决定的是**挂不挂载**，不是挂载后重画什么——所以消费点不是扫描器，是
   * {@link attachPresence} 的订阅回调（要能真卸掉，见那里的注释）。
   *
   * 默认 `sidebar-and-hover`，与 host `Config.presence` 的默认同源：两条设置轨道都还没
   * 绑上时（宿主没有 settings 服务、或快照还在 loading）照旧挂载——一个还没读到的设置
   * 不该有「把用户的东西变没」这种权力，与 `getShowInGroupBadge` 同口径。
   */
  const readPresenceMode = (scope: ClientSettingsScope | ClientConfigForm | undefined): PresenceMode => {
    if (scope === undefined) return 'sidebar-and-hover';
    const snap = scope.getSnapshot();
    if (snap.status !== 'ready') return 'sidebar-and-hover';
    const value = (snap.value ?? {}) as Record<string, unknown>;
    return value['presence'] === 'off' ? 'off' : 'sidebar-and-hover';
  };

  /**
   * 「在分组徽标中显示定时任务」当前取值（issue #83）。
   *
   * 默认 `true`，与 host `Config.showInGroupBadge` 的默认同源：两条设置轨道都还没绑上时
   * （宿主没有 settings 服务、或快照还在 loading），徽标照旧出现——一个还没读到的设置
   * 不该有「把用户的东西变没」这种权力。绑上轨道后由 {@link attachBadgeVisibility} 重指。
   */
  let getShowInGroupBadge: () => boolean = () => true;

  // 定时摘要 store（issue #17）：全插件唯一的定时任务数据权威。本插件的侧栏
  // badge 与外部插件（dsh-group-status 等，经 `require('dsh-later/client')`）
  // 读同一份摘要，因此 GroupLiveStatus 与行内 badge 永不漂移。
  // 卸载时先撤销登记再 dispose，避免消费方拿到已释放的 store。
  const summary = createScheduleSummaryStore(sessions as unknown as ScheduleSummarySessionsLike);
  setActiveScheduleSummaryStore(summary);
  ctx.effect(
    () => () => {
      if (getScheduleSummaryStore() === summary) setActiveScheduleSummaryStore(undefined);
      summary.dispose();
    },
    'dsh-later: schedule summary',
  );

  /**
   * 侧栏 badge 的「设置变了」信号。
   *
   * 为什么不是直接把某条轨道的 `scope` 交给 `mountSessionPresence`：设置轨道由
   * `ctx.inject([...])` 的回调建立，**晚于**本段 presence 挂载（cordis 的 inject 回调
   * 让出一个微任务，见 `settings-live-binding` 那轮踩过的时序）。此时还不知道谁是那条
   * 轨道，所以先建一个空发布器，谁绑上谁往里转发。
   *
   * 不订阅的后果与 #200 同形：`clockIconStyle` 只影响已注入 badge 的 innerHTML，而 badge
   * 不在 React 树里，没有任何东西会替它重渲染——保存完设置要刷新页面才看得到。
   */
  const presenceSettingsListeners = new Set<() => void>();
  const presenceSettings = {
    subscribe(listener: () => void): () => void {
      presenceSettingsListeners.add(listener);
      return () => {
        presenceSettingsListeners.delete(listener);
      };
    },
  };
  const notifyPresenceSettings = (): void => {
    for (const listener of [...presenceSettingsListeners]) listener();
  };

  /**
   * dock 的进度条风格读数来源（`progressBarStyle`）。
   *
   * 与 {@link presenceSettings} 同一个时序坑：设置轨道由 `ctx.inject([...])` 的回调
   * 建立，**晚于** dock 注册。所以先建一个稳定桥：`getSnapshot` 委托给当前轨道
   * （`clockIconScope`）；未绑定/宿主无设置服务时返回模块级固定 `unavailable`
   * 快照——`useSyncExternalStore` 要求引用稳定，不能每次构造新对象。
   *
   * 轨道绑上后（`mountSettingsRail`）把订阅转发到桥自己的监听集合，于是
   * `ScheduleDock` 里的 `useSchedulerSettings` 保存即重渲染，不刷新页面。
   */
  const dockSettingsUnavailable = { status: 'unavailable' as const };
  const dockSettingsListeners = new Set<() => void>();
  const dockSettingsScope: SchedulerSettingsScopeLike = {
    getSnapshot: () =>
      clockIconScope === undefined
        ? dockSettingsUnavailable
        : (clockIconScope.getSnapshot() as unknown as ReturnType<SchedulerSettingsScopeLike['getSnapshot']>),
    subscribe(listener: () => void): () => void {
      dockSettingsListeners.add(listener);
      return () => {
        dockSettingsListeners.delete(listener);
      };
    },
  };
  const notifyDockSettings = (): void => {
    for (const listener of [...dockSettingsListeners]) listener();
  };

  // 侧栏会话行「定时状态」badge（docs/ui/09 路线 B）：数据源为上面的摘要 store
  // （store 内部订阅 sessions.list 的行级 projectionValues——session.list 基线
  // 覆盖全会话，当前会话由投影帧实时推进——并周期 refresh() 读 RPC 补时效）。
  // 服务缺失时静默跳过。
  /**
   * 侧栏 presence 的**可挂/可卸**容器（issue #193）。
   *
   * ## 为什么要做成可卸，而不是「挂载时判一次」
   *
   * `presence: 'off'` 的语义是「DOM 上不出现 badge、不改写宿主节点、也没有 tick 与
   * observer」。只在加载时判一次的话，用户把开关拨到 off 之后要**刷新页面**才生效；
   * 而本插件其余设置（`clockIconStyle`、`showInGroupBadge`、`showButton`）全是保存即生效。
   * 一条设置的行为方式跟别的都不一样，用户只会记住「这个开关不灵」。
   *
   * ## 为什么不能把它塞进 `mountSessionPresence` 内部
   *
   * mount 的职责是「挂载后怎么维护」，它已经持有一个 30s interval 与一个 observer；
   * 让它在内部「假装不工作」等于多一条空转路径，且卸载时那些资源还在。关掉就应该是
   * **真的不挂**：没有 disposeserver、没有 observer、DOM 上一个节点都没有。
   *
   * ## 时序（与 `attachClockIconStyle` 同一个坑）
   *
   * 设置轨道由 `ctx.inject([...])` 的回调建立，**晚于**这一段代码。所以这里先按默认值
   * 挂上，等轨道绑上后由 {@link attachPresence} 重判——那也是唯一能读到真实设置的时刻。
   */
  let disposePresence: (() => void) | undefined;
  const syncPresenceMount = (): void => {
    const wanted = readPresenceMode(clockIconScope) === 'off' ? false : true;
    if (wanted && disposePresence === undefined) {
      disposePresence = mountSessionPresence({
        summary,
        ...(locale === undefined ? {} : { locale: locale as unknown as PresenceLocaleLike }),
        // 现读而不是传真值：扫描随时可能被设置订阅 / DOM 变化 / 30s tick 触发，
        // 每次都要拿到那一刻的设置。
        getClockIconStyle: currentClockIconStyle,
        settings: presenceSettings,
      });
      return;
    }
    if (!wanted && disposePresence !== undefined) {
      // 卸载函数自己会：移除全部已注入节点、把被接管的宿主行还原、断开 observer、
      // 清掉 interval 与三条订阅（见 `mountSessionPresence` 的返回注释）。所以这里
      // 只需要调它并清掉句柄 —— 不必（也不该）在外部再擦一遍 DOM。
      disposePresence();
      disposePresence = undefined;
    }
  };
  ctx.effect(
    () => {
      syncPresenceMount();
      return () => {
        disposePresence?.();
        disposePresence = undefined;
      };
    },
    'dsh-later: presence',
  );

  /**
   * 注册 locale 字典（issue #28：dock 改用插槽 `t` seat 的前提）。
   *
   * 四条不可破坏的约定：
   *  1. **必须单次合并注册**。宿主对同一 NS 的同一 locale 二次 `register` 直接抛
   *     `locale namespace "…" already has locale "zh"`（dsh-client-locale
   *     client.js:1395），所以 dock/面板词条（`src/locales/ui.ts`）与设置卡词条
   *     （`src/locales/settings.ts`）必须在一个对象里给完，不能拆成两次注册——
   *     合并点就是 `mergedFor()`，本文件不再自己抄一遍词条。
   *
   *     8 门语言**一次给全**：宿主对缺失语言回退 `en`、再退到 key 本身，漏一门不报错，
   *     只静默降级。`LOCALE_IDS.map` 保证「宿主支持哪几种语言」与「注册了哪几种语言」
   *     这两个集合同源，加语言时不必回来找这个地方。
   *  2. **字典要先于任何使用 `t` 的插槽条目落位**。`ctx.effect` 的 execute 是同步跑的
   *     （cordis lib/index.js:1249 `task = this._execute(runner)` → :1141
   *     `runner.execute.call(this)`），本段又排在下方 dock 注册之前，故顺序成立。
   *     把本段挪到任何插槽注册之后就会破坏它——这里不做无谓搬移，靠注释钉住不变量。
   *  3. 顺序对了仍有两条真实路径会露裸 key，都与顺序无关，由 `useSchedT.schedTranslate`
   *     兜底：(a) 旧 renderer 不认条目的 `locale` 声明、压根不给 seat 的 `t`；
   *     (b) `locale === undefined` 的旧宿主组合——此时本段整块不执行。宿主
   *     `translate` 的链尾是 `?? key`：漏注册不报错，只把 key 名渲染到界面上。
   */
  if (locale !== undefined) {
    /**
     * 逐门展开成 `{zh: {...}, en: {...}, …}`。
     *
     * 不从 `LOCALE_IDS` 逐个展开、而是写成字面量 `{zh, en, ja, …}` 的话，日后往
     * `LOCALE_IDS` 加一门而忘了这里，宿主只会静默回退英文，没有任何报错——遍历让
     * 「支持的语言」与「注册的语言」两个集合没有分叉的机会。
     */
    const dicts = Object.fromEntries(LOCALE_IDS.map((id) => [id, mergedFor(id)]));
    ctx.effect(() => locale.register(NS, dicts), 'dsh-later: locale');
  }

  /**
   * 向 dsh-group-status 登记本插件的「定时任务」facet（issue #36）。
   *
   * 为什么是「我注册」而不是让对端继续适配：徽标上那个数字的语义（什么算紧急、要不要
   * 催用户、是几会话）一直归本插件，实现却写在对方仓库里——一方改口径，另一方不报错，
   * 只静默显示旧口径。现在语义与实现同源。facet id 与对端的过渡适配器**同名**
   * （`dsh-later.schedule`），同 id 由来源决胜（provider 恒胜 legacy），与两家 apply
   * 的先后无关：我们一登记，代管那份自动让位，不需要协调发布顺序。
   *
   * 三条不能打乱的约定：
   *  1. **排在 locale 注册之后**。`label` 经 `scheduledWord` 现读宿主 locale 服务；字典
   *     还没落位时，宿主对未注册的 key 是**原样回显键名**（链尾 `?? key`），于是徽标的
   *     `aria-label` 会念出 `facetScheduled` 这种裸键。`ctx.effect` 的 execute 同步跑
   *     （见上面 locale 段第 2 条），所以这一段的位置本身就是时序保证。
   *  2. **排在 summary 创建之后**。facet 直接绑这份 store——本插件的 store 与 apply 同批
   *     创建，不存在「store 迟到」那条路径（对端代管时才需要包一层登记面订阅）。
   *  3. **不进顶层 `inject`，也不写进 `dsh.client.external`**。dsh-group-status 是**可选**
   *     搭档：硬依赖会让本插件在对方缺席时卡在 pending、整个插件永不激活（issue #34
   *     那次 P0 就是顶层 inject 门控踩的坑）。对端缺席时 `registerLaterScheduleFacet`
   *     交回一个空操作注销函数，定时功能本身照常、console 无新增报错。
   *
   * 卸载时注销。对端 `remove(id, facet)` 只摘「当前登记的还是它」的那一份，所以热重载里
   * 新注册先于旧 dispose 也不会把新的摘掉。
   *
   * 显隐由本插件的 `showInGroupBadge` 决定（issue #83）：开 = 登记，关 = 注销。对端 #37
   * 废弃协议里的 `settingKey` 之后，「登记即显示，不注册即不显示」是唯一规则，消费方
   * 不再替任何来源保管开关，所以这个开关只能长在我们自己的卡片上、只能由我们执行。
   */
  const facetMount = mountLaterScheduleFacet({
    store: summary,
    scheduledWord: () => dictFor(locale?.getSnapshot().active).facetScheduled,
    enabled: () => getShowInGroupBadge(),
  });

  ctx.effect(
    () => {
      facetMount.refresh();
      return () => facetMount.dispose();
    },
    'dsh-later: group status facet',
  );

  /**
   * 把一条设置轨道接到徽标显隐上（issue #83）。
   *
   * 两代 harness 的 scope 形状一致（`getSnapshot` / `subscribe`），所以两条轨道都调这同一个
   * 函数；谁先到接谁，后到的只是换一个更近的读数来源。`refresh()` 以「登记着没有」这一个
   * 状态位判幂等，接两次也登记不出两份。
   *
   * 必须**订阅**而不能只在绑定时读一次：设置页保存后不刷新页面就要生效，而 apply 只跑一次。
   */
  const attachBadgeVisibility = (scope: ClientSettingsScope | ClientConfigForm): void => {
    getShowInGroupBadge = () => isGroupBadgeVisible(scope.getSnapshot());
    ctx.effect(
      () => scope.subscribe(() => facetMount.refresh()),
      'dsh-later: facet visibility setting',
    );
    // 绑定这一刻的快照可能还是 loading（→ 按默认显示）；订阅会在它变 ready 时再刷一次。
    facetMount.refresh();
  };

  /**
   * 把一条设置轨道接到侧栏 badge 的「时钟风格已变」信号上（issue #200）。
   *
   * 与 {@link attachBadgeVisibility} 同形：两条轨道各调一次，谁先到先接。区别在于这里
   * 不需要现读快照——`getClockIconStyle` 本来就是现读函数，订阅只负责**告诉扫描器
   * 「现在该重画了」**。重画由 `applyBadge` 比对 `data-icon` 完成，幂等：风格没变时
   * 一次多余的扫描不算代价（它就是每 30s 都在跑的那条路径）。
   *
   * 反过来说，订阅不能省：设置页保存后 apply 不会再跑，而 badge 不在 React 树里，
   * 没有订阅就没人通知它（#200 的真实形态：改完风格要刷新页面）。
   */
  const attachClockIconStyle = (scope: ClientSettingsScope | ClientConfigForm): void => {
    ctx.effect(
      () => scope.subscribe(notifyPresenceSettings),
      'dsh-later: clock icon style setting',
    );
    // 绑定这一刻的快照可能是 loading（→ auto）；它变 ready 时会经订阅再扫一次。
    notifyPresenceSettings();
  };

  /**
   * 把 `presence: off` 的开关接到设置轨道上（issue #193）：保存即生效，不依赖刷新。
   *
   * 与 {@link attachClockIconStyle} 分开一条 effect 而不是合并：那条的订阅者是**扫描器**
   * （重画已注入的 badge），这条的订阅者是**挂载器**（决定还挂不挂）。两件事的失败方式
   * 不同——前者失效是「图标不换」，后者失效是「开关不灵」——合成一条会让排查时看不出
   * 是哪一半坏了。
   */
  const attachPresence = (scope: ClientSettingsScope | ClientConfigForm): void => {
    ctx.effect(
      () => scope.subscribe(syncPresenceMount),
      'dsh-later: presence mode setting',
    );
    // 绑定这一刻的真实值可能已经是 off（用户上次就关掉了，而上面那次是按默认值挂的）。
    syncPresenceMount();
  };

  /**
   * 执行一条 slash 命令（解析会话 face → command()）。
   *
   * 注意：commands 框架的 admission 语义只回 `{matched}`，handler 的业务结果
   * **不**经此返回（它落在会话记录里）。因此这里只能回答「是否受理」，调用方
   * 不得据此判断「业务是否真的发生了」——状态以 `userSchedules` 投影为准。
   */
  const callCommand: SchedButtonInjected['callCommand'] = async (sessionId, line) => {
    const actx = sessions.scope(sessionId as never);
    const face = actx === undefined ? undefined : sessions.sessionOf(actx);
    if (face === undefined) return { matched: false };
    try {
      const result = await face.command(line);
      return { matched: result?.ok === true && result.value?.matched === true };
    } catch {
      return { matched: false };
    }
  };

  /**
   * 把一条附件引用解析成浏览器可显示的 URL（issue #38）。
   *
   * 走宿主 `uiConversation.imageUrl(sessionId, ref)`。三点必须注意：
   *
   * 1. **`uiConversation` 绝不进模块级 `inject`**。顶层 inject 是 cordis 的**激活
   *    门控**：服务不来，整个入口永久 pending，`/later`、`/schedule`、
   *    `/user-schedule-*` 会集体消失——就是 issue #34 修掉的真实事故（宿主日志
   *    当时写的是 `later (dsh-later): pending (waiting for service: locale)`）。
   *    所以这里用 `ctx.get(...)` 可选取，取不到就 reject，由组件侧降级成
   *    「文字 + 文件 chip、无缩略图」，**不得**整块不渲染。
   * 2. **形状必须显式转换**：宿主收的是 camelCase 的 `ImageAttachmentRef`
   *    （`{attachmentId, mediaType, bytes, width, height}`），而 dock 手上是投影 wire
   *    的 snake_case `ClientAttachment`（`attachment_id` / `media_type` …）。直接把
   *    wire 对象丢进去，宿主按 `attachment.attachmentId` 取缓存键会拿到 `undefined`
   *    ——所有图片共用同一把键，表现为串图或永远加载不出来（静默错，比抛错难查）。
   * 3. **返回的 URL 是会话绑定的**：宿主内部是 `binding.session.readAttachment(...)`
   *    + `URL.createObjectURL`，绑定释放后会被 revoke。所以每次渲染重新解析是可接受
   *    的（宿主自己也有同名的 `peekImageUrl` 同步缓存路径），但组件侧必须带 `alive`
   *    标志，卸载后不能再 setState。
   *
   * 签名带 `sessionId` 而不是在 inject 里绑死：本仓的 `ClientSlotDeclaration.inject`
   * 镜像声明是 `() => object`（不收参数），而 `callCommand` 已经是「首参传 sessionId、
   * inject 零参」的既有形状（见上）。宿主自己的 queueDockEntry 走的是
   * `inject: (sessionId) => …`——那条路要先把镜像声明改宽才类型安全，属另一处修正。
   */
  const loadAttachmentUrl = (
    sessionId: string,
    ref: ClientAttachment,
  ): Promise<string> => {
    const face = ctx.get('uiConversation') as {
      imageUrl?(id: string, attachment: Record<string, unknown>): Promise<string>;
    } | undefined;
    if (typeof face?.imageUrl !== 'function') {
      return Promise.reject(new Error('later-dock: uiConversation.imageUrl unavailable'));
    }
    return face.imageUrl(sessionId, {
      attachmentId: ref.attachment_id,
      ...(ref.media_type !== undefined ? { mediaType: ref.media_type } : {}),
      ...(ref.bytes !== undefined ? { bytes: ref.bytes } : {}),
      ...(ref.width !== undefined ? { width: ref.width } : {}),
      ...(ref.height !== undefined ? { height: ref.height } : {}),
    });
  };

  /**
   * 同步取宿主缓存里的图片 URL（`uiConversation.peekImageUrl`）。命中时 dock 无需发请求、
   * 也不会撞上「未被会话引用」的拒绝；未命中返回 undefined，交给 `loadAttachmentUrl`。
   */
  const peekAttachmentUrl = (sessionId: string, ref: ClientAttachment): string | undefined => {
    const face = ctx.get('uiConversation') as {
      peekImageUrl?(id: string, attachment: Record<string, unknown>): string | undefined;
    } | undefined;
    if (typeof face?.peekImageUrl !== 'function') return undefined;
    return face.peekImageUrl(sessionId, {
      attachmentId: ref.attachment_id,
      ...(ref.media_type !== undefined ? { mediaType: ref.media_type } : {}),
    });
  };

  /**
   * 把内核带出的 `host_path` 换算成浏览器可显示的 URL（宿主 `GET /api/file`）。
   *
   * 这条是**待发附件唯一**能出图的路：附件在代发前不被会话日志引用，
   * `imageUrl` / `peekImageUrl` 那条要求「已被本会话引用」，必然被拒。
   *
   * `document.baseURI` 在**调用时**读而不是在模块顶层读：客户端 bundle 可能在
   * 文档定稿前被求值，且桌面载体走 `dsh-app://app/` 基址——两种形态由宿主
   * `fileMediaUrl` 自己判别，非法基址或非法路径它返回 `undefined`，组件据此降级。
   */
  const localMediaUrl = (path: string): string | undefined => fileMediaUrlCompat(document.baseURI, path);

  /**
   * 待发送提醒 dock（对齐 QueueDock 呈现；排在排队消息之后）。只依赖命令通道，
   * 不依赖设置服务，因此在顶层无条件注册。
   *
   * `locale: NS` 让宿主渲染器把 `t` 挂进标准件（dsh-client-ui-renderer
   * lib/client.js:727-731 `kit["t"] = localeSeat(face, entry.locale)`），dock 因此
   * 不再需要注入原始 `locale` 服务；seat 的 `t` 会随宿主 locale revision 换引用
   * （同文件 :528-542 的缓存），语言切换自动重渲染，无需组件内自行订阅。
   *
   * ⚠️ 声明 `locale` 的前提是模块级 `inject` 数组里 `locale` 还在（本文件顶部）：
   * 渲染器在 face 缺失时是**抛 SlotAssemblyError**，不是静默跳过。那条 inject 是
   * fiber 激活门控——没有 locale 服务的旧宿主根本不会激活本插件，dock 也就不注册，
   * 所以这里不会炸。若日后把 `locale` 从 inject 里摘掉，必须同时退回手动注入。
   */
  ctx.slots.inject(
    'conversation.input.dock',
    () =>
      ctx.slots.register(
        {
          name: 'conversation.input.dock',
          id: 'later-dock',
          order: 30,
          locale: NS,
          // `loadImage` 是**可选**注入：内部按 `ctx.get('uiConversation')` 取，取不到
          // 时组件自动降级（见 loadAttachmentUrl 的注释）。它不构成激活依赖，所以 dock
          // 仍在顶层无条件注册——**不要**因此把 `uiConversation` 加进模块级 inject。
          // `localMediaUrl` 不依赖任何服务（纯字符串换算 + document.baseURI），因此
          // 待发附件的缩略图在「宿主没有 uiConversation face」这种旧组合下也能出图。
          inject: () => ({
            callCommand,
            loadImage: loadAttachmentUrl,
            peekImage: peekAttachmentUrl,
            schedulerScope: dockSettingsScope,
            localMediaUrl,
          } as ScheduleDockInjected),
        },
        ScheduleDock,
      ),
  );

  /**
   * 输入框按钮**当前挂在哪个插槽**（`undefined` = 没挂）。
   *
   * 用插槽名而不是布尔：档位可切（`buttonPlacement`），所以要能回答「已经挂的是
   * 不是这一档」——布尔的 `composerMounted` 只能回答「挂过没有」，切档时会变成
   * 「拒绝重挂」，表现为开关拨了没反应。
   */
  let composerSlot: string | undefined;

  /** 按钮条目的 dispose 句柄；切档与卸载都要走它，否则旧档位那颗按钮留在 DOM 上。 */
  let disposeComposer: (() => void) | undefined;

  /** 当前按钮条目要挂的插槽（按设置里的 `buttonPlacement`）。 */
  const wantedComposerSlot = (): string =>
    BUTTON_PLACEMENT_SLOTS[resolveButtonPlacement(clockIconScope?.getSnapshot() ?? { status: 'unavailable' })];

  /**
   * 按当前档位把按钮挂到宿主的工具行（其面板订阅智能时段配置，故需要设置 scope）。
   *
   * ## 为什么切档必须 dispose 再注册
   *
   * `conversation.input.left` / `.right` 是**两个不同的 list 插槽**，落点由宿主
   * `InputBar` 里两处 `renderSlot(...)` 的调用位置决定（`skeleton/InputBar.tsx:534`
   * 在 `css.tools`、`:540` 在 `css.trailing > css.standardControls`）。插槽条目只是
   * 往某一处填内容，**改不了自己的父节点**——所以档位一变就得换一个插槽注册，
   * 而同一个 `id: 'later'` 在两个插槽里各注册一份会让旧档位那颗按钮留着。
   *
   * ## 为什么订阅而不是只在绑定时读一次
   *
   * 设置页保存后不刷新页面就要生效，而 `apply` 只跑一次。形态与
   * `syncPresenceMount`（`presence: off` 那条）一致：要的是**真的重挂**，
   * 不是「注册后假装不在」。
   *
   * @param scope - 本插件 namespace 的设置面（旧 `settingsScope` 或新 `configForms`）。
   */
  const syncComposerMount = (scope: ClientSettingsScope | ClientConfigForm): void => {
    const wanted = wantedComposerSlot();
    if (wanted === composerSlot) return;
    // 顺序：先撤旧的再挂新的。反过来的话，同一 id 在宿主 ledger 里会出现两份，
    // 撤旧那一步可能把刚挂的那份摘掉（幂等假设不成立）。
    disposeComposer?.();
    disposeComposer = undefined;
    composerSlot = wanted;
    const dispose = ctx.slots.inject(
      wanted,
      () =>
        ctx.slots.register(
          {
            name: wanted,
            id: 'later',
            order: 50,
            inject: () => ({ callCommand, locale, schedulerScope: scope } as SchedButtonInjected),
          },
          SchedButton,
        ),
    );
    disposeComposer = typeof dispose === 'function' ? dispose : undefined;
  };

  /**
   * 接上按钮的两条活：按档位挂载 + 订阅档位变化。
   *
   * 与 `attachPresence` 分开一条 effect：那条管的是「侧栏 presence 挂不挂」，
   * 这条管的是「按钮挂在哪一侧」——失败方式不同（前者是开关不灵，后者是位置不换），
   * 合成一条排查时看不出是哪一半坏了。
   */
  const attachComposerPlacement = (scope: ClientSettingsScope | ClientConfigForm): void => {
    ctx.effect(
      () => scope.subscribe(() => syncComposerMount(scope)),
      'dsh-later: button placement setting',
    );
    // 绑定这一刻的真实档位可能已经是 left（用户上次就选了），所以立刻重判一次。
    syncComposerMount(scope);
  };

  /** 气泡标记是否已挂载：两条设置轨道只会命中一条，重复注册会占两次 priority。 */
  let markerMounted = false;

  /**
   * 挂载定时消息气泡标记（issue #112）。
   *
   * `off` 由 marker-controller 自己收敛为「不注册」；能力门禁（0.2.1+ 的
   * `conversation.chat.node` + 用户内容工厂）也在那里，所以这里只负责接线一次。
   * @param scope - 本插件 namespace 的设置面（旧 `settingsScope` 或新 `configForms`）。
   */
  const mountMarker = (scope: ClientSettingsScope | ClientConfigForm): void => {
    if (markerMounted) return;
    markerMounted = true;
    ctx.effect(
      () =>
        mountBubbleMarker({
          slots,
          scope,
          ...(locale === undefined ? {} : { locale: locale as unknown as LocaleFaceLike }),
        }),
      'dsh-later: bubble marker',
    );
  };

  /** 设置卡文案取值器；locale 服务缺失时卡片不注册（按钮自带回退，仍可挂载）。 */
  const cardT = locale === undefined ? undefined : locale.bind(NS);

  /** 设置页卡片声明（两代 harness 仅插槽名不同）。 */
  const cardDeclaration = (slot: string, scope: ClientSettingsScope | ClientConfigForm, surface: 'detail' | 'settings' = 'detail') => ({
    name: slot,
    id: SETTINGS_NS,
    order: 30,
    key: SETTINGS_NS,
    locale: NS,
    // 导航条目名走字典（8 门），不用就地折叠的中英两门。
    // 形状（`label: () => …` 这个 thunk）本来就是对的：官方
    // dsh-client-ui-settings-general 的 README 说 nav label "may be locale-following
    // thunks, resolved through resolveSlotLabel and re-rendered on the section ledger
    // bump or the locale revision"；错的是 thunk 体内只认 en/zh。
    // `cardT` 是 `locale.bind(NS)`，宿主那边的 translate 每次现读 active 再走回退链，
    // 所以切换语言后导航名会自己跟上，不需要刷新页面（issue #169 验收第 4 条）。
    // 旧宿主没有 locale 服务时 `cardT === undefined`，保留原有降级语义：中文。
    label: () => (cardT === undefined ? settingsDicts.zh.title : cardT('title')),
    inject: () => ({ scope, t: cardT, surface, autoClockIconStyle: detectedVersion }),
  });

  /** 接一条设置轨道的五件活：两条轨道因此只差「scope 从哪来、代次记成什么」。 */
  const mountSettingsRail = (scope: ClientSettingsScope | ClientConfigForm): void => {
    // 这条轨道成为 `clockIconStyle` 的读数来源；`auto` 落到上面探测出的代次。
    // 保存后立刻重扫 badge：风格只影响已注入节点的 innerHTML，没这条订阅就得刷新（#200）。
    clockIconScope = scope;
    /**
     * dock 的进度条风格订阅（`progressBarStyle`）：保存即重渲染 dock，不刷新页面。
     * 与 `clockIconScope` 同一时刻接入——桥的 `getSnapshot` 已经从这一刻委托给 scope。
     */
    ctx.effect(
      () => scope.subscribe(notifyDockSettings),
      'dsh-later: dock bar style setting',
    );
    // 绑定这一刻快照可能已经是 classic（用户上次保存的），通知一次让已挂载的 dock
    // 立刻从默认 official 切到真实档位；仍是 loading 时这次通知无害，ready 后会再触发。
    notifyDockSettings();
    attachClockIconStyle(scope);
    // 徽标显隐开关接到这条设置轨道上（issue #83）：保存即生效，不依赖刷新页面。
    attachBadgeVisibility(scope);
    /**
     * 侧栏 presence 的开关（issue #193）：**必须挂在同一条轨道上**。
     *
     * 与上面两条不同，这条的副作用不是「重画」，而是「挂载/卸载整块 presence」——
     * 所以它是唯一一条不能只在 load 时判一次就作数的设置：用户把开关拨到 off，
     * 要的是 DOM 上**立刻**不再有 `.ss-presence` / `.ss-hover-status`，而不是刷新后才没有。
     * `attachPresence` 内部做的正是这件事（见它的注释）。
     *
     * ⚠️ 顺序无所谓（它只读 `clockIconScope` 与本 scope 的快照），但**必须**在这条
     * 轨道上被调用：漏了它，`presence: off` 就退回「只在加载时判一次」的旧行为——
     * 那正是 issue #193 要修的那一半。
     */
    attachPresence(scope);
    attachComposerPlacement(scope);
    mountMarker(scope);
  };

  /** 注册设置对话框里的设置页。两代该插槽同形（同 slot、同 surface），差异只在 scope
   *  从哪取；开关关掉时**不注册**而不是注册后隐藏。 */
  const registerSettingsSection = (scope: ClientSettingsScope | ClientConfigForm): void => {
    // 无 locale 服务时卡片不注册：标题只剩一处来源，比挂一张中英混排的卡更诚实。
    if (cardT === undefined) return;
    const showSettingsSection = typeof localStorage !== 'undefined' && localStorage.getItem(SHOW_SETTINGS_KEY) === 'true';
    if (!showSettingsSection) return;
    const disposeSection = ctx.slots.inject('settings.section', () =>
      ctx.slots.register(cardDeclaration('settings.section', scope, 'settings'), SchedulerSettingsCard),
    );
    if (typeof disposeSection === 'function') ctx.effect(() => disposeSection, 'dsh-later: settings section');
  };

  // 旧 harness（≤ 0.1.5）：浏览器端 settingsScope + 设置页 settings.plugin.item。
  ctx.inject(['settingsScope'], () => {
    const binder = ctx.get('settingsScope');
    if (binder === undefined) return;
    // 旧版本（0.1.x）使用旧版点阵时钟；有 release.version 时以版本号为准。
    detectedVersion = bootVersionStyle ?? 'classic';
    const scope = binder.bind({ namespace: SETTINGS_NS });
    mountSettingsRail(scope);
    registerSettingsSection(scope);
  });

  // 新 harness（0.1.7+ settings rewrite）：configForms 表单 + Plugins 页
  // `plugins.bundle.config` 卡片。该插槽由宿主按「条目确被服务」渲染，故用
  // whileServed 等宿主 describe 里出现本插件**条目 id** 再注册（撤服时连带注销）。
  //
  // ⚠️ 寻址键是**条目 id**（`cordis.patch.yml` 的 `id: later`），不是 settings
  // namespace（'dsh-later'）：`configForms.get(entryId)` 与 describe() 的
  // `ns: entry.options.id` 都用条目 id。宿主 describe() 直接从
  // `entry.fiber.runtime.Config` 生成表单，而 `ns` 即条目 id——用错会静默拿到
  // 空表单（设置页空白、无报错）。这正是 0.2.0 下卡片不显示的原因之一。
  ctx.inject(['configForms'], () => {
    const forms = ctx.get('configForms');
    if (forms === undefined || typeof forms.get !== 'function' || typeof forms.whileServed !== 'function') return;
    // 0.2.0+ 使用新版描边时钟；0.3.0+（bootVersionStyle=official）以版本号为准。
    detectedVersion = bootVersionStyle ?? 'modern';
    const scope = forms.get(ENTRY_ID);
    mountSettingsRail(scope);
    if (cardT === undefined) return;
    ctx.effect(
      () =>
        forms.whileServed([ENTRY_ID], () =>
          ctx.slots.inject('plugins.bundle.config', () =>
            ctx.slots.register(cardDeclaration('plugins.bundle.config', scope, 'detail'), SchedulerSettingsCard),
          ),
        ),
      'dsh-later: plugins-page card',
    );
    registerSettingsSection(scope);
  });
}

export { apply, inject, name };

// ── 跨插件公共 API（issue #17）──────────────────────────────────────────────
//
// 消费方（如 dsh-group-status）在 package.json 声明
// `"dsh.client": { "external": ["dsh-later"] }` 后，在客户端 factory 里
// `require('dsh-later/client')` 即可拿到下面这组导出：
//
//   const later = require('dsh-later/client')
//   const store = later.getScheduleSummaryStore()          // 可能为 undefined（未加载）
//   later.summarizeScheduleGroup(store.getSnapshot(), ids) // 分组聚合
//
// 或直接读 React hook：`later.useScheduleSummary()`。
export {
  buildScheduleSummary,
  schedulesOfProjection,
  summarizeScheduleGroup,
} from './schedule-summary.js';
export {
  createScheduleSummaryStore,
  getScheduleSummaryStore,
  subscribeScheduleSummaryStore,
} from './schedule-summary-store.js';
export { useScheduleSummary } from './useScheduleSummary.js';

// ── issue #158 的测试面 ─────────────────────────────────────────────────────
//
// 面板锚定后端（`hook` / `css-anchor` / `static`）是**模块加载期**算出的常量：想对不同的
// 宿主导出面断言分派结论，只能在加载时换掉 primitives 的桩，再对同一份导出面重算一遍。
// 纯函数，无副作用、不进任何渲染路径；`tests/panel-anchor-backends.test.mjs` 是唯一消费者。
export { __panelAnchorProbeForTest } from './primitives-compat.js';

export type {
  GroupScheduleSummary,
  ScheduleSummaryEntry,
  ScheduleSummaryMap,
  ScheduleSummarySource,
} from './schedule-summary.js';
export type {
  ScheduleSummarySessionsLike,
  ScheduleSummaryStore,
  ScheduleSummaryStoreOptions,
} from './schedule-summary-store.js';
