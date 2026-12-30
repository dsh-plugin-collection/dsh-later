export declare const LATER_SOURCE_VERSION = 1;
export type LaterDeliveryKind = 'one-shot' | 'every';
export interface LaterUserMessageMarker {
    readonly v: number;
    readonly delivery: LaterDeliveryKind;
    readonly count: number;
}
export interface LaterUserSource {
    readonly kind: 'user';
    readonly later: LaterUserMessageMarker;
}
export declare function laterUserSource(input: {
    readonly delivery: LaterDeliveryKind;
    readonly count: number;
}): LaterUserSource;
export declare function readLaterMarker(source: unknown): LaterUserMessageMarker | undefined;
export declare const LATER_REMINDER_VERSION = 1;
export interface LaterReminderMarker {
    readonly v: number;
    readonly prompt?: string;
}
export declare function withLaterReminderMarker<T extends Record<string, unknown>>(base: T, options?: {
    readonly prompt?: string;
}): T & {
    readonly laterReminder: LaterReminderMarker;
};
export declare function readLaterReminderMarker(source: unknown): LaterReminderMarker | undefined;
