import assert from 'node:assert/strict';
import test from 'node:test';
import { createPool, createRequestScopedSql, createSql } from './database.mjs';

test('database TLS certificate verification defaults to enabled', async () => {
  const previous = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
  delete process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
  const pool = createPool('postgresql://test:test@localhost/test?sslmode=require');
  try {
    assert.equal(pool.options.ssl.rejectUnauthorized, true);
  } finally {
    await pool.end();
    if (previous === undefined) delete process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
    else process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = previous;
  }
});

test('database TLS certificate verification can only be disabled explicitly', async () => {
  const previous = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
  process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = 'false';
  const pool = createPool('postgresql://test:test@localhost/test?sslmode=require');
  try {
    assert.equal(pool.options.ssl.rejectUnauthorized, false);
  } finally {
    await pool.end();
    if (previous === undefined) delete process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
    else process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = previous;
  }
});

test('database TLS configuration rejects invalid values', () => {
  const previous = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
  process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = 'sometimes';
  try {
    assert.throws(
      () => createPool('postgresql://test:test@localhost/test'),
      /DATABASE_SSL_REJECT_UNAUTHORIZED must be "true" or "false"/
    );
  } finally {
    if (previous === undefined) delete process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
    else process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = previous;
  }
});

test('tagged queries bind values and serialize JSON parameters', async () => {
  let call;
  const sql = createSql({
    async query(text, values) {
      call = { text, values };
      return { rows: [{ id: 'user-1' }] };
    }
  });

  const rows = await sql`select ${'user-1'} as id, ${sql.json({ active: true })}::jsonb as settings`;

  assert.deepEqual(rows, [{ id: 'user-1' }]);
  assert.deepEqual(call, {
    text: 'select $1 as id, $2::jsonb as settings',
    values: ['user-1', '{"active":true}']
  });
});

test('transactions commit and release their pooled client', async () => {
  const events = [];
  const client = {
    async query(text, values) {
      events.push({ text, values });
      return { rows: [] };
    },
    release() {
      events.push({ text: 'RELEASE' });
    }
  };
  const sql = createSql({
    async connect() {
      return client;
    }
  });

  const result = await sql.begin(async (tx) => {
    await tx`update users set status = ${'approved'} where id = ${'user-1'}`;
    return 'done';
  });

  assert.equal(result, 'done');
  assert.deepEqual(events.map((event) => event.text), [
    'BEGIN',
    'update users set status = $1 where id = $2',
    'COMMIT',
    'RELEASE'
  ]);
});

test('transactions roll back and release when the callback fails', async () => {
  const events = [];
  const client = {
    async query(text) {
      events.push(text);
      return { rows: [] };
    },
    release() {
      events.push('RELEASE');
    }
  };
  const sql = createSql({
    async connect() {
      return client;
    }
  });
  const failure = new Error('transaction failed');

  await assert.rejects(sql.begin(async () => { throw failure; }), failure);
  assert.deepEqual(events, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('transactions can use a request-scoped connected client', async () => {
  const events = [];
  const client = {
    async query(text) {
      events.push(text);
      return { rows: [] };
    }
  };
  const sql = createSql(client, { transactionClient: true });

  await sql.begin(async (tx) => {
    await tx`select ${'request-client'}`;
  });

  assert.deepEqual(events, ['BEGIN', 'select $1', 'COMMIT']);
});

test('request-scoped SQL uses only the client in the active async context', async () => {
  const requestSql = createRequestScopedSql();
  const calls = [];
  const scopedSql = createSql({
    async query(text, values) {
      calls.push({ text, values });
      return { rows: [{ value: values[0] }] };
    }
  });

  await assert.rejects(requestSql.sql`select ${'outside'}`, /No request-scoped PostgreSQL client is active/);
  const rows = await requestSql.runWithSql(scopedSql, () => requestSql.sql`select ${'inside'}`);

  assert.deepEqual(rows, [{ value: 'inside' }]);
  assert.deepEqual(calls, [{ text: 'select $1', values: ['inside'] }]);
});
