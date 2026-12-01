import { Global, Module } from '@nestjs/common';
import { StorageController } from './storage.controller';
import { StorageService } from './storage.service';

/**
 * Global file storage: public uploads (served at /uploads) and private KYC documents
 * (served only through a signed, short-lived link). Every feature module injects
 * StorageService; no module needs to re-provide it.
 */
@Global()
@Module({
  controllers: [StorageController],
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
