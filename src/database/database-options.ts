import { join } from 'node:path';
import { DataSourceOptions } from 'typeorm';
import { DatabaseVariables } from '../config/environment';
import { entities } from './entities';
import { SnakeNamingStrategy } from './snake-naming.strategy';

const CONNECTION_TIMEOUT_MS = 5000;
const QUERY_TIMEOUT_MS = 15000;

export function buildDataSourceOptions(
  variables: DatabaseVariables,
): DataSourceOptions {
  return {
    type: 'postgres',
    host: variables.DB_HOST,
    port: variables.DB_PORT,
    username: variables.DB_USER,
    password: variables.DB_PASSWORD,
    database: variables.DB_NAME,
    connectTimeoutMS: CONNECTION_TIMEOUT_MS,
    namingStrategy: new SnakeNamingStrategy(),
    entities,
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    migrationsTableName: 'migrations',
    synchronize: false,
    uuidExtension: 'pgcrypto',
    installExtensions: false,
    extra: { query_timeout: QUERY_TIMEOUT_MS },
  };
}
