import type { Session } from '@deepseek-ai/dsh-session';
import type { UserMessage } from '@deepseek-ai/dsh-llm';
export type DeliveryMode = 'followup' | 'steer';
export type DeliveryVerdict = 'delivered' | 'queued' | 'unconfirmed';
export declare const DELIVERY_CONFIRM_TIMEOUT_MS = 2000;
export declare function hasMessageInLog(session: Session, messageId: string): boolean;
export declare function classifyDelivery(session: Session, messageId: string): DeliveryVerdict;
export declare function confirmDelivery(session: Session, messageId: string, timeoutMs?: number): Promise<DeliveryVerdict>;
export declare function messageIdOf(message: UserMessage): string;
