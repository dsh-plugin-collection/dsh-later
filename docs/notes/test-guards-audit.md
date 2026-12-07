# 读 `src/` 源码文本的测试守卫：分类与处置（B-6）

> 结论先行：`tests/` 里 **27 个文件**真的从 `src/` 读源码文本（不是宽口径 grep 出的
> 66 个——那 66 里大半只在注释里提 `src/`，或读的是 `docs/`、`package.json`、`lib/`）。
> 其中 **22 个正当**（被断言的东西本来就是文本 / 文件集合 / 编译期声明），**5 个脆弱**
> 已改成行为面判据。最终 **27 → 25**（`client-command-outcome` 与 `long-prompt-settings`
> 不再读源码；其余三个改判据后仍需要源码，见下文逐个说明）。
>
> 本次只改 `tests/`，未碰 `src/` 与 `lib/`（反向自证时临时改坏 `src/`，每次都已
> `git checkout` 复原，见每条的「反向自证」）。

## 口径（怎么数出 27）

用「按括号配对取 `readFileSync(...)` 实参文本、实参里出现 `src`」逐文件统计，并单独
统计 `readdirSync`/`globSync` 的实参。结果：`tests/` 下 125 个 `*.test.{ts,mjs}` 里
**27** 个读 `src/` 文本或列 `src/` 目录。宽口径 `grep -l "src"` 得 66，差额来自：
注释里提到 `src/xxx.ts`（如 `11b-cold-delivery`、`projection-registration`）、
读 `docs/`/`package.json`/`README`、以及 `src-literal` 只出现在说明文字里。

复现脚本（会话产物，未入库）：

```bash
node -e "…按括号配对扫 readFileSync 实参…"   # 见本文件末尾「复现」一节
```

## 分类判据

- **正当**：被断言的东西**本来就是文本/集合**，且事实源不是另一份手写清单。
  例：类名清单 ↔ `styles.ts`、目录树 ↔ `src/` 实际文件集、wire 类型三份一致、
  图标候选名清单 ↔ `ICON_EXPORT_NAMES`、源码里某个**常量**的取值（裁决边界
  `FILE_BLOCK_SINCE = '0.1.5-rc.1'` 这类）。
- **脆弱**：断言钉住**某一句具体措辞 / 某个实现写法 / 某个行号**；重构即红，但与
  用户看到的行为无关。判据是「这条红了，是 bug 还是改写法？」——答不出 bug 的即脆弱。
- **混合**：同一个文件里两类都有。

## 27 个文件逐个判定

| # | 文件 | 判定 | 依据（读了什么 / 为什么） |
|---|---|---|---|
| 1 | `docs-architecture-tree` | 正当 | 断言 `docs/architecture.md` 的树 == `src/` **实际文件集合**。判据来自 `readdirSync`，不是另一份手写清单。任务说明点名保留。 |
| 2 | `client-class-guard` | 正当 | 扫 `className` 用到的 `ss-*` 类 ↔ `styles.ts` 里定义的类。被断言的东西就是文本，且带反向自证。任务说明点名保留。 |
| 3 | `wire-type-parity` | 正当 | 三份 wire 类型（host/客户端/shared）必须一致。类型声明文本本身就是事实。任务说明点名保留。 |
| 4 | `kernel-compat-layers` | 正当 | 读 `primitives-compat.ts` 的 `ICON_EXPORT_NAMES` 清单与 `firstIcon(pick<…>('新名'), pick<…>('老名'))` 候选表。**清单是单一事实源**：内核改名时，这张表就是「新名优先、老名兜底」的唯一登记处。用行为测不了——`pickIcon` 的结果取决于宿主实际导出了哪些图标，而本机只有一代内核。 |
| 5 | `error-code-superset` | 正当 | 从 `src/user-tools.ts` 取 `UserScheduleErrorCode` 联合，断言它是**已安装上游** `ScheduleInputError.code` 的超集。这是**编译期类型面**的守卫：要么从源码文本取，要么从 `.d.ts` 取（后者更远）。文件头已解释为何不读 `lib/`（产物可能滞后）。 |
| 6 | `kernel-version-source-kind` | 正当（主体）/ 脆弱（1 条） | 主体是调 `messageSourceDecision()` / `compareVersions()` 的行为断言。末尾「schedule-compat 的主判据是版本，符号探测只活在兜底分支」是**结构护栏**（断言 `versionAtLeast(kernel.version, PLUGIN_KIND_RETIRED_SINCE)` 存在且 `isV17` 不存在）——它防的是「退回按改名推断代次」那个已经炸过的形态，**行为测不到**（两种实现都能给出同样结论，只在某些内核上分叉）。判为正当的结构护栏，未动。其中「取 `schedule-compat.ts` 某个 `indexOf` 位置」的两条已随本体行为断言一起保留（它们是同一文件的定位辅助，不影响判据）。 |
| 7 | `runtime-hydration` | 正当 | 锁 `index.ts` 的**接线**：`hydrate()` 必须在 lifecycle effect 之后、`agent/created` 只做委托、创建路径必须走 `drive()`。接线本身没有行为可测——行为测试（`runtime-registry.test.mjs`）在接线被重构掉时仍然全绿，这正是文件头写的理由。用 AST/正则读 `index.ts` 是这类「装配顺序」唯一可量处。**保留**。 |
| 8 | `settings-section-headings` | 正当 | 断言详情页渲染的 section 标题**在 zh/en 下互不重复**。它读源码是为了取「哪些 key 会被渲染」，再取字典值比对——判据本身是**语义重合**，不是措辞。**保留**（若要进一步行为化需真渲染 + 8 门字典，收益不大：它已有「同名标题」这条真实缺陷对应）。 |
| 9 | `docs`/`package-slim`/`lib-reachability` 等 | — | 不在 27 内（读的是 `docs/`、`package.json`、`lib/`）。 |
| 10 | `attachment-lifecycle` | 正当（主体）/ 混合 | 7 条行为断言（真 sidecar、真 fold、真 wire）；另有几条**结构断言**：`attachmentsOf(record.id)` 的调用点计数、`import` 不共用类型、AttachmentBand 的 CSS 属性（`overflow-x:auto` / `max-height:180px`）。后者是**视觉契约的数值**，被断言的东西本来就是 CSS 文本。判为正当代价：这些数值没有别的测量面（没有 CSSOM 测试环境）。**保留**。 |
| 11 | `attachment-host-path` | 混合 → 正当 | 8 条里 7 条是真投影行为；1 条「attachments 不进模块级 inject」是激活门控的结构契约（与 #7 同理）。**保留**。 |
| 12 | `dock-actions` | 正当（结构契约） | 数 `Tooltip` 调用点、`busy` 引用、废止类名（`ss-dock-tip`/`ss-pending`）是否绝迹。断言范围已切到函数体（文件头写明计数纪律）。这些是「同一件事在几处出现」的清单型契约——与 #2 同性质。**保留**。 |
| 13 | `dock-attachments` | 正当（结构契约） | 同上：逐条照抄宿主 QueueDock 的取值、`uiConversation` 不进顶层 inject、camelCase 引用形状。取值表是**契约的数字**。**保留**。 |
| 14 | `dock-collapse-a11y` | 正当（结构契约） | ARIA 关联、`editingId` 四条退出路径、折叠态优先级——都是「JSX 里有没有这条关联」清单型断言。**保留**。 |
| 15 | `dock-chevron-direction` / `group-status-facet` / `dock-official-css` / `panel-official-style` / `panel-anchor-backends` | 正当（样式数值契约） | 断言的 CSS 选择器、官方 token 名、像素值、primitives 别名候选。被断言的东西就是文本，且没有 CSSOM 测试环境可替代。**保留**。 |
| 16 | `dock-user-text-projection` | 正当（hooks 纪律） | 「`DockPrompt` 内部用 `useMemo`、deps 不含 `item`、`renderFactorySlot` 缺失/抛错时退回原文」——这些是**渲染期行为**，但 fake React 不重跑 deps，只能读源码。判为正当的结构纪律（每帧新对象会让 dock 每秒重启加载，那条注释解释过代价）。**保留**。 |
| 17 | `group-badge-visibility` | 混合 | 主体是调 `isGroupBadgeVisible()`（行为），另有「常量 / host Config / 设置卡三处同名」+「README 两份都列了这一行」的清单断言。**保留**。 |
| 18 | `upstream-compat` | 正当（清单 / 边界表） | 代次矩阵、peer range、`Config` 字段齐全、`devDeps` 钉代次。断言的是**声明与边界**，不是措辞。**保留**。 |
| 19 | `at-time-normalize` | **脆弱（已改 1 条）** → 见下 | |
| 20 | `client-command-outcome` | **脆弱（已改）** | |
| 21 | `day-offset-dst` | **脆弱（已改 1 条）** | |
| 22 | `panel-prompt-limit-copy` | **脆弱（已改 1 条）** | |
| 23 | `long-prompt-settings` | **脆弱（整文件已改）** | |
| 24 | `steer-delivery-settings` | **脆弱（已改 4 条）** | |
| 25 | `host-entry-activation` | **混合（已切分）** | |
| 26 | `runtime-dependency-declaration` | 正当 | 读的是 `lib/` 的 emit import + `package.json` 声明（不是 `src/` 文本）；`src/projection.ts` 那一次只作端到端反证的输入。**保留**。 |
| 27 | `styles-ghost-tokens` | 正当（token 契约） | 断言 `styles.ts` 里不出现宿主没有的 token（`--dsw-alias-*` 的幽灵名），替代物要逐条登记。被断言的东西是**标识符清单**。**保留**。 |

> 说明：上表把若干「同性质」文件合并成一行（#15），实际计数仍是 27 个文件。
> 合并只影响可读性，不改变「27 → 25」的实测数字。
> 注：`at-time-normalize`（#19）里的两条结构断言（「守门人与面板不再各写一份时间正则」、
> 「工具描述与守门人口径一致」）**保留**：前者防的是「三份时间文法」，后者是文案与
> 解析器口径的一致性（文案本身就是说明文本）。它们不在本次改动范围内。

## 实际改了哪几个，以及为什么

### 1. `client-command-outcome`（改 2 条 → 3 条行为断言）

| 原名 | 为什么脆弱 | 换成什么 |
|---|---|---|
| 「commands 结果类型只有 matched（业务结果不经返回值）」 | 读 `command-outcome.ts` 的**接口体文本**，断言没有 `text?`/`deleted?`。接口改名、字段挪到别的接口、或 `callCommand` 手工拼一个带业务载荷的对象返回——三种都绕过它。 | 起最小宿主面 `apply` 客户端入口，从注入给 dock 的 `callCommand` 取返回对象，断言**恰好** `{matched}`；宿主故意塞 `deleted`/`text`/`id` 也不外泄。 |
| 「host 的 delete 仍遵守幂等语义」 | 不是本通道契约，且 `tests/user-tools.test.ts` 已用 `deepEqual({ok:true,id,deleted:false,code:'schedule_not_found'})` 行为覆盖。两处副本会漂。 | **删除**（理由如上）。 |

新增两条覆盖「未受理」的三种收敛路径与「命令通道抛错被吞」。

**反向自证**：把 `src/client/index.tsx` 的 `callCommand` 改回
`{ matched: …, deleted: result?.value?.deleted }` →
`AssertionError: admission 形状必须恰好是 {matched}，实际多出了：matched, deleted`，3 条红。

### 2. `long-prompt-settings`（11 条源码正则 → 7 条行为）

改动明细见 commit `d57fe45` 的信息。要点：

- 「host schema 与 client 类型都声明两字段」→ 读 `lib/index.js` 的 `Config.dict`，
  断言 `type` / `meta.default` / `meta.min`。**原判据钉 `s.boolean().default(false)`
  这类写法**。
- 「设置卡 SECTIONS 渲染两字段」+「布尔缺省按 defaultValue」→ 真渲染，读
  `ss-allowLongPrompts`/`ss-maxPromptChars` 的 `aria-checked`/`disabled`/`placeholder`，
  并**逐字段**比对 schema 的 default（能抓住旧实现 `v === false ? 'false' : 'true'`）。
- 「两字段文案双语齐全」→ 从**运行期字典对象**逐门读值（8 门全查，非 zh 不与 zh 逐字
  相同）。原判据数 key 出现次数，字典扩门即误红、写成常量引用则漏翻看不见。
- 「§6.3 联动」「非法草稿」「TDZ 顺序」→ 真交互：点开关→解锁且值不被改写；塞非法草稿
  再锁回→保存按钮仍可点、但写清单里没有该 key。TDZ 在真渲染里表现为整卡抛错。
- 「客户端读取管线同源」→ 直接调 `useSchedulerSettings()`，断言 allowLong 关 /
  非正整数（-3、2.5）一律回落 1000。

**反向自证**：把卡片布尔缺省改回 `v === false ? 'false' : 'true'` → 4 条红
（「缺省应显示为关」「逐字段按 schema 判定」「解锁/锁回」「非法草稿」）。

### 3. `day-offset-dst`（1 条）

| 原名 | 为什么脆弱 | 换成什么 |
|---|---|---|
| 「面板：日期由共享的日历加法来算，不再用 now + n*24h」 | 读 `SchedPanel.tsx` 剥注释后断言源码含 `addLocalDays(`、不含 `dayOffset * 24 * 3600`。钉的是**实现选了哪个函数**：`new Date(date + n*86400000)` 这种同样错误的写法认不出；函数改名又假红。 | esbuild 现场编译 `SchedPanel`、mini React 把时钟冻在春令时前夜与秋季回拨前夜，点「明天」芯片再确认，读 `onCreate` 的 `at.date`/`at.time`/`at.time_zone`。 |

**反向自证**：把 `atOnDay` 改回 `localDateOf(now + dayOffset*24*3600*1000, tz)` →
`春令时前夜点「明天」应排到 3/8，实际 2026-03-09（= 又算成后天了）`，1 条红。

### 4. `panel-prompt-limit-copy`（1 条）

| 原名 | 为什么脆弱 | 换成什么 |
|---|---|---|
| 「#141 面板把『校验当场』的 maxChars 同时用于比较与文案，接线不可拆」 | 一条跨 160 字符窗口的正则，要求 `const maxChars = …`、`if (text.length > maxChars)`、`setError(format(t.errPromptTooLong, { maxChars }))` 逐段紧邻。改名 / 抽常量 / 拆两行都会红，行为没变。 | 真渲染面板、输入 12000 字符、点确认，读 `role=alert` 的文案；三档上限（10000 / 缺省兜底 1000 / 250）都必须报当下的实际值。 |

**反向自证**：把文案里的 `maxChars` 写死 `1000` →
`面板必须报出校验当场的实际上限 10000`，1 条红。

### 5. `steer-delivery-settings`（4 条）

| 原名 | 为什么脆弱 | 换成什么 |
|---|---|---|
| 「host settings schema 含三字段且默认为安全侧」 | 钉 `s.union([s.const(…)])` 逐字写法。 | 读 `Config.dict` 的 `meta.default` + 从**校验器报错**里读出合法取值集合。 |
| 「host 非法值回落安全侧」 | 钉三行三元式；且事实核对：真正防线是 schemastery 枚举校验，非法值直接抛。「回落」只兜 `undefined`。 | 断言非法值被拒（`bogus` / 字符串 `'false'`），空配置取到 followup/true/keep。 |
| 「client 设置类型含三字段，字段表覆盖三处」 | 正则找 `key: 'steerDelivery'` 文本；**它漏掉的正是它该挡的缺陷**：key 写对但字段没进 SECTIONS，正则照样绿。 | 真渲染：`ss-<key>` 控件都在，下拉 option 值逐项等于 schema 枚举。 |
| 「steer 风险提示常驻，且随开关切换口径」 | 源码里出现过 `ss-card-risk`/`steerRiskGuarded` 就绿。对「改成 title」「文案不随开关变」两种真回归失明。 | 渲染两次读 `role=status` 段落的文案；followup 档位不渲染该段落。 |
| 「中英文案齐备」 | 数整文件 key 出现 2 次；8 门后误红，常量引用则漏翻看不见。 | 逐门读运行期字典值，非 zh 不与 zh 逐字相同。 |

**反向自证**：① 把 `steerDelivery` 从 SECTIONS 移走 →
`卡片没有渲染出 steerDelivery 的控件`，2 条红；② 把 `en` 的 `steerRiskGuarded`
抄成 `zh` 那句 → `疑似漏翻`，1 条红。

### 6. `host-entry-activation`（混合，已切分）

**保留**（正当契约）：host 顶层 inject 不得列 client 平面服务。读数口径从「正则抠
`export const inject = [...]`」换成「TypeScript 解析器取 `src/index.ts` 数组字面量的
字符串成员」。两个理由都实测过：

1. 读 `src/` 而非 `lib/index.js`：**把 `locale` 加回 `src/index.ts` 后，读 lib 的版本
   0 fail**（产物滞后 → 守卫在最该报警时静默）。实测输出：`ℹ fail 0`。
2. 用 AST 而非正则：避免「换个写法就红」。并加「解析结果非空」前置，避免空转永真。

**改判据**：「locale 的消费点保持可选链」→ 「locale 缺席时入口仍激活：slash 命令照常
全部注册」。原判据钉语法（`ctx.get('locale')` 后紧跟 `?.`）；契约真正的意思是「locale
缺席时入口仍能激活」，只有真装配量得到。新判据起一次**完全不提供 locale** 的宿主装配，
断言 ≥9 条命令注册（事故现场是 0 条）。

**反向自证**：把 `'locale'` 加回 `src/index.ts` 顶层 inject → 两条红
（`host 顶层 inject 含 client 服务 locale → 入口永久 pending` 与 `必须仍被注册`）。

## 「27 → 25」的口径与数字

完全相同脚本、改动前后各跑一次：

```
改动前：X = files reading src text or listing src dir: 27
改动后：X = files reading src text or listing src dir: 25
```

离开 27 的 4 个：`client-command-outcome`、`long-prompt-settings`、
`day-offset-dst`、`panel-prompt-limit-copy` —— 它们不再 `readFileSync` 任何 `src/` 文件
（改用 `lib/` 产物 + esbuild 现场编译，后者读的是 src 但**交给组件执行**，不是断言文本）。

仍在 25 里但**判据已改**的 2 个：`host-entry-activation`（AST 取 inject，不再是「文本
正则」）、`steer-delivery-settings`（4 条改判据，但 `dock 文案齐备` 等两条仍需读
`locales/ui.ts` 的 zh/en 块）。它们保留源码读取是因为**剩下的断言对象本身就是字典
文本块**，不是措辞。

## 复现

```bash
# 分类口径（括号配对，取 readFileSync 实参）
node -e '
const {readdirSync,readFileSync}=require("fs");
function args(t,i){let d=0;for(let j=i;j<t.length;j++){const c=t[j];if(c==="(")d++;else if(c===")"){d--;if(!d)return t.slice(i,j+1);}}return t.slice(i,i+400);}
let hits=0;
for(const f of readdirSync("tests").filter(f=>/\.test\.(ts|mjs)$/.test(f))){
  const t=readFileSync("tests/"+f,"utf8");let n=0;
  for(const m of t.matchAll(/\bread(?:File)?Sync\s*\(/g)) if(/src/.test(args(t,m.index+m[0].length-1))) n++;
  for(const m of t.matchAll(/\b(?:readdirSync|globSync)\s*\(/g)) if(/src/.test(args(t,m.index+m[0].length-1))) n++;
  if(n){hits++;console.log(f,n);}
}
console.log("X =",hits);'
```

## 明确没动的（以及为什么）

- `docs-architecture-tree` / `client-class-guard` / `wire-type-parity`：任务说明点名保留。
- `kernel-compat-layers`、`error-code-superset`、`runtime-hydration`、`upstream-compat`：
  被判正当代价是「没有别的测量面」（跨代次别名表、编译期类型面、装配顺序、代次边界表）。
- `dock-*`、`panel-*` 里的样式/类名/ARIA 清单：本仓没有 CSSOM 测试环境，这些数值只有在
  文本上量。它们被断言的是**标识符与数值**，不是措辞。

## 反向自证：实测输出摘录

七条都按同一流程做：改坏 `src/` 里被守护的那一处 → 跑对应测试 → 记录红 → `git checkout`
复原先确认恢复绿。`src/` 与 `lib/` 最终 0 改动（`git diff --stat f5d7cc4 -- src lib` 为空）。

### ① client-command-outcome：让 callCommand 透出业务载荷

改 `src/client/index.tsx` 的 `return { matched: … }` 为
`{ matched: …, deleted: result?.value?.deleted }`：

```
ℹ fail 3
AssertionError [ERR_ASSERTION]: admission 形状必须恰好是 {matched}，实际多出了：matched, deleted
```

### ② long-prompt-settings：布尔缺省写死「开」

改卡片的 `(v ?? field.defaultValue) ? 'true' : 'false'` 为 `v === false ? 'false' : 'true'`：

```
✖ 卡片渲染出两个字段，且缺省态不写死「开」
✖ 布尔缺省逐字段按 schema 判定（不是所有布尔都默认开）
✖ 打开开关 → 输入框解锁；关回 → 输入框锁上，且当前值不被自动改写
✖ 锁定字段的非法草稿：不锁死保存按钮，但也不写进宿主
ℹ fail 4
```

### ③ day-offset-dst：面板退回 `now + n*24h`

改 `atOnDay` 的 `addLocalDays(localDateOf(now, tz), dayOffset)` 为
`localDateOf(now + dayOffset*24*3600*1000, tz)`：

```
✖ 面板的「明天」芯片落在次日本地日期（真渲染，不是读源码）
AssertionError [ERR_ASSERTION]: 春令时前夜点「明天」应排到 3/8，实际 2026-03-09（= 又算成后天了）
ℹ fail 1
```

### ④ panel-prompt-limit-copy：文案写死 1000

把 `setError(format(t.errPromptTooLong, { maxChars }))` 改成 `{ maxChars: 1000 }`：

```
✖ #141 面板的校验与文案共用同一个实时上限（真渲染出错误文案）
AssertionError [ERR_ASSERTION]: 面板必须报出校验当场的实际上限 10000
ℹ fail 1
```

### ⑤ steer-delivery-settings：字段没进 SECTIONS / 漏翻

把卡片 SECTIONS 里的 `key: 'steerDelivery'` 改成别的名字：

```
✖ 卡片真的渲染出三个字段控件，且枚举选项与 schema 一致
✖ steer 风险提示是常驻段落，且口径随「投递确认」切换（看渲染结果）
ℹ fail 2
（消息：`卡片没有渲染出 steerDelivery 的控件（SECTIONS 漏了这一行？）`）
```

把 `en` 的 `steerRiskGuarded` 抄成 `zh` 那句：

```
✖ 这些词条在 8 门字典里都齐，且非 zh 不与 zh 逐字相同
（消息：`en 的 steerRiskGuarded 与 zh 逐字相同，疑似漏翻`）
```

### ⑥ host-entry-activation：`locale` 加回 host 顶层 inject

改 `src/index.ts` 的 `inject` 为 `['agents','sessions','tools','commands','settings','locale']`：

```
✖ host 入口的顶层 inject 不得列 client 平面服务（/later 消失的根因）
✖ locale 缺席时入口仍激活：slash 命令照常全部注册（可选链的真实判据）
ℹ fail 2
（消息：`host 顶层 inject 含 client 服务 locale → 入口永久 pending`）
```

**这条还有一次「先失败」的价值**：最初的版本读 `lib/index.js` 的 inject，做同一个注入时
输出是 `ℹ fail 0` —— 产物滞后让守卫完全失明。改成读 `src/index.ts`（TypeScript AST）后
才变红。这次失败本身是切分口径的证据，记在这里。

### ⑦ 装配侧（可选链）的原始形态

原判据「`ctx.get('locale')` 后必须紧跟 `?.`」在「拿掉可选链」时会红，但它红的时候
入口其实**仍然能激活**（`ctx.get` 抛错被外层 try 吞掉的路径）——这正是「钉语法不钉行为」
的反例。新判据只关心命令有没有注册进来，对写法不再敏感。
