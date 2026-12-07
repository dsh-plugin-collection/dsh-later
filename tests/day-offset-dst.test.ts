/**
 * 「今天/明天/后天/大后天」与「只写时刻的顺延」必须走**日历加法**，不是 `now + n*24h`。
 *
 * ## 这条在防什么
 *
 * 旧实现两处都是 `localFieldsOf(now + n * 24 * 3600 * 1000, tz)`，即把「N 天后」
 * 理解成「N*24 小时后」。在没有夏令时的时区（Asia/Shanghai）两者恰好相同，
 * 于是所有既有用例都是绿的、问题也一直没暴露。
 *
 * 但现实里一天不总是 24 小时：
 *  - 春季前拨那天只有 **23** 小时（America/Los_Angeles 的 2026-03-08 是 02:00→03:00）；
 *  - 秋季回拨那天有 **25** 小时。
 *
 * 于是在春令时前夜（当地 3/7 23:30）写「明天9点」，`now + 1*86400s` 已经落在 3/8 23:30
 * ⇒ 读出的本地日期是 **3/8** —— 但这次减法少算了一小时，实际落到了 3/9，于是
 * 「明天」被排成了**后天**。同一处错误在「只写时刻」的顺延循环里更隐蔽：23:59 写
 * `00:30`，用户期望的是半小时后（次日 00:30），拿到的是**再下一天** 00:30。
 *
 * 判据不看实现细节，只看**用户拿到的日期对不对**：用该时区的本地日期来断言，
 * 而不是断言内部用了哪个函数。这样以后换实现（比如换成 Temporal）这条仍然有效。
 * @module tests/day-offset-dst
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput } from '../lib/commands.js';
import { existsSync } from 'node:fs';
import { compileClientModule, findNode, makeHostRequire } from './helpers/settings-render-harness.ts';

const LA = 'America/Los_Angeles';

/** esbuild 不在时跳过真渲染那一条（本机与 CI 装了 devDependencies 就跑）。 */
const skip = existsSync(new URL('../node_modules/esbuild', import.meta.url).pathname)
  ? false
  : 'node_modules/esbuild 不在';

/** 某时区某 epoch 的本地日期（`YYYY-MM-DD`），用于断言「用户看到的是哪一天」。 */
function localDate(epoch: any, timeZone: any) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US-u-ca-iso8601-nu-latn', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(epoch)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** 解析一句时间 + 内容，成功则返回首个目标的本地日期；失败抛出（带原回执）。 */
function firstDateOf(spec: any, now: any, timeZone: any) {
  const result = parseScheduleInput(`${spec} 开会`, now, timeZone);
  assert.equal(result.ok, true, `「${spec}」应当解析成功，实际：${result.ok ? '' : result.error}`);
  return localDate((result as any).targets[0].epoch, timeZone);
}

// 春令时前夜：本地 2026-03-07 23:30（PST）。次日只有 23 小时。
const SPRING_EVE = Date.parse('2026-03-08T07:30:00.000Z');

test('日偏移：春令时前夜写「明天」，落在次日本地日期（不是后天）', () => {
  assert.equal(localDate(SPRING_EVE, LA), '2026-03-07', '前置：夹具时刻应落在 3/7');
  // 次日本地日期是 3/8（那天只有 23 小时）——旧实现给出 2026-03-09。
  assert.equal(firstDateOf('明天9点', SPRING_EVE, LA), '2026-03-08');
  assert.equal(firstDateOf('后天9点', SPRING_EVE, LA), '2026-03-09');
  assert.equal(firstDateOf('大后天9点', SPRING_EVE, LA), '2026-03-10');
});

test('日偏移：春令时前夜写「今天」，今天的那一天不变', () => {
  // 23:30 写「今天」当天已过的时刻 → 明确拒绝（既有语义），但拒绝理由不能是「跨日」
  const result = parseScheduleInput('今天8点 开会', SPRING_EVE, LA);
  assert.equal(result.ok, false, '今天 8 点已经过去，应当拒绝');
  assert.match(result.error, /已过去/, `应是「已过去」而不是日期算错：${result.error}`);
});

test('顺延：23:59 写「00:30」落到次日本地日期，不是再下一天', () => {
  // 本地 2026-03-07 23:59（PST）。旧实现：+24h 后读到 3/9，于是给出 3/9 00:30。
  const lateNight = Date.parse('2026-03-08T07:59:00.000Z');
  assert.equal(localDate(lateNight, LA), '2026-03-07', '前置：夹具时刻应落在 3/7');
  assert.equal(firstDateOf('00:30', lateNight, LA), '2026-03-08');
});

test('顺延：春令时前夜写「9点」按顺延规则落在次日（当日 9 点已过）', () => {
  assert.equal(firstDateOf('9点', SPRING_EVE, LA), '2026-03-08');
});

test('回归：无夏令时的时区（Asia/Shanghai）逐条不变', () => {
  const now = Date.parse('2026-10-13T06:00:00.000Z'); // 上海 14:00
  assert.equal(firstDateOf('明天9点', now, 'Asia/Shanghai'), '2026-10-14');
  assert.equal(firstDateOf('后天9点', now, 'Asia/Shanghai'), '2026-10-15');
  assert.equal(firstDateOf('大后天9点', now, 'Asia/Shanghai'), '2026-10-16');
  // 14:00 已经过了 9 点 → 顺延到明天。
  assert.equal(firstDateOf('9点', now, 'Asia/Shanghai'), '2026-10-14');
});

test('回归：秋季回拨日（25 小时）也不偏移', () => {
  // 本地 2026-10-31 23:30（PDT）。11/1 回拨，那天 25 小时。
  const fallEve = Date.parse('2026-11-01T06:30:00.000Z');
  assert.equal(localDate(fallEve, LA), '2026-10-31', '前置：夹具时刻应落在 10/31');
  assert.equal(firstDateOf('明天9点', fallEve, LA), '2026-11-01');
  assert.equal(firstDateOf('后天9点', fallEve, LA), '2026-11-02');
});

/**
 * 面板芯片与解析器必须用**同一个**「第 N 天」算法。
 *
 * 为什么单独一条：面板的「明天 09:00」芯片（`SchedPanel.tsx` 的 `atOnDay`）曾有自己一份
 * `now + n*24h`。解析器改对了、面板没改，用户会看到两个入口给出不同的日期——而这种
 * 不一致比两边都错更难发现（各自都"看起来对"）。
 *
 * ## 判据为什么从「读源码找 `addLocalDays`」改成「真的点一次芯片」
 *
 * 原判据是 `readFileSync('SchedPanel.tsx')` + 两条正则：不许出现
 * `dayOffset * 24 * 3600`，必须出现 `addLocalDays(`。它钉住的是**实现选用了哪个工具**，
 * 而不是**用户拿到的日期**：换成 `new Date(date + n*86400000)` 这种同样错误但正则认不出的
 * 写法，或者把 `addLocalDays` 改名成 `shiftLocalDate`，断言立刻红（前者该红、后者不该）。
 * 更根本的是——它证明不了「面板算出来的日期对不对」，只证明「源码里有没有某个词」。
 *
 * 现在起一份真渲染：esbuild 现场编译 `SchedPanel.tsx`，mini React 渲染，把时钟冻在春令时
 * 前夜，点「明天 09:00」芯片再点确认，读 `onCreate` 收到的 `at.date`。判据与上面解析器那
 * 几条完全同口径：**用户最终被排到哪一天**。这样 DST 边界的两侧（春令时 23 小时、秋季
 * 回拨 25 小时）都在同一个判据下，不再需要一份「源码里出现过什么函数名」的代理指标。
 */
test('面板的「明天」芯片落在次日本地日期（真渲染，不是读源码）', { skip }, async () => {
  const hostRequire = makeHostRequire();
  const panelMod = await compileClientModule('client/components/SchedPanel.tsx', hostRequire);
  const react = hostRequire('react');

  /**
   * 在指定时刻渲染面板、点「明天」芯片、点确认，返回它交给宿主的目标。
   *
   * `SchedPanel` 里有一枚每秒 tick 的 `useNow`，mini React 的 effect 会真的把
   * `setInterval` 挂到进程上——本测只关心日期，换掉定时器免得进程退不出去。
   */
  async function tomorrowTargetAt(nowEpoch: number) {
    const realNow = Date.now;
    const realSetInterval = globalThis.setInterval;
    const realClearInterval = globalThis.clearInterval;
    Date.now = () => nowEpoch;
    globalThis.setInterval = (() => 0) as unknown as typeof setInterval;
    globalThis.clearInterval = (() => undefined) as unknown as typeof clearInterval;
    try {
      const created: Array<{ at?: { date?: string; time?: string; time_zone?: string } }> = [];
      const t = new Proxy({}, { get: (_target, key) => String(key) });
      const view = (react as any).__mount(
        (react as any).createElement((panelMod as any).SchedPanel, {
          defaultPrompt: '开会',
          schedules: [],
          timeZone: LA,
          busy: false,
          t,
          lang: 'zh',
          onClose: () => undefined,
          onCreate: async (payload: { at?: { date?: string } }) => {
            created.push(payload);
          },
          onDelete: () => undefined,
          bottom: 40,
          smartWindow: { workStart: '09:00', workEnd: '18:00', lunchStart: '12:00', lunchEnd: '14:00', eveningEnd: '22:00' },
        }),
      );
      // 芯片文案的前缀是字典里的 `tomorrow`；本测把 t 换成「键名即文案」，
      // 所以直接找那一枚标签以 tomorrow 开头的芯片。
      const chips: any[] = [];
      const walk = (node: any): void => {
        if (node === null || typeof node !== 'object') return;
        if (String(node.props?.className ?? '').includes('ss-quick-chip')) chips.push(node);
        for (const child of node.children ?? []) walk(child);
      };
      walk(view.tree);
      const chip = chips.find((node) => String(node.children?.[0] ?? '').startsWith('tomorrow'));
      assert.ok(chip !== undefined, '面板应渲染「明天」芯片');
      chip.props.onClick();
      const confirm = findNode(view.tree, (node: any) => node.props?.className === 'ss-confirm');
      assert.ok(confirm !== null, '面板应渲染确认按钮');
      (confirm as any).props.onClick();
      await new Promise((resolve) => setTimeout(resolve, 0));
      return created[0]?.at;
    } finally {
      Date.now = realNow;
      globalThis.setInterval = realSetInterval;
      globalThis.clearInterval = realClearInterval;
    }
  }

  // 春令时前夜（本地 2026-03-07 23:30 PST）：那天只有 23 小时，
  // `now + 24h` 会把「明天」算成 3/9。
  const springEve = Date.parse('2026-03-08T07:30:00.000Z');
  const spring = await tomorrowTargetAt(springEve);
  assert.equal(spring?.date, '2026-03-08', `春令时前夜点「明天」应排到 3/8，实际 ${spring?.date}（= 又算成后天了）`);
  assert.equal(spring?.time, '09:00:00', '时刻应是 workStart 且已补齐秒（面板与守门人共用同一份文法）');
  assert.equal(spring?.time_zone, LA);

  // 秋季回拨日（25 小时）同理：前夜写「明天」必须落在 11/1，不是 11/2。
  const fallEve = Date.parse('2026-11-01T06:30:00.000Z');
  const fall = await tomorrowTargetAt(fallEve);
  assert.equal(fall?.date, '2026-11-01', `回拨日前夜点「明天」应排到 11/1，实际 ${fall?.date}`);
});
