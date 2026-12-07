import type { HostText } from './locale-scope.js';
import { hostDictFor } from './locales/host.js';
import type { HostUIKey } from './locales/host.js';
export declare function isValidScheduleId(id: unknown): id is string;
export declare function hostT(): ReturnType<typeof hostDictFor>;
export declare function hostTf(key: HostUIKey, params: Record<string, string | number>): string;
export type UserScheduleErrorCode = 'invalid_prompt' | 'invalid_selector' | 'invalid_time_zone' | 'not_future' | 'time_out_of_range' | 'frequency_too_high' | 'invalid_rule' | 'subagent_session' | 'schedule_not_found' | 'already_overdue' | 'quota_exceeded' | 'persistence_uncertain' | 'unsupported_kind' | 'not_paused' | 'internal_error';
export interface UserScheduleError {
    readonly ok: false;
    readonly code: UserScheduleErrorCode;
    readonly message: string;
}
export declare function internalError(text?: HostText): UserScheduleError;
export declare function persistenceError(text?: HostText): UserScheduleError;
export declare function toInputError(error: unknown, text?: HostText): UserScheduleError;
