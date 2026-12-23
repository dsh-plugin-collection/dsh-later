/**
 * 测试共享桩件：**假的 `Agent`**（8 个测试文件原先各写了一份）。
 *
 * ## 收成一份的理由
 *
 * 原先有三种互不相同的写法同时存在：
 *  - `class FakeAgent`（`later-attachments` / `slash-command-input`），带 `messages`/
 *    `steered` 台账与 `followup`/`steer`/`whenIdle`/`runMaintenance`；
 *  - 裸对象 `{ id, session, ctx: {} }`（`pause` / `user-tools` / `edit-uid-resolution` /
 *    `user-tools-i18n`）；
 *  - 内联在 `fakeAgent()` 里的对象字面量（`command-i18n` / `user-tools-prompt-limits`）。
 *
 * 三者对被测代码的契约并不一致 —— 比如 `later-attachments` 的 `followup`/`steer` 会把
 * `user/message` **回写进会话**（送达确认路径真的读得到），而 `slash-command-input` 的
 * 只记账不回写。这种差异此前没有名字，只能靠逐文件读代码才能发现；现在它是
 * {@link FakeAgentOptions.echo} 这一项显式开关。
 *
 * ## 与真 `Agent` 的关系（刻意的）
 *
 * 真 `Agent`（`@deepseek-ai/dsh-agent`）有 `options`/`model`/`inbox`/`status`…
 * 一大串成员。被测代码在测试里只走这几条：`id`、`session`、`followup`、`steer`、
 * `whenIdle`、`runMaintenance`，外加 `ctx`（本仓 `Agent` 形状之外的自定义体）。
 * 所以这里是 `Partial<Agent>` 的**明确子集**，转型集中在 {@link asAgent} 一处。
 *
 * 为什么不用 `implements Agent`：那要求把 `inbox`/`status`/`model` 等也造出来，
 * 而造出来的假 `inbox` 就是「半成品假件冒充真实接口」。测试的价值是捕获回归，
 * 不是自身类型完美 —— 这里选择诚实的最小面。
 *
 * @module tests/helpers/fake-agent
 */
import { FakeSession } from './fake-session.ts';

/**
 * 宿主消息的宽松形状。
 *
 * `content` 刻意是 `any`：不同测试往同一条消息里塞文本块、图片块、附件块的数组，
 * 断言要按各自的 `type`/`attachment`/`text` 直接读。桩件记录**投递了什么**，
 * 不校验消息体的契约（那是 `src/` 的 wire 类型和各 wire 测试的事）。
 */
export interface FakeMessage {
  content?: any;
  id?: string;
  [key: string]: any;
}

/** `new FakeAgent(...)` 的选项。 */
export interface FakeAgentOptions {
  id?: string;
  session?: FakeSession;
  /**
   * 是否带 `inject`（缺省带）。设 `false` 模拟没有 `agent.inject` 的老代次——
   * change notice 的投递探测（`typeof agent.inject === 'function'`）据此走兜底分支。
   */
  injectSupport?: boolean;
  /**
   * `followup`/`steer` 是否把 `user/message` 回写进会话。
   *
   * `later-attachments` 走的是「送达确认」路径（{@link FakeSession.append} 写进去的
   * 事件被 `delivery` 读回来判已确认），那一类是 `true`；只验入参落账的用 `false`。
   */
  echo?: boolean;
  /** 部分测试把 `ctx` 挂在 agent 上（本仓自定义形状），默认空对象。 */
  ctx?: Record<string, unknown>;
  /**
   * `followup`/`steer` 是否按**内核投递原语**的形状回写两条事件：
   * `agent/inbox/spliced`（`inserted` 里是那条 user message）再 `user/message`。
   *
   * 走这条的测试验的是「扫描器按 splice 事件判投递发生过」（11b-cold-delivery、
   * cold-wake-release、due-index-consumption）。与 {@link echo} 的区别：`echo` 只写
   * `user/message`（送达确认核对该事件），`splice` 还要前置 kernel 的 splice 事件。
   */
  splice?: boolean;
  /**
   * 生命周期镜像：释放判据读 `agent.status`（`running` ⇒ 这轮 turn 还没完）。
   * 默认 `'idle'`；需要模拟「还在跑」的用例自己改。
   */
  status?: string;
  /**
   * 是否给 agent 挂一份**宿主形状的 ctx**（`effect` / `on` / `tools.register`）。
   *
   * 冷投递那几个测试把插件挂载在 `agent.ctx` 上（`registerUserScheduleTools` 注册在那里），
   * 缺这三样会让挂载失败在 attach 而不是被测逻辑上。`toolSink` 是注册落点：真宿主写入
   * agent 自己的工具表，测试用一张 `Map` 来取回 `user_schedule_*`。
   */
  hostCtx?: boolean;
  /** `hostCtx: true` 时 `tools.register` 的落点表（缺省新建一张）。 */
  toolSink?: Map<string, unknown>;
  /**
   * 回写 `user/message` 的延迟（毫秒）。用来把「送达确认」的窗口拉长，
   * 以检验并发不变量（`delivery` 的未确认/迟到确认用例）。
   */
  echoDelayMs?: number;
  /**
   * `runMaintenance` 是否做**互斥守卫**：已在跑时再进抛
   * `agent already has active work`（与 dsh-agent-loop 的真实行为一致）。
   *
   * `runtime` 的用例靠这条守卫证明「同一 agent 上的维护作业不会重入」；
   * 默认关闭（多数测试只想顺序跑完 job，互斥会让它们多一条失败路径）。
   */
  maintenanceGuard?: boolean;
}

/**
 * 宿主形状的 `agent.ctx`：`effect` / `on` / `tools.register` 三样。
 *
 * 冷投递测试把插件挂载在这里；缺任何一样，挂载会失败在 attach 阶段，
 * 那时断言红的原因与被测行为无关（是假件不全，不是实现有 bug）。
 */
export function makeHostAgentCtx(toolSink?: Map<string, unknown>): Record<string, unknown> {
  const sink = toolSink ?? new Map<string, unknown>();
  return {
    effect(execute: () => unknown) {
      const ret = execute();
      return () => (typeof ret === 'function' ? (ret as () => void)() : undefined);
    },
    on: () => () => undefined,
    tools: {
      register: (tool: { name: string }) => {
        sink.set(`tool:${tool.name}`, tool);
        return () => sink.delete(`tool:${tool.name}`);
      },
    },
  };
}

/**
 * 假 `Agent`：`id` / `session` / `messages` / `steered` + 六个被测方法。
 *
 * `messages` 与 `steered` 是**入参台账**（测试断言「交付成了什么」），与是否回写会话
 * 无关；`echo: true` 只是额外把消息写进 `session`。
 */
export class FakeAgent {
  readonly id: string;
  /**
   * 可写（不是 `readonly`）：有测试在造好 agent 之后**换掉 session** 来模拟
   * 「日志读不动」（`user-tools-i18n` 的 ownEvents 抛错路径）。真 Agent 的
   * `session` 也是可替换的，桩件保持同一行为。
   */
  session: FakeSession;
  /** followup 入参台账（`followups` 是同一数组的历史别名）。 */
  readonly messages: FakeMessage[];
  /** steer 入参台账（`steers` 是同一数组的历史别名）。 */
  readonly steered: FakeMessage[];
  /** `inject` 入参台账（change notice 走这条）。 */
  readonly injected: FakeMessage[];
  /** `messages` 的别名：`delivery` / `11b` 等历史文件按这个名字断言。 */
  readonly followups: FakeMessage[];
  /** `steered` 的别名：同上。 */
  readonly steers: FakeMessage[];
  readonly ctx: Record<string, unknown>;
  readonly maintenanceGuard: boolean;
  readonly echoIntoSession: boolean;
  readonly spliceIntoSession: boolean;
  /** `echo` 的延迟毫秒数；0 表示当场写。 */
  readonly echoDelayMs: number;
  /**
   * 维护作业是否在跑（`maintenanceGuard: true` 时由 `runMaintenance` 维护）。
   * 测试可写它来模拟「agent 正忙」。
   */
  busy: boolean;
  /** 生命周期镜像（`running` / `idle`）。测试可写，释放判据读它。 */
  status: string;

  constructor(options: FakeAgentOptions = {}) {
    this.id = options.id ?? 'agent-fake';
    this.session = options.session ?? new FakeSession();
    this.echoIntoSession = options.echo ?? false;
    this.spliceIntoSession = options.splice ?? false;
    this.echoDelayMs = options.echoDelayMs ?? 0;
    this.maintenanceGuard = options.maintenanceGuard ?? false;
    this.busy = false;
    this.status = options.status ?? 'idle';
    this.ctx =
      options.ctx ?? (options.hostCtx ? makeHostAgentCtx(options.toolSink) : {});
    this.messages = [];
    this.steered = [];
    this.injected = [];
    this.followups = this.messages;
    this.steers = this.steered;
    // 实例属性遮蔽原型方法：老代次的 agent 身上没有 `inject`，兜底分支才量得到。
    if (options.injectSupport === false) (this as { inject?: unknown }).inject = undefined;
  }

  /** 把消息回写成会话里的 `user/message`（仅供送达确认路径）。 */
  #echo(message: FakeMessage): void {
    const write = (): void => {
      this.session.append('user/message', {
        content: message.content,
        source: { kind: 'user' },
        role: 'user',
        id: message.id,
      });
    };
    // `echoDelayMs > 0` 时延后写：把确认窗口拉长，检验并发下不会误判「已确认」。
    if (this.echoDelayMs > 0) setTimeout(write, this.echoDelayMs);
    else write();
  }

  /** 内核投递原语：先 `agent/inbox/spliced`（`inserted` 是那条 user message），再 `user/message`。 */
  #splice(message: FakeMessage): void {
    this.session.append('agent/inbox/spliced', {
      target: 'next-turn',
      start: 0,
      inserted: [{ id: message.id, role: 'user', content: message.content }],
    });
    this.session.append('user/message', message);
  }

  followup(message: FakeMessage): void {
    this.messages.push(message);
    if (this.spliceIntoSession) this.#splice(message);
    else if (this.echoIntoSession) this.#echo(message);
  }

  steer(message: FakeMessage): void {
    this.steered.push(message);
    if (this.spliceIntoSession) this.#splice(message);
    else if (this.echoIntoSession) this.#echo(message);
  }

  /** 内核投递原语：排给下一个 pre-step 的上下文（change notice），不唤醒 driver。 */
  inject(message: FakeMessage): void {
    this.injected.push(message);
    if (this.spliceIntoSession) this.#splice(message);
    else if (this.echoIntoSession) this.#echo(message);
  }

  /** 假件永远「已经空闲」，被测的等待直接放行。 */
  async whenIdle(): Promise<void> {}

  /**
   * 直接同步跑掉维护作业（真宿主会排队调度）。
   *
   * `maintenanceGuard: true` 时按真内核语义做互斥：已在跑就直接抛，
   * 用例由此可以证明「同一 agent 上的维护作业不会重入」。
   */
  async runMaintenance<T>(job: () => T): Promise<T> {
    if (!this.maintenanceGuard) return job();
    if (this.busy) throw new Error('agent already has active work');
    this.busy = true;
    try {
      return await job();
    } finally {
      this.busy = false;
    }
  }
}

/**
 * 把桩件交给**期望真 `Agent`** 的被测 API。
 *
 * 放宽理由：本桩件只实现测试路径用到的 id/session/followup/steer/whenIdle/
 * runMaintenance（外加本仓自定义的 ctx）；真 Agent 的 options/model/inbox/status
 * 等不参与被测逻辑，不伪造。
 */
export function asAgent(agent: FakeAgent): any {
  return agent as unknown as any;
}
