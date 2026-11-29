import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { SplashService } from './splash.service';
import { SubscribeDto } from './dto/subscribe.dto';

/**
 * Splash/bootstrap routes mirror the Flutter splash data source (under /api/v1, public):
 *   GET  /config
 *   GET  /module
 *   GET  /flutter-landing-page
 *   POST /newsletter/subscribe
 */
@ApiTags('splash')
@Controller()
export class SplashController {
  constructor(private readonly splash: SplashService) {}

  @Public()
  @Get('config')
  @ApiOperation({ summary: 'Global app configuration' })
  config() {
    return this.splash.getConfig();
  }

  @Public()
  @Get('module')
  @ApiOperation({ summary: 'List storefront modules' })
  modules() {
    return this.splash.getModules();
  }

  @Public()
  @Get('flutter-landing-page')
  @ApiOperation({ summary: 'Landing-page content (optional)' })
  landing() {
    return this.splash.getLandingPage();
  }

  @Public()
  @Post('newsletter/subscribe')
  @ApiOperation({ summary: 'Subscribe an email to the newsletter' })
  subscribe(@Body() dto: SubscribeDto) {
    return this.splash.subscribe(dto.email);
  }
}
