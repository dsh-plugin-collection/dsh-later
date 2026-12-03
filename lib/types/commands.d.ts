import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { CommandDefinition } from '@deepseek-ai/dsh-commands';
export { MAX_OCCURRENCES, MIN_OCCURRENCE_INTERVAL_SECONDS, currentCommandLocale, enterCommandLocale, parseScheduleInput, parseScheduleSpec, resetCommandLocaleForTest, } from './schedule-parser.js';
export type { ParsedScheduleInput, ParsedScheduleSpec, ScheduleSyntaxOptions } from './schedule-parser.js';
export type UserChangeNotifier = (agent: Agent) => boolean;
export type UserSteerHandler = (agent: Agent, id: string) => Promise<{
    readonly ok: true;
    readonly id: string;
    readonly steered: true;
} | {
    readonly ok: false;
    readonly code: string;
    readonly message: string;
}>;
export declare function coercePayload(rawInput: string): {
    ok: true;
    value: unknown;
} | {
    ok: false;
    text: string;
};
export declare function userScheduleCommands(ctx: Context, getSettings?: number | (() => number) | (() => {
    maxSchedules: number;
    allowLongPrompts?: boolean;
    maxPromptChars?: number;
    advancedSyntax?: boolean;
}), onUserChange?: UserChangeNotifier, onUserSteer?: UserSteerHandler, getLocale?: () => string | undefined): CommandDefinition[];
export declare function registerUserScheduleCommands(ctx: Context, getSettings?: number | (() => number) | (() => {
    maxSchedules: number;
    allowLongPrompts?: boolean;
    maxPromptChars?: number;
    advancedSyntax?: boolean;
}), onUserChange?: UserChangeNotifier, onUserSteer?: UserSteerHandler, getLocale?: () => string | undefined): () => void;
