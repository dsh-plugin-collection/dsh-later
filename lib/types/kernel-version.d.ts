export declare const PLUGIN_KIND_RETIRED_SINCE = "0.1.7-rc.1";
export declare const KERNEL_VERSION_SPECIFIERS: readonly ["@deepseek-ai/dsh", "@deepseek-ai/dsh-schedule", "@deepseek-ai/dsh-llm", "@deepseek-ai/dsh-session"];
export interface KernelVersion {
    readonly version: string;
    readonly specifier: string;
}
export interface KernelVersionSources {
    resolve?: (specifier: string) => string;
    readFile?: (filePath: string) => string;
    specifiers?: readonly string[];
}
export declare function packageNameOf(specifier: string): string;
export declare function versionNearEntry(specifier: string, entry: string, readFile: (filePath: string) => string): string | undefined;
export declare function readKernelVersion(sources?: KernelVersionSources): KernelVersion | undefined;
export interface ParsedVersion {
    readonly major: number;
    readonly minor: number;
    readonly patch: number;
    readonly pre: readonly (string | number)[];
}
export declare function parseVersion(raw: string | undefined): ParsedVersion | undefined;
export declare function compareVersions(left: string | undefined, right: string | undefined): number | undefined;
export declare function versionAtLeast(raw: string | undefined, threshold: string): boolean | undefined;
