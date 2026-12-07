import { Pool } from 'pg';

function shouldVerifyDatabaseTlsCertificate() {
  const setting = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
  if (setting === undefined || setting.trim() === '') return true;

  const normalized = setting.trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  throw new Error('DATABASE_SSL_REJECT_UNAUTHORIZED must be "true" or "false".');
}

export function createPool(connectionString, overrides = {}) {
  if (!connectionString) return null;

  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: shouldVerifyDatabaseTlsCertificate() },
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    ...overrides
  });
  pool.on('error', (err) => console.error('Unexpected PG pool error', err));
  return pool;
}

export function createSql(queryable) {
  const sql = async (strings, ...values) => {
    if (!Array.isArray(strings) || typeof strings[0] !== 'string' || strings.length !== values.length + 1) {
      throw new TypeError('Database queries must use a tagged template literal.');
    }

    let text = strings[0];
    for (let index = 0; index < values.length; index += 1) {
      text += `$${index + 1}${strings[index + 1]}`;
    }

    const result = await queryable.query(text, values);
    return result.rows;
  };

  sql.json = (value) => {
    const json = JSON.stringify(value);
    if (json === undefined) throw new TypeError('Cannot serialize undefined as JSON.');
    return json;
  };

  sql.begin = async (callback) => {
    if (typeof queryable.connect !== 'function') {
      throw new Error('Transactions require a PostgreSQL connection pool.');
    }
    const client = await queryable.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(createSql(client));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('PostgreSQL transaction rollback failed:', rollbackError);
      }
      throw error;
    } finally {
      client.release();
    }
  };

  sql.end = () => {
    if (typeof queryable.end === 'function') return queryable.end();
    return Promise.resolve();
  };

  return sql;
}
