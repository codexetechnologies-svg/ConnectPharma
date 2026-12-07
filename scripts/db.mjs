import { createPool, createSql as createTaggedSql } from '../server/database.mjs';
import { loadLocalEnv } from '../server/env.mjs';

loadLocalEnv();

export function createSql(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL must be configured.');
  return createTaggedSql(createPool(connectionString));
}
