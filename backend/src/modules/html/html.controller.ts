import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { ZoneContext, ZoneCtx } from '../../common/context/zone-context';
import { HtmlService } from './html.service';

/**
 * HTML page routes mirror the Flutter html data source. These are served at ROOT paths
 * (not under /api/v1) and return a RAW HTML string, because that is exactly how the
 * client requests and parses them. The global prefix excludes these paths (see main.ts).
 */
@ApiExcludeController()
@Controller()
export class HtmlController {
  constructor(private readonly html: HtmlService) {}

  @Public()
  @Get('about-us')
  @Header('Content-Type', 'text/html; charset=utf-8')
  aboutUs(@ZoneCtx() ctx: ZoneContext) {
    return this.html.getPage('about-us', ctx);
  }

  @Public()
  @Get('privacy-policy')
  @Header('Content-Type', 'text/html; charset=utf-8')
  privacyPolicy(@ZoneCtx() ctx: ZoneContext) {
    return this.html.getPage('privacy-policy', ctx);
  }

  @Public()
  @Get('terms-and-conditions')
  @Header('Content-Type', 'text/html; charset=utf-8')
  terms(@ZoneCtx() ctx: ZoneContext) {
    return this.html.getPage('terms-and-conditions', ctx);
  }

  // Note: the client's constant spells this "cancelation" (single l) — matched exactly.
  @Public()
  @Get('cancelation')
  @Header('Content-Type', 'text/html; charset=utf-8')
  cancellation(@ZoneCtx() ctx: ZoneContext) {
    return this.html.getPage('cancelation', ctx);
  }

  @Public()
  @Get('refund')
  @Header('Content-Type', 'text/html; charset=utf-8')
  refund(@ZoneCtx() ctx: ZoneContext) {
    return this.html.getPage('refund', ctx);
  }

  @Public()
  @Get('shipping-policy')
  @Header('Content-Type', 'text/html; charset=utf-8')
  shippingPolicy(@ZoneCtx() ctx: ZoneContext) {
    return this.html.getPage('shipping-policy', ctx);
  }
}
