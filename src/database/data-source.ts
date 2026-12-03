import 'dotenv/config';
import { DataSource } from 'typeorm';
import { validateDatabaseVariables } from '../config/env.validation';
import { buildDataSourceOptions } from './database-options';

export default new DataSource(
  buildDataSourceOptions(validateDatabaseVariables(process.env)),
);
