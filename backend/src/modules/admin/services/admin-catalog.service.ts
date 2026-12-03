import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';

/**
 * Admin catalog management: the category tree (unlimited depth, admin-only), modules,
 * attribute definitions, brands, vehicle classes, document types, and zones (PostGIS
 * polygons). Vendors only read these; all writes are here.
 *
 * Categories keep a materialised path + depth so a subtree is one query and children
 * always know their ancestry (attributes inherit down the path). Zones store a polygon in
 * a PostGIS column written with raw SQL (Prisma cannot model geometry).
 */
@Injectable()
export class AdminCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- categories (unlimited tree) ----

  async categoryAttributes(categoryId: number): Promise<unknown[]> {
    const rows = await this.prisma.categoryAttribute.findMany({
      where: { categoryId },
      include: { attribute: true },
      orderBy: { position: 'asc' }
    });
    return rows.map((r) => ({
      attribute_id: r.attributeId,
      name: r.attribute.name,
      type: r.attribute.type,
      is_required: r.isRequired,
      position: r.position
    }));
  }

  async categoryTree(moduleId: number | null): Promise<unknown[]> {
    const where: Prisma.CategoryWhereInput = {
      deletedAt: null,
      ...(moduleId != null ? { moduleId } : {}),
    };
    const all = await this.prisma.category.findMany({
      where,
      orderBy: [{ depth: 'asc' }, { position: 'asc' }, { id: 'asc' }],
    });
    // Build the nested tree from the flat list.
    type Node = Record<string, unknown> & { id: number; children: Node[] };
    const map = new Map<number, Node>();
    const roots: Node[] = [];
    for (const c of all) {
      map.set(c.id, {
        id: c.id,
        name: c.name,
        parent_id: c.parentId,
        module_id: c.moduleId,
        image: c.image,
        icon: c.icon,
        position: c.position,
        depth: c.depth,
        status: c.status,
        featured: c.featured,
        children: [],
      });
    }
    for (const c of all) {
      const node = map.get(c.id)!;
      const parent = c.parentId ? map.get(c.parentId) : undefined;
      if (parent) parent.children.push(node);
      else roots.push(node);
    }
    return roots;
  }

  async createCategory(body: {
    name: string;
    module_id?: number;
    parent_id?: number;
    image?: string;
    icon?: string;
    position?: number;
    featured?: boolean;
    return_days?: number;
    translations?: unknown;
  }): Promise<Record<string, unknown>> {
    const parentId = body.parent_id ?? 0;
    let depth = 0;
    let parentPath = '/';
    let moduleId = body.module_id ?? null;

    if (parentId) {
      const parent = await this.prisma.category.findUnique({
        where: { id: parentId },
      });
      if (!parent) {
        throw new BadRequestException({
          message: 'Parent category not found',
          errors: [{ code: 'parent_id', message: 'Parent not found' }],
        });
      }
      depth = parent.depth + 1;
      parentPath = parent.path || `/${parent.id}/`;
      moduleId = parent.moduleId; // children inherit the parent's module
    }

    const category = await this.prisma.category.create({
      data: {
        name: body.name,
        parentId,
        moduleId,
        image: body.image ?? null,
        icon: body.icon ?? null,
        position: body.position ?? 0,
        featured: body.featured ?? false,
        returnDays: body.return_days ?? null,
        depth,
        path: '', // set below once we have the id
        slug: this.slugify(body.name),
        translations: (body.translations ?? undefined) as Prisma.InputJsonValue,
      },
    });
    const path = `${parentPath}${category.id}/`;
    await this.prisma.category.update({
      where: { id: category.id },
      data: { path },
    });
    return { id: category.id, name: category.name, parent_id: parentId, depth, path };
  }

  async updateCategory(
    id: number,
    body: {
      name?: string;
      image?: string;
      icon?: string;
      position?: number;
      status?: boolean;
      featured?: boolean;
      return_days?: number;
    },
  ): Promise<{ message: string }> {
    await this.getCategory(id);
    await this.prisma.category.update({
      where: { id },
      data: {
        name: body.name,
        image: body.image,
        icon: body.icon,
        position: body.position,
        status: body.status,
        featured: body.featured,
        returnDays: body.return_days,
        ...(body.name ? { slug: this.slugify(body.name) } : {}),
      },
    });
    return { message: 'Category updated' };
  }

  /** Move a category under a new parent, recomputing depth/path for it and its subtree. */
  async moveCategory(
    id: number,
    newParentId: number,
  ): Promise<{ message: string }> {
    const category = await this.getCategory(id);
    let depth = 0;
    let parentPath = '/';
    if (newParentId) {
      const parent = await this.getCategory(newParentId);
      if (parent.path.includes(`/${id}/`)) {
        throw new BadRequestException({
          message: 'Cannot move a category under its own descendant',
          errors: [{ code: 'parent_id', message: 'Invalid move' }],
        });
      }
      depth = parent.depth + 1;
      parentPath = parent.path || `/${parent.id}/`;
    }
    const oldPath = category.path;
    const newPath = `${parentPath}${id}/`;

    await this.prisma.$transaction(async (tx) => {
      await tx.category.update({
        where: { id },
        data: { parentId: newParentId, depth, path: newPath },
      });
      // Rewrite descendants' paths and depths.
      const descendants = await tx.category.findMany({
        where: { path: { startsWith: oldPath }, id: { not: id } },
      });
      for (const d of descendants) {
        const rebased = newPath + d.path.slice(oldPath.length);
        const newDepth = rebased.split('/').filter(Boolean).length - 1;
        await tx.category.update({
          where: { id: d.id },
          data: { path: rebased, depth: newDepth },
        });
      }
    });
    return { message: 'Category moved' };
  }

  async deleteCategory(id: number): Promise<{ message: string }> {
    const category = await this.getCategory(id);
    const [childCount, itemCount] = await Promise.all([
      this.prisma.category.count({ where: { parentId: id, deletedAt: null } }),
      this.prisma.item.count({ where: { categoryId: id, deletedAt: null } }),
    ]);
    if (childCount > 0 || itemCount > 0) {
      // Don't hard-delete a category in use; disable it instead.
      await this.prisma.category.update({
        where: { id },
        data: { status: false, deletedAt: new Date() },
      });
      return {
        message: 'Category has items or sub-categories; it was disabled instead of deleted',
      };
    }
    void category;
    await this.prisma.category.delete({ where: { id } });
    return { message: 'Category deleted' };
  }

  // ---- category attributes ----

  async setCategoryAttributes(
    categoryId: number,
    attributes: { attribute_id: number; is_required?: boolean; position?: number }[],
  ): Promise<{ message: string }> {
    await this.getCategory(categoryId);
    await this.prisma.$transaction(async (tx) => {
      await tx.categoryAttribute.deleteMany({ where: { categoryId } });
      if (attributes.length) {
        await tx.categoryAttribute.createMany({
          data: attributes.map((a) => ({
            categoryId,
            attributeId: a.attribute_id,
            isRequired: a.is_required ?? false,
            position: a.position ?? 0,
          })),
        });
      }
    });
    return { message: 'Category attributes updated' };
  }

  // ---- zones (PostGIS polygon) ----

  async listZones(): Promise<unknown[]> {
    const rows = await this.prisma.$queryRawUnsafe<
      {
        id: number;
        name: string;
        status: boolean;
        minimum_shipping_charge: string;
        per_km_shipping_charge: string;
        geojson: string | null;
      }[]
    >(
      `SELECT id, name, status, minimum_shipping_charge, per_km_shipping_charge,
              CASE WHEN coverage IS NULL THEN NULL ELSE ST_AsGeoJSON(coverage) END AS geojson
       FROM zones ORDER BY id ASC`,
    );
    return rows.map((z) => ({
      id: z.id,
      name: z.name,
      status: z.status,
      minimum_shipping_charge: Number(z.minimum_shipping_charge),
      per_km_shipping_charge: Number(z.per_km_shipping_charge),
      coordinates: z.geojson ? JSON.parse(z.geojson) : null,
    }));
  }

  /**
   * Create a zone with a polygon. `coordinates` is a ring of [lng, lat] pairs (GeoJSON
   * order). The polygon is written with ST_GeomFromGeoJSON + ST_MakeValid.
   */
  async createZone(body: {
    name: string;
    coordinates: number[][];
    minimum_shipping_charge?: number;
    per_km_shipping_charge?: number;
    max_cod_order_amount?: number;
  }): Promise<{ message: string; id: number }> {
    const zone = await this.prisma.zone.create({
      data: {
        name: body.name,
        minimumShippingCharge: new Prisma.Decimal(body.minimum_shipping_charge ?? 0),
        perKmShippingCharge: new Prisma.Decimal(body.per_km_shipping_charge ?? 0),
        maxCodOrderAmount:
          body.max_cod_order_amount != null
            ? new Prisma.Decimal(body.max_cod_order_amount)
            : null,
      },
    });
    await this.writeCoverage(zone.id, body.coordinates);
    return { message: 'Zone created', id: zone.id };
  }

  async updateZoneCoverage(
    id: number,
    coordinates: number[][],
  ): Promise<{ message: string }> {
    await this.writeCoverage(id, coordinates);
    return { message: 'Zone coverage updated' };
  }

  private async writeCoverage(
    zoneId: number,
    ring: number[][],
  ): Promise<void> {
    if (!Array.isArray(ring) || ring.length < 3) {
      throw new BadRequestException({
        message: 'A zone polygon needs at least 3 points',
        errors: [{ code: 'coordinates', message: 'Invalid polygon' }],
      });
    }
    // Close the ring if the client didn't.
    const closed = [...ring];
    const first = closed[0];
    const last = closed[closed.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) closed.push(first);
    const geojson = JSON.stringify({ type: 'Polygon', coordinates: [closed] });
    await this.prisma.$executeRawUnsafe(
      `UPDATE zones
       SET coverage = ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))
       WHERE id = $2`,
      geojson,
      zoneId,
    );
  }

  // ---- helpers ----

  private async getCategory(id: number) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) {
      throw new NotFoundException({
        message: 'Category not found',
        errors: [{ code: 'not_found', message: 'Category not found' }],
      });
    }
    return category;
  }

  private slugify(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}
