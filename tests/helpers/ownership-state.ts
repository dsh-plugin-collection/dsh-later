/**
 * 测试辅助：把所有权 sidecar 指到一次性临时目录，并提供标记/清空工具。
 *
 * **导入即生效**：本模块在加载时就把状态目录指向临时目录，因此任何
 * `import … from './helpers/ownership-state.ts'` 的测试文件都不可能写到
 * `~/.dsh/plugin-state/later`。
 *
 * 历史教训：此前要求调用方在导入 lib **之前**手动调用 `freshOwnershipDir()`，
 * 但 ESM 的 import 会被提升——该约束在语法上就无法满足。结果是 15 个测试里
 * 有 11 个实际写进了**真实用户目录**，并让断言因残留状态而互相干扰
 * （P0-1 两条在单独运行时通过、在整文件运行时失败）。
 *
 * `freshOwnershipDir()` 仍保留，用于需要在单个测试内**再次**重置目录的场景。
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { UserScheduleDelivery } from '../../src/domain.ts';
// 指向 **lib 产物**而不是 `src/`：`src/` 与 `lib/` 是两份独立模块。若测试夹具从 `src/`
// 导入、而被测代码从 `lib/` 导入，`resetCacheForTests()` 清的是**另一份**模块级缓存，
// 残留状态就会跨用例串味（实测让 20 余条断言红）。测试要测的就是产物，所以 import
// 必须留在 `lib/`；这里的声明缺口（`.d.ts` 在 `lib/types/` 而不在旁边）属已知的
// TS7016，按约定交给 `tsconfig` 层的 `allowJs` 方案处理，不在 tests 里绕。
import { recordOwnership, resetCacheForTests } from '../../lib/ownership-store.js';

/** 本进程当前持有的状态目录；换新时旧的立即删除。 */
let currentDir: string | null = null;

function dropCurrentDir() {
  if (!currentDir) return;
  rmSync(currentDir, { recursive: true, force: true });
  currentDir = null;
}

/** 新建一次性状态目录并让插件指向它；返回目录路径。 */
export function freshOwnershipDir() {
  dropCurrentDir();
  const dir = mkdtempSync(join(tmpdir(), 'sched-ownership-'));
  currentDir = dir;
  process.env.DSH_LATER_STATE_DIR = dir;
  resetCacheForTests();
  return dir;
}

// 退出时回收（含异常退出）。此前这里只建不删：跑一轮测试留下十几个，
// 11-11 到 11-26 两周就在 /tmp 攒出 5 万个 sched-ownership-* 目录。
process.on('exit', dropCurrentDir);

// 导入即隔离：先于任何被测模块的实际调用发生。
freshOwnershipDir();

/** 在当前状态目录里标记一条用户所有权（等价于旧版写入伴生事件）。 */
export function markOwnership(
  sessionId: string,
  id: string,
  delivery: UserScheduleDelivery = 'context',
): void {
  recordOwnership(sessionId, id, delivery);
}
