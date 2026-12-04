import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session';
import type { ScheduleRecord } from '@deepseek-ai/dsh-schedule';
import type { UserScheduleDelivery } from './domain.js';
import type { HostText } from './locale-scope.js';
import type { UserScheduleError } from './user-errors.js';
export declare function foldScheduleEventsLikeUpstream(events: readonly SessionEvent[], inheritedEventCount?: number): {
    readonly active: readonly ScheduleRecord[];
    readonly seenIds: readonly string[];
};
export declare function foldOwnedIds(events: readonly SessionEvent[]): Set<string>;
export declare function foldOwnedDelivery(events: readonly SessionEvent[]): ReadonlyMap<string, UserScheduleDelivery>;
export interface UserFoldState {
    readonly folded: FoldedUserSchedules;
    readonly owned: ReadonlySet<string>;
    readonly delivery: ReadonlyMap<string, UserScheduleDelivery>;
}
export interface FoldedUserSchedules {
    readonly active: readonly ScheduleRecord[];
    readonly seenIds: ReadonlySet<string>;
}
export declare function foldUserState(session: Session): UserFoldState;
export declare function foldOrFail(agent: Agent, text: HostText): {
    readonly ok: true;
    readonly state: UserFoldState;
} | UserScheduleError;
