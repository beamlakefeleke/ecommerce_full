import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { Actor, Permission } from '../../common/auth/actor.decorator';
import { CurrentUser } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/actor.types';
import { VENDOR_PERMISSIONS as VP } from '../../common/auth/permissions';
import { StorageService } from '../../core/storage/storage.service';
import { VendorMarketingService } from './services/vendor-marketing.service';
import { VendorStaffService } from './services/vendor-staff.service';
import { VendorAdsService } from './services/vendor-ads.service';

/**
 * Vendor marketing (coupons, discount, campaigns, reviews), staff/roles, and paid ads.
 * @Actor('vendor'); employees need the relevant @Permission, owners bypass. The acting
 * store/vendor come from the token.
 */
@ApiTags('vendor-extras')
@ApiBearerAuth()
@Actor('vendor')
@Controller('vendor')
export class VendorExtrasController {
  constructor(
    private readonly marketing: VendorMarketingService,
    private readonly staff: VendorStaffService,
    private readonly ads: VendorAdsService,
    private readonly storage: StorageService,
  ) {}

  private storeId(u: AuthUser): number {
    return u.storeId as number;
  }
  private vendorId(u: AuthUser): number {
    return u.vendorId ?? u.id;
  }

  // ---- coupons & discount ----

  @Permission(VP.MARKETING_MANAGE)
  @Get('coupons')
  @ApiOperation({ summary: 'List store coupons' })
  listCoupons(@CurrentUser() u: AuthUser) {
    return this.marketing.listCoupons(this.storeId(u));
  }

  @Permission(VP.MARKETING_MANAGE)
  @Post('coupons')
  @ApiOperation({ summary: 'Create a store coupon' })
  createCoupon(
    @CurrentUser() u: AuthUser,
    @Body()
    body: {
      title?: string;
      code: string;
      discount: number;
      discount_type: string;
      min_purchase?: number;
      max_discount?: number;
      limit?: number;
      start_date?: string;
      expire_date?: string;
    },
  ) {
    return this.marketing.createCoupon(this.storeId(u), this.vendorId(u), body);
  }

  @Permission(VP.MARKETING_MANAGE)
  @Delete('coupons/:id')
  @ApiOperation({ summary: 'Delete a store coupon' })
  deleteCoupon(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.marketing.deleteCoupon(this.storeId(u), id);
  }

  @Permission(VP.MARKETING_MANAGE)
  @Put('discount')
  @ApiOperation({ summary: 'Set the store discount window' })
  setDiscount(
    @CurrentUser() u: AuthUser,
    @Body()
    body: {
      discount: number;
      discount_type: string;
      min_purchase?: number;
      max_discount?: number;
      start_date?: string;
      end_date?: string;
    },
  ) {
    return this.marketing.setStoreDiscount(this.storeId(u), body);
  }

  @Permission(VP.MARKETING_MANAGE)
  @Delete('discount')
  @ApiOperation({ summary: 'Remove the store discount' })
  removeDiscount(@CurrentUser() u: AuthUser) {
    return this.marketing.removeStoreDiscount(this.storeId(u));
  }

  // ---- campaigns ----

  @Permission(VP.MARKETING_MANAGE)
  @Get('campaigns')
  @ApiOperation({ summary: 'Campaigns the store can join' })
  campaigns(@CurrentUser() u: AuthUser) {
    return this.marketing.availableCampaignsForStore(this.storeId(u));
  }

  @Permission(VP.MARKETING_MANAGE)
  @Post('campaigns/:id/join')
  @ApiOperation({ summary: 'Join a campaign (pending admin approval)' })
  joinCampaign(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.marketing.joinCampaign(this.storeId(u), id);
  }

  @Permission(VP.MARKETING_MANAGE)
  @Delete('campaigns/:id/leave')
  @ApiOperation({ summary: 'Leave a campaign' })
  leaveCampaign(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.marketing.leaveCampaign(this.storeId(u), id);
  }

  // ---- reviews ----

  @Permission(VP.REVIEW_REPLY)
  @Get('reviews')
  @ApiOperation({ summary: 'Reviews of the store' })
  @ApiQuery({ name: 'offset', required: false })
  reviews(
    @CurrentUser() u: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.marketing.listReviews(this.storeId(u), offset);
  }

  @Permission(VP.REVIEW_REPLY)
  @Post('reviews/:id/reply')
  @ApiOperation({ summary: 'Reply to a review' })
  replyReview(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('reply') reply: string,
  ) {
    return this.marketing.replyToReview(this.storeId(u), id, reply);
  }

  // ---- staff & roles (owner only via EMPLOYEE_MANAGE) ----

  @Permission(VP.EMPLOYEE_MANAGE)
  @Get('roles')
  @ApiOperation({ summary: 'List staff roles' })
  roles(@CurrentUser() u: AuthUser) {
    return this.staff.listRoles(this.vendorId(u));
  }

  @Permission(VP.EMPLOYEE_MANAGE)
  @Get('roles/permissions')
  @ApiOperation({ summary: 'Permission codes a vendor can grant' })
  permissions() {
    return { permissions: this.staff.availablePermissions() };
  }

  @Permission(VP.EMPLOYEE_MANAGE)
  @Post('roles')
  @ApiOperation({ summary: 'Create a staff role' })
  createRole(
    @CurrentUser() u: AuthUser,
    @Body() body: { name: string; permissions: string[] },
  ) {
    return this.staff.createRole(this.vendorId(u), body.name, body.permissions ?? []);
  }

  @Permission(VP.EMPLOYEE_MANAGE)
  @Put('roles/:id')
  @ApiOperation({ summary: 'Update a staff role' })
  updateRole(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { name?: string; permissions?: string[] },
  ) {
    return this.staff.updateRole(this.vendorId(u), id, body.name, body.permissions);
  }

  @Permission(VP.EMPLOYEE_MANAGE)
  @Delete('roles/:id')
  @ApiOperation({ summary: 'Delete a staff role' })
  deleteRole(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.staff.deleteRole(this.vendorId(u), id);
  }

  @Permission(VP.EMPLOYEE_MANAGE)
  @Get('employees')
  @ApiOperation({ summary: 'List staff' })
  employees(@CurrentUser() u: AuthUser) {
    return this.staff.listEmployees(this.vendorId(u));
  }

  @Permission(VP.EMPLOYEE_MANAGE)
  @Post('employees')
  @ApiOperation({ summary: 'Create a staff member' })
  createEmployee(
    @CurrentUser() u: AuthUser,
    @Body()
    body: {
      f_name: string;
      l_name?: string;
      phone: string;
      email?: string;
      password: string;
      role_id?: number;
    },
  ) {
    return this.staff.createEmployee(this.vendorId(u), this.storeId(u), body);
  }

  @Permission(VP.EMPLOYEE_MANAGE)
  @Put('employees/:id')
  @ApiOperation({ summary: 'Update a staff member' })
  updateEmployee(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: Record<string, never>,
  ) {
    return this.staff.updateEmployee(this.vendorId(u), id, body);
  }

  @Permission(VP.EMPLOYEE_MANAGE)
  @Delete('employees/:id')
  @ApiOperation({ summary: 'Remove a staff member' })
  deleteEmployee(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.staff.deleteEmployee(this.vendorId(u), id);
  }

  // ---- paid ads ----

  @Permission(VP.AD_MANAGE)
  @Get('ad-placements')
  @ApiOperation({ summary: 'Available ad placements and prices' })
  placements() {
    return this.ads.listPlacements();
  }

  @Permission(VP.AD_MANAGE)
  @Get('ads/quote')
  @ApiOperation({ summary: 'Price quote for an ad' })
  @ApiQuery({ name: 'placement_id' })
  @ApiQuery({ name: 'start_date' })
  @ApiQuery({ name: 'end_date' })
  quote(
    @Query('placement_id', ParseIntPipe) placementId: number,
    @Query('start_date') startDate: string,
    @Query('end_date') endDate: string,
  ) {
    return this.ads.quote(placementId, startDate, endDate);
  }

  @Permission(VP.AD_MANAGE)
  @Post('ads')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Create an ad purchase (banner image under image)' })
  @UseInterceptors(
    FilesInterceptor('image', 1, {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async createAd(
    @CurrentUser() u: AuthUser,
    @Body() body: Record<string, never>,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ) {
    let imageKey: string | undefined;
    if (files?.[0]) {
      const saved = await this.storage.save({
        buffer: files[0].buffer,
        originalName: files[0].originalname,
        mimeType: files[0].mimetype,
        folder: `stores/${this.storeId(u)}/ads`,
        visibility: 'public',
      });
      imageKey = saved.url ?? saved.key;
    }
    return this.ads.create(this.vendorId(u), this.storeId(u), {
      ...(body as object),
      image: imageKey,
    } as never);
  }

  @Permission(VP.AD_MANAGE)
  @Post('ads/:id/pay')
  @ApiOperation({ summary: 'Pay for an ad from the vendor wallet' })
  payAd(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.ads.payFromWallet(this.vendorId(u), id);
  }

  @Permission(VP.AD_MANAGE)
  @Post('ads/:id/offline-proof')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Submit offline payment proof for an ad' })
  @UseInterceptors(
    FilesInterceptor('proof[]', 3, {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async offlineProof(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ) {
    const stored = await Promise.all(
      (files ?? []).map((f) =>
        this.storage.save({
          buffer: f.buffer,
          originalName: f.originalname,
          mimeType: f.mimetype,
          folder: `stores/${this.storeId(u)}/ad-proof`,
          visibility: 'private',
        }),
      ),
    );
    return this.ads.submitOfflineProof(
      this.vendorId(u),
      id,
      stored.map((s) => s.key),
    );
  }

  @Permission(VP.AD_MANAGE)
  @Get('ads')
  @ApiOperation({ summary: 'The store’s ad purchases' })
  listAds(@CurrentUser() u: AuthUser) {
    return this.ads.list(this.vendorId(u));
  }

  @Permission(VP.AD_MANAGE)
  @Delete('ads/:id')
  @ApiOperation({ summary: 'Cancel an ad (refund to wallet if paid, before it runs)' })
  cancelAd(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.ads.cancel(this.vendorId(u), id);
  }
}
