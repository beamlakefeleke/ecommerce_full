import { Global, Module } from '@nestjs/common';
import { SettingsService } from './settings.service';

/**
 * Global reader/writer for admin platform settings (business_settings). Injected by
 * dispatch, order delay checks, the admin settings module, etc.
 */
@Global()
@Module({
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
