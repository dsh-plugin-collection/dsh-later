export interface AtTargetSpec {
    kind: 'at';
    date?: string;
    month?: number;
    day?: number;
    year?: number;
    dayOffset?: number;
    hour: number;
    minute: number;
}
export type ChainStep = {
    kind: 'at';
    target: AtTargetSpec;
} | {
    kind: 'duration';
    days: number;
    seconds: number;
};
export type Target = {
    kind: 'after';
    afterSeconds: number;
} | {
    kind: 'repeats';
    baseSeconds: number;
    count: number;
} | {
    kind: 'sequence';
    segments: readonly number[];
} | {
    kind: 'chain';
    anchor: AtTargetSpec;
    steps: readonly ChainStep[];
} | AtTargetSpec;
export type TimeMatch = {
    ok: 'match';
    consumed: number;
    residual: boolean;
    target: Target;
} | {
    ok: 'conflict';
    consumed: number;
    residual: boolean;
};
export interface MatchText {
    readonly text: string;
    rawSlice(normEnd: number): string;
}
export declare function normalizeForMatch(raw: string): MatchText;
export declare function matchTimeExpr(text: string, locale: string | undefined): TimeMatch | undefined;
