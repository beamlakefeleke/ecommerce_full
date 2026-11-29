import { Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { Customer } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

/**
 * Profile business logic. Reproduces the Flutter profile data source:
 *   GET    /customer/info            -> UserInfoModel
 *   POST   /customer/update-profile  -> update profile (image) OR change password
 *   DELETE /customer/remove-account  -> delete the account
 *
 * UserInfoModel maps onto the Customer model plus derived fields (order_count,
 * member_since_days), so no new table is needed.
 */
@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService) {}

  private async toWire(c: Customer): Promise<Record<string, unknown>> {
    const orderCount = await this.prisma.order.count({
      where: { customerId: c.id },
    });
    const memberSinceDays = Math.floor(
      (Date.now() - c.createdAt.getTime()) / (1000 * 60 * 60 * 24),
    );
    return {
      id: c.id,
      f_name: c.fName,
      l_name: c.lName,
      email: c.email,
      image: c.image ?? null,
      phone: c.phone,
      created_at: c.createdAt,
      order_count: orderCount,
      member_since_days: memberSinceDays,
      wallet_balance: Number(c.walletBalance),
      loyalty_point: c.loyaltyPoint,
      ref_code: c.refCode,
      social_id: c.socialUniqueId,
      is_phone_verified: c.isPhoneVerified ? 1 : 0,
    };
  }

  async getUserInfo(customerId: number): Promise<Record<string, unknown>> {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      throw new NotFoundException({
        message: 'Customer not found',
        errors: [{ code: 'not_found', message: 'Customer not found' }],
      });
    }
    return this.toWire(customer);
  }

  async updateProfile(
    customerId: number,
    dto: UpdateProfileDto,
    imagePath: string | null,
  ): Promise<{ message: string }> {
    const data: Record<string, unknown> = {};
    if (dto.f_name !== undefined) data.fName = dto.f_name;
    if (dto.l_name !== undefined) data.lName = dto.l_name;
    if (dto.email !== undefined) data.email = dto.email || null;
    if (imagePath) data.image = imagePath;

    // Password change comes through the same endpoint with a `password` field.
    if (dto.password) {
      data.password = await argon2.hash(dto.password);
    }

    await this.prisma.customer.update({
      where: { id: customerId },
      data,
    });
    return {
      message: dto.password
        ? 'Password updated successfully'
        : 'Profile updated successfully',
    };
  }

  async deleteAccount(customerId: number): Promise<{ message: string }> {
    await this.prisma.customer.delete({ where: { id: customerId } });
    // Message mirrors the client's 'your_account_remove_successfully'.
    return { message: 'Your account removed successfully' };
  }
}
