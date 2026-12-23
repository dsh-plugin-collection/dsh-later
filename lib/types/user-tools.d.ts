import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ScheduleRecord } from '@deepseek-ai/dsh-schedule';
import type { UserScheduleDelivery } from './domain.js';
import type { ScheduledAttachment } from './ownership-store.js';
import { currentLocale, enterLocale, hostTextFor, resetLocaleScopeForTest } from './locale-scope.js';
import type { HostText } from './locale-scope.js';
import type { PromptLimits } from './prompt-limits.js';
import type { UserScheduleError } from './user-errors.js';
import type { ScheduleRecordView } from './user-persistence.js';
export { DEFAULT_MAX_PROMPT_CHARS, isValidIanaZone, resolvePromptLimits, validateCreateInput, validatePrompt, } from './prompt-limits.js';
export type { PromptLimits, UserScheduleCreateInput } from './prompt-limits.js';
export { internalError, isValidScheduleId, persistenceError, toInputError, } from './user-errors.js';
export type { UserScheduleError, UserScheduleErrorCode } from './user-errors.js';
export { foldOrFail, foldOwnedDelivery, foldOwnedIds, foldScheduleEventsLikeUpstream, foldUserState, } from './user-folds.js';
export type { FoldedUserSchedules, UserFoldState } from './user-folds.js';
export { runUserScheduleTransaction, serializeScheduleView } from './user-persistence.js';
export type { ScheduleRecordView } from './user-persistence.js';
export declare const DEFAULT_MAX_SCHEDULES = 100;
export type UserScheduleResult<TSuccess> = TSuccess | UserScheduleError;
export type UserScheduleCreateResult = UserScheduleResult<ScheduleRecordView & {
    readonly ok: true;
}>;
export type UserScheduleListResult = UserScheduleResult<{
    readonly ok: true;
    readonly schedules: readonly ScheduleRecordView[];
}>;
export type UserScheduleDeleteResult = UserScheduleResult<{
    readonly ok: true;
    readonly id: string;
    readonly deleted: true;
    readonly schedule_id?: string;
    readonly prompt?: string;
    readonly scheduled_at?: string;
} | {
    readonly ok: true;
    readonly id: string;
    readonly deleted: false;
    readonly code: 'schedule_not_found';
}>;
export type UserSchedulePauseResult = UserScheduleResult<{
    readonly ok: true;
    readonly uid: string;
    readonly schedule_id: string;
    readonly remaining_seconds: number;
    readonly scheduled_at: string;
    readonly prompt?: string;
}>;
export type UserScheduleResumeResult = UserScheduleResult<{
    readonly ok: true;
    readonly uid: string;
    readonly schedule_id: string;
    readonly remaining_seconds: number;
    readonly prompt?: string;
}>;
export declare const currentHostLocale: typeof currentLocale;
export declare const enterHostLocale: typeof enterLocale;
export declare const resetHostLocaleForTest: typeof resetLocaleScopeForTest;
export { hostTextFor };
export type { HostText };
export declare function withHostLocale<T>(locale: string | undefined, body: (text: HostText) => Promise<T>): Promise<T>;
export type ScheduleState = 'scheduled' | 'overdue';
export type ScheduleDeliveryMode = 'host';
export type ScheduleView = ScheduleRecord & {
    readonly state: ScheduleState;
    readonly deliveryMode: ScheduleDeliveryMode;
};
export type { ScheduleChange } from './schedule-compat.js';
export interface UserScheduleCreateOptions {
    readonly trustedDelivery?: UserScheduleDelivery;
    readonly attachments?: readonly ScheduledAttachment[];
    readonly locale?: string;
}
export declare function userScheduleCreate(input: unknown, agent: Agent, ctx: Context, maxSchedules?: number, options?: UserScheduleCreateOptions, limits?: PromptLimits): Promise<UserScheduleCreateResult>;
export declare function userScheduleList(agent: Agent, locale?: string): Promise<UserScheduleListResult>;
export declare function userScheduleDelete(id: unknown, agent: Agent, ctx: Context, locale?: string): Promise<UserScheduleDeleteResult>;
export declare function userScheduleEditPrompt(id: unknown, newPrompt: unknown, agent: Agent, ctx: Context, limits?: PromptLimits, locale?: string): Promise<UserScheduleCreateResult | UserScheduleError>;
export declare function userSchedulePause(id: unknown, agent: Agent, ctx: Context, locale?: string): Promise<UserSchedulePauseResult>;
export declare function userScheduleResume(uid: unknown, agent: Agent, ctx: Context, maxSchedules?: number, locale?: string): Promise<UserScheduleResumeResult>;
