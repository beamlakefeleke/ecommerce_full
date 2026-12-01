import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { RedisService } from '../../../core/redis/redis.service';
import { SettingsService } from '../../../core/settings/settings.service';
import { AdminAuditService } from './admin-audit.service';

/**
 * Admin settings: business settings (dispatch, driver, order, referral, tax), the public
 * app config (GET /config), HTML pages, order reasons, offline payment methods, and app
 * versions. Writing a business setting invalidates its cache; writing app config clears
 * the config cache so the next GET /config rebuilds.
 */
@Injectable()
export class AdminSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly settings: SettingsService,
    private readonly audit: AdminAuditService,
  ) {}

  // ---- business settings ----

  async listBusinessSettings(group?: string): Promise<unknown[]> {
    const rows = await this.prisma.businessSetting.findMany({
      where: group ? { group } : {},
      orderBy: [{ group: 'asc' }, { key: 'asc' }],
    });
    return rows.map((s) => ({
      key: s.key,
      group: s.group,
      value: s.value,
      is_public: s.isPublic,
      description: s.description,
    }));
  }

  async setBusinessSetting(
    adminId: number,
    key: string,
    value: unknown,
    group?: string,
  ): Promise<{ message: string }> {
    await this.settings.set(key, value, { group, updatedById: adminId });
    await this.audit.record({
      adminId,
      action: 'settings.business',
      subjectType: 'business_setting',
      subjectId: key,
      after: { value },
    });
    return { message: 'Setting saved' };
  }

  // ---- public app config (GET /config) ----

  async getAppConfig(): Promise<Record<string, unknown>> {
    const row = await this.prisma.appConfig.findUnique({ where: { id: 1 } });
    return (row?.data as Record<string, unknown>) ?? {};
  }

  async updateAppConfig(
    adminId: number,
    data: Record<string, unknown>,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.appConfig.findUnique({ where: { id: 1 } });
    const merged = {
      ...((existing?.data as Record<string, unknown>) ?? {}),
      ...data,
    };
    await this.prisma.appConfig.upsert({
      where: { id: 1 },
      create: { id: 1, data: merged as Prisma.InputJsonValue },
      update: { data: merged as Prisma.InputJsonValue },
    });
    await this.redis.del('cache:config');
    await this.audit.record({ adminId, action: 'settings.app_config' });
    return { message: 'App configuration updated' };
  }

  // ---- HTML pages ----

  async listPages(): Promise<unknown[]> {
    const rows = await this.prisma.htmlPage.findMany({ orderBy: { id: 'asc' } });
    return rows.map((p) => ({
      id: p.id,
      key: p.key,
      locale: p.locale,
      content: p.content,
    }));
  }

  async upsertPage(
    adminId: number,
    key: string,
    locale: string,
    content: string,
  ): Promise<{ message: string }> {
    await this.prisma.htmlPage.upsert({
      where: { key_locale: { key, locale } },
      create: { key, locale, content },
      update: { content },
    });
    await this.audit.record({
      adminId,
      action: 'settings.html_page',
      subjectType: 'html_page',
      subjectId: `${key}:${locale}`,
    });
    return { message: 'Page saved' };
  }

  // ---- order reasons ----

  async listOrderReasons(): Promise<unknown[]> {
    const rows = await this.prisma.orderReason.findMany({ orderBy: { id: 'asc' } });
    return rows.map((r) => ({
      id: r.id,
      reason: r.reason,
      kind: r.kind,
      user_type: r.userType,
      status: r.status,
    }));
  }

  async createOrderReason(
    adminId: number,
    reason: string,
    kind: string,
  ): Promise<{ message: string; id: number }> {
    const row = await this.prisma.orderReason.create({
      data: { reason, kind, userType: 'customer' },
    });
    await this.audit.record({
      adminId,
      action: 'settings.order_reason_create',
      subjectId: row.id,
    });
    return { message: 'Reason added', id: row.id };
  }

  async deleteOrderReason(
    adminId: number,
    id: number,
  ): Promise<{ message: string }> {
    await this.prisma.orderReason.delete({ where: { id } });
    await this.audit.record({
      adminId,
      action: 'settings.order_reason_delete',
      subjectId: id,
    });
    return { message: 'Reason removed' };
  }

  // ---- app versions (force update) ----

  async listAppVersions(): Promise<unknown[]> {
    const rows = await this.prisma.appVersion.findMany({
      orderBy: [{ app: 'asc' }, { platform: 'asc' }],
    });
    return rows.map((v) => ({
      id: v.id,
      app: v.app,
      platform: v.platform,
      minimum_version: v.minimumVersion,
      latest_version: v.latestVersion,
      force_update: v.forceUpdate,
      download_url: v.downloadUrl,
    }));
  }

  async updateAppVersion(
    adminId: number,
    id: number,
    body: {
      minimum_version?: string;
      latest_version?: string;
      force_update?: boolean;
      download_url?: string;
    },
  ): Promise<{ message: string }> {
    await this.prisma.appVersion.update({
      where: { id },
      data: {
        minimumVersion: body.minimum_version,
        latestVersion: body.latest_version,
        forceUpdate: body.force_update,
        downloadUrl: body.download_url,
      },
    });
    await this.audit.record({
      adminId,
      action: 'settings.app_version',
      subjectId: id,
    });
    return { message: 'App version updated' };
  }
}
