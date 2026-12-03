import { INestApplication } from '@nestjs/common';
import { setupSwagger } from './config/swagger.config';

export const API_PREFIX = 'api/v1';

export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();
  setupSwagger(app);
}
