import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Session, SessionEventMap } from '@deepseek-ai/dsh-session';
import { ScheduleId } from '@deepseek-ai/dsh-schedule';
import type { ScheduleRecord } from '@deepseek-ai/dsh-schedule';
import type { UserScheduleCreateInput } from './prompt-limits.js';
import { foldUserState } from './user-folds.js';
export type ScheduleState = 'scheduled' | 'overdue';
export type ScheduleDeliveryMode = 'host';
export type ScheduleView = ScheduleRecord & {
    readonly state: ScheduleState;
    readonly deliveryMode: ScheduleDeliveryMode;
};
export type { ScheduleChange } from './schedule-compat.js';
export declare function scheduleViewCompat(record: ScheduleRecord, now: number): ScheduleView;
export type ScheduleRecordView = {
    readonly id: string;
    readonly kind: ScheduleRecord['kind'];
    readonly prompt: string;
    readonly after_seconds?: number;
    readonly every_seconds?: number;
    readonly scheduled_at: string;
    readonly state: 'scheduled' | 'overdue';
    readonly delivery_mode: 'session-local';
    readonly source: 'user-tool';
};
export declare function serializeScheduleView(view: ScheduleView): ScheduleRecordView;
export declare function runUserScheduleTransaction<T>(agent: Agent, operation: () => Promise<T>): Promise<T>;
export declare function flushSession(ctx: Context, session: Session): Promise<boolean>;
export type SessionChangePayload = SessionEventMap['schedule/change'];
export declare function compensateAppend(ctx: Context, session: Session, agent: Agent, events: readonly {
    readonly type: 'schedule/change';
    readonly data: SessionChangePayload;
}[], reason: string): void;
export declare function restoreEditedRecord(folded: ReturnType<typeof foldUserState>['folded'], existing: ScheduleRecord, now: number): ScheduleRecord | undefined;
export declare function buildScheduleRecord(input: UserScheduleCreateInput, id: ReturnType<typeof ScheduleId>, now: number): ScheduleRecord;
