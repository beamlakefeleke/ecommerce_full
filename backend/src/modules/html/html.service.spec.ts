import { HtmlService } from './html.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { ZoneContext } from '@common/context/zone-context';

const ctx: ZoneContext = {
  zoneIds: [],
  moduleId: null,
  latitude: null,
  longitude: null,
  localization: 'en',
};

describe('HtmlService', () => {
  let service: HtmlService;
  let prisma: any;

  beforeEach(() => {
    prisma = { htmlPage: { findUnique: jest.fn(), findFirst: jest.fn() } };
    service = new HtmlService(prisma as unknown as PrismaService);
  });

  it('returns the raw HTML content for the requested locale', async () => {
    prisma.htmlPage.findUnique.mockResolvedValue({
      content: '<p>About us</p>',
    });
    const res = await service.getPage('about-us', ctx);
    expect(res).toBe('<p>About us</p>');
    expect(prisma.htmlPage.findUnique).toHaveBeenCalledWith({
      where: { key_locale: { key: 'about-us', locale: 'en' } },
    });
  });

  it('falls back to English then any locale, else empty string', async () => {
    prisma.htmlPage.findUnique.mockResolvedValue(null);
    prisma.htmlPage.findFirst
      .mockResolvedValueOnce(null) // en fallback
      .mockResolvedValueOnce(null); // any fallback
    const res = await service.getPage('refund', {
      ...ctx,
      localization: 'fr',
    });
    expect(res).toBe('');
  });
});
