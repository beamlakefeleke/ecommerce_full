import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AttributeType } from '@prisma/client';
import { Actor, Permission } from '../../../common/auth/actor.decorator';
import { CurrentUser } from '../../../common/auth/auth.decorators';
import { AuthUser } from '../../../common/auth/actor.types';
import { ADMIN_PERMISSIONS as P } from '../../../common/auth/permissions';
import { AdminCatalogCrudService } from '../services/admin-catalog-crud.service';

/** Admin CRUD for modules, attributes, brands, vehicle classes, driver vehicles, docs. */
@ApiTags('admin-catalog-crud')
@ApiBearerAuth()
@Actor('admin')
@Controller('admin')
export class AdminCatalogCrudController {
  constructor(private readonly svc: AdminCatalogCrudService) {}

  // modules
  @Permission(P.MODULE_MANAGE) @Get('modules')
  @ApiOperation({ summary: 'List modules' })
  modules() { return this.svc.listModules(); }

  @Permission(P.MODULE_MANAGE) @Post('modules')
  @ApiOperation({ summary: 'Create/update a module' })
  upsertModule(@CurrentUser() u: AuthUser, @Body() body: { module_name: string; module_type: string }) {
    return this.svc.upsertModule(u.id, body as never);
  }

  // attributes
  @Permission(P.ATTRIBUTE_MANAGE) @Get('attributes')
  @ApiOperation({ summary: 'List attribute definitions' })
  @ApiQuery({ name: 'module_id', required: false })
  attributes(@Query('module_id') moduleId?: string) {
    return this.svc.listAttributes(moduleId ? Number(moduleId) : null);
  }

  @Permission(P.ATTRIBUTE_MANAGE) @Post('attributes')
  @ApiOperation({ summary: 'Create/update an attribute' })
  upsertAttribute(
    @CurrentUser() u: AuthUser,
    @Body() body: { code: string; name: string; type: AttributeType },
  ) {
    return this.svc.upsertAttribute(u.id, body as never);
  }

  @Permission(P.ATTRIBUTE_MANAGE) @Delete('attributes/:id')
  @ApiOperation({ summary: 'Delete an attribute' })
  deleteAttribute(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.svc.deleteAttribute(u.id, id);
  }

  // brands
  @Permission(P.BRAND_MANAGE) @Get('brands')
  @ApiOperation({ summary: 'List brands' })
  @ApiQuery({ name: 'module_id', required: false })
  brands(@Query('module_id') moduleId?: string) {
    return this.svc.listBrands(moduleId ? Number(moduleId) : null);
  }

  @Permission(P.BRAND_MANAGE) @Post('brands')
  @ApiOperation({ summary: 'Create/update a brand' })
  upsertBrand(@CurrentUser() u: AuthUser, @Body() body: { name: string }) {
    return this.svc.upsertBrand(u.id, body as never);
  }

  @Permission(P.BRAND_MANAGE) @Delete('brands/:id')
  @ApiOperation({ summary: 'Delete a brand' })
  deleteBrand(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.svc.deleteBrand(u.id, id);
  }

  // vehicle classes
  @Permission(P.VEHICLE_CLASS_MANAGE) @Get('vehicle-classes')
  @ApiOperation({ summary: 'List delivery vehicle classes' })
  vehicleClasses() { return this.svc.listVehicleClasses(); }

  @Permission(P.VEHICLE_CLASS_MANAGE) @Post('vehicle-classes')
  @ApiOperation({ summary: 'Create/update a vehicle class' })
  upsertVehicleClass(
    @CurrentUser() u: AuthUser,
    @Body() body: { code: string; name: string; rank: number },
  ) {
    return this.svc.upsertVehicleClass(u.id, body as never);
  }

  // driver vehicle types
  @Permission(P.VEHICLE_CLASS_MANAGE) @Get('dm-vehicles')
  @ApiOperation({ summary: 'List driver vehicle types' })
  dmVehicles() { return this.svc.listDmVehicles(); }

  @Permission(P.VEHICLE_CLASS_MANAGE) @Post('dm-vehicles')
  @ApiOperation({ summary: 'Create/update a driver vehicle type' })
  upsertDmVehicle(@CurrentUser() u: AuthUser, @Body() body: { type: string }) {
    return this.svc.upsertDmVehicle(u.id, body as never);
  }

  // document types
  @Permission(P.SETTINGS_MANAGE) @Get('document-types')
  @ApiOperation({ summary: 'List required document types' })
  documentTypes() { return this.svc.listDocumentTypes(); }

  @Permission(P.SETTINGS_MANAGE) @Post('document-types')
  @ApiOperation({ summary: 'Create/update a document type' })
  upsertDocumentType(
    @CurrentUser() u: AuthUser,
    @Body() body: { code: string; name: string; owner_type: 'vendor' | 'delivery_man' },
  ) {
    return this.svc.upsertDocumentType(u.id, body as never);
  }
}
