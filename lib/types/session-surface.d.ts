import type { Session, SessionEvent } from '@deepseek-ai/dsh-session';
export interface SessionLogSurface {
    readonly header?: {
        readonly seedLength?: unknown;
    } | undefined;
    readonly events?: readonly SessionEvent[] | undefined;
    readonly ownEvents?: (() => readonly SessionEvent[]) | undefined;
    readonly inheritedEventCount?: unknown;
    readonly seq?: unknown;
}
export declare function readOwnEvents(session: SessionLogSurface | Session): readonly SessionEvent[];
export declare function readInheritedEventCount(session: SessionLogSurface | Session): number;
export interface LogCursor {
    readonly offset: number;
    readonly tail: number;
}
export declare function readLogCursor(session: SessionLogSurface | Session): LogCursor;
export declare function readFoldInput(session: SessionLogSurface | Session): {
    events: readonly SessionEvent[];
    inheritedEventCount: number;
};
export declare function readEventAt(session: SessionLogSurface | Session, seq: number): SessionEvent | undefined;
export declare function detectSessionApi(session: SessionLogSurface | Session): 'own-events' | 'legacy-events';
export interface AgentRegistrySurface<A> {
    readonly roots?: (() => readonly A[]) | undefined;
    readonly list?: (() => readonly A[]) | undefined;
}
export declare function readDelegationDepth(agent: unknown): number;
export declare function isRootAgentShape(agent: unknown): boolean;
export declare function isRootAgent<A>(agents: AgentRegistrySurface<A> | undefined, agent: A): boolean;
export declare function liveRootAgents<A>(agents: AgentRegistrySurface<A> | undefined): readonly A[];
