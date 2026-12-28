# AGENTS.md

仓库内自动化代理需要遵守的项目约定。

## 提交信息不写 AI 署名

commit message 里不写模型或 AI 的署名 trailer，也就是 `Co-authored-by` 指向
`noreply@anthropic.com` 这类机器地址的行。提交身份只来自仓库的 git 配置，人类
co-author 的 `Co-authored-by` 不受这条约束限制。

原因是 GitHub 构建 Contributors 图时会把 `Co-authored-by` 计入贡献，而
`noreply@anthropic.com` 解析到一个真实存在的 GitHub 账号，所以这类署名会把无关
账号写进仓库的贡献者列表，且事后只能靠重写历史清除。

本地拦截由 `.git/hooks/commit-msg` 负责：它剥掉命中机器地址的署名行，把被删的
内容打到 stderr，剥空后交给 git 以「空提交信息」拒绝提交。该钩子位于 `.git`
内，不进版本库，新克隆需按本节重建。

## 宿主插槽与消息 source 的接入规则

这两条由 GitHub issue #19 的真事故换来（`conversation.chat.node` 影子注册挤掉
官方行，第三方按钮静默消失；提醒展示依赖宿主刚好如此，文档承诺长期落空）。

1. **不对宿主 keyed / single 槽用负 `priority` 影子注册接管整行**。官方条目可能
   在 `children` 里声明了别的插件唯一的出口（例如 `conversation.chat.user-actions`），
   整行被挤掉后那些按钮会静默消失。优先用官方加法出口（`children` 槽 / factory /
   `conversation.chat.user.before`）；必须装饰时只能包官方条目的 `component`，统一走
   `src/client/entry-overlay.ts`（它负责只包 priority 0 条目、晚到补包、与别的包装
   叠加、卸载还原），不要在业务代码里直接改 `entry.component`。
   `tests/host-slot-guard.test.ts` 是这条的静态扫描门禁。
2. **与官方共用 `source.kind` 的消息必须带自己的稳定标记字段**（如 `laterReminder`）。
   不要靠 `summary` 文案、折叠状态或宿主「刚好渲染成某样」来认自己的消息；写侧只在
   真实投递加标记（改动通知不加），读侧对坏值容错。
3. **README / CHANGELOG 里写死的用户可见承诺，必须有对应断言或真 GUI 验证**。
   提醒行（`定时提醒 · HH:MM · 内容`）与气泡标记的跨插件互操作由
   `npm run verify:interop` 验证（隔离实例 + 无模型凭据 + `dsh-rewind-plugin`）；
   新内核登记 / 发版前跑一次并把结果记进 `docs/verification.md`。
