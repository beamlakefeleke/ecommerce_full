import { Injectable } from '@nestjs/common';
import { AppNotification, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ZoneContext } from '../../common/context/zone-context';

/**
 * Notification business logic. Reproduces the Flutter notification data source:
 *   GET /customer/notifications -> [{ id, data: { title, description, image, type },
 *                                    created_at, updated_at }]
 *
 * Returns notifications addressed to this customer plus zone/module broadcasts, newest
 * first. The unread badge is derived client-side (list length vs a locally-stored seen
 * count), so the server only serves the list.
 */
@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  private toWire(n: AppNotification): Record<string, unknown> {
    return {
      id: n.id,
      data: {
        title: n.title,
        description: n.description,
        image: n.image,
        type: n.type,
      },
      created_at: n.createdAt,
      updated_at: n.updatedAt,
    };
  }

  async getNotifications(
    customerId: number,
    ctx: ZoneContext,
  ): Promise<unknown[]> {
    const targeting: Prisma.AppNotificationWhereInput[] = [{ customerId }];
    if (ctx.zoneIds.length) {
      targeting.push({ customerId: null, zoneId: { in: ctx.zoneIds } });
    }
    // Pure broadcasts (no customer, no zone) go to everyone.
    targeting.push({ customerId: null, zoneId: null });

    const and: Prisma.AppNotificationWhereInput[] = [{ OR: targeting }];
    if (ctx.moduleId != null) {
      and.push({ OR: [{ moduleId: null }, { moduleId: ctx.moduleId }] });
    }

    const rows = await this.prisma.appNotification.findMany({
      where: { AND: and },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    return rows.map((n) => this.toWire(n));
  }
}
