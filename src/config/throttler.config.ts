import { ConfigService } from '@nestjs/config';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import { EnvironmentVariables } from './environment';

export function buildThrottlerOptions(
  config: ConfigService<EnvironmentVariables, true>,
): ThrottlerModuleOptions {
  return {
    throttlers: [
      {
        ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
        limit: config.get('THROTTLE_LIMIT', { infer: true }),
      },
    ],
  };
}
