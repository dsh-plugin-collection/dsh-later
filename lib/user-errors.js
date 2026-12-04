import { ScheduleInputError } from '@deepseek-ai/dsh-schedule';
import { currentLocale } from './locale-scope.js';
import { hostDictFor, hostFormat } from './locales/host.js';
export function isValidScheduleId(id) {
    return typeof id === 'string' && id.length > 0 && id.trim() === id;
}
export function hostT() {
    return hostDictFor(currentLocale());
}
export function hostTf(key, params) {
    return hostFormat(hostT()[key], params);
}
export function internalError(text) {
    return { ok: false, code: 'internal_error', message: (text?.dict ?? hostT()).errToolInternalFailed };
}
export function persistenceError(text) {
    return {
        ok: false,
        code: 'persistence_uncertain',
        message: (text?.dict ?? hostT()).errToolPersistenceUnconfirmed,
    };
}
const INPUT_ERROR_KEY = {
    invalid_prompt: 'errEmptyPrompt',
    invalid_selector: 'errInvalidSelector',
    invalid_time_zone: 'errToolTimeZoneInvalid',
    not_future: 'errNotFuture',
    time_out_of_range: 'errTimeOutOfRange',
    frequency_too_high: 'errFrequencyTooHigh',
    invalid_rule: 'errInvalidRule',
    subagent_session: 'errSubagentSession',
    schedule_not_found: 'errScheduleNotFound',
    already_overdue: 'errAlreadyOverdue',
    unsupported_kind: 'errUnsupportedKind',
    not_paused: 'errNotPaused',
};
export function toInputError(error, text) {
    if (error instanceof ScheduleInputError) {
        const key = INPUT_ERROR_KEY[error.code];
        if (key !== undefined) {
            return { ok: false, code: error.code, message: (text?.dict ?? hostT())[key] };
        }
        return { ok: false, code: error.code, message: error.message };
    }
    return internalError(text);
}
