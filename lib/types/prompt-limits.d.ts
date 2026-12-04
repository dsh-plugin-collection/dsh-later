import type { UserScheduleError } from './user-errors.js';
export declare const DEFAULT_MAX_PROMPT_CHARS = 1000;
export interface PromptLimits {
    readonly allowLong: boolean;
    readonly maxChars: number;
}
export declare function resolvePromptLimits(settings: {
    readonly allowLongPrompts?: boolean;
    readonly maxPromptChars?: number;
} | undefined): PromptLimits;
export declare function validatePrompt(raw: unknown, limits: PromptLimits): {
    ok: true;
    value: string;
} | UserScheduleError;
export interface UserScheduleCreateInput {
    readonly prompt: string;
    readonly time_zone: string;
    readonly after_seconds?: number;
    readonly at?: string | {
        readonly date: string;
        readonly time: string;
        readonly time_zone: string;
    };
    readonly every_seconds?: number;
}
export declare function validateCreateInput(input: unknown, limits?: PromptLimits): {
    ok: true;
    value: UserScheduleCreateInput;
} | UserScheduleError;
export declare function isValidIanaZone(value: string): boolean;
