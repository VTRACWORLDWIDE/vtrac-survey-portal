import request from 'supertest';
import { performance } from 'node:perf_hooks';
process.env.NODE_ENV = 'test';
process.env.TEST_DATABASE_URL = 'postgres://surveyos_test:surveyos_test_only@127.0.0.1:55433/vtrac_survey_test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.ADMIN_USERNAME = 'admin'; process.env.ADMIN_PASSWORD = 'test-admin-password'; process.env.ADMIN_TOKEN_SECRET = 'test-only-token-secret'; process.env.SURVEYOS_DISABLE_AUTO_START = '1'; process.env.SURVEYOS_ENTERPRISE_PREVIEW_ENABLED = 'true'; process.env.SURVEYOS_ENTERPRISE_PREVIEW_USERS = 'admin';
const { app, ensureDatabase } = await import('../src/server.js');
const { pool, query } = await import('../src/db.js');
await query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'); await ensureDatabase();
const login = await request(app).post('/api/admin/login').send({ username: 'admin', password: 'test-admin-password' });
const token = login.body.token; const project = (await query(`SELECT id FROM survey_projects WHERE slug = 'pilot-survey'`)).rows[0];
const surveyConfig = (await request(app).get('/api/survey-config').query({ project: 'pilot-survey' })).body;
const requiredAnswers = Object.fromEntries((surveyConfig.questions || []).filter((question) => question.required).map((question) => [question.id, question.options?.[0] || 'Synthetic answer']));
await query(`INSERT INTO survey_questions (project_id, question_key, label, type, options, required, sort_order) VALUES ($1,'bench_choice','Benchmark choice','select','["A","B","C"]',FALSE,900),($1,'bench_group','Benchmark group','select','["X","Y","Z"]',FALSE,901),($1,'bench_number','Benchmark number','number','[]',FALSE,902) ON CONFLICT (project_id, question_key) DO NOTHING`, [project.id]);
const sizes = [3080, 10000, 50000, 100000]; const concurrencyLevels = [1, 5, 10, 20]; const results = [];
for (const size of sizes) {
  await query('DELETE FROM survey_responses');
  await query(`INSERT INTO survey_responses (project_id, enumerator_name, location, answers, client_submission_id) SELECT $1,'Bench '||(n%20),'Synthetic',jsonb_build_object('bench_choice',CASE WHEN n%3=0 THEN 'A' WHEN n%3=1 THEN 'B' ELSE 'C' END,'bench_group',CASE WHEN n%3=0 THEN 'X' WHEN n%3=1 THEN 'Y' ELSE 'Z' END,'bench_number',CASE WHEN n%17=0 THEN 'bad' WHEN n%11=0 THEN '0' WHEN n%13=0 THEN '-2.5' ELSE (n%101)::text END),'p3a-bench-'||n FROM generate_series(1,$2::int) n`, [project.id, size]);
  for (const concurrency of concurrencyLevels) {
    for (const endpoint of ['crosstab', 'numeric']) {
      const timings = []; let errors = 0; const started = performance.now();
      await Promise.all(Array.from({ length: concurrency }, async () => { const t = performance.now(); const response = endpoint === 'crosstab' ? await request(app).get('/api/analytics/crosstab').query({ projectId: project.id, rowQuestionId: 'bench_choice', columnQuestionId: 'bench_group' }).set('Authorization', `Bearer ${token}`) : await request(app).get('/api/analytics/numeric').query({ projectId: project.id, measureQuestionId: 'bench_number', groupQuestionId: 'bench_group' }).set('Authorization', `Bearer ${token}`); timings.push(performance.now() - t); if (response.status !== 200) errors += 1; }));
      timings.sort((a,b) => a-b); const p = (q) => timings[Math.min(timings.length-1, Math.floor((timings.length-1)*q))] || 0; const payload = endpoint === 'crosstab' ? await request(app).get('/api/analytics/crosstab').query({ projectId: project.id, rowQuestionId: 'bench_choice', columnQuestionId: 'bench_group' }).set('Authorization', `Bearer ${token}`) : await request(app).get('/api/analytics/numeric').query({ projectId: project.id, measureQuestionId: 'bench_number', groupQuestionId: 'bench_group' }).set('Authorization', `Bearer ${token}`);
      results.push({ size, endpoint, concurrency, medianMs: Number(p(.5).toFixed(2)), p95Ms: Number(p(.95).toFixed(2)), maxMs: Number(Math.max(...timings).toFixed(2)), throughputPerSecond: Number((concurrency / ((performance.now()-started)/1000)).toFixed(2)), errorRate: errors / concurrency, payloadBytes: Buffer.byteLength(JSON.stringify(payload.body)), poolMax: pool.options.max });
    }
  }
  const submitStarted = performance.now(); const submissions = await Promise.all(Array.from({ length: 5 }, (_, index) => request(app).post('/api/responses').send({ projectSlug: 'pilot-survey', enumeratorName: 'P3A benchmark', location: surveyConfig.locations?.[0] || 'Synthetic', answers: { ...requiredAnswers, bench_choice: 'A', bench_group: 'X', bench_number: '1' }, clientSubmissionId: `p3a-submit-${size}-${index}` }))); results.push({ size, concurrentSubmissionCount: submissions.filter((response) => response.status === 201).length, submissionElapsedMs: Number((performance.now()-submitStarted).toFixed(2)) });
}
console.log(JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2)); await pool.end();
