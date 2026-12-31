# 官方风格覆盖契约

> 面向维护者。**规范文档**：这里写的是插件 UI 必须遵守的规则，不是现状描述。
> 现状违反某条时，改插件，不改本文；确认要长期保留的偏离，在本文件 §6 逐条登记理由。
> 证据口径：宿主 `npm pack` 取发布包逐代实测，取法写在每条下面；代次清单与 `src/upstream-compat.ts` 的 `KERNEL_GENERATIONS` 一致。

## 0. 一句话

**覆盖官方风格 = 不自造形与色，并且每一个 `var(--dsw-*)` 都要能在那 13 个代次里找不到时自己站住。**

后半句是这份文档的重点。前几轮讨论都在追「长得像不像」（圆角、层级、粗细、控件形状），而真正会让界面在低代次宿主上**塌掉**的，是本文件 §2 与 §3 那两类引用：token 缺失时 CSS 声明**整条失效**，不是退到默认值。

## 1. 组件层：能引官方 primitives 就不手写

| 控件 | 用谁 | 最老的一代有它 | 出处 |
|---|---|---|---|
| 快捷芯片 / 开关 / 标签 | `Pill`（24px）、`Tag`（11px）、`Button`（`sm` 28 / `md` 36） | `Pill`/`Button` 0.1.2-rc.1；`Tag` 0.1.5-rc.3 | `primitives/lib/*.module.css` |
| 文本输入 | `Input`（32px 高、`.5px` 描边） | 0.1.2-rc.1 | `Input.module.css` |
| 开关 | `Switch`（36×20 轨道 + 16px thumb） | 0.1.5-rc.3 | `Switch.module.css` |
| 页内分段 | `SegmentedTabs`（`sm` 30px）/ `SegmentedControl`（28px） | 0.1.7-rc.1 | `SegmentedTabs.module.css` |
| 复选 | `Checkbox` | 0.1.7-rc.1 | `Checkbox.module.css` |
| 弹层 | `MenuSurface` | 0.1.7-rc.2 | `MenuSurface.module.css` |
| 提示 | `Tooltip` | 0.1.2-rc.1 | `Tooltip.module.css` |

取法：`npm pack @deepseek-ai/dsh-client-ui-primitives@<代次>`，解包后 `grep "\bPill\b" package/lib/index.js`。

**两条必须遵守：**

1. **具名 import 会链接期硬失败。** 上表 7 行共 10 个控件，其中 4 个（`Tag`、`Switch`、`SegmentedTabs`/`SegmentedControl`、`MenuSurface`）在最老代次不存在，直接 `import { Tag }` 会让插件在 0.1.2-rc.1 上**整条加载不了**。所以一律走 `src/client/primitives-compat.ts` 的 `pick()`，缺失时响亮降级（与现有图标、锚定 hook 的处理一致）。
2. **接管官方组件时不要再套自己的几何。** `Pill` 是 24px 全圆角，插件当前那枚快捷芯片是 30px / `radius 8px`，两个都不是。要么换成 `Pill`，要么登记偏离（§6），不能两不像。

## 2. 圆角：必须带兜底值（**已修**，#227）

`--dsw-radius-*` **从 0.1.7-rc.2 才有**。0.1.2-rc.1 / 0.1.5-rc.3 / 0.1.7-rc.1 三代**一条 radius token 定义都没有**，官方自己在那三代写的是字面量：

| 控件 | ≤ 0.1.7-rc.1 | ≥ 0.1.7-rc.2 |
|---|---|---|
| `Button` | `border-radius: 18px` | `var(--dsw-radius-md)` |
| `Pill` | `border-radius: 12px` | `border-radius: 999px` |
| `Input` | `border-radius: 8px` | `var(--dsw-radius-md)` |

取法：`grep -m1 border-radius p-*/package/lib/{Button,Pill,Input}.module.css`；token 存在性用 `grep -cF -- "--dsw-radius-md:" th-*/package/lib/client.js`，0.1.7-rc.1 得 0、0.1.7-rc.2 得 1。

**规则：`border-radius` 引用 token 必须带兜底。**

```css
border-radius: var(--dsw-radius-md, 12px);
```

为什么不能省：`border-radius: var(--dsw-radius-md)` 在 token 未定义时是**无效声明**，回退值是 `0`（Chromium 实测：`borderRadius === '0px'`），不是"用默认圆角"。

**现状（2026-12，issue #227 已修；本轮 +2）：18 处 radius 引用全部带兜底**，兜底值照上表（xs=4px / sm=8px / md=12px / lg=16px / xl=20px）。这份契约原先记的是「12 处、一处都没修」——两处都过时了：

- 计数起初少了一处。后来时钟风格图标下拉又加了 2 处（`.ss-select-menu` 的 `md` 与 `.ss-select-option` 的 `sm`），外观折叠卡面又加了 2 处（`.ss-sectionCollapsible` 的 `md` 与 `.ss-section-toggle` 的 `sm`）；issue #19 把自绘操作行（`.ss-later-copy`）与兜底气泡（`.ss-later-fallback`）两处删掉、给提醒行（`.ss-later-reminder`）加了 1 处；本轮又把 `.ss-confirm`（8px 字面量）与 `.ss-quick-chip`（8px 字面量）改走 token，现为 **18 处**，所以**这条计数本身也要跟着查**，别把「文档写 12」当成「代码只有 12」。
- 修的时候有一处是**复合简写**：`.ss-dock-body` 的 `border-radius: var(--dsw-radius-lg, 16px) var(--dsw-radius-lg, 16px) 0 0`。**每个分量都要带兜底** —— 只给第一个分量是常见的半修法，后两个分量缺失时同样让整条声明失效。

断言（`tests/dock-official-css.test.ts`，两条，且带内存变异自证）：

| 断言 | 查什么 |
|---|---|
| 全量带兜底 | 扫出所有 `var(--dsw-radius-<档>)` 并**逐条比对官方值**（不是只查「有没有逗号」） |
| 计数 = 18 | 引用数变了就必须同步本节，避免「文档与代码各说各话」 |
| 复合简写逐分量 | `.ss-dock-body` 的顶圆角两个分量都带 `, 16px` |

顺带一条：`--dsw-radius-*` 的**值本身**也在 0.1.7-rc.1 与 0.1.7-rc.2 之间变过（`md` 之前没有；`base.css` 现在写 `md: 12px`），所以兜底值要跟 `base.css` 对齐，不要另拍。

## 3. 颜色：两个 token 宿主从来没有（**已修**，#229）

逐代实测（7 个代次跨度 + 两套真安装树）**0 次命中**；两处引用已于 #229 全部替换掉，并加了守护断言：

| 插件里的写法 | 宿主有吗 | 后果 | 换成 | 状态 |
|---|---|---|---|---|
| `var(--dsw-alias-line-secondary)` | **0/13 代** | 无效声明 → 背景透明；dock 进度条的轨道一直是**透明的**（`docs/ui/13-pause-hatch-overlay-demo.html` 已记这件事，但没当成缺陷处理） | `var(--dsw-alias-interactive-bg-hover)`（13 代全有，官方 `SegmentedControl` 就用它做凹槽底） | ✅ 已修（`.ss-dock-bar` 轨道底色） |
| `var(--dsw-alias-label-error)` | **0/13 代** | 无效声明 → 颜色继承正文色，失败文案**看起来和正常文案一样** | `var(--dsw-alias-state-error-primary)`（13 代全有，与 `.ss-error` / `.ss-input.ss-inputInvalid` / `.ss-card-invalid` 同一档） | ✅ 已修（`.ss-card-failed` 文案色） |

取法：`grep -cF -- "--dsw-alias-line-secondary:" th-*/package/lib/client.js` 全 0；`grep -cF -- "--dsw-alias-label-error:"` 同。对照 `--dsw-alias-state-error-primary:` 与 `--dsw-alias-interactive-bg-hover:` 在每个代次都得 1。

**规则：不认识的颜色 token 一律不许出现在 `styles.ts`。** 新增前先 `grep -F -- "--<token>:"` 打到最老代次的 theme 包，0 命中就不用。

守护落点：`tests/styles-ghost-tokens.test.ts`（§7 第 2 条「无幽灵 token」）——`styles.ts` 里出现这两个名字即红，同时钉住两处规则的替代 token 仍在（只禁旧名字不够：把整条声明删掉也是同样的观感）。**一次运行结论**：不动旧 token 时 4/4 绿；把任一处理回旧名字，该文件转红（3 条失败，退出码 1），改回即复绿。

**同批体检（#229）**：`styles.ts` 里全部 47 个这样的 `--dsw-*` 名字逐个打到宿主 theme 包，0 命中的就是上表这两个（含一个正文注释里的 `--dsw-alias-*` 通配写法，不是引用）。除两者外无第三枚幽灵 token。

### 已核对、结论是「无需改」的一枚（#230）

`--dsw-alias-tooltip-label`（原 `styles.ts` 的 `.ss-later-mark[data-tip]:hover::after`）看起来像第三枚幽灵 token，
但**不属 §3 这一类**，实测后判定为「无需改」。**该规则已在 #244 第二批随官方 `Tooltip` 替换一并删除**，
这条记录保留是为了下次体检时能认出「这不是新问题」。

| 项 | 结论 |
|---|---|
| 缺失范围 | **9/16 代**：`0.1.5-rc.3` / `0.2.0-rc.2` / `0.2.1-rc.2~rc.5` / `0.2.2-alpha.2` / `alpha.3` / `rc.1`；`0.2.2-rc.2` 起才有 |
| 为什么不是幽灵 token | 它带 `, #fff` 兜底，声明**始终有效**（不像 §3 那两枚整条被丢弃） |
| 兜底值与官方值 | 官方是 `var(--dsw-static-neutral-bluish-00)`，即 **`#fff`**；浅色与深色主题**都是它**。与兜底字面量 `#fff` **完全等价** |
| 真机浅色实测 | `0.2.1-rc.2`（缺 token，`varLabel` 为空）→ 气泡底 `#2c2c2e`、文字 `rgb(255,255,255)`；`0.2.2-rc.5`（有 token）→ **同样的 `#2c2c2e` + `rgb(255,255,255)`**。两代像素级一致 |
| 对比度 | 浅色 **13.94:1**、深色（底 `#43454a`）**9.59:1**，均远超 WCAG AA 正文的 4.5:1 |
| 关键前提纠正 | 原担心「浅色主题下气泡可能是亮底 → 白字贴底」**不成立**：`--dsw-alias-tooltip-bg` 两种主题下都是**深色底**（浅色 `#2c2c2e`、深色 `#43454a`），因为官方 tooltip 设计上就是深底 |

**残留风险（唯一一条）**：兜底值是**硬编码字面量**，当前等价只是因为官方恰好也用纯白。
若官方将来把 `tooltip-label` 改成非白色（例如浅色主题改用深灰字），这里的兜底就会跟不上。
届时若真要换，**先确认 `tooltip-bg` 是否同时改动** —— 两者是配色对，单改一个才是不贴底的真正风险。

```css
/* 若将来需要显式跟随官方值，写法是这条（注意顺序：token → 官方值 → 字面量兜底） */
color: var(--dsw-alias-tooltip-label, var(--dsw-static-neutral-bluish-00, #fff));
```

注意这条**不要**顺手加进 `tests/styles-ghost-tokens.test.ts` 的禁名单 —— 它不属于「宿主从未定义」那一类，
加进去会让断言在本就是正确的代码上报红。

## 3.1 硬编码色值：4 处换上官方 token，第 5 处登记保留（**已修**，#239）

§3 管的是「宿主从来没定义过」的名字；这一节管的是**反过来的同一类缺陷**：写死的**色值字面量**。
写死色值不会让声明失效（所以不像 §3 那样整条被丢弃），但宿主换主题时它**不跟着变**——
浅色主题下那些点仍是按深色主题实测出来的颜色。

| 行 | 选择器 | 原字面量 | 换成 | 等价性 |
|---|---|---|---|---|
| 582 | `.ss-hover-status`（状态行文字） | `#adb2b8` | `var(--dsw-static-neutral-bluish-400, #adb2b8)` | **完全等价**：两主题下该 static 都是 `#adb2b8` |
| 590 | `.ss-hover-status-dot`（状态点基础色） | `#adb2b8` | 同上 | **完全等价** |
| 602 | `.ss-hover-status[data-state="urgent"] .ss-hover-status-dot` | `#f59e0b` | `var(--dsw-alias-state-warn-primary, #f59e0b)` | **完全等价**：两主题都是 `amber-500` = `#f59e0b` |
| 603 | `.ss-hover-status[data-state="overdue"] .ss-hover-status-dot` | `#f25a5a` | `var(--dsw-alias-state-error-primary, #f25a5a)` | **不等价，且是预期变化**：见下 |
| 523 | `.ss-presence` | `#8b5cf6` | **不换** | 插件自有语义色，已登记进 §6 |

### `#f25a5a` 是唯一会真的变色的那一条

`#f25a5a` 恰好等于**深色主题**下 `--dsw-static-red-400` 的值，所以它只对得上深色：

| 主题 | `--dsw-alias-state-error-primary` 解析到 | 值 |
|---|---|---|
| 浅色 | `var(--dsw-static-red-600)` | `#ec1313` |
| 深色 | `var(--dsw-static-red-400)` | `#f25a5a` |

于是换 token 之后：**深色主题视觉完全不变**；**浅色主题下 overdue 点从 `#f25a5a`（亮红）变深成
`#ec1313`（红 600）**。这是「与官方对齐」的本意 —— 插件的 overdue 点从此与宿主 error 语义同色，
而不是固定在红 400 —— **不是回归**。真机实测见下。

### 兜底值必须带（§2/§7 的「无裸 token」规则的延伸）

四处都写成 `var(--token, #原值)`，不写成 `var(--token)`。理由与 §2 的圆角兜底同源：
`--dsw-alias-state-error-primary` 这类 alias token 在最早几代宿主里可能不存在，
缺失时 **整条声明被丢弃、颜色回落到继承正文色** —— 那比「浅色下红色深一档」严重得多。
`--dsw-static-neutral-bluish-400` 与 `--dsw-alias-state-warn-primary` 同理（低代次不保证有）。

### 真机实测（Chromium + 真 GUI，两个主题各一次）

被测元素 `.ss-hover-status[data-state="overdue"] .ss-hover-status-dot` 的 `getComputedStyle().color`。
样本怎么造：隔离实例（0.2.2-rc.5）+ 真 Chromium，先在浏览器**假时钟**下把页面加载起来
（宿主 30s tick 与插件倒计时都挂在它上面），建一条 `+150s` 提醒，让会话跑一个长回合
（宿主状态行变「进行中」⇒ 插件**追加**自己的行，`data-state` tone 才生效），悬停后把浏览器时钟
快进 180s —— 客户端认为已过点（`overdue`），服务端真时钟只走了几十秒、还没派发，
于是这一档可持续量到。改前/改后各跑一遍，除插件目录外参数完全一致。

| 主题 | 替换前（裸 `#f25a5a`） | 替换后（token） | 结论 |
|---|---|---|---|
| 深色 | `rgb(242, 90, 90)` = `#f25a5a` | `rgb(242, 90, 90)` = `#f25a5a` | **完全一致** |
| 浅色 | `rgb(242, 90, 90)` = `#f25a5a` | `rgb(236, 19, 19)` = `#ec1313` | **不同（预期变化）** |

同一次实测里，另外两处（`#adb2b8` 与 `#f59e0b`）在**两个主题下都**量到替换前的同一个值
（`rgb(173, 178, 184)` / `rgb(245, 158, 11)`）—— 与表里「完全等价」那一列对得上，
说明这两处换 token 不该产生任何观感变化。

⚠️ 被测行必须是插件**追加**的那条（`.ss-hover-status`，带 `data-state`）。宿主行处于
空闲档时插件走的是「接管宿主那条行」的分支：点节点是宿主的（带宿主的 `data-state="idle"`），
`[data-state=…] .ss-hover-status-dot` 这几条规则**根本不参与**，那条路径上量到的既不是
token 也不是原硬编码值。所以样本必须是「宿主进行中 + 插件追加行」。

### 守护落点

`tests/styles-ghost-tokens.test.ts`（§7 的「无色值硬编码」）：

- **判据**：先把合法兜底形态 `var\([^()]*,\s*#hex(?![0-9a-fA-F])\s*\)` 整段抹掉，再看该色值还在不在
  —— 所以 `color: var(--x, #adb2b8)` 放行、`color: #adb2b8` 判红，且**不分属性名**（`background: #hex`、
  `border: 1px solid #hex` 同样判红，堵住「换个属性名继续硬编码」）；
- **落点**：四处规则体必须逐字含对应 `var(--token, #hex)` —— 只查禁令的话，把整条声明删掉也可绿；
- **正向**：`#8b5cf6` 必须存在（防止「顺手清掉」自有语义色）；
- **变异自证**：四处各改回裸值 + 删掉一处兜底 + 清掉 `#8b5cf6`，对应判据必须当场抛错。

## 3.2 颜色字面量：全量规则 + 开关 thumb/轨道（**已修**，#241）

§3.1 的判据只点名了三个色值（`#adb2b8` / `#f59e0b` / `#f25a5a`），`#fff` 与 `rgba(...)`
**从未进过断言口径**。这个空白在 #241 现形：`.ss-toggle-switch::after`（开关滑块 thumb）
写死 `background: #fff`，而官方 `Switch` 的 thumb 是按勾选态取**两个** token。

### 官方实现（`dsh-client-ui-primitives/lib/Switch.module.css`）

```css
.thumb                     { background: var(--dsw-alias-label-primary-foreground); }  /* 默认 = 勾选态 */
.switch[aria-checked='false'] .thumb { background: var(--dsw-alias-switch-thumb); }      /* 未勾选态 */
.switch                    { background: var(--dsw-alias-border-l3); }                   /* 轨道 = 半透明凹槽 */
.switch[aria-checked='true'] { background: var(--dsw-alias-brand-primary); }
```

| token | 浅色主题 | 深色主题 |
|---|---|---|
| `--dsw-alias-label-primary-foreground` | `neutral-bluish-00` = `#fff` | `neutral-bluish-1000` = **`#0f1115`（近黑）** |
| `--dsw-alias-switch-thumb` | `neutral-bluish-00` = `#fff` | `neutral-bluish-400` = **`#adb2b8`（灰）** |
| `--dsw-alias-border-l3` | `#0000001f` = `rgba(0,0,0,.12)` | `#ffffff29` = `rgba(255,255,255,.16)` |

三个 token 在**本机已装的 12 个版本树**里都命中（`0.2.0-rc.2` / `0.2.1-rc.2~rc.4` /
`0.2.2-alpha.2~alpha.3` / `0.2.2-rc.1~rc.5` / `0.2.3-alpha.3`：theme 包 `grep -cF` 各得 1，
primitives 或 web-frontend 产物里 `switch-thumb` / `label-primary-foreground` 也都命中）。
更早的 `0.1.x` 线本机没有版本树可查，所以两处仍**一律带兜底**——那不是可选项。

写死 `#fff` 因此**只在浅色主题下等价**。深色主题下插件两态都是纯白，而官方勾选态是近黑、
未勾选态是灰 —— 这与 #230 的形态一样（只在一种主题的特定状态下可见），所以长期没被发现。

### 改动（`src/client/styles.ts`）

| 位置 | 修前 | 修后 |
|---|---|---|
| `.ss-toggle-switch`（轨道） | `var(--dsw-alias-bg-module-platform)` | `var(--dsw-alias-border-l3, rgba(0, 0, 0, .12))` |
| `.ss-toggle-switch::after`（thumb 默认 = 勾选态） | `#fff` | `var(--dsw-alias-label-primary-foreground, #fff)` |
| `.ss-toggle-switch[aria-checked="false"]::after`（未勾选态） | **不存在** | `var(--dsw-alias-switch-thumb, #fff)` |

顺序与官方一致（基础规则给勾选态、`[aria-checked="false"]` 覆盖）。两处都带兜底：
这两个 alias 在最早几代宿主里可能不存在，**裸 token 会让整条声明失效**（§2/§7 规则）。

⚠️ 轨道这一处改的是**语义**：官方语义里轨道是「凹槽」（半透明边框色），不是「模块面底色」
（`bg-module-platform` 是不透明的面）。浅色下两者观感接近（都极浅灰），深色下旧写法明显更实。

### 真机实测（0.2.2-rc.5 + 真 Chromium，两主题各一次）

量的是**真实存在**的 `.ss-toggle-switch`（插件详情页 `surface === 'detail'` 那一区，
借「在设置中显示」等字段的开关），不是页面里合成的探针元素 —— 探针只作交叉对照（见下表
「CSS 解析值」列，与真实开关逐项相同）。两种状态都量到：勾选态的元素与
`[aria-checked="false"]` 的元素各取一个，并额外把真实开关**点一遍**确认翻转后的读数。

| 主题 | 勾选态 thumb | 未勾选态 thumb | 轨道（勾选 / 未勾选） |
|---|---|---|---|
| 浅色 | `rgb(255, 255, 255)`（与改前一致，**零回归**） | `rgb(255, 255, 255)`（同上） | `rgb(65, 118, 230)` / `rgba(0, 0, 0, 0.12)` |
| 深色 | **`rgb(15, 17, 21)`** | **`rgb(173, 178, 184)`** | `rgb(122, 170, 255)` / `rgba(255, 255, 255, 0.16)` |

同一实例里对照的**官方开关**（插件页「已安装插件」行与内置插件配置的宿主 `Switch`，
`_switch_*` / `_thumb_*` 类名，36×20 + 16×16）：

| 主题 | 官方勾选态 thumb | 官方未勾选态 thumb |
|---|---|---|
| 浅色 | `rgb(255, 255, 255)` | `rgb(255, 255, 255)` |
| 深色 | `rgb(15, 17, 21)` | `rgb(173, 178, 184)` |

两边**逐项相同**，这就是本 issue 的判据：不是「看起来差不多」，是「解析到同一个值」。

### 全量判据与豁免（`tests/styles-ghost-tokens.test.ts`）

新规则：`styles.ts` 里**任何**颜色字面量（`#hex` / `rgba()` / `rgb()` / `hsl()`）只允许出现在
`var(--token, …)` 的**兜底位**，或落在逐条登记的豁免里。判据口径与 §3.1 同源（抹掉合法兜底
形态，再看剩余文本），但**不再枚举色值** —— 这正是 #241 的教训：`#fff` 在浅色主题下与官方
等价，枚举色值的禁令对它无从区分「兜底位」与「裸值」。

豁免是「**值 + 选择器**」粒度，不是「色值全局放行」：

| 值 | 选择器 | 理由 |
|---|---|---|
| `#8b5cf6` | `.ss-presence` | 插件自有语义色，宿主无对应 token（§6 已登记） |
| ~~`rgba(0, 0, 0, .22)`~~ | ~~`.ss-later-mark[data-tip]:hover::after`~~ | 已随官方 `Tooltip` 替换删除（#244 第二批），清单只剩上面一条 |

**没有别的合法裸值。** 已知的兜底形态（`var(--dsw-menu-surface-fill, var(--…, #fff))`、
本 issue 新加的两处）本来就在兜底位，判据自动放行（`var(--dsw-alias-tooltip-label, #fff)` 那条
已随规则删除，不再在清单里），
另有一条正向断言逐字钉住这些形态，防止「兜底被连根删掉」时反而更绿。

### 为什么不换气泡阴影（`rgba(0, 0, 0, .22)`）

官方 elevation token 家族共三档，全部**带描边**：

```
elevation-stroke     = 0 0 0 .5px var(--dsw-elevation-stroke-color)
elevation-panel      = stroke, 0 3px 8px 0 #00000008, 0 0 16px 0 #00000005
elevation-prominent  = stroke, 0 3px 8px 0 #0000000a, 0 0 20px 0 #0000000d
elevation-soft       = stroke, 0 4px 16px 0 #00000008, 0 0 24px 0 #00000008
```

投影透明度都在 **0.03–0.05** 量级，插件写的是单层 `0 6px 18px rgba(0,0,0,.22)`
（约 **0.22**），相差一个数量级。硬换成官方 token 不是「对齐」，是让气泡投影突然几乎
（注：该气泡已在 #244 第二批整体换成官方 `Tooltip`，下面这段保留为当时的推导记录。）
看不见 —— 那是「变成官方观感」而不是「对齐」。它属于自研材质，不是漏换的 token，
故在 §6 登记保留。

### 变异自证（三条都实测，改回复绿）

| 变异 | 结果 |
|---|---|
| (a) thumb 改回裸 `#fff` | **转红**（全量判据 + 正向判据） |
| (b) 删掉 `[aria-checked="false"]` 那条 | **转红**（只有正向判据能抓：删掉后没有任何裸值） |
| (c) 字面量挪出兜底位（`background: #fff;` 单独一条） | **转红**（全量判据） |

(b) 是这组里最关键的一条：它证明「只禁色值」不够 —— 那两态本来就都以 `#fff` 兜底，
禁令对「两态同色」完全无感。另外还钉了 (b2) 顺序颠倒与 (c2) tooltip 兜底挪出两处，同样转红。

## 4. 焦点环：统一成一条写法

**现状（2026-12，issue #226 已修）：全仓 `outline:` 只剩契约这一种写法**（外加两处有意的 `outline: none`，
见下）。修复前是三种写法混用，逐条记账如下 —— 这张表留着是因为「为什么错」比「改成了什么」更容易复发：

| 旧写法 | 条数 | 问题 |
|---|---|---|
| `outline: 2px solid var(--dsw-alias-brand-primary)` | 5 | 环色是**近黑/近白**。官方 `brand-primary` 是按钮填充色，不是焦点色；官方的焦点色是 `state-business-primary`（唯一例外是 `TurnNavigator .mark` 把 brand 当"比整条轨更强"的强调） |
| `outline: 2px solid var(--dsw-alias-state-business-primary)`，宽度写死 | 2 | 宽度绕过了 `--dsw-focus-ring-width`，官方改宽度时这里不跟 |
| `outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, …)`，宽度**没有**兜底 | 3 | **在前三代整体失效**：`--dsw-focus-ring-width` 从 0.1.7-rc.2 才有，缺失时整条 `outline` 简写无效 → `outline-style: none` → **没有环**（Chromium 实测 `{w:'3px', style:'none'}`） |

实际落点**当初与本文件的清单不符**，以代码为准（清单会把 `.ss-clear` 记成一个已经删掉的类名，而实测是
7 条不合规 + 3 条只缺兜底）：

- `brand` 的 5 条：`.ss-sched-btn` / `.ss-panel-close` / `.ss-quick-chip` / `.ss-task-del` / `.ss-confirm`；
- 写死 2px 的 2 条：`.ss-help-btn` / `.ss-toggle-switch`；
- **已用官方写法但缺兜底宽度**的，实测只有 **2** 条（`.ss-dock-header` / `.ss-dock-action`），不是本节原先
  记的 3 条 —— `.ss-card-discard,.ss-card-save` 那条当时**也没有兜底宽度**，一并修了。

**两处有意的 `outline: none`**（不算违规，断言里点名放行）：`.ss-input:focus-visible` 改用
`border-color` 表达焦点（官方 Input 同款），`.ss-dock-edit-input` 的焦点样式由编辑器自持。

断言（`tests/dock-official-css.test.ts`，五条，且带内存变异自证）：

| 断言 | 查什么 |
|---|---|
| 写法同构 | 全文每条 `outline:` 的值**逐字**等于契约那条（`outline: none` 只允许上面两个控件） |
| 兜底宽度 | 任何 `var(--dsw-focus-ring-width…` 的括号内必须是 `, 2px` |
| 无填充色 | `--dsw-alias-brand-primary` 不得出现在任何 `outline` 声明里 |
| 无手写宽度 | 全仓不得再有 `outline: 2px` 这种写法 |
| offset 自持 | 10 个焦点控件逐条钉住自己的 `outline-offset`（统一成同一个值即红） |

**`outline-offset` 不要统一**（见下），这条断言就是替这条规矩站岗的：把 `1px` 统一成 `-2px` 会红。

**规则：只有一种写法。**

```css
outline: var(--dsw-focus-ring-width, 2px) solid
         var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
```

另外两条官方语义要照抄，别自己加：

- `outline-offset` 由控件自己定（官方 `focus.css` 注释原文：*Components own offsets; dense tables and toolbars may keep a 1px ring*），不要全局统一。
- 鼠标点击时官方会把环色设成透明（`html[data-input-modality='pointer'] body :focus-visible:not(:read-write) { --dsw-focus-ring-color: transparent }`）。所以**不要写"始终可见"的环**，否则键盘与鼠标两种交互的观感会和宿主不一致。

## 5. 形状：胶囊必须显式退出全局 superellipse

宿主从 **0.1.2-rc.1 起**就有（6 个实测代次全命中）：

```css
@supports (corner-shape: superellipse(1.5)) {
  *, *::before, *::after { corner-shape: var(--dsw-corner-shape); }
}
```

`corner-shape` 不继承，所以 `*` 把**所有**圆角都改成 1.5 的超椭圆；官方要求凡是"有效半径无上限"的形状（`50%`、`100%`、远大于盒子尺寸的胶囊半径）必须在自己的样式表里显式写 `corner-shape: round` 成对声明。

插件现状（**2026-12 按代码实测重建**，issue #238 已修；本轮 13 → 12）：按声明块解析 `styles.ts`，含
`border-radius: 999px|50%|100%` 的规则共 **12 条**，修前只有 **2 条**成对（`.ss-dock-action`、`.ss-section-beta`），
**缺 10 条**；#238 把 10 条全部补齐。本轮少掉的两条都是对齐官方带来的、不是漏配：
`.ss-task-del` 的 999px 改 6px（官方 `ScheduleCatalogAction .deleteButton`），
`.ss-hover-status-dot::before` 那圈光晕整条删掉（官方 `StateDot` 自 0.1.7-rc.1 起只有 `::after`；
那两条选择器原本共用一个声明块，所以按块计只少 1）。其中 `.ss-pv-bar[data-bar-style="classic"]` 是设置卡下拉里的进度条胶囊预览，自带 `corner-shape: round`。

| 状态 | 规则块（12 条胶囊 = 12 个选择器） |
|---|---|
| ✅ 原已成对（2） | `.ss-dock-action`、`.ss-section-beta` |
| ✅ #238 补齐（9） | `.ss-sched-btn`、`.ss-dock-bar`、`.ss-dock-bar-fill`、`.ss-panel-close`、`.ss-dot`、`.ss-hover-status-dot::after`、`.ss-toggle-switch`、`.ss-toggle-switch::after`、`.ss-card-badge` |
| ✅ 下拉预览（1） | `.ss-pv-bar[data-bar-style="classic"]` |
| ⛔ 本轮退出胶囊（1） | `.ss-task-del`（999px → 6px，官方 `.deleteButton` 同值） |

**这份清单之前与代码不符，已按实测重建。** 原 §5 写「共 14 条、缺 12 条」，三处都错：

| 原 §5 原文 | 实测 |
|---|---|
| 共 **14 条**、缺 **12 条** | 共 **12 条**、缺 **10 条**（多算 2 条；之后下拉预览新增 1 条，现为 13） |
| 清单含 `.ss-task-status` | **该类名在仓库里已不存在**（与 §4 的 `.ss-clear` 同一类过时清单问题）；`docs/ui/06-design-tokens.md` §3 的「`10px` 属于 `.ss-task-status`」也一并过时 |
| 清单无 `.ss-later-mark[data-tip]:hover::after` | 它确实有气泡圆角，但值是 **`border-radius: 8px`**，不是 `999px` / `50%` —— 半径有上限，**不属于本规则这一类**，登记进来本身就是误登记 |
| —（漏登记） | `.ss-hover-status-dot::before` 与 `::after` **共用一个声明块**（`.ss-hover-status-dot::before,\n.ss-hover-status-dot::after { … border-radius: 50% }`），按选择器数会得 13、按声明块数得 12。清单按**声明块**计数，建议断言也按块算 |

计数口径固定为「声明块」而不是「选择器」：伪元素与前一条共享一份声明体，成对与否是**块**的属性。
新增/删除胶囊规则时必须同步本节的数字与清单 —— 契约原先那版正是没跟着代码走才错的。

**规则：每一条 `border-radius: 999px`（或 `50%` / `100%`）都必须**在同一个规则块内**带 `corner-shape: round`。**

「同一块内」不是措辞讲究：`corner-shape` **不继承**，写成下面这样等于没写 ——

```css
.ss-dot { width: 6px; height: 6px; border-radius: 999px; }
corner-shape: round;          /* 块外：匹配不到 .ss-dot，零作用 */
```

用 `@supports (corner-shape: round) { corner-shape: round; }` 包一层也一样没用（包裹不改变「没有作用到该选择器」这个事实）。所以守护断言必须**按规则块**取声明，只查「文件里有没有这串字符」会把上面两种写法误判成已修。

断言落点：`tests/styles-pill-corner-shape.test.ts`（§7 第 3 条「胶囊成对」，已落地），带 5 个内存变异自证：删掉一条 / 挪出块外 / 用 `@supports` 包住块外声明 / 只写进块内注释 / 新增一条未配对胶囊，每一种都必须转红。

## 5.1 下拉卡片：对齐了什么、刻意不对齐什么（#244 第二批）

设置页 7 个枚举字段的下拉走官方 `Menu` 的**描边、滚动条与放置**，但**底色保持不透明**。

| 项 | 对齐 | 理由 |
|---|---|---|
| 描边 | ✅ `--dsw-elevation-stroke-color: var(--dsw-alias-border-l1)` | 不写就继承 `:root` 的 `l4`，描边比 app 里任何菜单都浅 |
| 滚动条 | ✅ thumb 重绑 `--dsw-alias-scrollbar-bg-l2` / `-hover-l2` | 抬升面上用基面 thumb 会显得突兀（官方 `Menu.module.css` 同一口径） |
| 高度 | ✅ `max-height: 240px` + `overflow-y: auto` | 原来完全没有，行数多或视口窄时整卡溢出视口 |
| 放置 | ✅ portal 到 `body` + `fixed` 跟踪触发器 + 空间不足上翻 | 卡片被 `overflow: auto` 的 `.options` 与 `overflow: hidden` 的 `.panel` 夹着，小视口下最后一个下拉实测 **62px 被裁**；修后 0px |
| 底色 | ❌ **保留不透明** `bg-layer-3` | 官方菜单浮在被压暗的面上，半透明只透出那层暗底；本卡紧贴表单字段、底下是密集正文，半透明会把下一行文字透上来叠字（截图可见「未确认时」压在选项上）。且 `backdrop-filter` 在 headless 渲染管线里直接跳过，`@supports` 判为真也救不回来 |

**没有做的**：没有换官方 `Menu` / `MenuRow` / `MenuSurface` 组件本身 —— 那会把 ARIA 从
`combobox/listbox/option` 换成 `menu/menuitem`（读屏念法改变），且 5 个字段的示意图预览
（时钟样式、进度条、气泡标记、按钮位置、侧栏 presence）塞不进 `MenuRow` 的 16px icon 槽。
这一条属于交互语义决策，不是样式对齐。

## 5.2 提醒行必须是**折叠结构**，不是单行 div（#244 第三批）

对齐的不是「一串 CSS 值」，而是官方 `TurnTriggerNodeView` 的**结构**：

```
<section .root>                     ← 卡片壳：边框 / 圆角 / 背景 / hover
  <button .header aria-expanded>       ← 单行：图标 + 标题 + 右侧时刻 + 箭头
  {open && <div .body>…全文…</div>}    ← 左内距 40px、max-height 240px 可滚
</section>
```

**为什么结构比数值更要紧**：早先那版只对齐了颜色、hover、时刻与行高，骨架仍是
`<div>` + `align-items: center` + 无限换行。结果长提醒在行内铺开多行，`align-items: center`
把时钟垂直居中到多行文本块里 —— 图标被挤到**第二行开头**，行高从 45px 涨到 83px。
官方不会出现这种形态，因为它的标题恒为单行（`nowrap` + 省略号），全文只进折叠体。

判据落在 `tests/reminder-row-official-css.test.ts`：标题必须 `white-space: nowrap`、
展开体必须 `padding: 0 16px 12px 40px`、内容区必须 `max-height: 240px` + `overflow: auto`；
变异自证里有一条专门把标题改回 `overflow-wrap: anywhere`，判据须当场变红。

## 6. 可以且应该保留的偏离

不是所有偏离都要追平。以下**五条**是**有理由的**，登记在此，走查时不要重复上报：

| 项 | 插件做法 | 为什么不追平 |
|---|---|---|
| 面板字号 12px | `.ss-panel` 内正文 12px，而官方任务页是 14px | 面板是**贴着输入框的弹层**，官方同类弹层（`PopupSelectView .row`）就是 12px。对的是弹层这一档，不是任务页那一档 |
| 快捷芯片（对照物已改判） | 几何已按 `Button.module.css` 的 `.sm` + `.outline` 对齐：28px 高、`padding: 0 10px`、12px/18px、`radius-sm`、描边走「0.5px 透明边框 + inset 阴影」 | 早先这行拿 `Pill`（24px 胶囊）当对照物，得出「30px vs 24px」——**对照物选错了**：芯片是带描边的按钮，不是标签。改判后真实差距只有 2px 高与描边粗细，两条都已对齐。**保留自绘的只剩选中态**：`.ss-active` 用品牌色 + `aria-pressed` 语义，官方 `.outline` 没有选中态 |
| 拖拽滑杆 | 官方 62 个 `client-ui-*` 包里 `type="range"` 出现 0 次 | 控件形状可以全部指到官方出处（轨道 10px 取 `TrajectoryToolbar .controlTrack`、把手 16px 取 `Switch .thumb`、热区 36px 取规则行），但"可拖"这个手势是插件独有。**只能当可选实验、默认关闭**，不能进默认界面 |
| 定时紫 `#8b5cf6` | `.ss-presence` 的基础色是**字面量**色值，不是宿主 token（#239 核对） | 它不是「忘了换 token」，是**插件自有语义**：紫=「这条会话排了定时任务」，宿主色板里没有任何 token 表达这件事。官方四态（done / ongoing / warning / error）里没有第五档可用，硬塞进某一档会让「定时」与「进行中/告警」撞色。另外两处也同源：`.ss-presence` 的 `urgent`/`overdue` 取宿主 warn/error 别名，只有基础色自持，`src/client/schedule-facet.ts` 的 `FACET_TONE_COLOR.info` 用的是同一个字面量，两者必须保持一致。**有守护断言（正向）**：`tests/styles-ghost-tokens.test.ts` 要求这个字面量必须存在——否则「顺手清掉」会让基础态回落到继承正文色，看上去和别的插件图标一样 |
| Beta 徽标不换 `Tag` | `.ss-section-beta` 与 `Tag tone="info"` 逐字同值，却仍自绘 | `Tag` **不转发 `aria-*`**（只接 `tone` / `className` / `children`），而这条徽标的 `aria-label` 是解释性的（「Beta 功能；行为可能随版本变化」），换过去就丢。同值的 `.ss-card-badge`（无 aria）已换 `Tag tone="neutral"`，老代次（`Tag` 0.1.5-rc.3 起才有）走自绘兜底 |
| ~~气泡投影 `rgba(0, 0, 0, .22)`~~（**已作废，#244 第二批**） | 原 `.ss-later-mark[data-tip]:hover::after` 的自研投影 | 那套自绘气泡已整条删除，悬浮说明改走官方 `Tooltip`（`side='right'` + portal + `openOnClick`）。当初不换的理由是「官方 tooltip 是 fixed 单行提示、不像常驻标记」，实际它带 portal / 翻转 / 换行 / 延迟，正能解决自绘版被消息行层叠上下文关住（`z-index: 3`）与 `nowrap` 跑出视口这两个缺陷。代价是丢箭头与那条投影，`docs/ui/27` / `28` 两份 demo 展示的是旧形态 |

## 7. 验收：一条命令能查的，别靠肉眼

上面五节每一节都能落成断言，建议加进 `tests/`：

| 断言 | 查什么 | 落地 |
|---|---|---|
| 无裸 token | `styles.ts` 里每个 `var(--dsw-…` 必须要么带 `,` 兜底，要么对应 token 在**最老代次**也定义 | ✅ 部分落地：`tests/dock-official-css.test.ts` 已覆盖 `--dsw-radius-*`（18 处，§2）与 `--dsw-focus-ring-width`（§4）两类 |
| 无幽灵 token | `--dsw-alias-line-secondary` / `--dsw-alias-label-error` 出现即失败 | ✅ 已落地：`tests/styles-ghost-tokens.test.ts`（#229 修掉两处引用，4 条判据 + 精确到单行的变异自证） |
| 无色值硬编码 | **全量**：`styles.ts` 里任何颜色字面量（`#hex` / `rgba()` / `rgb()` / `hsl()`）只许出现在 `var(--token, …)` 的兜底位，或落在 §6 逐条登记的豁免里 | ✅ 已落地：`tests/styles-ghost-tokens.test.ts`（#239 换上 4 处官方 token；#241 把判据从「点名三个色值」扩到全量 + 「值 + 选择器」粒度的豁免清单 + 判据自检 9 条 + 两态 thumb/轨道/顺序的正向断言 + 兜底形态逐字钉住 + 5 个内存变异自证） |
| 胶囊成对 | 每块含 `border-radius: 999px` / `50%` / `100%` 的规则必须**同块**含 `corner-shape: round`（含伪元素规则块） | ✅ 已落地：`tests/styles-pill-corner-shape.test.ts`（12 条胶囊逐块核对 + 5 个内存变异自证，含「声明挪出块外」） |
| hover 包媒体查询 | 每条含 `:hover` 的规则要么在 `@media (hover: hover)` 里，要么进豁免表并写明理由；豁免表同时反向查过期 | ✅ 已落地：`tests/hover-media-coverage.test.ts`（#228 从 dock 动作按钮推广到全仓：修前 21 条里只有 4 条包着，官方 351 : 311） |
| 焦点环同构 | 全仓 `outline:` 只有一种写法（§4 那条） | ✅ 已落地：`tests/dock-official-css.test.ts`（5 条判据 + 内存变异自证） |

**这批之后，§1 的「组件选型」仍未落地** —— 本文件是全仓唯一的官方风格
规范，别把「§2/§3/§4/§5 绿了」读成全仓合规。五类缺陷的现状是：§2 圆角兜底 ✅ 已修（#227）、§3 两个幽灵
token ✅ 已修（#229）、§3.1 四处硬编码色值 ✅ 已修（#239）、§3.2 开关 thumb/轨道 + 全量色值规则 ✅ 已修（#241）、
§4 焦点环 ✅ 已修（#226）、§5 胶囊 `corner-shape` ✅ 已修（#238；本轮因 `.ss-task-del` 改 6px 与 `::before` 光晕删除变为 12 / 12）、hover 包媒体查询 ✅ 已修（#228 推广到全仓，`tests/hover-media-coverage.test.ts`）。

另外三条不在这张表里、但属同一批的 dock 对齐（#224 / #225 / #228，落点在
`docs/notes/dock-alignment.md` §2 的 S7a / S3 / S7）已在同一批修完并各自带断言：

| 项 | 修前 | 断言 |
|---|---|---|
| 动作区间距（#224） | `gap: 10px`（宿主 8px） | `.ss-dock-actions` 规则体逐字 + `.ss-dock-row`/`.ss-dock-header` 仍 10px 的反向守卫 |
| 折叠头禁用态（#225） | 缺 `:disabled`，游标仍 `pointer` | `.ss-dock-header:disabled { cursor: default; }` 逐字 + 基础态仍 `pointer` |
| hover 媒体查询（#228） | `:hover` 裸写在顶层（触屏残留底色） | 规则必须落在 `@media (hover: hover)` 内，且 `:focus-visible`/`:disabled` 仍在顶层 |

这四条都是纯文本断言，不需要起 GUI，跑在 `npm test` 里比 `verify:ui` 便宜得多：`verify:ui` 证明的是"画出来、点得动"，证明不了"低代次宿主上圆角没塌"。

## 8. 一句话总结

追官方风格，**形（控件、几何、层级）照着抄是容易的那一半**；难的是另一半：**每一个 token 引用都要能在 13 个代次里缺失时自己站住**。**现状（2026-12，本批 #238/#239/#241 之后）**：契约点名的缺陷已全部落地——圆角无兜底（#227）、焦点环整条失效（#226）、两个不存在的颜色 token（#229）、胶囊缺 `corner-shape`（#238，12 / 12 成对）均已修并各自带断言；#239 把 4 处**硬编码色值**换成官方 token（并钉住「只许做兜底值」，含 `#8b5cf6` 必须存在的正向断言）；#241 又把**颜色字面量的口径从「点名三个色值」扩到全量**，并修掉从这个空白漏出来的开关 thumb（官方两态取的 token 在深色主题下都不是白色）与轨道（官方是半透明凹槽 `border-l3`，不是不透明的模块底色）。

剩下的不是"没修完"，而是**规则没覆盖到的空白**：契约 §1 的「组件选型」尚未评估。色值这一面已经收口——`styles.ts` 里除了 §6 登记的那条豁免（定时紫 `#8b5cf6`），任何颜色字面量都只在兜底位 —— 气泡投影那条随官方 `Tooltip` 替换一并作废。那两条「同源但未修」的差异已在 #241 / #244 收口：开关勾选态的轨道色改用 `--dsw-alias-brand-primary`（与官方 `Switch` 同值），`:disabled` 从 `.4` 对齐到 `.5`。留在 §6 的偏离只剩上面那张表里的五条（其中快捷芯片一条的对照物已改判、几何已对齐，保留的只有选中态语义）。
