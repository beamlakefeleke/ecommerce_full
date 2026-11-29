import { Injectable } from '@nestjs/common';
import {
  ParcelCategory,
  ParcelInstruction,
} from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';

const PAGE = 10;

/**
 * Parcel business logic. Reproduces the parcel-specific endpoints of the Flutter parcel
 * data source:
 *   GET /parcel-category                       -> ParcelCategoryModel[]
 *   GET /customer/order/parcel-instructions    -> { total_size, limit, offset, data }
 *   GET /other-banners/why-choose              -> { why_choose_url, data: [...] }
 *   GET /other-banners/video-content           -> { promotional_banner_url, ... }
 *
 * Offline-methods / dm-tip / distance / place-order and place-details are served by the
 * checkout and location modules (the client delegates those there too), so this module
 * owns only the parcel content endpoints.
 */
@Injectable()
export class ParcelService {
  constructor(private readonly prisma: PrismaService) {}

  private categoryToWire(c: ParcelCategory): Record<string, unknown> {
    return {
      id: c.id,
      image: c.image,
      name: c.name,
      description: c.description,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
      parcel_per_km_shipping_charge: Number(c.parcelPerKmShippingCharge),
      parcel_minimum_shipping_charge: Number(c.parcelMinimumShippingCharge),
    };
  }

  async getCategories(): Promise<unknown[]> {
    const rows = await this.prisma.parcelCategory.findMany({
      where: { status: true },
      orderBy: { id: 'asc' },
    });
    return rows.map((c) => this.categoryToWire(c));
  }

  async getInstructions(offset: number): Promise<Record<string, unknown>> {
    const where = { status: 1 };
    const [total, rows] = await Promise.all([
      this.prisma.parcelInstruction.count({ where }),
      this.prisma.parcelInstruction.findMany({
        where,
        orderBy: { id: 'asc' },
        skip: (offset - 1) * PAGE,
        take: PAGE,
      }),
    ]);
    return {
      total_size: total,
      limit: PAGE,
      offset,
      data: rows.map((r: ParcelInstruction) => ({
        id: r.id,
        instruction: r.instruction,
        status: r.status,
        created_at: r.createdAt,
        updated_at: r.updatedAt,
      })),
    };
  }

  // GET /other-banners/why-choose — promotional "why choose us" content.
  async getWhyChoose(): Promise<Record<string, unknown>> {
    const rows = await this.prisma.otherBanner.findMany({
      where: { status: 1, type: 'why_choose' },
      orderBy: { id: 'asc' },
    });
    return {
      why_choose_url: null,
      data: rows.map((b) => ({
        id: b.id,
        module_id: b.moduleId,
        title: b.key,
        short_description: null,
        image: b.value,
        status: b.status,
      })),
    };
  }

  // GET /other-banners/video-content — promotional video banner content.
  async getVideoContent(): Promise<Record<string, unknown>> {
    const row = await this.prisma.otherBanner.findFirst({
      where: { status: 1, type: 'video_content' },
      orderBy: { id: 'asc' },
    });
    return {
      promotional_banner_url: null,
      banner_video_content_url: row?.value ?? null,
      section_title: row?.key ?? null,
      banner_type: row?.type ?? null,
      banner_video: null,
      banner_image: null,
      banner_video_content: [],
    };
  }
}
