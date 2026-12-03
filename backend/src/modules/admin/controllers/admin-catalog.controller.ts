import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Actor, Permission } from '../../../common/auth/actor.decorator';
import { ADMIN_PERMISSIONS as P } from '../../../common/auth/permissions';
import { AdminCatalogService } from '../services/admin-catalog.service';

/**
 * Admin catalog management: the category tree (admin-only, unlimited depth), category
 * attributes, and zones (PostGIS polygons drawn in the admin web).
 */
@ApiTags('admin-catalog')
@ApiBearerAuth()
@Actor('admin')
@Controller('admin')
export class AdminCatalogController {
  constructor(private readonly catalog: AdminCatalogService) {}

  // ---- categories ----

  @Permission(P.CATEGORY_MANAGE)
  @Get('categories/tree')
  @ApiOperation({ summary: 'Full category tree' })
  @ApiQuery({ name: 'module_id', required: false })
  tree(@Query('module_id') moduleId?: string) {
    return this.catalog.categoryTree(moduleId ? Number(moduleId) : null);
  }

  @Permission(P.CATEGORY_MANAGE)
  @Post('categories')
  @ApiOperation({ summary: 'Create a category or sub-category' })
  createCategory(
    @Body()
    body: {
      name: string;
      module_id?: number;
      parent_id?: number;
      image?: string;
      icon?: string;
      position?: number;
      featured?: boolean;
      return_days?: number;
      translations?: unknown;
    },
  ) {
    return this.catalog.createCategory(body);
  }

  @Permission(P.CATEGORY_MANAGE)
  @Put('categories/:id')
  @ApiOperation({ summary: 'Update a category' })
  updateCategory(
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      name?: string;
      image?: string;
      icon?: string;
      position?: number;
      status?: boolean;
      featured?: boolean;
      return_days?: number;
    },
  ) {
    return this.catalog.updateCategory(id, body);
  }

  @Permission(P.CATEGORY_MANAGE)
  @Put('categories/:id/move')
  @ApiOperation({ summary: 'Move a category under a new parent' })
  moveCategory(
    @Param('id', ParseIntPipe) id: number,
    @Body('parent_id') parentId: number,
  ) {
    return this.catalog.moveCategory(id, Number(parentId ?? 0));
  }

  @Permission(P.CATEGORY_MANAGE)
  @Delete('categories/:id')
  @ApiOperation({ summary: 'Delete (or disable, if in use) a category' })
  deleteCategory(@Param('id', ParseIntPipe) id: number) {
    return this.catalog.deleteCategory(id);
  }

  @Permission(P.CATEGORY_MANAGE)
  @Get('categories/:id/attributes')
  @ApiOperation({ summary: 'Attributes currently assigned to a category' })
  getCategoryAttributes(@Param('id', ParseIntPipe) id: number) {
    return this.catalog.categoryAttributes(id);
  }

  @Permission(P.CATEGORY_MANAGE)
  @Put('categories/:id/attributes')
  @ApiOperation({ summary: 'Set the attributes a category uses' })
  setAttributes(
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      attributes: { attribute_id: number; is_required?: boolean; position?: number }[];
    },
  ) {
    return this.catalog.setCategoryAttributes(id, body.attributes ?? []);
  }

  // ---- zones ----

  @Permission(P.ZONE_MANAGE)
  @Get('zones')
  @ApiOperation({ summary: 'List zones with coverage polygons' })
  zones() {
    return this.catalog.listZones();
  }

  @Permission(P.ZONE_MANAGE)
  @Post('zones')
  @ApiOperation({ summary: 'Create a zone (polygon of [lng,lat] points)' })
  createZone(
    @Body()
    body: {
      name: string;
      coordinates: number[][];
      minimum_shipping_charge?: number;
      per_km_shipping_charge?: number;
      max_cod_order_amount?: number;
    },
  ) {
    return this.catalog.createZone(body);
  }

  @Permission(P.ZONE_MANAGE)
  @Put('zones/:id/coverage')
  @ApiOperation({ summary: 'Update a zone’s polygon' })
  updateZone(
    @Param('id', ParseIntPipe) id: number,
    @Body('coordinates') coordinates: number[][],
  ) {
    return this.catalog.updateZoneCoverage(id, coordinates);
  }
}
