import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CustomerAddress } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ZoneService } from './zone.service';
import { UpsertAddressDto } from './dto/address.dto';

/**
 * Address business logic. Reproduces the exact request/response shapes the Flutter
 * address feature uses (see address_remote_data_source.dart):
 *   list   -> { addresses: [ ...address json... ] }
 *   add    -> { zone_ids: number[] }        (resolved via PostGIS)
 *   update -> { message }
 *   delete -> { message }
 *
 * "Out of coverage" is signalled as a server error whose message the client maps to
 * 'service_not_available_in_this_area' — we return the exact 'Out of coverage!' string.
 */
@Injectable()
export class AddressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly zones: ZoneService,
  ) {}

  /** Serialize a row to the exact JSON keys the Flutter AddressModel.fromJson reads. */
  private toWire(a: CustomerAddress): Record<string, unknown> {
    return {
      id: a.id,
      address_type: a.addressType,
      contact_person_number: a.contactPersonNumber,
      contact_person_name: a.contactPersonName,
      contact_person_email: a.contactPersonEmail,
      address: a.address,
      additional_address: a.additionalAddress,
      latitude: a.latitude,
      longitude: a.longitude,
      zone_id: a.zoneId,
      zone_ids: a.zoneIds,
      area_ids: a.areaIds,
      road: a.road,
      house: a.house,
      floor: a.floor,
    };
  }

  async list(customerId: number): Promise<{ addresses: unknown[] }> {
    const rows = await this.prisma.customerAddress.findMany({
      where: { customerId },
      orderBy: { id: 'desc' },
    });
    return { addresses: rows.map((r) => this.toWire(r)) };
  }

  async add(
    customerId: number,
    dto: UpsertAddressDto,
  ): Promise<{ zone_ids: number[] }> {
    const zoneIds =
      dto.zone_ids && dto.zone_ids.length > 0
        ? dto.zone_ids
        : await this.zones.resolveZoneIds(dto.latitude, dto.longitude);

    if (zoneIds.length === 0) {
      // Exact message the client maps to 'service_not_available_in_this_area'.
      throw new UnprocessableEntityException({
        message: 'Out of coverage!',
        errors: [{ code: 'coverage', message: 'Out of coverage!' }],
      });
    }

    await this.prisma.customerAddress.create({
      data: {
        customerId,
        addressType: dto.address_type ?? null,
        contactPersonName: dto.contact_person_name ?? null,
        contactPersonNumber: dto.contact_person_number ?? null,
        contactPersonEmail: dto.contact_person_email ?? null,
        address: dto.address,
        additionalAddress: dto.additional_address ?? null,
        latitude: dto.latitude,
        longitude: dto.longitude,
        zoneId: dto.zone_id ?? zoneIds[0],
        zoneIds,
        areaIds: dto.area_ids ?? [],
        road: dto.road ?? null,
        house: dto.house ?? null,
        floor: dto.floor ?? null,
      },
    });

    return { zone_ids: zoneIds };
  }

  async update(
    customerId: number,
    id: number,
    dto: UpsertAddressDto,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.customerAddress.findFirst({
      where: { id, customerId },
    });
    if (!existing) {
      throw new NotFoundException({
        message: 'Address not found',
        errors: [{ code: 'not_found', message: 'Address not found' }],
      });
    }

    const zoneIds =
      dto.zone_ids && dto.zone_ids.length > 0
        ? dto.zone_ids
        : await this.zones.resolveZoneIds(dto.latitude, dto.longitude);
    if (zoneIds.length === 0) {
      throw new UnprocessableEntityException({
        message: 'Out of coverage!',
        errors: [{ code: 'coverage', message: 'Out of coverage!' }],
      });
    }

    await this.prisma.customerAddress.update({
      where: { id },
      data: {
        addressType: dto.address_type ?? existing.addressType,
        contactPersonName: dto.contact_person_name ?? existing.contactPersonName,
        contactPersonNumber:
          dto.contact_person_number ?? existing.contactPersonNumber,
        contactPersonEmail:
          dto.contact_person_email ?? existing.contactPersonEmail,
        address: dto.address,
        additionalAddress: dto.additional_address ?? existing.additionalAddress,
        latitude: dto.latitude,
        longitude: dto.longitude,
        zoneId: dto.zone_id ?? zoneIds[0],
        zoneIds,
        areaIds: dto.area_ids ?? existing.areaIds,
        road: dto.road ?? existing.road,
        house: dto.house ?? existing.house,
        floor: dto.floor ?? existing.floor,
      },
    });

    return { message: 'Address updated successfully' };
  }

  async remove(
    customerId: number,
    id: number,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.customerAddress.findFirst({
      where: { id, customerId },
    });
    if (!existing) {
      throw new NotFoundException({
        message: 'Address not found',
        errors: [{ code: 'not_found', message: 'Address not found' }],
      });
    }
    await this.prisma.customerAddress.delete({ where: { id } });
    return { message: 'Address deleted successfully' };
  }
}
