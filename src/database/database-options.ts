import { join } from 'node:path';
import { DataSourceOptions } from 'typeorm';
import { DatabaseVariables } from '../config/environment';
import { entities } from './entities';
import { SnakeNamingStrategy } from './snake-naming.strategy';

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
    namingStrategy: new SnakeNamingStrategy(),
    entities,
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    migrationsTableName: 'migrations',
    synchronize: false,
    uuidExtension: 'pgcrypto',
    installExtensions: false,
  };
}
