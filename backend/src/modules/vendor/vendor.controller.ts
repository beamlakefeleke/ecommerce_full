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
import {
  CreateVendorItemDto,
  ItemStatusDto,
  UpdateStockDto,
  UpdateVendorItemDto,
} from './dto/vendor-item.dto';
import { VendorItemService } from './services/vendor-item.service';
import { VendorOrderService } from './services/vendor-order.service';
import { VendorStoreService } from './services/vendor-store.service';

/**
 * Vendor app endpoints (owner or employee). Every route is @Actor('vendor'); employees
 * additionally need the relevant @Permission (owners bypass). The acting store is taken
 * from the token (user.storeId), so a vendor can only ever touch their own store.
 */
@ApiTags('vendor')
@ApiBearerAuth()
@Actor('vendor')
@Controller('vendor')
export class VendorController {
  constructor(
    private readonly store: VendorStoreService,
    private readonly items: VendorItemService,
    private readonly orders: VendorOrderService,
    private readonly storage: StorageService,
  ) {}

  private storeId(user: AuthUser): number {
    return user.storeId as number;
  }

  private vendorId(user: AuthUser): number {
    return user.vendorId ?? user.id;
  }

  // ---- profile & store ----

  @Get('profile')
  @ApiOperation({ summary: 'Vendor owner profile' })
  profile(@CurrentUser() user: AuthUser) {
    return this.store.getProfile(this.vendorId(user));
  }

  @Put('update-fcm-token')
  @ApiOperation({ summary: 'Store/clear the push token' })
  fcm(@CurrentUser() user: AuthUser, @Body('fcm_token') token: string) {
    return this.store.updateFcmToken(this.vendorId(user), token);
  }

  @Get('store')
  @ApiOperation({ summary: 'The vendor’s store' })
  getStore(@CurrentUser() user: AuthUser) {
    return this.store.getStore(this.storeId(user));
  }

  @Permission(VP.STORE_MANAGE)
  @Put('update-business-setup')
  @ApiOperation({ summary: 'Update business settings' })
  businessSetup(@CurrentUser() user: AuthUser, @Body() body: Record<string, never>) {
    return this.store.updateBusinessSetup(this.storeId(user), body);
  }

  @Permission(VP.STORE_MANAGE)
  @Put('toggle-store-open')
  @ApiOperation({ summary: 'Open or close the store' })
  toggleOpen(@CurrentUser() user: AuthUser, @Body('open') open: boolean) {
    return this.store.toggleOpen(this.storeId(user), open);
  }

  @Get('schedule')
  @ApiOperation({ summary: 'Store opening schedule' })
  schedules(@CurrentUser() user: AuthUser) {
    return this.store.getSchedules(this.storeId(user));
  }

  @Permission(VP.STORE_MANAGE)
  @Post('schedule')
  @ApiOperation({ summary: 'Add an opening slot' })
  addSchedule(
    @CurrentUser() user: AuthUser,
    @Body() body: { day: number; opening_time: string; closing_time: string },
  ) {
    return this.store.addSchedule(
      this.storeId(user),
      Number(body.day),
      body.opening_time,
      body.closing_time,
    );
  }

  @Permission(VP.STORE_MANAGE)
  @Delete('schedule/:id')
  @ApiOperation({ summary: 'Remove an opening slot' })
  removeSchedule(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.store.removeSchedule(this.storeId(user), id);
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Dashboard counts and earnings' })
  dashboard(@CurrentUser() user: AuthUser) {
    return this.store.dashboard(this.vendorId(user), this.storeId(user));
  }

  // ---- image upload (used by the item form) ----

  @Permission(VP.ITEM_MANAGE)
  @Post('upload-images')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload item images; returns their keys/urls' })
  @UseInterceptors(
    FilesInterceptor('images[]', 8, {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async uploadImages(
    @CurrentUser() user: AuthUser,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ) {
    const stored = await Promise.all(
      (files ?? []).map((f) =>
        this.storage.save({
          buffer: f.buffer,
          originalName: f.originalname,
          mimeType: f.mimetype,
          folder: `stores/${this.storeId(user)}/items`,
          visibility: 'public',
        }),
      ),
    );
    return { images: stored.map((s) => s.url ?? s.key) };
  }

  // ---- items ----

  @Get('items')
  @ApiOperation({ summary: 'List the store’s items' })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'search', required: false })
  listItems(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ) {
    return this.items.list(this.storeId(user), { offset, limit, search });
  }

  @Get('items/trash')
  @ApiOperation({ summary: 'Soft-deleted items (trash)' })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false })
  trash(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.items.list(this.storeId(user), { trashed: true, offset, limit });
  }

  @Get('items/status-summary')
  @ApiOperation({ summary: 'Item counts by approval/stock status' })
  statusSummary(@CurrentUser() user: AuthUser) {
    return this.items.statusSummary(this.storeId(user));
  }

  @Get('items/:id')
  @ApiOperation({ summary: 'A single item' })
  getItem(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.items.get(this.storeId(user), id);
  }

  @Permission(VP.ITEM_MANAGE)
  @Post('items')
  @ApiOperation({ summary: 'Create an item' })
  createItem(@CurrentUser() user: AuthUser, @Body() dto: CreateVendorItemDto) {
    return this.items.create(this.storeId(user), dto);
  }

  @Permission(VP.ITEM_MANAGE)
  @Put('items/:id')
  @ApiOperation({ summary: 'Edit an item' })
  updateItem(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateVendorItemDto,
  ) {
    return this.items.update(this.storeId(user), id, dto);
  }

  @Permission(VP.STOCK_MANAGE)
  @Put('items/:id/stock')
  @ApiOperation({ summary: 'Update stock (item or a variant)' })
  updateStock(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStockDto,
  ) {
    return this.items.updateStock(this.storeId(user), id, dto);
  }

  @Permission(VP.ITEM_MANAGE)
  @Put('items/:id/status')
  @ApiOperation({ summary: 'Enable/disable an item' })
  itemStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ItemStatusDto,
  ) {
    return this.items.setStatus(this.storeId(user), id, dto.status);
  }

  @Permission(VP.ITEM_MANAGE)
  @Delete('items/:id')
  @ApiOperation({ summary: 'Soft delete an item (move to trash)' })
  deleteItem(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const actorType = user.type === 'vendor' ? 'vendor' : 'vendor_employee';
    return this.items.softDelete(this.storeId(user), id, actorType, user.id);
  }

  @Permission(VP.ITEM_MANAGE)
  @Put('items/:id/restore')
  @ApiOperation({ summary: 'Restore an item from the trash' })
  restoreItem(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.items.restore(this.storeId(user), id);
  }

  // ---- orders ----

  @Permission(VP.ORDER_VIEW)
  @Get('orders/current')
  @ApiOperation({ summary: 'Running orders' })
  @ApiQuery({ name: 'offset', required: false })
  currentOrders(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.orders.current(this.storeId(user), offset);
  }

  @Permission(VP.ORDER_VIEW)
  @Get('orders/completed')
  @ApiOperation({ summary: 'Completed orders' })
  @ApiQuery({ name: 'offset', required: false })
  completedOrders(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.orders.completed(this.storeId(user), offset);
  }

  @Permission(VP.ORDER_VIEW)
  @Get('orders/board')
  @ApiOperation({ summary: 'Order counts grouped by progress step' })
  ordersBoard(@CurrentUser() user: AuthUser) {
    return this.orders.board(this.storeId(user));
  }

  @Permission(VP.ORDER_VIEW)
  @Get('orders/:id')
  @ApiOperation({ summary: 'Order details + timeline' })
  orderDetails(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.orders.details(this.storeId(user), id);
  }

  @Permission(VP.ORDER_MANAGE)
  @Put('orders/update-status')
  @ApiOperation({ summary: 'Confirm / prepare / handover / cancel an order' })
  updateOrderStatus(
    @CurrentUser() user: AuthUser,
    @Body()
    body: { order_id: number; status: string; processing_time?: number },
  ) {
    const actorType = user.type === 'vendor' ? 'vendor' : 'vendor_employee';
    return this.orders.updateStatus(
      this.storeId(user),
      user.id,
      actorType,
      Number(body.order_id),
      body.status,
      body.processing_time != null ? Number(body.processing_time) : undefined,
    );
  }
}
