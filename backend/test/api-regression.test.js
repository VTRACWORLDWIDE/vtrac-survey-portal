import request from 'supertest';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const testDatabaseUrl = 'postgres://surveyos_test:surveyos_test_only@127.0.0.1:55433/vtrac_survey_test';
process.env.NODE_ENV = 'test';
process.env.TEST_DATABASE_URL = testDatabaseUrl;
process.env.DATABASE_URL = testDatabaseUrl;
process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD = 'test-admin-password';
process.env.ADMIN_TOKEN_SECRET = 'test-only-token-secret';
process.env.SURVEYOS_DISABLE_AUTO_START = '1';
process.env.SURVEYOS_ENTERPRISE_PREVIEW_ENABLED = 'true';
process.env.SURVEYOS_ENTERPRISE_PREVIEW_USERS = 'admin';

let app;
let ensureDatabase;
let pool;
let query;
let token;
let project;

beforeAll(async () => {
  ({ pool, query } = await import('../src/db.js'));
  ({ app, ensureDatabase } = await import('../src/server.js'));
  await query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await ensureDatabase();

  const login = await request(app)
    .post('/api/admin/login')
    .send({ username: 'admin', password: 'test-admin-password' });
  token = login.body.token;
  const projects = await request(app).get('/api/projects').set('Authorization', `Bearer ${token}`);
  project = projects.body.projects.find((item) => item.slug === 'pilot-survey');
});

afterAll(async () => {
  await pool?.end();
});

describe('authentication and protected access', () => {
  it('logs in an authorised preview user with a signed entitlement', async () => {
    const response = await request(app)
      .post('/api/admin/login')
      .send({ username: 'admin', password: 'test-admin-password' });
    expect(response.status).toBe(200);
    expect(response.body.enterprisePreview).toBe(true);
    expect(response.body.token).toMatch(/\./);
  });

  it('rejects invalid and unauthenticated access', async () => {
    const invalid = await request(app).post('/api/admin/login').send({ username: 'admin', password: 'wrong' });
    const protectedResponse = await request(app).get('/api/projects');
    expect(invalid.status).toBe(401);
    expect(protectedResponse.status).toBe(401);
  });

  it('preserves the authenticated session claims', async () => {
    const response = await request(app).get('/api/admin/me').set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ username: 'admin', role: 'admin', enterprisePreview: true });
  });
});

describe('project and public survey lifecycle', () => {
  it('lists the deployed project and resolves its public questionnaire', async () => {
    const projects = await request(app).get('/api/projects').set('Authorization', `Bearer ${token}`);
    const survey = await request(app).get('/api/survey-config').query({ project: project.slug });
    expect(projects.status).toBe(200);
    expect(project.settings.status).toBe('deployed');
    expect(survey.status).toBe(200);
    expect(survey.body.questions.length).toBeGreaterThan(0);
  });

  it('validates required fields, submits, and deduplicates a queued response', async () => {
    const config = (await request(app).get('/api/survey-config').query({ project: project.slug })).body;
    const answers = Object.fromEntries(config.questions.filter((question) => question.required).map((question) => [question.id, question.options?.[0] || 'Synthetic answer']));
    const payload = {
      projectSlug: project.slug,
      enumeratorName: 'Synthetic Enumerator',
      location: config.locations[0],
      answers,
      clientSubmissionId: 'offline-regression-001'
    };
    const invalid = await request(app).post('/api/responses').send({ projectSlug: project.slug });
    const first = await request(app).post('/api/responses').send(payload);
    const retry = await request(app).post('/api/responses').send(payload);
    expect(invalid.status).toBe(400);
    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(retry.body.response.id).toBe(first.body.response.id);
  });
});

describe('response, reporting, and export regression', () => {
  beforeAll(async () => {
    await query(
      `INSERT INTO survey_questions (project_id, question_key, label, type, options, required, sort_order)
       VALUES
        ($1, 'synthetic_city', 'Synthetic city', 'text', '[]'::jsonb, FALSE, 900),
        ($1, 'synthetic_value', 'Synthetic value', 'number', '[]'::jsonb, FALSE, 901)
       ON CONFLICT (project_id, question_key) DO NOTHING`,
      [project.id]
    );
    await query(
      `INSERT INTO survey_responses (project_id, enumerator_name, location, answers, latitude, longitude, client_submission_id)
       SELECT $1, 'Seed Enumerator ' || (n % 8), 'Kadiri',
         jsonb_build_object(
           'age_group', CASE WHEN n % 2 = 0 THEN '18-25' ELSE '26-35' END,
           'occupation', 'Synthetic',
           'synthetic_city', 'City ' || n,
           'synthetic_value', CASE WHEN n % 5 = 0 THEN '0' WHEN n % 5 = 1 THEN '-2.5' ELSE (n % 11)::text END
         ),
         13.0 + (n::numeric / 100000), 77.0 + (n::numeric / 100000), 'seed-' || n
       FROM generate_series(1, 2105) AS n
       ON CONFLICT (client_submission_id) DO NOTHING`,
      [project.id]
    );
  });

  it('reports exact totals and choice frequencies beyond 2,000 responses', async () => {
    const response = await request(app)
      .get('/api/dashboard')
      .query({ projectId: project.id })
      .set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.totals.total_samples).toBe(2106);
    expect(response.body.reportRows).toHaveLength(2000);
    expect(response.body.reportAnswerCoverage.find((row) => row.question_id === 'age_group').answered).toBe(2106);
    expect(response.body.reportFrequencies.filter((row) => row.question_id === 'age_group').reduce((sum, row) => sum + row.frequency, 0)).toBe(2106);
    expect(response.body.questionAnalytics.responseCount).toBe(2106);
    expect(response.body.questionAnalytics.aggregationLimit).toBeNull();
    const city = response.body.questionAnalytics.questions.find((row) => row.questionId === 'synthetic_city');
    const numeric = response.body.questionAnalytics.questions.find((row) => row.questionId === 'synthetic_value');
    expect(city.eligible).toBe(2106);
    expect(city.distinct).toBe(2105);
    expect(city.frequencies[0].percentage).toBeCloseTo(0.05, 2);
    expect(numeric.statistics.valid).toBe(2105);
    expect(numeric.missing).toBe(1);
    expect(numeric.statistics.min).toBe(-2.5);
    expect(response.body.questionAnalytics.gps.valid).toBe(2106);
  });

  it('retrieves response details and existing CSV export structure', async () => {
    const dashboard = await request(app).get('/api/dashboard').query({ projectId: project.id }).set('Authorization', `Bearer ${token}`);
    const responseId = dashboard.body.recent[0].id;
    const details = await request(app).get(`/api/responses/${responseId}`).set('Authorization', `Bearer ${token}`);
    const csv = await request(app).get('/api/responses/export.csv').query({ projectId: project.id }).set('Authorization', `Bearer ${token}`);
    expect(details.status).toBe(200);
    expect(details.body.response.id).toBe(String(responseId));
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('Enumerator');
  });

  it('reconciles filtered raw CSV and XLSX exports with the authorised response scope', async () => {
    const csv = await request(app)
      .get('/api/responses/export.csv')
      .query({ projectId: project.id, location: 'Kadiri' })
      .set('Authorization', `Bearer ${token}`);
    expect(csv.status).toBe(200);
    const csvLines = csv.text.trimEnd().split('\n');
    expect(csvLines.length - 1).toBe(2106);
    expect(csv.text).toContain('Synthetic');

    const xlsx = await request(app)
      .get('/api/responses/export.xlsx')
      .query({ projectId: project.id, location: 'Kadiri' })
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(xlsx.status).toBe(200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsx.body);
    const sheet = workbook.getWorksheet('All Responses');
    expect(sheet.rowCount - 1).toBe(2106);
    expect(sheet.getRow(2).getCell(1).value).toBeTruthy();
  });

  it('protects cross-tab analytics and reconciles analytical exports', async () => {
    const rowQuestionId = project.questions.find((question) => question.type === 'select' || question.type === 'radio')?.id;
    const columnQuestionId = project.questions.find((question) => question.id !== rowQuestionId && (question.type === 'select' || question.type === 'radio'))?.id;
    const unauthorized = await request(app).get('/api/analytics/crosstab').query({ projectId: project.id, rowQuestionId, columnQuestionId });
    expect(unauthorized.status).toBe(401);
    const invalid = await request(app).get('/api/analytics/crosstab').set('Authorization', `Bearer ${token}`).query({ projectId: project.id, rowQuestionId: 'not_a_question', columnQuestionId });
    expect(invalid.status).toBe(400);
    const table = await request(app).get('/api/analytics/crosstab').set('Authorization', `Bearer ${token}`).query({ projectId: project.id, rowQuestionId, columnQuestionId, measure: 'rowPercentage' });
    expect(table.status).toBe(200);
    expect(table.body.crossTab.grandTotal).toBeGreaterThan(2000);
    const csv = await request(app).get('/api/analytics/crosstab').set('Authorization', `Bearer ${token}`).query({ projectId: project.id, rowQuestionId, columnQuestionId, format: 'csv' });
    expect(csv.status).toBe(200);
    expect(csv.text).toContain(project.questions.find((question) => question.id === rowQuestionId).label);
    const xlsx = await request(app).get('/api/analytics/crosstab').set('Authorization', `Bearer ${token}`).query({ projectId: project.id, rowQuestionId, columnQuestionId, format: 'xlsx' }).buffer(true).parse((response, callback) => { const chunks = []; response.on('data', (chunk) => chunks.push(chunk)); response.on('end', () => callback(null, Buffer.concat(chunks))); });
    expect(xlsx.status).toBe(200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsx.body);
    expect(workbook.getWorksheet('Metadata').getCell('B5').value).toBeGreaterThan(2000);
  });
});
