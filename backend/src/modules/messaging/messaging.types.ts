import { ActorType } from '../../common/auth/actor.types';

export interface SmsJob {
  phone: string;
  message: string;
  /** Template key for the SmsLog (otp_verification, vendor_approved, ...). */
  purpose: string;
}

export interface PushJob {
  /** Send to a specific device token OR a topic. */
  token?: string;
  topic?: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  /** For logging/audit: which actor this push is for. */
  actorType?: ActorType;
  actorId?: number;
}

export interface EmailJob {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface SmsProvider {
  send(job: SmsJob): Promise<{ providerMessageId?: string }>;
}

export interface PushProvider {
  send(job: PushJob): Promise<{ providerMessageId?: string }>;
}

export interface EmailProvider {
  send(job: EmailJob): Promise<void>;
}

export const SMS_PROVIDER = 'SMS_PROVIDER';
export const PUSH_PROVIDER = 'PUSH_PROVIDER';
export const EMAIL_PROVIDER = 'EMAIL_PROVIDER';
