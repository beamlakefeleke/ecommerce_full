import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { join } from 'path';
import { AppModule } from './app.module';
import { RedisIoAdapter } from './common/ws/redis-io.adapter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: false,
  });
  const config = app.get(ConfigService);

  const prefix = config.get<string>('apiPrefix') ?? 'api/v1';
  // Static HTML pages are served at ROOT paths (the client fetches them without the
  // /api/v1 prefix), so exclude those six routes from the global prefix.
  app.setGlobalPrefix(prefix, {
    exclude: [
      'about-us',
      'privacy-policy',
      'terms-and-conditions',
      'cancelation',
      'refund',
      'shipping-policy',
    ],
  });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.enableCors({
    origin: config.get<string[]>('corsOrigins') ?? '*',
    credentials: true,
  });

  // Serve uploaded files (chat images, etc.) from /uploads.
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidUnknownValues: false,
    }),
  );

  // Redis-backed Socket.IO adapter so realtime (chat) scales across instances.
  const wsAdapter = new RedisIoAdapter(app, config);
  await wsAdapter.connectToRedis();
  app.useWebSocketAdapter(wsAdapter);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('addismart API')
    .setDescription(
      'Multi-vendor marketplace backend. Endpoints mirror the Flutter client contract.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup(`${prefix}/docs`, app, document);

  const port = config.get<number>('port') ?? 3000;
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`addismart backend listening on http://localhost:${port}/${prefix}`);
}

void bootstrap();
