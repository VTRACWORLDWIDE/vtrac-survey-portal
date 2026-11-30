const APPROVED_TEST_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'postgres-test']);

export function assertSafeTestDatabase(databaseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL) {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Refusing test database access unless NODE_ENV=test.');
  }
  if (!databaseUrl) {
    throw new Error('TEST_DATABASE_URL is required for database-backed tests.');
  }

  const parsed = new URL(databaseUrl);
  const databaseName = parsed.pathname.replace(/^\//, '');
  if (!APPROVED_TEST_HOSTS.has(parsed.hostname)) {
    throw new Error(`Refusing non-local test database host: ${parsed.hostname}`);
  }
  if (!databaseName.endsWith('_test')) {
    throw new Error(`Refusing database without _test suffix: ${databaseName}`);
  }
  if (process.env.DATABASE_URL && process.env.TEST_DATABASE_URL && process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL) {
    throw new Error('DATABASE_URL must exactly match TEST_DATABASE_URL during tests.');
  }
  return parsed;
}
