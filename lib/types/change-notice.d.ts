import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
export type ScheduleChangeKind = 'created' | 'updated' | 'paused' | 'resumed' | 'deleted';
export interface ScheduleChangeNotice {
    readonly kind: ScheduleChangeKind;
    readonly id: string;
    readonly prompt?: string;
    readonly scheduledAt?: string;
}
export declare function buildScheduleChangeText(notice: ScheduleChangeNotice): string;
export declare function notifyScheduleChange(agent: Agent, ctx: Context, notice: ScheduleChangeNotice): Promise<void>;
