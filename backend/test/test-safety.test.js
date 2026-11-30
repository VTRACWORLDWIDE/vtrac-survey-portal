import { afterEach, describe, expect, it } from 'vitest';
import { assertSafeTestDatabase } from '../src/test-safety.js';

const originalNodeEnv = process.env.NODE_ENV;
const originalDatabaseUrl = process.env.DATABASE_URL;
const originalTestDatabaseUrl = process.env.TEST_DATABASE_URL;

afterEach(() => {
  process.env.NODE_ENV = originalNodeEnv;
  process.env.DATABASE_URL = originalDatabaseUrl;
  process.env.TEST_DATABASE_URL = originalTestDatabaseUrl;
});

describe('test database safety', () => {
  it('accepts only a local database ending in _test', () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgres://user:pass@127.0.0.1:55433/surveyos_test';
    process.env.TEST_DATABASE_URL = process.env.DATABASE_URL;
    expect(assertSafeTestDatabase().pathname).toBe('/surveyos_test');
  });

  it.each([
    ['production mode', 'production', 'postgres://user:pass@127.0.0.1:55433/surveyos_test'],
    ['remote host', 'test', 'postgres://user:pass@database.example.com/surveyos_test'],
    ['non-test name', 'test', 'postgres://user:pass@127.0.0.1:55433/surveyos']
  ])('rejects %s', (_label, nodeEnv, databaseUrl) => {
    process.env.NODE_ENV = nodeEnv;
    process.env.DATABASE_URL = databaseUrl;
    process.env.TEST_DATABASE_URL = databaseUrl;
    expect(() => assertSafeTestDatabase()).toThrow(/Refusing/);
  });
});
