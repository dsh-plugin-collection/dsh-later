export declare const KERNEL_GENERATIONS: readonly [{
    readonly id: "0.1.2-rc.1";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.1.5-rc.3";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.1.7-rc.1";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.1.7-rc.2";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.2.0-rc.2";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.2.1-rc.2";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.2.1-rc.3";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.2.1-rc.4";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.2.2-alpha.2";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.2.2-alpha.3";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.2.2-rc.1";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.2.2-rc.2";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.2.2-rc.3";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.2.2-rc.4";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.2.2-rc.5";
    readonly sessionApi: "own-events";
}, {
    readonly id: "0.3.0-rc.1";
    readonly sessionApi: "own-events";
    readonly ceiling: "0.5.0-0";
}, {
    readonly id: "0.3.0-rc.2";
    readonly sessionApi: "own-events";
    readonly ceiling: "0.5.0-0";
}, {
    readonly id: "0.3.0-rc.3";
    readonly sessionApi: "own-events";
    readonly ceiling: "0.5.0-0";
}, {
    readonly id: "0.3.0-rc.4";
    readonly sessionApi: "own-events";
    readonly ceiling: "0.5.0-0";
}, {
    readonly id: "0.3.0-rc.5";
    readonly sessionApi: "own-events";
    readonly ceiling: "0.5.0-0";
}, {
    readonly id: "0.4.0-alpha.1";
    readonly sessionApi: "own-events";
    readonly ceiling: "0.5.0-0";
}, {
    readonly id: "0.4.0-alpha.3";
    readonly sessionApi: "own-events";
    readonly ceiling: "0.5.0-0";
}, {
    readonly id: "0.4.0-rc.1";
    readonly sessionApi: "own-events";
    readonly ceiling: "0.5.0-0";
}, {
    readonly id: "0.4.0-rc.2";
    readonly sessionApi: "own-events";
    readonly ceiling: "0.5.0-0";
}, {
    readonly id: "0.4.1-alpha.1";
    readonly sessionApi: "own-events";
    readonly ceiling: "0.5.0-0";
}];
export declare const KERNEL_SCOPED_PACKAGES: readonly ["@deepseek-ai/dsh-agent", "@deepseek-ai/dsh-commands", "@deepseek-ai/dsh-llm", "@deepseek-ai/dsh-schedule", "@deepseek-ai/dsh-session", "@deepseek-ai/dsh-session-projection", "@deepseek-ai/dsh-settings", "@deepseek-ai/dsh-tools"];
export declare function genPeerRange(id: string): string;
export declare function peerRangeFor(packageName: string): string;
export declare function peerMatrixEntries(): ReadonlyArray<{
    packageName: string;
    range: string;
}>;
export declare function enginesDshRange(): string;
