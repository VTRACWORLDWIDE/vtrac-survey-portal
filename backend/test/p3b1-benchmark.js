import request from 'supertest';
import { performance } from 'node:perf_hooks';
process.env.NODE_ENV = 'test';
process.env.TEST_DATABASE_URL = 'postgres://surveyos_test:surveyos_test_only@127.0.0.1:55433/vtrac_survey_test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.ADMIN_USERNAME = 'admin'; process.env.ADMIN_PASSWORD = 'test-admin-password'; process.env.ADMIN_TOKEN_SECRET = 'p3b1-test-secret'; process.env.SURVEYOS_DISABLE_AUTO_START = '1';
const { app, ensureDatabase } = await import('../src/server.js');
const { pool, query } = await import('../src/db.js');
await query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'); await ensureDatabase();
const login = await request(app).post('/api/admin/login').send({ username: 'admin', password: 'test-admin-password' });
const token = login.body.token; const project = (await query(`SELECT id, slug FROM survey_projects WHERE slug = 'pilot-survey'`)).rows[0];
const surveyConfig = (await request(app).get('/api/survey-config').query({ project: project.slug })).body;
const requiredAnswers = Object.fromEntries((surveyConfig.questions || []).filter((question) => question.required).map((question) => [question.id, Array.isArray(question.options) ? question.options[0] : 'Synthetic answer']));
await query(`INSERT INTO survey_questions (project_id, question_key, label, type, options, required, sort_order) VALUES ($1,'dq_choice','Quality choice','select','["A","B","C"]',FALSE,900),($1,'dq_text','Quality text','text','[]',FALSE,901),($1,'dq_number','Quality number','number','[]',TRUE,902),($1,'dq_cross','Comparison number','number','[]',FALSE,903),($1,'dq_date','Quality date','date','[]',FALSE,904) ON CONFLICT (project_id, question_key) DO NOTHING`, [project.id]);
const questions = (await query(`SELECT id, question_key, label, type, options, required FROM survey_questions WHERE project_id = $1 AND question_key LIKE 'dq_%' ORDER BY sort_order`, [project.id])).rows.map((row) => ({ ...row, id: String(row.id) }));
const id = (key) => questions.find((question) => question.question_key === key).id;
const rules = [
  { id: 'required-number', name: 'Number required', category: 'required', questionId: id('dq_number'), severity: 'warning' },
  { id: 'numeric-range', name: 'Number range', category: 'numeric', questionId: id('dq_number'), severity: 'error', parameters: { min: 0, max: 100 } },
  { id: 'text-trim', name: 'Trim text', category: 'text', questionId: id('dq_text'), severity: 'warning' },
  { id: 'category-check', name: 'Category check', category: 'category', questionId: id('dq_choice'), severity: 'warning' },
  { id: 'gps-check', name: 'GPS check', category: 'gps', questionId: id('dq_choice'), severity: 'warning', parameters: { accuracyThreshold: 50 } },
  { id: 'date-check', name: 'Date/time check', category: 'datetime', questionId: id('dq_date'), severity: 'warning' },
  { id: 'cross-check', name: 'Cross-field check', category: 'crossField', questionIds: [id('dq_number'), id('dq_cross')], severity: 'error', parameters: { operator: 'gte' } },
  { id: 'duplicate-check', name: 'Duplicate check', category: 'duplicate', questionIds: [id('dq_choice'), id('dq_text')], severity: 'warning' }
];
const auth = { Authorization: `Bearer ${token}` }; const sizes = String(process.env.P3B_SIZES || '3080,10000,50000,100000').split(',').map(Number); const levels = String(process.env.P3B_LEVELS || '1,5,10,20').split(',').map(Number); const results = [];
for (const size of sizes) {
  await query('DELETE FROM survey_responses');
  await query(`INSERT INTO survey_responses (project_id, enumerator_name, location, answers, latitude, longitude, gps_accuracy, client_submission_id) SELECT $1,'Enumerator '||(n%40),'Synthetic',jsonb_build_object($2::text,CASE WHEN n%17=0 THEN 'bad' ELSE (n%101)::text END,$3::text,CASE WHEN n%11=0 THEN ' Text ' ELSE CASE WHEN n%3=0 THEN 'A' WHEN n%3=1 THEN 'B' ELSE 'C' END END,$4::text,(n%101)::text,$5::text,'2026-12-01'),CASE WHEN n%19=0 THEN 91 ELSE 12.9 END,CASE WHEN n%19=0 THEN 200 ELSE 77.6 END,CASE WHEN n%23=0 THEN 100 ELSE 5 END,'p3b-bench-'||n FROM generate_series(1,$6::int) n`, [project.id, id('dq_number'), id('dq_text'), id('dq_choice'), id('dq_cross'), size]);
  for (const concurrency of levels) {
    const elapsed = []; let errors = 0; const started = performance.now();
    await Promise.all(Array.from({ length: concurrency }, async () => { const t = performance.now(); const response = await request(app).post('/api/quality/validate').set(auth).send({ projectId: project.id, rules }); elapsed.push(performance.now() - t); if (response.status !== 200) errors += 1; }));
    elapsed.sort((a, b) => a - b); const q = (ratio) => elapsed[Math.min(elapsed.length - 1, Math.floor((elapsed.length - 1) * ratio))] || 0;
    results.push({ size, ruleCount: rules.length, concurrency, medianMs: Number(q(.5).toFixed(2)), p95Ms: Number(q(.95).toFixed(2)), maxMs: Number(Math.max(...elapsed).toFixed(2)), throughputPerSecond: Number((concurrency / ((performance.now() - started) / 1000)).toFixed(2)), errorRate: errors / concurrency, memoryMb: Number((process.memoryUsage().rss / 1024 / 1024).toFixed(1)) });
  }
  for (const format of ['csv', 'xlsx']) { const started = performance.now(); const response = await request(app).post('/api/quality/validate').set(auth).send({ projectId: project.id, rules, format }); const exportPayload = typeof response.body === 'object' && Object.keys(response.body || {}).length ? JSON.stringify(response.body) : response.text || ''; results.push({ size, export: format, status: response.status, elapsedMs: Number((performance.now() - started).toFixed(2)), payloadBytes: Buffer.byteLength(exportPayload) }); }
  const submissions = await Promise.all(Array.from({ length: 5 }, (_, n) => request(app).post('/api/responses').send({ projectSlug: project.slug, enumeratorName: 'P3B benchmark', location: surveyConfig.locations?.[0] || 'Synthetic', answers: { ...requiredAnswers, dq_number: '1', dq_choice: 'A', dq_text: `submission-${size}-${n}` }, clientSubmissionId: `p3b-submit-${size}-${n}` })));
  results.push({ size, concurrentSubmissionCount: submissions.filter((response) => response.status === 201).length, submissionStatuses: submissions.map((response) => response.status), submissionErrors: submissions.map((response) => response.body?.error || '') });
}
console.log(JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2)); await pool.end();
