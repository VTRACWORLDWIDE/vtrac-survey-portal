import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.TEST_DATABASE_URL = 'postgres://surveyos_test:surveyos_test_only@127.0.0.1:55433/vtrac_survey_test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.ADMIN_USERNAME = 'admin'; process.env.ADMIN_PASSWORD = 'test-admin-password'; process.env.ADMIN_TOKEN_SECRET = 'p3b1-security-secret'; process.env.SURVEYOS_DISABLE_AUTO_START = '1'; process.env.QUALITY_VALIDATION_CONCURRENCY_LIMIT = '2';

let app; let query; let projectId; let token;
beforeAll(async () => {
  ({ app } = await import('../src/server.js'));
  ({ query } = await import('../src/db.js'));
  const login = await request(app).post('/api/admin/login').send({ username: 'admin', password: 'test-admin-password' });
  token = login.body.token;
  projectId = String((await query(`SELECT id FROM survey_projects WHERE slug = 'pilot-survey' LIMIT 1`)).rows[0]?.id || '');
});

describe('P3B.1 quality endpoint security', () => {
  it('requires authentication for metadata and validation', async () => {
    expect((await request(app).get('/api/quality/questions').query({ projectId })).status).toBe(401);
    expect((await request(app).post('/api/quality/validate').send({ projectId, rules: [] })).status).toBe(401);
  });

  it('rejects invalid project and question references server-side', async () => {
    expect((await request(app).get('/api/quality/questions').set('Authorization', `Bearer ${token}`).query({ projectId: '999999999' })).status).toBe(404);
    const response = await request(app).post('/api/quality/validate').set('Authorization', `Bearer ${token}`).send({ projectId, rules: [{ id: 'bad', category: 'numeric', questionId: '999999999', parameters: { min: 0 } }] });
    expect(response.status).toBe(400);
  });

  it('rejects executable expressions and excessive rule counts', async () => {
    const executable = await request(app).post('/api/quality/validate').set('Authorization', `Bearer ${token}`).send({ projectId, rules: [{ id: 'bad', category: 'numeric', questionId: '999999999', expression: 'DROP TABLE survey_responses' }] });
    expect([400, 403]).toContain(executable.status);
    const tooMany = Array.from({ length: 101 }, (_, index) => ({ id: `r-${index}`, category: 'required', questionId: '999999999' }));
    const response = await request(app).post('/api/quality/validate').set('Authorization', `Bearer ${token}`).send({ projectId, rules: tooMany });
    expect(response.status).toBe(400);
  });
});
