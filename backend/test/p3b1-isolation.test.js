import crypto from 'node:crypto';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.TEST_DATABASE_URL = 'postgres://surveyos_test:surveyos_test_only@127.0.0.1:55433/vtrac_survey_test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.ADMIN_USERNAME = 'admin'; process.env.ADMIN_PASSWORD = 'test-admin-password'; process.env.ADMIN_TOKEN_SECRET = 'p3b1-isolation-secret'; process.env.SURVEYOS_DISABLE_AUTO_START = '1';

let app; let query; let ids; const password = 'fixture-password-123';
const hashPassword = (value) => { const salt = crypto.randomBytes(16).toString('base64url'); const hash = crypto.scryptSync(value, salt, 64).toString('base64url'); return `scrypt$${salt}$${hash}`; };

async function login(username) {
  const response = await request(app).post('/api/admin/login').send({ username, password });
  expect(response.status).toBe(200);
  return response.body.token;
}

beforeAll(async () => {
  ({ app } = await import('../src/server.js'));
  ({ query } = await import('../src/db.js'));
  await query(`DELETE FROM survey_responses WHERE project_id IN (SELECT id FROM survey_projects WHERE slug IN ('p3b1-a1','p3b1-a2','p3b1-b1'))`);
  await query(`DELETE FROM survey_questions WHERE project_id IN (SELECT id FROM survey_projects WHERE slug IN ('p3b1-a1','p3b1-a2','p3b1-b1'))`);
  await query(`DELETE FROM staff_accounts WHERE username IN ('p3b1-org-a','p3b1-project-a','p3b1-org-b')`);
  await query(`DELETE FROM survey_projects WHERE slug IN ('p3b1-a1','p3b1-a2','p3b1-b1')`);
  await query(`DELETE FROM survey_workspaces WHERE slug IN ('p3b1-workspace-a','p3b1-workspace-b')`);
  await query(`DELETE FROM survey_organisations WHERE slug IN ('p3b1-org-a','p3b1-org-b')`);
  const orgA = (await query(`INSERT INTO survey_organisations (name, slug) VALUES ('P3B1 Organisation A', 'p3b1-org-a') RETURNING id`)).rows[0].id;
  const orgB = (await query(`INSERT INTO survey_organisations (name, slug) VALUES ('P3B1 Organisation B', 'p3b1-org-b') RETURNING id`)).rows[0].id;
  const workspaceA = (await query(`INSERT INTO survey_workspaces (organisation_id, name, slug) VALUES ($1, 'P3B1 Workspace A', 'p3b1-workspace-a') RETURNING id`, [orgA])).rows[0].id;
  const workspaceB = (await query(`INSERT INTO survey_workspaces (organisation_id, name, slug) VALUES ($1, 'P3B1 Workspace B', 'p3b1-workspace-b') RETURNING id`, [orgB])).rows[0].id;
  const projectA1 = (await query(`INSERT INTO survey_projects (organisation_id, workspace_id, owner_username, name, slug, description, locations) VALUES ($1,$2,'fixture-a','P3B1 A1','p3b1-a1','Fixture project A1',ARRAY['A']) RETURNING id`, [orgA, workspaceA])).rows[0].id;
  const projectA2 = (await query(`INSERT INTO survey_projects (organisation_id, workspace_id, owner_username, name, slug, description, locations) VALUES ($1,$2,'fixture-a','P3B1 A2','p3b1-a2','Fixture project A2',ARRAY['A']) RETURNING id`, [orgA, workspaceA])).rows[0].id;
  const projectB = (await query(`INSERT INTO survey_projects (organisation_id, workspace_id, owner_username, name, slug, description, locations) VALUES ($1,$2,'fixture-b','P3B1 B1','p3b1-b1','Fixture project B1',ARRAY['B']) RETURNING id`, [orgB, workspaceB])).rows[0].id;
  for (const [projectId, key, label] of [[projectA1, 'a_question', 'A question'], [projectA2, 'a2_question', 'A2 question'], [projectB, 'b_question', 'B question']]) await query(`INSERT INTO survey_questions (project_id, question_key, label, type, options, required, sort_order) VALUES ($1,$2,$3,'text','[]',false,1)`, [projectId, key, label]);
  const responseB = (await query(`INSERT INTO survey_responses (project_id, organisation_id, workspace_id, enumerator_name, location, respondent_phone, answers) VALUES ($1,$2,$3,'Fixture B Enumerator','B','9999999999',$4) RETURNING id`, [projectB, orgB, workspaceB, JSON.stringify({ b_question: 'restricted B value' })])).rows[0].id;
  const hash = hashPassword(password);
  await query(`INSERT INTO staff_accounts (username,email,display_name,role,assigned_project_ids,password_hash,is_active,organisation_id,workspace_id) VALUES ('p3b1-org-a','p3b1-org-a@example.test','Org A User','organisationAdmin',ARRAY[]::text[],$1,true,$2,$3),('p3b1-project-a','p3b1-project-a@example.test','Project A User','projectManager',ARRAY[$4]::text[],$1,true,$2,$3),('p3b1-org-b','p3b1-org-b@example.test','Org B User','organisationAdmin',ARRAY[]::text[],$1,true,$5,$6)`, [hash, orgA, workspaceA, String(projectA1), orgB, workspaceB]);
  ids = { orgA: String(orgA), orgB: String(orgB), projectA1: String(projectA1), projectA2: String(projectA2), projectB: String(projectB), responseB: String(responseB) };
});

afterAll(async () => {
  await query(`DELETE FROM survey_responses WHERE project_id IN (SELECT id FROM survey_projects WHERE slug IN ('p3b1-a1','p3b1-a2','p3b1-b1'))`);
  await query(`DELETE FROM survey_questions WHERE project_id IN (SELECT id FROM survey_projects WHERE slug IN ('p3b1-a1','p3b1-a2','p3b1-b1'))`);
  await query(`DELETE FROM staff_accounts WHERE username IN ('p3b1-org-a','p3b1-project-a','p3b1-org-b')`);
  await query(`DELETE FROM survey_projects WHERE slug IN ('p3b1-a1','p3b1-a2','p3b1-b1')`);
  await query(`DELETE FROM survey_workspaces WHERE slug IN ('p3b1-workspace-a','p3b1-workspace-b')`);
  await query(`DELETE FROM survey_organisations WHERE slug IN ('p3b1-org-a','p3b1-org-b')`);
});

describe('P3B.1 isolated organisation and project security', () => {
  it('restricts organisation-scoped users to their own organisation projects', async () => {
    const token = await login('p3b1-org-a');
    const projects = await request(app).get('/api/projects').set('Authorization', `Bearer ${token}`);
    expect(projects.status).toBe(200); expect(projects.body.projects.map((item) => item.id)).toEqual(expect.arrayContaining([ids.projectA1, ids.projectA2])); expect(projects.body.projects.map((item) => item.id)).not.toContain(ids.projectB);
    const foreign = await request(app).get('/api/quality/questions').set('Authorization', `Bearer ${token}`).query({ projectId: ids.projectB });
    expect(foreign.status).toBe(403); expect(JSON.stringify(foreign.body)).not.toContain('restricted B value');
    const validation = await request(app).post('/api/quality/validate').set('Authorization', `Bearer ${token}`).send({ projectId: ids.projectB, rules: [] });
    expect(validation.status).toBe(403); expect(JSON.stringify(validation.body)).not.toContain('restricted B value');
  });

  it('restricts project users and blocks manipulated question, response and export references', async () => {
    const token = await login('p3b1-project-a');
    const own = await request(app).get('/api/quality/questions').set('Authorization', `Bearer ${token}`).query({ projectId: ids.projectA1 });
    expect(own.status).toBe(200);
    const foreign = await request(app).get('/api/quality/questions').set('Authorization', `Bearer ${token}`).query({ projectId: ids.projectA2 });
    expect(foreign.status).toBe(403);
    const manipulatedRule = await request(app).post('/api/quality/validate').set('Authorization', `Bearer ${token}`).send({ projectId: ids.projectA1, rules: [{ category: 'required', questionId: 'b_question' }] });
    expect(manipulatedRule.status).toBe(400);
    const foreignResponse = await request(app).get(`/api/responses/${ids.responseB}`).set('Authorization', `Bearer ${token}`);
    expect(foreignResponse.status).toBe(403); expect(JSON.stringify(foreignResponse.body)).not.toContain('restricted B value');
    const exportResponse = await request(app).get('/api/responses/export.csv').set('Authorization', `Bearer ${token}`).query({ projectId: ids.projectB });
    expect(exportResponse.status).toBe(200); expect(exportResponse.text).not.toContain('restricted B value'); expect(exportResponse.text).not.toContain('9999999999');
  });

  it('does not let Enterprise Preview entitlement expand API permissions', async () => {
    const token = await login('p3b1-project-a');
    const response = await request(app).get('/api/quality/questions').set('Authorization', `Bearer ${token}`).query({ projectId: ids.projectB });
    expect(response.status).toBe(403);
  });
});
