import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MessagingService } from './messaging.service';
import { MessagingWorker } from './messaging.worker';
import {
  EMAIL_PROVIDER,
  PUSH_PROVIDER,
  SMS_PROVIDER,
} from './messaging.types';
import {
  AfroMessageProvider,
  LogSmsProvider,
} from './providers/afromessage.provider';
import { FcmProvider, LogPushProvider } from './providers/fcm.provider';
import { LogEmailProvider } from './providers/email.provider';

/**
 * Outbound messaging (SMS via AfroMessage, push via FCM, email). The concrete provider is
 * chosen from config at boot: when the driver is not configured (or credentials are
 * missing) the log driver is used, so the app runs in dev without any provider set up.
 *
 * Global so every feature (auth OTP, approvals, order events, dispatch) can inject
 * MessagingService without importing this module.
 */
@Global()
@Module({
  providers: [
    MessagingService,
    MessagingWorker,
    AfroMessageProvider,
    LogSmsProvider,
    FcmProvider,
    LogPushProvider,
    LogEmailProvider,
    {
      provide: SMS_PROVIDER,
      inject: [ConfigService, AfroMessageProvider, LogSmsProvider],
      useFactory: (
        config: ConfigService,
        afro: AfroMessageProvider,
        log: LogSmsProvider,
      ) => {
        const driver = config.get<string>('sms.driver');
        const token = config.get<string>('sms.afroMessage.token');
        return driver === 'afromessage' && token ? afro : log;
      },
    },
    {
      provide: PUSH_PROVIDER,
      inject: [ConfigService, FcmProvider, LogPushProvider],
      useFactory: (
        config: ConfigService,
        fcm: FcmProvider,
        log: LogPushProvider,
      ) => {
        const driver = config.get<string>('push.driver');
        const path = config.get<string>('push.fcm.serviceAccountPath');
        return driver === 'fcm' && path ? fcm : log;
      },
    },
    {
      provide: EMAIL_PROVIDER,
      useClass: LogEmailProvider,
    },
  ],
  exports: [MessagingService],
})
export class MessagingModule {}
