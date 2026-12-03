import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureHttpSecurity } from './config/http-security.config';
import { setupSwagger } from './config/swagger.config';

export const API_PREFIX = 'api/v1';

export function configureApp(app: NestExpressApplication): void {
  configureHttpSecurity(app);
  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();
  setupSwagger(app);
}
