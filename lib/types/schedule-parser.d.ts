import type { TextLocale } from './time-utils.js';
import { hostDictFor } from './strings.js';
import type { PromptLimits } from './user-tools.js';
import type { HostUIKey } from './locales/host.js';
import { currentLocale, enterLocale, resetLocaleScopeForTest } from './locale-scope.js';
export declare const currentCommandLocale: typeof currentLocale;
export declare const enterCommandLocale: typeof enterLocale;
export declare const resetCommandLocaleForTest: typeof resetLocaleScopeForTest;
export declare function activeLocale(): TextLocale;
export declare function tr(): ReturnType<typeof hostDictFor>;
export declare function tf(key: HostUIKey, params?: Record<string, string | number>): string;
export type ParsedScheduleSpec = {
    ok: true;
    kind: 'after';
    afterSeconds: number;
} | {
    ok: true;
    kind: 'at';
    at: {
        date: string;
        time: string;
        time_zone: string;
    };
    epoch: number;
} | {
    ok: false;
    error: string;
};
export type ParsedScheduleInput = {
    ok: true;
    target: ResolvedTarget;
    targets: readonly ResolvedTarget[];
    content: string;
} | {
    ok: false;
    error: string;
};
export interface ScheduleSyntaxOptions {
    readonly advancedSyntax?: boolean;
    readonly locale?: string;
}
export declare const MAX_OCCURRENCES = 10;
export declare const MIN_OCCURRENCE_INTERVAL_SECONDS = 60;
type ResolvedTarget = {
    kind: 'after';
    afterSeconds: number;
} | {
    kind: 'at';
    at: {
        date: string;
        time: string;
        time_zone: string;
    };
    epoch: number;
};
export declare function parseScheduleInput(raw: string, now: number, timeZone: string, limits?: PromptLimits, options?: ScheduleSyntaxOptions): ParsedScheduleInput;
export declare function parseScheduleSpec(spec: string, now: number, timeZone: string): ParsedScheduleSpec;
export {};
