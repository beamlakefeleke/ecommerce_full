import { Injectable, NotFoundException } from '@nestjs/common';
import { AttributeType, Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';

/**
 * Simple admin CRUD for the catalog building blocks: modules (business types),
 * attribute definitions, brands, delivery vehicle classes, driver vehicle types, and
 * required document types. Kept separate from the category-tree/zone service to keep each
 * file focused.
 */
@Injectable()
export class AdminCatalogCrudService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  // ---- modules ----

  async listModules(): Promise<unknown[]> {
    const rows = await this.prisma.module.findMany({ orderBy: { position: 'asc' } });
    return rows.map((m) => ({
      id: m.id,
      module_name: m.moduleName,
      module_type: m.moduleType,
      slug: m.slug,
      thumbnail: m.thumbnail,
      icon: m.icon,
      status: m.status,
      position: m.position,
      supports_cart: m.supportsCart,
      inquiry_only: m.inquiryOnly,
      supports_variants: m.supportsVariants,
      supports_returns: m.supportsReturns,
      return_days: m.returnDays,
      requires_vehicle_class: m.requiresVehicleClass,
      item_approval_required: m.itemApprovalRequired,
    }));
  }

  async upsertModule(
    adminId: number,
    body: {
      id?: number;
      module_name: string;
      module_type: string;
      slug?: string;
      thumbnail?: string;
      icon?: string;
      status?: boolean;
      position?: number;
      supports_cart?: boolean;
      inquiry_only?: boolean;
      supports_variants?: boolean;
      supports_returns?: boolean;
      return_days?: number;
      requires_vehicle_class?: boolean;
      item_approval_required?: boolean;
    },
  ): Promise<{ message: string; id: number }> {
    const data = {
      moduleName: body.module_name,
      moduleType: body.module_type,
      slug: body.slug ?? null,
      thumbnail: body.thumbnail ?? null,
      icon: body.icon ?? null,
      status: body.status ?? true,
      position: body.position ?? 0,
      supportsCart: body.supports_cart ?? true,
      inquiryOnly: body.inquiry_only ?? false,
      supportsVariants: body.supports_variants ?? true,
      supportsReturns: body.supports_returns ?? false,
      returnDays: body.return_days ?? 0,
      requiresVehicleClass: body.requires_vehicle_class ?? false,
      itemApprovalRequired: body.item_approval_required ?? false,
    };
    const row = body.id
      ? await this.prisma.module.update({ where: { id: body.id }, data })
      : await this.prisma.module.create({ data });
    await this.audit.record({
      adminId,
      action: body.id ? 'module.update' : 'module.create',
      subjectType: 'module',
      subjectId: row.id,
    });
    return { message: 'Module saved', id: row.id };
  }

  // ---- attribute definitions ----

  async listAttributes(moduleId: number | null): Promise<unknown[]> {
    const rows = await this.prisma.attributeDefinition.findMany({
      where: moduleId != null ? { moduleId } : {},
      orderBy: [{ moduleId: 'asc' }, { position: 'asc' }],
    });
    return rows.map((a) => ({
      id: a.id,
      code: a.code,
      name: a.name,
      type: a.type,
      module_id: a.moduleId,
      unit: a.unit,
      options: a.options ?? [],
      is_filterable: a.isFilterable,
      is_variant_axis: a.isVariantAxis,
      status: a.status,
    }));
  }

  async upsertAttribute(
    adminId: number,
    body: {
      id?: number;
      code: string;
      name: string;
      type: AttributeType;
      module_id?: number;
      unit?: string;
      options?: unknown;
      is_filterable?: boolean;
      is_variant_axis?: boolean;
      position?: number;
      status?: boolean;
    },
  ): Promise<{ message: string; id: number }> {
    const data = {
      code: body.code,
      name: body.name,
      type: body.type,
      moduleId: body.module_id ?? null,
      unit: body.unit ?? null,
      options: (body.options ?? undefined) as Prisma.InputJsonValue | undefined,
      isFilterable: body.is_filterable ?? true,
      isVariantAxis: body.is_variant_axis ?? false,
      position: body.position ?? 0,
      status: body.status ?? true,
    };
    const row = body.id
      ? await this.prisma.attributeDefinition.update({ where: { id: body.id }, data })
      : await this.prisma.attributeDefinition.create({ data });
    await this.audit.record({
      adminId,
      action: body.id ? 'attribute.update' : 'attribute.create',
      subjectType: 'attribute',
      subjectId: row.id,
    });
    return { message: 'Attribute saved', id: row.id };
  }

  async deleteAttribute(adminId: number, id: number): Promise<{ message: string }> {
    await this.prisma.attributeDefinition.delete({ where: { id } });
    await this.audit.record({
      adminId,
      action: 'attribute.delete',
      subjectType: 'attribute',
      subjectId: id,
    });
    return { message: 'Attribute deleted' };
  }

  // ---- brands ----

  async listBrands(moduleId: number | null): Promise<unknown[]> {
    const rows = await this.prisma.brand.findMany({
      where: { deletedAt: null, ...(moduleId != null ? { moduleId } : {}) },
      orderBy: { position: 'asc' },
    });
    return rows.map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      logo: b.logo,
      module_id: b.moduleId,
      status: b.status,
    }));
  }

  async upsertBrand(
    adminId: number,
    body: {
      id?: number;
      name: string;
      logo?: string;
      module_id?: number;
      position?: number;
      status?: boolean;
    },
  ): Promise<{ message: string; id: number }> {
    const data = {
      name: body.name,
      slug: this.slugify(body.name),
      logo: body.logo ?? null,
      moduleId: body.module_id ?? null,
      position: body.position ?? 0,
      status: body.status ?? true,
    };
    const row = body.id
      ? await this.prisma.brand.update({ where: { id: body.id }, data })
      : await this.prisma.brand.create({ data });
    await this.audit.record({
      adminId,
      action: body.id ? 'brand.update' : 'brand.create',
      subjectType: 'brand',
      subjectId: row.id,
    });
    return { message: 'Brand saved', id: row.id };
  }

  async deleteBrand(adminId: number, id: number): Promise<{ message: string }> {
    await this.prisma.brand.update({
      where: { id },
      data: { deletedAt: new Date(), status: false },
    });
    await this.audit.record({
      adminId,
      action: 'brand.delete',
      subjectType: 'brand',
      subjectId: id,
    });
    return { message: 'Brand deleted' };
  }

  // ---- vehicle classes (delivery capacity tiers) ----

  async listVehicleClasses(): Promise<unknown[]> {
    const rows = await this.prisma.vehicleClass.findMany({ orderBy: { rank: 'asc' } });
    return rows.map((v) => ({
      id: v.id,
      code: v.code,
      name: v.name,
      rank: v.rank,
      max_weight_kg: v.maxWeightKg != null ? Number(v.maxWeightKg) : null,
      base_fare: Number(v.baseFare),
      per_km_fare: Number(v.perKmFare),
      minimum_fare: Number(v.minimumFare),
      status: v.status,
    }));
  }

  async upsertVehicleClass(
    adminId: number,
    body: {
      id?: number;
      code: string;
      name: string;
      rank: number;
      max_weight_kg?: number;
      base_fare?: number;
      per_km_fare?: number;
      minimum_fare?: number;
      status?: boolean;
    },
  ): Promise<{ message: string; id: number }> {
    const data = {
      code: body.code,
      name: body.name,
      rank: body.rank,
      maxWeightKg:
        body.max_weight_kg != null ? new Prisma.Decimal(body.max_weight_kg) : null,
      baseFare: new Prisma.Decimal(body.base_fare ?? 0),
      perKmFare: new Prisma.Decimal(body.per_km_fare ?? 0),
      minimumFare: new Prisma.Decimal(body.minimum_fare ?? 0),
      status: body.status ?? true,
    };
    const row = body.id
      ? await this.prisma.vehicleClass.update({ where: { id: body.id }, data })
      : await this.prisma.vehicleClass.create({ data });
    await this.audit.record({
      adminId,
      action: body.id ? 'vehicle_class.update' : 'vehicle_class.create',
      subjectType: 'vehicle_class',
      subjectId: row.id,
    });
    return { message: 'Vehicle class saved', id: row.id };
  }

  // ---- driver vehicle types (GET /get-vehicles) ----

  async listDmVehicles(): Promise<unknown[]> {
    const rows = await this.prisma.dmVehicle.findMany({ orderBy: { id: 'asc' } });
    return rows.map((v) => ({
      id: v.id,
      type: v.type,
      vehicle_class_id: v.vehicleClassId,
      extra_charges: Number(v.extraCharges),
      starting_coverage_area: Number(v.startingCoverageArea),
      maximum_coverage_area: Number(v.maximumCoverageArea),
      status: v.status,
    }));
  }

  async upsertDmVehicle(
    adminId: number,
    body: {
      id?: number;
      type: string;
      vehicle_class_id?: number;
      extra_charges?: number;
      starting_coverage_area?: number;
      maximum_coverage_area?: number;
      status?: boolean;
    },
  ): Promise<{ message: string; id: number }> {
    const data = {
      type: body.type,
      vehicleClassId: body.vehicle_class_id ?? null,
      extraCharges: new Prisma.Decimal(body.extra_charges ?? 0),
      startingCoverageArea: new Prisma.Decimal(body.starting_coverage_area ?? 0),
      maximumCoverageArea: new Prisma.Decimal(body.maximum_coverage_area ?? 0),
      status: body.status ?? true,
    };
    const row = body.id
      ? await this.prisma.dmVehicle.update({ where: { id: body.id }, data })
      : await this.prisma.dmVehicle.create({ data });
    await this.audit.record({
      adminId,
      action: body.id ? 'dm_vehicle.update' : 'dm_vehicle.create',
      subjectType: 'dm_vehicle',
      subjectId: row.id,
    });
    return { message: 'Vehicle type saved', id: row.id };
  }

  // ---- document types ----

  async listDocumentTypes(): Promise<unknown[]> {
    const rows = await this.prisma.documentType.findMany({
      orderBy: [{ ownerType: 'asc' }, { position: 'asc' }],
    });
    return rows.map((d) => ({
      id: d.id,
      code: d.code,
      name: d.name,
      owner_type: d.ownerType,
      module_id: d.moduleId,
      is_required: d.isRequired,
      has_expiry: d.hasExpiry,
      has_number: d.hasNumber,
      status: d.status,
    }));
  }

  async upsertDocumentType(
    adminId: number,
    body: {
      id?: number;
      code: string;
      name: string;
      owner_type: 'vendor' | 'delivery_man';
      module_id?: number;
      is_required?: boolean;
      has_expiry?: boolean;
      has_number?: boolean;
      status?: boolean;
    },
  ): Promise<{ message: string; id: number }> {
    const data = {
      code: body.code,
      name: body.name,
      ownerType: body.owner_type,
      moduleId: body.module_id ?? null,
      isRequired: body.is_required ?? true,
      hasExpiry: body.has_expiry ?? false,
      hasNumber: body.has_number ?? false,
      status: body.status ?? true,
    };
    const row = body.id
      ? await this.prisma.documentType.update({ where: { id: body.id }, data })
      : await this.prisma.documentType.create({ data });
    await this.audit.record({
      adminId,
      action: body.id ? 'document_type.update' : 'document_type.create',
      subjectType: 'document_type',
      subjectId: row.id,
    });
    return { message: 'Document type saved', id: row.id };
  }

  private slugify(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}
