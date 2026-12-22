export type UnitKind = 'day' | 'time';
export interface Lexeme {
    readonly forms: readonly string[];
    readonly value: number;
    readonly unitKind?: UnitKind;
}
export interface Lexicon {
    readonly day: readonly Lexeme[];
    readonly relPrefix: readonly Lexeme[];
    readonly units: readonly Lexeme[];
    readonly clockMarks: readonly string[];
}
export declare const ZH_GRAMMAR: {
    readonly clockMarks: readonly ["点", "點", "时", "時"];
    readonly minuteMarks: readonly ["分"];
    readonly monthMarks: readonly ["月"];
    readonly dayMarks: readonly ["日", "号"];
    readonly periods: ReadonlyArray<readonly [string, 0 | 1]>;
    readonly suffixAfter: readonly ["后", "後", "以后", "以後", "之后", "之後"];
    readonly half: readonly ["半"];
};
export declare const MERIDIEM: readonly Lexeme[];
export declare function lexiconIdFor(locale: string | undefined): string;
export declare function lexiconFor(locale: string | undefined): Lexicon;
export interface TimeWords {
    readonly day: ReadonlyArray<readonly [string, number]>;
    readonly unit: Readonly<Record<string, number>>;
}
export declare function wordsFor(locale: string | undefined): TimeWords;
export declare function normalizeNumber(raw: string): number | undefined;
