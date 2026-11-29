import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ZoneContext } from '../../common/context/zone-context';

/**
 * Static HTML page content. Reproduces the Flutter html feature: each page is fetched by
 * its slug and returned as a RAW HTML string (not JSON). The client rewrites links to
 * open in a new tab itself, so the server returns the stored HTML unchanged.
 *
 * Valid slugs: about-us, privacy-policy, terms-and-conditions, cancelation, refund,
 * shipping-policy. Locale comes from the X-localization header (ZoneContext).
 */
@Injectable()
export class HtmlService {
  constructor(private readonly prisma: PrismaService) {}

  async getPage(key: string, ctx: ZoneContext): Promise<string> {
    const locale = ctx.localization || 'en';
    const page =
      (await this.prisma.htmlPage.findUnique({
        where: { key_locale: { key, locale } },
      })) ??
      // fall back to English, then any locale for this key
      (await this.prisma.htmlPage.findFirst({ where: { key, locale: 'en' } })) ??
      (await this.prisma.htmlPage.findFirst({ where: { key } }));
    return page?.content ?? '';
  }
}
