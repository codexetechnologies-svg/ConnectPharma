import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPool } from '../server/database.mjs';
import { loadLocalEnv } from '../server/env.mjs';

loadLocalEnv();

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('Set DIRECT_URL (preferred) or DATABASE_URL before running migrations.');
}

const pool = createPool(connectionString, { max: 1, connectionTimeoutMillis: 30_000 });
const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'database', 'migrations');
const requiredTables = [
  'users',
  'auth_tokens',
  'otp_verifications',
  'shop_users',
  'master_medicines',
  'suppliers',
  'medical_shops',
  'supplier_listings',
  'enquiries',
  'subscription_plans',
  'user_subscriptions',
  'kyc_documents',
  'admin_audit_logs',
  'billing_payments',
  'account_deletion_jobs',
  'connectpharma_schema_migrations'
];

function checksum(contents) {
  return createHash('sha256').update(contents).digest('hex');
}

function withoutFileTransaction(contents) {
  return contents
    .replace(/^\s*BEGIN\s*;\s*/i, '')
    .replace(/\s*COMMIT\s*;\s*$/i, '');
}

async function connectWithRetry() {
  const retryableCodes = new Set(['EAI_AGAIN', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET']);
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await pool.connect();
    } catch (error) {
      const code = error.code || error.cause?.code;
      if (!retryableCodes.has(code) || attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
  throw new Error('Could not connect to the migration database.');
}

async function run() {
  let client;
  try {
    client = await connectWithRetry();
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.connectpharma_schema_migrations (
        filename text PRIMARY KEY,
        checksum char(64) NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const { rows: appliedRows } = await client.query(
      'SELECT filename, checksum FROM public.connectpharma_schema_migrations'
    );
    const applied = new Map(appliedRows.map((row) => [row.filename, row.checksum.trim()]));
    if (applied.size === 0) {
      const { rows: existingSchema } = await client.query(
        "SELECT to_regclass('public.users') AS users_table"
      );
      if (existingSchema[0].users_table) {
        throw new Error(
          'Existing users table found without migration history. Refusing to run the non-idempotent initial migration; reconcile the schema before retrying.'
        );
      }
    }

    const filenames = (await readdir(migrationsDir))
      .filter((filename) => filename.endsWith('.sql'))
      .sort((left, right) => left.localeCompare(right));
    if (filenames.length === 0) throw new Error(`No SQL migrations found in ${migrationsDir}.`);

    for (const filename of filenames) {
      const contents = await readFile(join(migrationsDir, filename), 'utf8');
      const fileChecksum = checksum(contents);
      if (applied.has(filename)) {
        if (applied.get(filename) !== fileChecksum) {
          throw new Error(`Applied migration ${filename} has changed; refusing to continue.`);
        }
        console.log(`Already applied ${filename}`);
        continue;
      }

      await client.query('BEGIN');
      try {
        await client.query(withoutFileTransaction(contents));
        await client.query(
          'INSERT INTO public.connectpharma_schema_migrations (filename, checksum) VALUES ($1, $2)',
          [filename, fileChecksum]
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${filename} failed.`, { cause: error });
      }
      applied.set(filename, fileChecksum);
      console.log(`Applied ${filename}`);
    }

    const { rows: foundRows } = await client.query(
      `SELECT table_name
       FROM unnest($1::text[]) AS required(table_name)
       WHERE to_regclass('public.' || table_name) IS NOT NULL`,
      [requiredTables]
    );
    const found = new Set(foundRows.map((row) => row.table_name));
    const missing = requiredTables.filter((table) => !found.has(table));
    if (missing.length) throw new Error(`Migration verification failed; missing tables: ${missing.join(', ')}`);
    console.log(`Migration verification passed; verified tables: ${requiredTables.join(', ')}.`);
  } finally {
    client?.release();
    await pool.end();
  }
}

await run();
