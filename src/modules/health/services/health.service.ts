import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DatabaseUnavailableException } from '../exceptions/database-unavailable.exception';
import { HealthView } from '../views/health.view';

const DATABASE_CHECK_TIMEOUT_MS = 3000;

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(private readonly dataSource: DataSource) {}

  async check(): Promise<HealthView> {
    try {
      await this.pingDatabase();
    } catch (error) {
      this.logger.error({ err: error }, 'Health check failed: database');
      throw new DatabaseUnavailableException();
    }
    return {
      status: 'ok',
      database: 'up',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  private async pingDatabase(): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new Error(
              `Database did not respond within ${DATABASE_CHECK_TIMEOUT_MS}ms`,
            ),
          ),
        DATABASE_CHECK_TIMEOUT_MS,
      );
    });
    try {
      await Promise.race([this.dataSource.query<unknown>('SELECT 1'), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
