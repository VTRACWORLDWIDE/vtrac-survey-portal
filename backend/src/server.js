import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import ExcelJS from 'exceljs';
import { stringify } from 'csv-stringify/sync';
import { pool, query } from './db.js';
import nodemailer from 'nodemailer';
import { assertSafeTestDatabase } from './test-safety.js';
import { aggregateQuestions, crossTabulate, groupedNumericStatistics } from './analytics.js';
import { defaultQualityRules, validateResponses, validateRuleConfiguration } from './dataQuality.js';

const app = express();
const port = Number(process.env.PORT || 8081);
const localDateExpression = `(submitted_at AT TIME ZONE 'Asia/Kolkata')::date`;
const adminUsername = process.env.ADMIN_USERNAME || 'admin';
const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
const adminDisplayName = process.env.ADMIN_DISPLAY_NAME || 'Admin';
const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL || '');
const publicAppUrl = String(process.env.PUBLIC_APP_URL || process.env.APP_URL || 'https://survey.vtracworldwide.com').replace(/\/+$/, '');
const smtpHost = process.env.SMTP_HOST || process.env.MAIL_HOST || 'smtp-relay.gmail.com';
const smtpPort = Number(process.env.SMTP_PORT || process.env.MAIL_PORT || 587);
const smtpSecure = String(process.env.SMTP_SECURE || process.env.MAIL_SECURE || 'false').toLowerCase() === 'true';
const smtpUser = process.env.SMTP_USER || process.env.MAIL_USER || '';
const smtpPassword = process.env.SMTP_PASS || process.env.SMTP_PASSWORD || process.env.MAIL_PASSWORD || '';
const smtpHeloName = process.env.SMTP_HELO_NAME || 'survey.vtracworldwide.com';
const mailFrom = process.env.SMTP_FROM || process.env.MAIL_FROM || 'VTRAC Survey Portal <data@vtracworldwide.com>';
const recoveryNotifyEmail = normalizeEmail(process.env.RECOVERY_NOTIFY_EMAIL || process.env.SUPPORT_EMAIL || adminEmail || 'nagendra@vtracworldwide.com');
const mailTransport = createMailTransport();
const clientUsername = process.env.CLIENT_USERNAME || 'client';
const clientPassword = process.env.CLIENT_PASSWORD || 'client123';
const tokenSecret = process.env.ADMIN_TOKEN_SECRET || 'change-this-local-secret';
const defaultStaffPassword = process.env.STAFF_DEFAULT_PASSWORD || 'password';
const enterprisePreviewEnabled = String(process.env.SURVEYOS_ENTERPRISE_PREVIEW_ENABLED || 'false').toLowerCase() === 'true';
const analyticalStandardisationEnabled = String(process.env.SURVEYOS_ANALYTICAL_STANDARDISATION_ENABLED || 'false').toLowerCase() === 'true';
const enterprisePreviewUsers = new Set(
  String(process.env.SURVEYOS_ENTERPRISE_PREVIEW_USERS || '')
    .split(',')
    .map(normalizeLoginIdentifier)
    .filter(Boolean)
);
const defaultProjectSlug = 'bengaluru-second-airport-feasibility';
const componentModes = new Set(['off', 'optional', 'mandatory']);
let qualityValidationInFlight = 0;
const qualityValidationConcurrencyLimit = Math.max(1, Number(process.env.QUALITY_VALIDATION_CONCURRENCY_LIMIT || 2));
const defaultComponentPolicy = {
  airportLocationFlow: 'off',
  gps: 'off',
  audio: 'off',
  respondentName: 'optional',
  respondentPhone: 'optional',
  householdId: 'off'
};
const defaultProjectSettings = {
  componentPolicy: { ...defaultComponentPolicy },
  airportLocationMode: false,
  captureGps: false,
  captureAudio: false,
  showRespondentName: true,
  showRespondentPhone: true,
  showHouseholdId: false,
  status: 'deployed',
  archivedAt: ''
};
const defaultOrganisationSlug = 'vtrac-worldwide';
const defaultWorkspaceSlug = 'vtrac-field-intelligence';
const defaultOrganisationProfile = {
  name: 'VTRAC Worldwide',
  legalName: 'VTRAC Worldwide',
  website: 'https://vtracworldwide.com',
  primaryContactName: adminDisplayName,
  primaryContactEmail: adminEmail || recoveryNotifyEmail,
  primaryContactPhone: ''
};
const phaseOnePermissions = [
  { key: 'platform.overview.view', group: 'Platform', label: 'View platform overview' },
  { key: 'organisation.manage', group: 'Organisation', label: 'Manage organisation context' },
  { key: 'projects.manage', group: 'Projects', label: 'Create and manage projects' },
  { key: 'surveys.design', group: 'Surveys', label: 'Design survey forms and components' },
  { key: 'responses.view', group: 'Data', label: 'View submitted responses' },
  { key: 'responses.edit', group: 'Data', label: 'Correct submitted responses' },
  { key: 'responses.export', group: 'Data', label: 'Download data exports' },
  { key: 'quality.manage', group: 'Quality', label: 'Review quality findings' },
  { key: 'clients.manage', group: 'Access', label: 'Create client users and assign projects' },
  { key: 'users.manage', group: 'Access', label: 'Create internal users and assign roles' },
  { key: 'vendors.manage', group: 'Operations', label: 'Manage field vendors' },
  { key: 'analytics.view', group: 'Analytics', label: 'View reports and dashboards' },
  { key: 'standardisation.view', group: 'Analytics', label: 'View analytical standardisation' },
  { key: 'standardisation.manage', group: 'Analytics', label: 'Manage analytical mappings' },
  { key: 'standardisation.publish', group: 'Analytics', label: 'Publish analytical mappings' },
  { key: 'standardisation.reverse', group: 'Analytics', label: 'Reverse analytical mappings' },
  { key: 'standardisation.export', group: 'Analytics', label: 'Export standardised analytics' },
  { key: 'audit.view', group: 'Governance', label: 'View audit activity' }
];
const phaseOneRoles = [
  { key: 'platformSuperAdmin', name: 'Platform Super Admin', scope: 'platform', description: 'Full platform, tenant, RBAC, and system administration.', permissions: ['*'] },
  { key: 'organisationOwner', name: 'Organisation Owner', scope: 'organisation', description: 'Owns organisation configuration, users, clients, vendors, and projects.', permissions: ['organisation.manage', 'projects.manage', 'surveys.design', 'responses.view', 'responses.edit', 'responses.export', 'quality.manage', 'clients.manage', 'users.manage', 'vendors.manage', 'analytics.view', 'standardisation.view', 'standardisation.manage', 'standardisation.publish', 'standardisation.reverse', 'standardisation.export', 'audit.view'] },
  { key: 'organisationAdmin', name: 'Organisation Admin', scope: 'organisation', description: 'Day-to-day admin for projects, users, clients, vendors, and exports.', permissions: ['platform.overview.view', 'projects.manage', 'surveys.design', 'responses.view', 'responses.edit', 'responses.export', 'quality.manage', 'clients.manage', 'users.manage', 'vendors.manage', 'analytics.view', 'standardisation.view', 'standardisation.manage', 'standardisation.publish', 'standardisation.reverse', 'standardisation.export'] },
  { key: 'projectManager', name: 'Project Manager', scope: 'project', description: 'Manages assigned projects, form configuration, fieldwork, and exports.', permissions: ['platform.overview.view', 'projects.manage', 'surveys.design', 'responses.view', 'responses.edit', 'responses.export', 'quality.manage', 'analytics.view', 'standardisation.view', 'standardisation.manage', 'standardisation.publish', 'standardisation.reverse', 'standardisation.export'] },
  { key: 'surveyDesigner', name: 'Survey Designer', scope: 'project', description: 'Builds questionnaires and reusable survey components.', permissions: ['surveys.design', 'responses.view'] },
  { key: 'qaManager', name: 'QA Manager', scope: 'project', description: 'Reviews data quality, response corrections, and audit findings.', permissions: ['platform.overview.view', 'responses.view', 'responses.edit', 'quality.manage', 'analytics.view', 'standardisation.view', 'standardisation.manage', 'standardisation.export', 'audit.view'] },
  { key: 'analyst', name: 'Analyst', scope: 'project', description: 'Views dashboards, tables, exports, and reports.', permissions: ['platform.overview.view', 'responses.view', 'responses.export', 'analytics.view'] },
  { key: 'vendorAdmin', name: 'Vendor Admin', scope: 'vendor', description: 'Tracks vendor-level field operations and assigned work.', permissions: ['platform.overview.view', 'responses.view', 'analytics.view'] },
  { key: 'supervisor', name: 'Supervisor', scope: 'project', description: 'Supervises enumerators and live field collection.', permissions: ['platform.overview.view', 'responses.view', 'quality.manage', 'standardisation.view', 'standardisation.manage'] },
  { key: 'clientViewer', name: 'Client Viewer', scope: 'client', description: 'Client-safe project dashboard access.', permissions: ['analytics.view'] },
  { key: 'auditor', name: 'Auditor', scope: 'organisation', description: 'Read-only governance and audit visibility.', permissions: ['platform.overview.view', 'responses.view', 'audit.view'] }
];
const legacyRolePermissionMap = {
  admin: ['*'],
  teamLead: ['platform.overview.view', 'responses.view', 'quality.manage'],
  floorManager: ['platform.overview.view', 'projects.manage', 'responses.view', 'responses.export', 'analytics.view'],
  qaQc: ['platform.overview.view', 'responses.view', 'responses.edit', 'quality.manage', 'audit.view']
};

const phaseOneNavigation = [
  { key: 'overview', label: 'Executive Dashboard', scope: 'workspace' },
  { key: 'projects', label: 'Projects', scope: 'workspace' },
  { key: 'organisation', label: 'Organisation Context', scope: 'organisation' },
  { key: 'users', label: 'Users & RBAC', scope: 'organisation' },
  { key: 'clients', label: 'Clients', scope: 'organisation' },
  { key: 'vendors', label: 'Vendors', scope: 'organisation' },
  { key: 'library', label: 'Portfolio Analytics', scope: 'workspace' }
];
const transportModeOptions = [
  'Private car',
  'App cab / taxi',
  'Airport taxi',
  'Bus',
  'Metro',
  'Train',
  'Two-wheeler',
  'Auto-rickshaw',
  'Company cab',
  'Drop by family/friend',
  'Other'
];

const defaultLocations = ['Kadiri', 'Anantapur', 'Hindupur', 'Dharmavaram', 'Gorantla', 'Other'];
const defaultQuestions = [
  { id: 'age_group', label: 'Age group', type: 'select', options: ['18-25', '26-35', '36-45', '46-60', '60+'], required: true },
  { id: 'gender', label: 'Gender', type: 'select', options: ['Female', 'Male', 'Other', 'Prefer not to say'], required: true },
  { id: 'occupation', label: 'Primary occupation', type: 'text', options: [], required: false },
  { id: 'service_awareness', label: 'Are you aware of VTRAC services?', type: 'select', options: ['Yes', 'No'], required: true },
  { id: 'satisfaction', label: 'Overall satisfaction', type: 'select', options: ['Very satisfied', 'Satisfied', 'Neutral', 'Dissatisfied'], required: true },
  { id: 'priority_need', label: 'Top priority need', type: 'select', options: ['Employment', 'Training', 'Health', 'Education', 'Finance', 'Other'], required: true },
  { id: 'comments', label: 'Additional comments', type: 'textarea', options: [], required: false }
];

app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || true }));
app.use(express.json({ limit: '60mb' }));
app.use((req, res, next) => {
  if ((req.path.includes('/standardisation') || req.path.includes('/standardization')) && !analyticalStandardisationEnabled) {
    return res.status(404).json({ error: 'Analytical standardisation is disabled for this environment.' });
  }
  return next();
});

if (process.env.NODE_ENV === 'test') assertSafeTestDatabase();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'vtrac-survey-portal' });
});

app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  const identifier = normalizeLoginIdentifier(username);
  const envAdminMatches = identifier === normalizeLoginIdentifier(adminUsername) || (adminEmail && identifier === adminEmail);
  if (envAdminMatches && password === adminPassword) {
    const enterprisePreview = canUseEnterprisePreview(adminUsername, adminEmail);
    return res.json({
      token: createToken(adminUsername, 'admin', null, { displayName: adminDisplayName, email: adminEmail || null, enterprisePreview }),
      username: adminUsername,
      role: 'admin',
      displayName: adminDisplayName,
      email: adminEmail || null,
      enterprisePreview
    });
  }
  return authenticateStaffLogin(identifier, password)
    .then(async (staff) => {
      if (!staff) return res.status(401).json({ error: 'Invalid staff login.' });
      let assignedProjectIds = Array.isArray(staff.assigned_project_ids) ? staff.assigned_project_ids.map(String) : [];
      const staffRole = phaseOneRoles.find((item) => item.key === normalizePlatformRoleKey(staff.role));
      if (staffRole?.scope === 'organisation' && staff.organisation_id) {
        const organisationProjects = await query('SELECT id FROM survey_projects WHERE organisation_id = $1 ORDER BY id', [staff.organisation_id]);
        assignedProjectIds = organisationProjects.rows.map((row) => String(row.id));
      }
      const enterprisePreview = canUseEnterprisePreview(staff.username, staff.email);
      res.json({
        token: createToken(staff.username, staff.role, null, { displayName: staff.display_name, email: staff.email, employeeCode: staff.employee_code, assignedProjectIds, enterprisePreview }),
        username: staff.username,
        role: staff.role,
        displayName: staff.display_name,
        email: staff.email,
        employeeCode: staff.employee_code,
        assignedProjectIds,
        enterprisePreview
      });
    })
    .catch((error) => {
      throw error;
    });
});

app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({
    username: req.admin.username,
    displayName: req.admin.displayName || req.admin.username,
    email: req.admin.email || null,
    role: req.admin.role,
    assignedProjectIds: Array.isArray(req.admin.assignedProjectIds) ? req.admin.assignedProjectIds : [],
    enterprisePreview: Boolean(req.admin.enterprisePreview) && canUseEnterprisePreview(req.admin.username, req.admin.email)
  });
});

app.get('/api/admin/foundation', requireAdmin, async (req, res, next) => {
  try {
    res.json(await loadFoundation(req.admin));
  } catch (error) {
    next(error);
  }
});

app.get('/api/admin/rbac', requireAdmin, async (_req, res, next) => {
  try {
    res.json({ roles: await loadRoles(), permissions: phaseOnePermissions });
  } catch (error) {
    next(error);
  }
});

app.put('/api/admin/organisation', requireAdmin, requireAnyAdminPermission('organisation.manage'), async (req, res, next) => {
  try {
    res.json({ organisation: await saveOrganisation(req.body), message: 'Organisation context saved.' });
  } catch (error) {
    next(error);
  }
});

app.get('/api/admin/users', requireAdmin, requireAnyAdminPermission('users.manage'), async (_req, res, next) => {
  try {
    res.json({ users: await loadUsers() });
  } catch (error) {
    next(error);
  }
});

app.post('/api/admin/users', requireAdmin, requireAnyAdminPermission('users.manage'), async (req, res, next) => {
  try {
    const user = await saveUser(req.body);
    res.status(201).json({ user, message: 'User access saved.' });
  } catch (error) {
    next(error);
  }
});

app.put('/api/admin/users/:id', requireAdmin, requireAnyAdminPermission('users.manage'), async (req, res, next) => {
  try {
    res.json({ user: await saveUser({ ...req.body, id: req.params.id }), message: 'User access saved.' });
  } catch (error) {
    next(error);
  }
});

app.get('/api/admin/vendors', requireAdmin, requireAnyAdminPermission('vendors.manage'), async (_req, res, next) => {
  try {
    res.json({ vendors: await loadVendors() });
  } catch (error) {
    next(error);
  }
});

app.post('/api/admin/vendors', requireAdmin, requireAnyAdminPermission('vendors.manage'), async (req, res, next) => {
  try {
    const vendor = await saveVendor(req.body);
    res.status(201).json({ vendor, message: 'Vendor saved.' });
  } catch (error) {
    next(error);
  }
});

app.put('/api/admin/vendors/:id', requireAdmin, requireAnyAdminPermission('vendors.manage'), async (req, res, next) => {
  try {
    res.json({ vendor: await saveVendor({ ...req.body, id: req.params.id }), message: 'Vendor saved.' });
  } catch (error) {
    next(error);
  }
});

app.post('/api/auth/recovery-request', async (req, res, next) => {
  try {
    const recovery = await createRecoveryRequest(req.body);
    res.status(201).json({ ok: true, message: recovery.message });
  } catch (error) {
    next(error);
  }
});

app.get('/api/auth/access-token/:token', async (req, res, next) => {
  try {
    const record = await loadAccessToken(req.params.token);
    if (!record) return res.status(404).json({ error: 'This access link is invalid or expired.' });
    res.json({
      valid: true,
      purpose: record.purpose,
      accountType: record.accountType,
      displayName: record.displayName,
      username: record.username,
      email: record.email
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/auth/access-token/:token/reset-password', async (req, res, next) => {
  try {
    const result = await resetPasswordWithAccessToken(req.params.token, req.body?.password);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post('/api/client/login', async (req, res, next) => {
  try {
    const { username, password } = req.body;
    const identifier = normalizeLoginIdentifier(username);
    const client = await authenticateClient(identifier, password);
    if (!client) return res.status(401).json({ error: 'Invalid client login.' });
    res.json({ token: createToken(client.username, 'client', client.id, { displayName: client.displayName, email: client.email }), username: client.username, role: 'client', displayName: client.displayName, email: client.email });
  } catch (error) {
    next(error);
  }
});

app.get('/api/client/projects', requireClient, async (req, res, next) => {
  try {
    const projects = await loadProjectsForClient(req.client.clientId);
    res.json({ projects });
  } catch (error) {
    next(error);
  }
});

app.get('/api/admin/clients', requireAdmin, requireAnyAdminPermission('clients.manage'), async (_req, res, next) => {
  try {
    res.json({ clients: await loadClients() });
  } catch (error) {
    next(error);
  }
});

app.post('/api/admin/clients', requireAdmin, requireAnyAdminPermission('clients.manage'), async (req, res, next) => {
  try {
    const client = await saveClient(req.body);
    res.status(201).json({ client, message: client.emailNotice || 'Client access saved.' });
  } catch (error) {
    next(error);
  }
});

app.put('/api/admin/clients/:id', requireAdmin, requireAnyAdminPermission('clients.manage'), async (req, res, next) => {
  try {
    const client = await saveClient({ ...req.body, id: req.params.id });
    res.json({ client, message: client.emailNotice || 'Client access saved.' });
  } catch (error) {
    next(error);
  }
});

app.get('/api/admin/recovery-requests', requireAdmin, requireAnyAdminPermission('users.manage', 'clients.manage'), async (_req, res, next) => {
  try {
    res.json({ requests: await loadRecoveryRequests() });
  } catch (error) {
    next(error);
  }
});

app.post('/api/admin/recovery-requests/:id/resolve', requireAdmin, requireAnyAdminPermission('users.manage', 'clients.manage'), async (req, res, next) => {
  try {
    await resolveRecoveryRequest(req.params.id, req.admin.username);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.get('/api/projects', requireAdmin, requireAnyAdminPermission('projects.manage', 'surveys.design', 'responses.view', 'responses.export', 'analytics.view'), async (req, res, next) => {
  try {
    const projects = await loadProjects();
    res.json({ projects: filterProjectsForAdmin(req.admin, projects) });
  } catch (error) {
    next(error);
  }
});

app.post('/api/projects', requireAdmin, requireAnyAdminPermission('projects.manage'), async (req, res, next) => {
  try {
    const project = await saveProject(req.body);
    res.status(201).json({ project });
  } catch (error) {
    next(error);
  }
});

app.post('/api/projects/:id/clone', requireAdmin, requireAnyAdminPermission('projects.manage'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    if (!adminCanAccessProject(req.admin, req.params.id)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    const sourceResult = await client.query('SELECT * FROM survey_projects WHERE id = $1 LIMIT 1', [req.params.id]);
    const source = sourceResult.rows[0];
    if (!source) return res.status(404).json({ error: 'Source project not found.' });

    const requestedName = String(req.body?.name || '').trim();
    const name = requestedName || `${source.name} copy`;
    const baseSlug = slugify(req.body?.slug || `${source.slug}-copy`);
    let slug = baseSlug;
    for (let suffix = 2; ; suffix += 1) {
      const existing = await client.query('SELECT 1 FROM survey_projects WHERE slug = $1 LIMIT 1', [slug]);
      if (!existing.rows[0]) break;
      slug = `${baseSlug}-${suffix}`;
    }
    const settings = normalizeProjectSettings(source.settings, slug);
    settings.status = 'draft';
    settings.archivedAt = '';
    const inserted = await client.query(
      `INSERT INTO survey_projects (organisation_id, workspace_id, owner_username, name, slug, description, locations, settings, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,FALSE) RETURNING *`,
      [source.organisation_id, source.workspace_id, req.admin.username || source.owner_username || adminUsername, name, slug, source.description, source.locations, JSON.stringify(settings)]
    );
    const clone = inserted.rows[0];
    const questions = await client.query(
      `SELECT question_key, label, type, options, required, sort_order
       FROM survey_questions WHERE project_id = $1 ORDER BY sort_order, id`,
      [source.id]
    );
    for (const question of questions.rows) {
      await client.query(
        `INSERT INTO survey_questions (project_id, question_key, label, type, options, required, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [clone.id, question.question_key, question.label, question.type, JSON.stringify(question.options || []), question.required, question.sort_order]
      );
    }
    await client.query('COMMIT');
    res.status(201).json({ project: await loadProjectForAdmin(clone.id), clonedFrom: String(source.id), copiedQuestions: questions.rows.length, copiedResponses: 0 });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

app.put('/api/projects/:id', requireAdmin, requireAnyAdminPermission('projects.manage', 'surveys.design'), async (req, res, next) => {
  try {
    if (!adminCanAccessProject(req.admin, req.params.id)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    const project = await saveProject({ ...req.body, id: req.params.id });
    res.json({ project });
  } catch (error) {
    next(error);
  }
});

app.get('/api/projects/:id/response-backups', requireAdmin, requireAnyAdminPermission('projects.manage'), async (req, res, next) => {
  try {
    if (!adminCanAccessProject(req.admin, req.params.id)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    await query(`DELETE FROM response_clear_backups WHERE expires_at < NOW()`);
    const result = await query(
      `SELECT id, project_id, project_name, response_count, created_by, created_at, expires_at, restored_at, restored_by, restored_count
      FROM response_clear_backups
      WHERE project_id = $1
      ORDER BY created_at DESC
      LIMIT 10`,
      [req.params.id]
    );
    res.json({
      backups: result.rows.map((row) => ({
        id: String(row.id),
        projectId: row.project_id ? String(row.project_id) : null,
        projectName: row.project_name,
        responseCount: row.response_count,
        createdBy: row.created_by,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        restoredAt: row.restored_at,
        restoredBy: row.restored_by,
        restoredCount: row.restored_count
      }))
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/projects/:id/response-backups/:backupId/restore', requireAdmin, requireAnyAdminPermission('projects.manage'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    if (!adminCanAccessProject(req.admin, req.params.id)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    const confirmation = String(req.body?.confirmation || '').trim();
    if (confirmation !== 'RESTORE DATA') {
      return res.status(400).json({ error: 'Type RESTORE DATA to confirm restoring the backup.' });
    }

    await client.query('BEGIN');
    await client.query(`DELETE FROM response_clear_backups WHERE expires_at < NOW() AND restored_at IS NULL`);

    const backupResult = await client.query(
      `SELECT *
      FROM response_clear_backups
      WHERE id = $1
        AND project_id = $2
      LIMIT 1`,
      [req.params.backupId, req.params.id]
    );
    const backup = backupResult.rows[0];
    if (!backup) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Backup not found or expired.' });
    }
    if (backup.restored_at) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This backup has already been restored.' });
    }
    if (new Date(backup.expires_at).getTime() < Date.now()) {
      await client.query('ROLLBACK');
      return res.status(410).json({ error: 'This backup has expired.' });
    }

    let restoredCount = 0;
    const rows = Array.isArray(backup.backup_data) ? backup.backup_data : [];
    for (const row of rows) {
      const inserted = await client.query(
        `INSERT INTO survey_responses (
          project_id,
          enumerator_name,
          location,
          respondent_name,
          respondent_phone,
          household_id,
          answers,
          latitude,
          longitude,
          gps_accuracy,
          audio_data,
          audio_mime_type,
          audio_size,
          survey_started_at,
          survey_ended_at,
          survey_duration_seconds,
          client_submission_id,
          submitted_at,
          created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
        ON CONFLICT (client_submission_id) DO NOTHING
        RETURNING id`,
        [
          req.params.id,
          row.enumerator_name,
          row.location,
          row.respondent_name || null,
          row.respondent_phone || null,
          row.household_id || null,
          JSON.stringify(row.answers || {}),
          row.latitude ?? null,
          row.longitude ?? null,
          row.gps_accuracy ?? null,
          row.audio_data || null,
          row.audio_mime_type || null,
          row.audio_size ?? null,
          row.survey_started_at || null,
          row.survey_ended_at || null,
          row.survey_duration_seconds ?? null,
          row.client_submission_id || null,
          row.submitted_at || null,
          row.created_at || null
        ]
      );
      restoredCount += inserted.rowCount;
    }

    await client.query(
      `UPDATE response_clear_backups
      SET restored_at = NOW(),
        restored_by = $1,
        restored_count = $2
      WHERE id = $3`,
      [req.admin.username || 'admin', restoredCount, backup.id]
    );

    await client.query('COMMIT');
    res.json({
      restoredCount,
      backup: {
        id: String(backup.id),
        responseCount: backup.response_count
      }
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

app.delete('/api/projects/:id/responses', requireAdmin, requireAnyAdminPermission('projects.manage'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    if (!adminCanAccessProject(req.admin, req.params.id)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    const confirmation = String(req.body?.confirmation || '').trim();
    if (confirmation !== 'CLEAR DATA') {
      return res.status(400).json({ error: 'Type CLEAR DATA to confirm clearing submitted responses.' });
    }

    await client.query('BEGIN');
    await client.query(`DELETE FROM response_clear_backups WHERE expires_at < NOW()`);

    const projectResult = await client.query(
      `SELECT id, name
      FROM survey_projects
      WHERE id = $1
      LIMIT 1`,
      [req.params.id]
    );
    const project = projectResult.rows[0];
    if (!project) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Survey project not found.' });
    }

    const backupResult = await client.query(
      `SELECT
        COUNT(*)::int AS response_count,
        COALESCE(jsonb_agg(to_jsonb(sr) ORDER BY sr.id), '[]'::jsonb) AS backup_data
      FROM survey_responses sr
      WHERE sr.project_id = $1`,
      [project.id]
    );
    const responseCount = backupResult.rows[0]?.response_count || 0;
    const backupData = backupResult.rows[0]?.backup_data || [];

    let backup = null;
    if (responseCount > 0) {
      const inserted = await client.query(
        `INSERT INTO response_clear_backups (
          project_id,
          project_name,
          response_count,
          backup_data,
          created_by,
          expires_at
        )
        VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '7 days')
        RETURNING id, created_at, expires_at`,
        [project.id, project.name, responseCount, JSON.stringify(backupData), req.admin.username || 'admin']
      );
      backup = inserted.rows[0];

      await client.query(
        `DELETE FROM survey_responses
        WHERE project_id = $1`,
        [project.id]
      );
    }

    await client.query('COMMIT');
    res.json({
      deletedCount: responseCount,
      backup: backup
        ? {
          id: String(backup.id),
          responseCount,
          createdAt: backup.created_at,
          expiresAt: backup.expires_at
        }
        : null
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

app.get('/api/survey-config', async (req, res, next) => {
  try {
    const project = await loadProjectForPublic(req.query.project);
    if (!project) return res.status(404).json({ error: 'Survey project not found.' });
    res.json(project);
  } catch (error) {
    next(error);
  }
});

app.post('/api/responses', async (req, res, next) => {
  try {
    const {
      projectSlug,
      projectId,
      enumeratorName,
      location,
      respondentName,
      respondentPhone,
      householdId,
      answers = {},
      audio,
      latitude,
      longitude,
      gpsAccuracy,
      surveyStartedAt,
      surveyEndedAt,
      surveyDurationSeconds,
      clientSubmissionId
    } = req.body;

    const project = await loadProjectForPublic(projectSlug || projectId);
    if (!project) return res.status(404).json({ error: 'Survey project not found.' });
    const settings = normalizeProjectSettings(project.settings, project.slug);
    const gpsEnabled = isComponentEnabled(settings, 'gps');
    const gpsRequired = isComponentMandatory(settings, 'gps');
    const audioEnabled = isComponentEnabled(settings, 'audio');
    const audioRequired = isComponentMandatory(settings, 'audio');
    const respondentNameEnabled = isComponentEnabled(settings, 'respondentName');
    const respondentNameRequired = isComponentMandatory(settings, 'respondentName');
    const phoneEnabled = isComponentEnabled(settings, 'respondentPhone');
    const phoneRequired = isComponentMandatory(settings, 'respondentPhone');
    const householdEnabled = isComponentEnabled(settings, 'householdId');
    const householdRequired = isComponentMandatory(settings, 'householdId');

    if (!enumeratorName?.trim() || !location?.trim()) {
      return res.status(400).json({ error: 'Enumerator name and location are required.' });
    }

    const missingQuestion = project.questions
      .filter((question) => questionAppliesToLocation(question.id, location))
      .filter((question) => question.id !== 'google_coordinates')
      .filter((question) => question.required)
      .find((question) => String(answers[question.id] || '').trim() === '');

    if (missingQuestion) {
      return res.status(400).json({ error: `Missing required question: ${missingQuestion.label}` });
    }

    const invalidDependentAnswer = project.questions
      .map((question) => ({ question, options: directionOptionsForProject(project, question, location) }))
      .filter(({ options }) => Array.isArray(options))
      .find(({ question, options }) => {
        const answer = answers[question.id];
        const normalizedAnswer = String(answer || '').trim();
        const isCustomDirection = question.id === 'direction_of_movement'
          && /^towards\s+.+/i.test(normalizedAnswer)
          && !/^others?(?:\s*\(.*\))?$/i.test(normalizedAnswer);
        return normalizedAnswer !== ''
          && !options.includes(normalizedAnswer)
          && !isCustomDirection;
      });
    if (invalidDependentAnswer) {
      return res.status(400).json({ error: `${invalidDependentAnswer.question.label} is not valid for the selected survey location.` });
    }

    const submittedLatitude = normalizeOptionalNumber(latitude);
    const submittedLongitude = normalizeOptionalNumber(longitude);
    const submittedGpsAccuracy = normalizeOptionalNumber(gpsAccuracy);
    const audioPayload = audioEnabled ? normalizeAudioData(audio) : null;

    if (phoneRequired && !respondentPhone?.trim()) {
      return res.status(400).json({ error: 'Respondent phone is mandatory for this project.' });
    }
    if (respondentNameRequired && !respondentName?.trim()) {
      return res.status(400).json({ error: 'Respondent name is mandatory for this project.' });
    }
    if (householdRequired && !householdId?.trim()) {
      return res.status(400).json({ error: 'Household ID is mandatory for this project.' });
    }
    if (gpsRequired && (submittedLatitude === null || submittedLongitude === null)) {
      return res.status(400).json({ error: 'GPS coordinates are mandatory for this project.' });
    }
    if (audioRequired && !audioPayload) {
      return res.status(400).json({ error: 'Audio recording is mandatory for this project.' });
    }

    const startedAt = parseOptionalDate(surveyStartedAt);
    const endedAt = parseOptionalDate(surveyEndedAt) || new Date();
    const calculatedDuration = startedAt && endedAt
      ? Math.max(0, Math.round((endedAt.getTime() - startedAt.getTime()) / 1000))
      : null;
    const durationSeconds = Number.isFinite(Number(surveyDurationSeconds))
      ? Math.max(0, Math.round(Number(surveyDurationSeconds)))
      : calculatedDuration;

    const result = await query(
      `INSERT INTO survey_responses (
        project_id,
        enumerator_name,
        location,
        respondent_name,
        respondent_phone,
        household_id,
        answers,
        latitude,
        longitude,
        gps_accuracy,
        audio_data,
        audio_mime_type,
        audio_size,
        survey_started_at,
        survey_ended_at,
        survey_duration_seconds,
        client_submission_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      ON CONFLICT (client_submission_id)
      DO UPDATE SET client_submission_id = EXCLUDED.client_submission_id
      RETURNING id, submitted_at`,
      [
        project.id,
        enumeratorName.trim(),
        location.trim(),
        respondentNameEnabled ? respondentName?.trim() || null : null,
        phoneEnabled ? respondentPhone?.trim() || null : null,
        householdEnabled ? householdId?.trim() || null : null,
        answers,
        gpsEnabled ? submittedLatitude : null,
        gpsEnabled ? submittedLongitude : null,
        gpsEnabled ? submittedGpsAccuracy : null,
        audioPayload?.data || null,
        audioPayload?.mimeType || null,
        audioPayload?.size || null,
        startedAt,
        endedAt,
        durationSeconds,
        clientSubmissionId || null
      ]
    );

    res.status(201).json({ response: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

app.get('/api/public/enumerator-stats', async (req, res, next) => {
  try {
    const project = await loadProjectForPublic(req.query.project);
    if (!project) return res.status(404).json({ error: 'Survey project not found.' });

    const enumeratorName = String(req.query.enumerator || '').trim();
    if (!enumeratorName) {
      return res.json({
        enumeratorName: '',
        totalSamples: 0,
        samplesToday: 0,
        lastSubmittedAt: null
      });
    }

    const result = await query(
      `SELECT
        COUNT(*)::int AS total_samples,
        COUNT(*) FILTER (WHERE ${localDateExpression} = (NOW() AT TIME ZONE 'Asia/Kolkata')::date)::int AS samples_today,
        MAX(submitted_at) AS last_submitted_at
      FROM survey_responses
      WHERE project_id = $1
        AND LOWER(TRIM(enumerator_name)) = LOWER(TRIM($2))`,
      [project.id, enumeratorName]
    );

    const row = result.rows[0] || {};
    res.json({
      enumeratorName,
      totalSamples: row.total_samples || 0,
      samplesToday: row.samples_today || 0,
      lastSubmittedAt: row.last_submitted_at
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/dashboard', requireAdmin, requireAnyAdminPermission('platform.overview.view', 'responses.view', 'analytics.view'), async (req, res, next) => {
  try {
    const filters = buildFilters(req.query, assignedProjectIdsForAdmin(req.admin));
    const mapWhere = filters.where
      ? `${filters.where} AND latitude IS NOT NULL AND longitude IS NOT NULL`
      : 'WHERE latitude IS NOT NULL AND longitude IS NOT NULL';
    const reportValueWhere = filters.where
      ? `${filters.where} AND NULLIF(BTRIM(report_answer.value #>> '{}'), '') IS NOT NULL`
      : `WHERE NULLIF(BTRIM(report_answer.value #>> '{}'), '') IS NOT NULL`;
    const [totals, byDate, byEnumerator, byLocation, byTerminal, byMovement, bySurveyPoint, byProject, qualitySummary, byReviewStatus, recent, reportRows, reportAnswerCoverage, reportFrequencies, mapRows] = await Promise.all([
      query(
        `SELECT
          COUNT(*)::int AS total_samples,
          COUNT(*) FILTER (WHERE ${localDateExpression} = (NOW() AT TIME ZONE 'Asia/Kolkata')::date)::int AS samples_today
        FROM survey_responses
        ${filters.where}`,
        filters.params
      ),
      query(
        `SELECT TO_CHAR(${localDateExpression}, 'YYYY-MM-DD') AS date, COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY ${localDateExpression}
        ORDER BY date DESC
        LIMIT 30`,
        filters.params
      ),
      query(
        `SELECT enumerator_name, COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY enumerator_name
        ORDER BY samples DESC, enumerator_name ASC
        LIMIT 25`,
        filters.params
      ),
      query(
        `SELECT location, COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY location
        ORDER BY samples DESC, location ASC`,
        filters.params
      ),
      query(
        `SELECT
          CASE
            WHEN location ILIKE '%Terminal 1%' THEN 'Terminal 1'
            WHEN location ILIKE '%Terminal 2%' THEN 'Terminal 2'
            ELSE 'Unassigned'
          END AS terminal,
          COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY terminal
        ORDER BY samples DESC, terminal ASC`,
        filters.params
      ),
      query(
        `SELECT
          CASE
            WHEN location ILIKE '%Departures%' THEN 'Departures'
            WHEN location ILIKE '%Arrivals%' THEN 'Arrivals'
            ELSE 'Unassigned'
          END AS movement,
          COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY movement
        ORDER BY samples DESC, movement ASC`,
        filters.params
      ),
      query(
        `SELECT
          CASE
            WHEN location ILIKE '%Arrival gate%' THEN 'Arrival gate'
            WHEN location ILIKE '%Departure gate%' THEN 'Departure gates'
            WHEN location ILIKE '%Cab/Taxi point%' THEN 'Cab/Taxi points'
            WHEN location ILIKE '%Bus point%' OR location ILIKE '%Bus station%' THEN 'Bus station'
            WHEN location ILIKE '%Other%' THEN 'Other'
            ELSE 'Unassigned'
          END AS survey_point,
          COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY survey_point
        ORDER BY samples DESC, survey_point ASC`,
        filters.params
      ),
      query(
        `SELECT p.name AS project, p.slug, COUNT(r.id)::int AS samples
        FROM survey_projects p
        LEFT JOIN survey_responses r ON r.project_id = p.id
        ${filters.where}
        GROUP BY p.id, p.name, p.slug
        ORDER BY samples DESC, p.name ASC
        LIMIT 50`,
        filters.params
      ),
      query(
        `SELECT
          COUNT(*) FILTER (WHERE COALESCE(review_status, 'Accept') = 'Accept')::int AS accept_count,
          COUNT(*) FILTER (WHERE COALESCE(review_status, 'Accept') = 'Review')::int AS review_count,
          COUNT(*) FILTER (WHERE COALESCE(review_status, 'Accept') = 'Reject')::int AS reject_count,
          COUNT(*) FILTER (WHERE COALESCE(quality_score, 100) < 85 OR COALESCE(review_status, 'Accept') <> 'Accept')::int AS flagged_count,
          COALESCE(ROUND(AVG(COALESCE(quality_score, 100)))::int, 100) AS average_quality_score
        FROM survey_responses
        ${filters.where}`,
        filters.params
      ),
      query(
        `SELECT COALESCE(review_status, 'Accept') AS review_status, COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY COALESCE(review_status, 'Accept')
        ORDER BY
          CASE COALESCE(review_status, 'Accept')
            WHEN 'Reject' THEN 1
            WHEN 'Review' THEN 2
            WHEN 'Accept' THEN 3
            ELSE 4
          END`,
        filters.params
      ),
      query(
        `SELECT id, enumerator_name, location, respondent_name, audio_mime_type, submitted_at, answers, quality_score, review_status
        FROM survey_responses
        ${filters.where}
        ORDER BY submitted_at DESC
        LIMIT 100`,
        filters.params
      ),
      query(
        `SELECT id, enumerator_name, location, submitted_at, answers
        FROM survey_responses
        ${filters.where}
        ORDER BY submitted_at DESC
        LIMIT 2000`,
        filters.params
      ),
      query(
        `SELECT report_answer.key AS question_id, COUNT(*)::int AS answered
        FROM survey_responses
        CROSS JOIN LATERAL jsonb_each(COALESCE(answers, '{}'::jsonb)) AS report_answer
        ${reportValueWhere}
        GROUP BY report_answer.key`,
        filters.params
      ),
      query(
        `SELECT
          report_answer.key AS question_id,
          report_answer.value #>> '{}' AS value,
          COUNT(*)::int AS frequency
        FROM survey_responses
        CROSS JOIN LATERAL jsonb_each(COALESCE(answers, '{}'::jsonb)) AS report_answer
        ${reportValueWhere}
          AND EXISTS (
            SELECT 1
            FROM survey_questions report_question
            WHERE report_question.project_id = survey_responses.project_id
              AND report_question.question_key = report_answer.key
              AND report_question.type IN ('select', 'radio')
          )
        GROUP BY report_answer.key, report_answer.value #>> '{}'`,
        filters.params
      ),
      query(
        `SELECT id, enumerator_name, location, latitude, longitude, gps_accuracy, submitted_at
        FROM survey_responses
        ${mapWhere}
        ORDER BY submitted_at DESC
        LIMIT 2500`,
        filters.params
      )
    ]);

    const questionAnalytics = await loadQuestionAnalytics(filters);
    res.json({
      totals: totals.rows[0],
      byDate: byDate.rows,
      byEnumerator: byEnumerator.rows,
      byLocation: byLocation.rows,
      byTerminal: byTerminal.rows,
      byMovement: byMovement.rows,
      bySurveyPoint: bySurveyPoint.rows,
      byProject: byProject.rows,
      qualitySummary: qualitySummary.rows[0],
      byReviewStatus: byReviewStatus.rows,
      recent: recent.rows,
      reportRows: reportRows.rows,
      reportAnswerCoverage: reportAnswerCoverage.rows,
      reportFrequencies: reportFrequencies.rows,
      mapRows: mapRows.rows,
      questionAnalytics
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/analytics/questions', requireAdmin, requireAnyAdminPermission('analytics.view', 'responses.view'), async (req, res, next) => {
  try {
    const filters = buildFilters(req.query, assignedProjectIdsForAdmin(req.admin));
    res.json({ analytics: await loadQuestionAnalytics(filters, 20, req.query.analyticalMode === 'standardised' ? 'standardised' : 'original') });
  } catch (error) {
    next(error);
  }
});

app.get('/api/analytics/crosstab', requireAdmin, requireAnyAdminPermission('analytics.view', 'responses.view'), async (req, res, next) => {
  try {
    const { rowQuestionId, columnQuestionId, measure = 'count', projectId } = req.query;
    const filters = buildFilters(req.query, assignedProjectIdsForAdmin(req.admin));
    if (!projectId || !rowQuestionId || !columnQuestionId) return res.status(400).json({ error: 'Project, row dimension, and column dimension are required.' });
    if (!['count', 'rowPercentage', 'columnPercentage', 'totalPercentage'].includes(measure)) return res.status(400).json({ error: 'Unsupported analytical measure.' });
    const questions = await query(`SELECT question_key AS id, label, type, options FROM survey_questions WHERE project_id = $1 ORDER BY sort_order, id`, [projectId]);
    const rowQuestion = questions.rows.find((question) => question.id === rowQuestionId);
    const columnQuestion = questions.rows.find((question) => question.id === columnQuestionId);
    if (!rowQuestion || !columnQuestion) return res.status(400).json({ error: 'Analytical dimension is not part of this project.' });
    const responses = await query(`SELECT answers FROM survey_responses ${filters.where}`, filters.params);
    const analyticalMode = req.query.analyticalMode === 'standardised' ? 'standardised' : 'original';
    const [rowMapping, columnMapping] = analyticalMode === 'standardised'
      ? await Promise.all([loadPublishedStandardisation(projectId, rowQuestionId), loadPublishedStandardisation(projectId, columnQuestionId)])
      : [null, null];
    const analyticalRows = analyticalMode === 'standardised'
      ? responses.rows.map((row) => ({ answers: applyPublishedMapping(applyPublishedMapping(row.answers, rowQuestionId, rowMapping), columnQuestionId, columnMapping) }))
      : responses.rows;
    const crossTab = crossTabulate(rowQuestion, columnQuestion, analyticalRows, { measure });
    if (req.query.format === 'csv' || req.query.format === 'xlsx') {
      const safeCell = (value) => { const text = String(value ?? ''); return /^[=+\-@]/.test(text) ? `'${text}` : text; };
      const matrix = [[crossTab.row.label, ...crossTab.columns, 'Total'], ...crossTab.rows.map((row) => [row.row, ...row.cells.map((cell) => measure === 'count' ? cell.count : cell.value), row.total])];
      if (req.query.format === 'csv') {
        const csv = matrix.map((row) => row.map((value) => `"${safeCell(value).replaceAll('"', '""')}"`).join(',')).join('\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="surveyos-crosstab-${projectId}.csv"`);
        return res.send(csv);
      }
      const workbook = new ExcelJS.Workbook();
      const metadata = workbook.addWorksheet('Metadata');
      metadata.addRows([['Project ID', projectId], ['Row dimension', crossTab.row.label], ['Column dimension', crossTab.column.label], ['Measure', measure], ['Eligible sample', crossTab.grandTotal], ['Denominator', crossTab.denominator], ['Multi-select treatment', crossTab.multipleSelectionTreatment], ['Analytical mode', analyticalMode]]);
      const worksheet = workbook.addWorksheet('Cross-tabulation');
      worksheet.addRows(matrix);
      worksheet.getRow(1).font = { bold: true };
      worksheet.columns.forEach((column) => { column.width = Math.min(Math.max(String(column.header || '').length + 4, 12), 36); });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="surveyos-crosstab-${projectId}.xlsx"`);
      return res.send(await workbook.xlsx.writeBuffer());
    }
    res.json({ crossTab, analyticalMode, mappingRevisions: [rowMapping?.revision_no, columnMapping?.revision_no].filter(Boolean) });
  } catch (error) {
    if (error.message?.includes('Numeric dimensions')) return res.status(400).json({ error: error.message });
    next(error);
  }
});

app.get('/api/analytics/numeric', requireAdmin, requireAnyAdminPermission('analytics.view', 'responses.view'), async (req, res, next) => {
  try {
    const { projectId, measureQuestionId, groupQuestionId, measure = 'mean', format } = req.query;
    const filters = buildFilters(req.query, assignedProjectIdsForAdmin(req.admin));
    if (!projectId || !measureQuestionId) return res.status(400).json({ error: 'Project and numeric measure question are required.' });
    const questions = await query(`SELECT question_key AS id, label, type, options FROM survey_questions WHERE project_id = $1 ORDER BY sort_order, id`, [projectId]);
    const measureQuestion = questions.rows.find((question) => question.id === measureQuestionId);
    const groupQuestion = groupQuestionId ? questions.rows.find((question) => question.id === groupQuestionId) : null;
    if (!measureQuestion || (groupQuestionId && !groupQuestion)) return res.status(400).json({ error: 'Analytical question is not part of this project.' });
    if (groupQuestion?.type === 'number') return res.status(400).json({ error: 'Numeric grouping requires approved bucketing.' });
    const responses = await query(`SELECT answers FROM survey_responses ${filters.where}`, filters.params);
    const numeric = groupedNumericStatistics(measureQuestion, groupQuestion, responses.rows, { measure });
    if (format === 'csv' || format === 'xlsx') {
      const rows = [['Group', 'Valid', 'Invalid', 'Missing', 'Sum', 'Mean', 'Median', 'Min', 'Max', 'Std Dev'], ...numeric.rows.map((row) => [row.group, row.valid, row.invalid, row.missing, row.sum, row.mean, row.median, row.min, row.max, row.stdDev])];
      if (format === 'csv') { const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n'); res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="surveyos-numeric-${projectId}.csv"`); return res.send(csv); }
      const workbook = new ExcelJS.Workbook(); const metadata = workbook.addWorksheet('Metadata'); metadata.addRows([['Project ID', projectId], ['Measure question', numeric.measureQuestion.label], ['Group question', numeric.groupQuestion?.label || 'All respondents'], ['Measure', measure], ['Denominator', numeric.denominator], ['Numeric treatment', numeric.numericTreatment]]); const worksheet = workbook.addWorksheet('Numeric analysis'); worksheet.addRows(rows); worksheet.getRow(1).font = { bold: true }; worksheet.columns.forEach((column) => { column.width = Math.min(Math.max(String(column.header || '').length + 4, 12), 24); }); res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); res.setHeader('Content-Disposition', `attachment; filename="surveyos-numeric-${projectId}.xlsx"`); return res.send(await workbook.xlsx.writeBuffer());
    }
    res.json({ numeric });
  } catch (error) { next(error); }
});

function standardisationNormalise(value) {
  return String(value ?? '').trim().toLocaleLowerCase();
}

function standardisationComparable(value) {
  return standardisationNormalise(value).replace(/[\s\u2010-\u2015_.,/]+/g, '');
}

function boundedEditDistance(left, right) {
  const a = standardisationComparable(left); const b = standardisationComparable(right);
  if (!a || !b) return Math.max(a.length, b.length);
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0]; previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j]; const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + cost); diagonal = above;
    }
  }
  return previous[b.length];
}

function standardisationSimilaritySuggestions(items) {
  const maxCandidates = Math.min(Math.max(Number(process.env.STANDARDISATION_MAX_SIMILARITY_CANDIDATES || 200), 20), 1000);
  const threshold = Math.min(Math.max(Number(process.env.STANDARDISATION_SIMILARITY_THRESHOLD || 0.82), 0.5), 0.99);
  const candidates = items.slice(0, maxCandidates); const suggestions = new Map();
  for (let i = 0; i < candidates.length; i += 1) for (let j = i + 1; j < candidates.length; j += 1) {
    const left = candidates[i].originalValue; const right = candidates[j].originalValue;
    if (standardisationNormalise(left) === standardisationNormalise(right)) continue;
    const maxLength = Math.max(standardisationComparable(left).length, standardisationComparable(right).length, 1);
    const score = 1 - (boundedEditDistance(left, right) / maxLength);
    if (score < threshold) continue;
    const reason = standardisationComparable(left) === standardisationComparable(right) ? 'punctuation/formatting similarity' : `similar spelling (${Math.round(score * 100)}% similarity)`;
    const leftEntry = suggestions.get(JSON.stringify(left)) || []; const rightEntry = suggestions.get(JSON.stringify(right)) || [];
    leftEntry.push({ value: right, score: Number(score.toFixed(3)), reason }); rightEntry.push({ value: left, score: Number(score.toFixed(3)), reason });
    suggestions.set(JSON.stringify(left), leftEntry); suggestions.set(JSON.stringify(right), rightEntry);
  }
  return suggestions;
}

function standardisationValueKey(value) {
  return JSON.stringify(value === undefined ? null : value);
}

function questionFingerprint(question) {
  return crypto.createHash('sha256').update(JSON.stringify({
    key: question.question_key,
    type: question.type,
    options: Array.isArray(question.options) ? question.options : [],
    label: question.label
  })).digest('hex');
}

async function loadStandardisationQuestion(projectId, questionKey) {
  const result = await query(`SELECT id, question_key, label, type, options, required, sort_order
    FROM survey_questions WHERE project_id = $1 AND question_key = $2 LIMIT 1`, [projectId, questionKey]);
  const question = result.rows[0];
  if (!question) return null;
  const eligible = ['text', 'textarea', 'select', 'radio'].includes(question.type);
  if (!eligible) return { ...question, eligible: false };
  return { ...question, eligible: true, fingerprint: questionFingerprint(question) };
}

async function standardisationRows(projectId, filters = {}) {
  const values = [projectId];
  const clauses = ['project_id = $1'];
  if (filters.dateFrom) { values.push(filters.dateFrom); clauses.push(`submitted_at >= $${values.length}::date`); }
  if (filters.dateTo) { values.push(filters.dateTo); clauses.push(`submitted_at < ($${values.length}::date + INTERVAL '1 day')`); }
  if (filters.location) { values.push(filters.location); clauses.push(`location = $${values.length}`); }
  if (filters.enumerator) { values.push(filters.enumerator); clauses.push(`enumerator_name = $${values.length}`); }
  const result = await query(`SELECT answers FROM survey_responses WHERE ${clauses.join(' AND ')} ORDER BY id`, values);
  return result.rows;
}

async function loadPublishedStandardisation(projectId, questionKey) {
  const set = await query(`SELECT id, revision_no, questionnaire_fingerprint FROM analytical_mapping_sets WHERE project_id = $1 AND question_key = $2 AND status = 'published' ORDER BY revision_no DESC LIMIT 1`, [projectId, questionKey]);
  if (!set.rows[0]) return null;
  const mappings = await query(`SELECT source_value, standard_value FROM analytical_category_mappings WHERE mapping_set_id = $1 AND confirmation_status = 'confirmed'`, [set.rows[0].id]);
  const bySource = new Map(mappings.rows.map((item) => [standardisationValueKey(item.source_value), item.standard_value]));
  return { ...set.rows[0], bySource };
}

function applyPublishedMapping(answers, questionKey, mapping) {
  if (!mapping) return answers;
  const value = answers?.[questionKey];
  if (Array.isArray(value)) return { ...answers, [questionKey]: value.map((item) => mapping.bySource.get(standardisationValueKey(item)) ?? item).filter((item, index, all) => all.findIndex((candidate) => standardisationValueKey(candidate) === standardisationValueKey(item)) === index) };
  return { ...answers, [questionKey]: mapping.bySource.get(standardisationValueKey(value)) ?? value };
}

app.get('/api/projects/:id/standardisation/questions/:questionKey/values', requireAdmin, requireAnyAdminPermission('standardisation.view', 'analytics.view'), async (req, res, next) => {
  try {
    const projectId = String(req.params.id);
    if (!adminCanAccessProject(req.admin, projectId)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    const question = await loadStandardisationQuestion(projectId, String(req.params.questionKey));
    if (!question) return res.status(404).json({ error: 'Question not found in this project.' });
    if (!question.eligible) return res.status(400).json({ error: 'Only text and categorical questions can be standardised.' });
    const rows = await standardisationRows(projectId, req.query);
    const counts = new Map(); let missing = 0; let invalid = 0; let selections = 0;
    for (const row of rows) {
      const value = row.answers?.[question.question_key];
      if (value === undefined || value === null || value === '') { missing += 1; continue; }
      const values = Array.isArray(value) ? value : [value];
      if (Array.isArray(value)) selections += value.length;
      for (const item of values) {
        if (typeof item !== 'string') { invalid += 1; continue; }
        const original = item;
        const key = standardisationValueKey(original);
        const entry = counts.get(key) || { originalValue: original, count: 0, normalized: standardisationNormalise(original) };
        entry.count += 1; counts.set(key, entry);
      }
    }
    const total = Array.from(counts.values()).reduce((sum, item) => sum + item.count, 0);
    const groups = new Map();
    for (const item of counts.values()) { const group = groups.get(item.normalized) || []; group.push(item); groups.set(item.normalized, group); }
    const values = Array.from(counts.values()).map((item) => ({ ...item, percentage: total ? Number(((item.count / total) * 100).toFixed(2)) : 0, potentialVariants: (groups.get(item.normalized) || []).filter((other) => other.originalValue !== item.originalValue).map((other) => other.originalValue) }));
    const similaritySuggestions = standardisationSimilaritySuggestions(values);
    for (const item of values) item.similaritySuggestions = similaritySuggestions.get(JSON.stringify(item.originalValue)) || [];
    values.sort((a, b) => b.count - a.count || a.originalValue.localeCompare(b.originalValue));
    const search = String(req.query.search || '').toLocaleLowerCase();
    const filtered = search ? values.filter((item) => item.originalValue.toLocaleLowerCase().includes(search) || item.normalized.includes(search)) : values;
    const pageSize = Math.min(Math.max(Number(req.query.pageSize || 100), 1), 500);
    const page = Math.max(Number(req.query.page || 1), 1);
    res.json({ projectId, question: { key: question.question_key, label: question.label, type: question.type, options: question.options, fingerprint: question.fingerprint }, values: filtered.slice((page - 1) * pageSize, page * pageSize), pagination: { page, pageSize, total: filtered.length, totalPages: Math.ceil(filtered.length / pageSize) }, summary: { responses: rows.length, distinct: values.length, missing, invalid, selections, totalSelections: total } });
  } catch (error) { next(error); }
});

app.get('/api/projects/:id/standardisation/questions', requireAdmin, requireAnyAdminPermission('standardisation.view', 'analytics.view'), async (req, res, next) => {
  try {
    const projectId = String(req.params.id);
    if (!adminCanAccessProject(req.admin, projectId)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    const result = await query(`SELECT question_key, label, type, options, required, sort_order
      FROM survey_questions WHERE project_id = $1 ORDER BY sort_order, id`, [projectId]);
    res.json({ projectId, questions: result.rows.filter((item) => ['text', 'textarea', 'select', 'radio'].includes(item.type)).map((item) => ({ ...item, fingerprint: questionFingerprint(item) })) });
  } catch (error) { next(error); }
});

app.get('/api/projects/:id/standardisation/mapping-sets', requireAdmin, requireAnyAdminPermission('standardisation.view', 'analytics.view'), async (req, res, next) => {
  try {
    const projectId = String(req.params.id);
    if (!adminCanAccessProject(req.admin, projectId)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    const result = await query(`SELECT s.*, COUNT(m.id)::int AS mapping_count
      FROM analytical_mapping_sets s LEFT JOIN analytical_category_mappings m ON m.mapping_set_id = s.id
      WHERE s.project_id = $1 GROUP BY s.id ORDER BY s.question_key, s.revision_no DESC`, [projectId]);
    res.json({ mappingSets: result.rows });
  } catch (error) { next(error); }
});

app.get('/api/projects/:id/standardisation/preview', requireAdmin, requireAnyAdminPermission('standardisation.view', 'analytics.view'), async (req, res, next) => {
  try {
    const projectId = String(req.params.id); const questionKey = String(req.query.questionKey || '');
    if (!adminCanAccessProject(req.admin, projectId)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    const question = await loadStandardisationQuestion(projectId, questionKey); if (!question?.eligible) return res.status(400).json({ error: 'An eligible question is required.' });
    const rows = await standardisationRows(projectId, req.query); const mapping = await loadPublishedStandardisation(projectId, questionKey);
    const original = new Map(); const standardised = new Map();
    for (const row of rows) { const value = row.answers?.[questionKey]; const list = Array.isArray(value) ? value : [value]; for (const item of list) { const key = item === undefined || item === null || item === '' ? '(Missing)' : String(item); original.set(key, (original.get(key) || 0) + 1); const mapped = mapping?.bySource.get(standardisationValueKey(item)) ?? item; const mappedKey = mapped === undefined || mapped === null || mapped === '' ? '(Missing)' : String(mapped); standardised.set(mappedKey, (standardised.get(mappedKey) || 0) + 1); } }
    const toRows = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count, percentage: rows.length ? Number(((count / rows.length) * 100).toFixed(2)) : 0 }));
    res.json({ projectId, question: { key: question.question_key, label: question.label, fingerprint: question.fingerprint }, mappingSet: mapping ? { id: mapping.id, revisionNo: mapping.revision_no } : null, original: toRows(original), standardised: toRows(standardised), responseCount: rows.length, selectionCount: [...standardised.values()].reduce((sum, count) => sum + count, 0) });
  } catch (error) { next(error); }
});

app.post('/api/projects/:id/standardisation/mapping-sets', requireAdmin, requireAnyAdminPermission('standardisation.manage'), async (req, res, next) => {
  try {
    const projectId = String(req.params.id); if (!adminCanAccessProject(req.admin, projectId)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    const questionKey = String(req.body?.questionKey || ''); const question = await loadStandardisationQuestion(projectId, questionKey);
    if (!question?.eligible) return res.status(400).json({ error: 'A valid text or categorical question is required.' });
    const fingerprint = String(req.body?.questionnaireFingerprint || question.fingerprint);
    if (fingerprint !== question.fingerprint) return res.status(409).json({ error: 'Question definition changed. Refresh before creating a mapping.' });
    const existing = await query(`SELECT COALESCE(MAX(revision_no), 0)::int AS revision FROM analytical_mapping_sets WHERE project_id = $1 AND questionnaire_fingerprint = $2 AND question_key = $3`, [projectId, fingerprint, questionKey]);
    const id = crypto.randomUUID();
    const result = await query(`INSERT INTO analytical_mapping_sets (id, project_id, questionnaire_fingerprint, question_key, revision_no, status, created_by, reason) VALUES ($1,$2,$3,$4,$5,'draft',$6,$7) RETURNING *`, [id, projectId, fingerprint, questionKey, existing.rows[0].revision + 1, req.admin.username || 'admin', String(req.body?.reason || '').slice(0, 500)]);
    res.status(201).json({ mappingSet: result.rows[0] });
  } catch (error) { next(error); }
});

app.put('/api/standardisation/mapping-sets/:id/mappings', requireAdmin, requireAnyAdminPermission('standardisation.manage'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const setResult = await client.query('SELECT * FROM analytical_mapping_sets WHERE id = $1 FOR UPDATE', [req.params.id]); const set = setResult.rows[0];
    if (!set) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Mapping set not found.' }); }
    if (!adminCanAccessProject(req.admin, set.project_id) || set.status !== 'draft') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Only an assigned draft mapping set can be edited.' }); }
    const question = await loadStandardisationQuestion(set.project_id, set.question_key); if (!question || question.fingerprint !== set.questionnaire_fingerprint) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Question definition changed; this mapping draft is stale.' }); }
    const mappings = Array.isArray(req.body?.mappings) ? req.body.mappings : [];
    const seen = new Set(); await client.query('DELETE FROM analytical_category_mappings WHERE mapping_set_id = $1', [set.id]);
    for (const mapping of mappings) {
      const source = mapping?.sourceValue; const standard = mapping?.standardValue;
      if (typeof source !== 'string' || typeof standard !== 'string' || !source.trim() || !standard.trim()) throw new Error('Mappings require non-empty text source and standard values.');
      const sourceKey = standardisationValueKey(source); if (seen.has(sourceKey)) throw new Error('A source value appears more than once in this mapping.'); seen.add(sourceKey);
      await client.query(`INSERT INTO analytical_category_mappings (id,mapping_set_id,source_value,source_normalized,standard_value,confirmation_status,confirmed_by,confirmed_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [crypto.randomUUID(), set.id, JSON.stringify(source), standardisationNormalise(source), JSON.stringify(standard.trim()), mapping.confirmed ? 'confirmed' : 'suggested', mapping.confirmed ? (req.admin.username || 'admin') : null, mapping.confirmed ? new Date() : null]);
    }
    await client.query('COMMIT'); const result = await query('SELECT * FROM analytical_category_mappings WHERE mapping_set_id = $1 ORDER BY created_at', [set.id]); res.json({ mappingSetId: set.id, mappings: result.rows });
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); res.status(400).json({ error: error.message || 'Unable to save mapping draft.' }); } finally { client.release(); }
});

app.post('/api/standardisation/mapping-sets/:id/publish', requireAdmin, requireAnyAdminPermission('standardisation.publish'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN'); const setResult = await client.query('SELECT * FROM analytical_mapping_sets WHERE id = $1 FOR UPDATE', [req.params.id]); const set = setResult.rows[0];
    if (!set || !adminCanAccessProject(req.admin, set.project_id)) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Mapping set not found.' }); }
    if (set.status !== 'draft') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Only a draft mapping set can be published.' }); }
    const mappings = await client.query(`SELECT * FROM analytical_category_mappings WHERE mapping_set_id = $1`, [set.id]); if (!mappings.rows.length || mappings.rows.some((item) => item.confirmation_status !== 'confirmed')) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Confirm every mapping before publishing.' }); }
    const active = await client.query(`SELECT id FROM analytical_mapping_sets WHERE project_id = $1 AND questionnaire_fingerprint = $2 AND question_key = $3 AND status = 'published' FOR UPDATE`, [set.project_id, set.questionnaire_fingerprint, set.question_key]);
    if (active.rows[0]) await client.query(`UPDATE analytical_mapping_sets SET status = 'superseded' WHERE id = $1`, [active.rows[0].id]);
    await client.query(`UPDATE analytical_mapping_sets SET status = 'published', published_at = NOW() WHERE id = $1`, [set.id]); await client.query('COMMIT');
    res.json({ mappingSetId: set.id, status: 'published', supersededId: active.rows[0]?.id || null });
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); next(error); } finally { client.release(); }
});

app.post('/api/standardisation/mapping-sets/:id/reverse', requireAdmin, requireAnyAdminPermission('standardisation.reverse'), async (req, res, next) => {
  const client = await pool.connect();
  try { await client.query('BEGIN'); const result = await client.query('SELECT * FROM analytical_mapping_sets WHERE id = $1 FOR UPDATE', [req.params.id]); const set = result.rows[0]; if (!set || !adminCanAccessProject(req.admin, set.project_id)) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Mapping set not found.' }); } if (set.status !== 'published') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Only a published mapping set can be reversed.' }); } await client.query(`UPDATE analytical_mapping_sets SET status = 'reversed', reversed_at = NOW(), reason = $2 WHERE id = $1`, [set.id, String(req.body?.reason || 'Reversed by authorised user').slice(0, 500)]); await client.query('COMMIT'); res.json({ mappingSetId: set.id, status: 'reversed', analyticalMode: 'original' }); } catch (error) { await client.query('ROLLBACK').catch(() => {}); next(error); } finally { client.release(); }
});

app.get('/api/quality/questions', requireAdmin, requireAnyAdminPermission('quality.manage', 'analytics.view'), async (req, res, next) => {
  try {
    const projectId = String(req.query.projectId || '');
    if (!projectId || !adminCanAccessProject(req.admin, projectId)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    const project = await query('SELECT id FROM survey_projects WHERE id = $1 LIMIT 1', [projectId]);
    if (!project.rows[0]) return res.status(404).json({ error: 'Survey project not found.' });
    const result = await query(`SELECT id, question_key, label, type, options, required, sort_order FROM survey_questions WHERE project_id = $1 ORDER BY sort_order, id`, [projectId]);
    const questions = result.rows.map((row) => ({ ...row, id: String(row.question_key || row.id), databaseId: String(row.id), options: Array.isArray(row.options) ? row.options : [] }));
    res.json({ projectId, questions, defaultRules: defaultQualityRules(questions) });
  } catch (error) { next(error); }
});

function limitQualityValidationConcurrency(req, res, next) {
  if (qualityValidationInFlight >= qualityValidationConcurrencyLimit) return res.status(429).json({ error: 'Quality validation capacity is busy. Retry shortly.', retryAfterSeconds: 2, limit: qualityValidationConcurrencyLimit });
  qualityValidationInFlight += 1;
  res.once('finish', () => { qualityValidationInFlight = Math.max(0, qualityValidationInFlight - 1); });
  next();
}

app.post('/api/quality/validate', requireAdmin, requireAnyAdminPermission('quality.manage'), limitQualityValidationConcurrency, async (req, res, next) => {
  try {
    const projectId = String(req.body?.projectId || '');
    if (!projectId || !adminCanAccessProject(req.admin, projectId)) return res.status(403).json({ error: 'This project is not assigned to your account.' });
    const project = await query('SELECT id FROM survey_projects WHERE id = $1 LIMIT 1', [projectId]);
    if (!project.rows[0]) return res.status(404).json({ error: 'Survey project not found.' });
    const questionResult = await query(`SELECT id, question_key, label, type, options, required, sort_order FROM survey_questions WHERE project_id = $1 ORDER BY sort_order, id`, [projectId]);
    const questions = questionResult.rows.map((row) => ({ ...row, id: String(row.question_key || row.id), databaseId: String(row.id), options: Array.isArray(row.options) ? row.options : [] }));
    const rules = validateRuleConfiguration(req.body?.rules || defaultQualityRules(questions), questions);
    const values = [projectId];
    const clauses = ['project_id = $1'];
    if (req.body?.dateFrom) { values.push(req.body.dateFrom); clauses.push(`submitted_at >= $${values.length}::date`); }
    if (req.body?.dateTo) { values.push(req.body.dateTo); clauses.push(`submitted_at < ($${values.length}::date + INTERVAL '1 day')`); }
    if (req.body?.location) { values.push(String(req.body.location)); clauses.push(`location = $${values.length}`); }
    if (req.body?.enumerator) { values.push(String(req.body.enumerator)); clauses.push(`enumerator_name = $${values.length}`); }
    const responseResult = await query(`SELECT id, project_id, enumerator_name, location, answers, latitude, longitude, gps_accuracy, survey_started_at, survey_ended_at, survey_duration_seconds, submitted_at FROM survey_responses WHERE ${clauses.join(' AND ')} ORDER BY id`, values);
    const format = String(req.body?.format || 'json').toLowerCase();
    const requestedPage = Math.max(Number(req.body?.page || 1), 1); const requestedPageSize = Math.min(Math.max(Number(req.body?.pageSize || 100), 1), 500);
    const report = validateResponses({ projectId, questions, responses: responseResult.rows, rules, maxFindings: 250000 });
    const requestedSeverity = String(req.body?.severity || ''); const requestedCategory = String(req.body?.category || ''); const search = String(req.body?.search || '').toLowerCase();
    const filteredFindings = report.findings.filter((item) => (!requestedSeverity || item.severity === requestedSeverity) && (!requestedCategory || item.category === requestedCategory) && (!search || `${item.responseId} ${item.ruleId} ${item.explanation}`.toLowerCase().includes(search)));
    const pageSize = requestedPageSize; const page = requestedPage; const pageStart = (page - 1) * pageSize;
    const output = { ...report, projectId, evaluatedAt: new Date().toISOString(), filters: { dateFrom: req.body?.dateFrom || '', dateTo: req.body?.dateTo || '', location: req.body?.location || '', enumerator: req.body?.enumerator || '', severity: requestedSeverity, category: requestedCategory, search }, findings: filteredFindings.slice(pageStart, pageStart + pageSize), findingPagination: { page, pageSize, total: filteredFindings.length, totalPages: Math.ceil(filteredFindings.length / pageSize) }, findingsTruncated: Boolean(report.findingsTruncated || filteredFindings.length > 250000) };
    if (format === 'csv' || format === 'xlsx') {
      const rows = filteredFindings.map((item) => ({ finding_id: item.findingId, response_id: item.responseId, question_id: item.questionId || '', rule_id: item.ruleId, category: item.category, severity: item.severity, observed_value: typeof item.observedValue === 'object' ? JSON.stringify(item.observedValue) : item.observedValue ?? '', expected: typeof item.expected === 'object' ? JSON.stringify(item.expected) : item.expected ?? '', explanation: item.explanation }));
      if (format === 'csv') { res.type('text/csv').attachment(`surveyos-quality-${projectId}.csv`).send(stringify(rows, { header: true, escape_formulas: true })); return; }
      const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet('Findings'); sheet.columns = Object.keys(rows[0] || { finding_id: '', response_id: '' }).map((key) => ({ header: key, key })); rows.forEach((row) => sheet.addRow(row));
      res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').attachment(`surveyos-quality-${projectId}.xlsx`); await workbook.xlsx.write(res); res.end(); return;
    }
    res.json(output);
  } catch (error) {
    if (/Rule|question|numeric measure|supported category|invalid/i.test(String(error.message || ''))) return res.status(400).json({ error: error.message });
    next(error);
  }
});

app.get('/api/dashboard/options', requireAdmin, requireAnyAdminPermission('responses.view', 'analytics.view'), async (req, res, next) => {
  try {
    const filters = buildFilters({ projectId: req.query.projectId }, assignedProjectIdsForAdmin(req.admin));
    const [enumerators, locations] = await Promise.all([
      query(
        `SELECT DISTINCT enumerator_name
        FROM survey_responses
        ${filters.where}
        ORDER BY enumerator_name ASC`,
        filters.params
      ),
      query(
        `SELECT DISTINCT location
        FROM survey_responses
        ${filters.where}
        ORDER BY location ASC`,
        filters.params
      )
    ]);

    res.json({
      enumerators: enumerators.rows.map((row) => row.enumerator_name).filter(Boolean),
      locations: locations.rows.map((row) => row.location).filter(Boolean)
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/responses/:id(\\d+)', requireAdmin, requireAnyAdminPermission('responses.view'), async (req, res, next) => {
  try {
    const result = await query(
      `SELECT *
      FROM survey_responses
      WHERE id = $1
      LIMIT 1`,
      [req.params.id]
    );
    const response = result.rows[0];
    if (!response) return res.status(404).json({ error: 'Response not found.' });
    if (!adminCanAccessProject(req.admin, response.project_id)) return res.status(403).json({ error: 'This response is not assigned to your account.' });
    const reviewDetails = await loadResponseReviewDetails(req.params.id);
    res.json({ response: normalizeResponse({ ...response, ...reviewDetails }) });
  } catch (error) {
    next(error);
  }
});

app.get('/api/responses/:id(\\d+)/audio', requireAdmin, requireAnyAdminPermission('responses.view'), async (req, res, next) => {
  try {
    const result = await query(
      `SELECT project_id, audio_data, audio_mime_type
      FROM survey_responses
      WHERE id = $1
      LIMIT 1`,
      [req.params.id]
    );
    const row = result.rows[0];
    if (row?.project_id && !adminCanAccessProject(req.admin, row.project_id)) return res.status(403).json({ error: 'This response is not assigned to your account.' });
    if (!row?.audio_data) return res.status(404).json({ error: 'Audio recording not found.' });
    const audioBuffer = Buffer.from(row.audio_data, 'base64');
    const audioMimeType = normalizeStoredAudioMimeType(row.audio_mime_type);
    const extension = audioExtensionFromMime(audioMimeType);
    res.setHeader('Content-Type', audioMimeType);
    res.setHeader('Content-Disposition', `attachment; filename="vtrac-response-${req.params.id}-audio.${extension}"`);
    res.send(audioBuffer);
  } catch (error) {
    next(error);
  }
});

app.put('/api/responses/:id(\\d+)', requireAdmin, requireAnyAdminPermission('responses.edit'), async (req, res, next) => {
  const {
    enumeratorName,
    location,
    respondentName,
    respondentPhone,
    householdId,
    answers = {}
  } = req.body;

  if (!enumeratorName?.trim() || !location?.trim()) {
    return res.status(400).json({ error: 'Enumerator name and location are required.' });
  }

  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const currentResult = await client.query(
      `SELECT *
      FROM survey_responses
      WHERE id = $1
      FOR UPDATE`,
      [req.params.id]
    );
    const before = currentResult.rows[0];
    if (!before) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Response not found.' });
    }
    if (!adminCanAccessProject(req.admin, before.project_id)) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'This response is not assigned to your account.' });
    }

    const result = await client.query(
      `UPDATE survey_responses
      SET enumerator_name = $1,
        location = $2,
        respondent_name = $3,
        respondent_phone = $4,
        household_id = $5,
        answers = $6
      WHERE id = $7
      RETURNING *`,
      [
        enumeratorName.trim(),
        location.trim(),
        respondentName?.trim() || null,
        respondentPhone?.trim() || null,
        householdId?.trim() || null,
        answers,
        req.params.id
      ]
    );

    const updated = result.rows[0];
    const findings = buildQualityFindings(updated);
    const qualityScore = calculateQualityScore(findings);
    const reviewStatus = reviewStatusForQuality(qualityScore);
    const scoredResult = await client.query(
      `UPDATE survey_responses
      SET quality_score = $1,
        review_status = $2
      WHERE id = $3
      RETURNING *`,
      [qualityScore, reviewStatus, req.params.id]
    );
    const response = scoredResult.rows[0];

    await client.query('DELETE FROM response_quality_findings WHERE response_id = $1', [req.params.id]);
    for (const finding of findings) {
      await client.query(
        `INSERT INTO response_quality_findings (response_id, rule_key, severity, message, score_impact)
        VALUES ($1,$2,$3,$4,$5)`,
        [req.params.id, finding.ruleKey, finding.severity, finding.message, finding.scoreImpact]
      );
    }

    const beforeSnapshot = responseAuditSnapshot(before);
    const afterSnapshot = responseAuditSnapshot(response);
    const changedFields = diffAuditSnapshots(beforeSnapshot, afterSnapshot);
    if (changedFields.length) {
      await client.query(
        `INSERT INTO response_audit_logs (
          response_id,
          action,
          changed_by,
          changed_by_role,
          changed_fields,
          before_snapshot,
          after_snapshot
        ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          req.params.id,
          'admin_edit',
          req.admin?.username || 'admin',
          req.admin?.role || 'admin',
          changedFields,
          beforeSnapshot,
          afterSnapshot
        ]
      );
    }

    await client.query('COMMIT');
    const reviewDetails = await loadResponseReviewDetails(req.params.id);
    res.json({ response: normalizeResponse({ ...response, ...reviewDetails }) });
  } catch (error) {
    try {
      if (client) await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors so the original failure is reported.
    }
    next(error);
  } finally {
    if (client) client.release();
  }
});

app.get('/api/client/dashboard', requireClient, async (req, res, next) => {
  try {
    const projects = await loadProjectsForClient(req.client.clientId);
    const allowedIds = projects.map((project) => project.id);
    if (allowedIds.length === 0) {
      return res.json({
        totals: { total_samples: 0, samples_today: 0 },
        byDate: [],
        byTerminal: [],
        byMovement: [],
        bySurveyPoint: [],
        byLocation: []
      });
    }

    const requestedProjectId = String(req.query.projectId || allowedIds[0]);
    if (!allowedIds.includes(requestedProjectId)) return res.status(403).json({ error: 'Project not enabled for this client.' });

    const filters = buildClientFilters({ ...req.query, projectId: requestedProjectId });
    const [totals, byDate, byTerminal, byMovement, bySurveyPoint, byLocation] = await Promise.all([
      query(
        `SELECT
          COUNT(*)::int AS total_samples,
          COUNT(*) FILTER (WHERE ${localDateExpression} = (NOW() AT TIME ZONE 'Asia/Kolkata')::date)::int AS samples_today
        FROM survey_responses
        ${filters.where}`,
        filters.params
      ),
      query(
        `SELECT TO_CHAR(${localDateExpression}, 'YYYY-MM-DD') AS date, COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY ${localDateExpression}
        ORDER BY date DESC
        LIMIT 30`,
        filters.params
      ),
      query(
        `SELECT
          CASE
            WHEN location ILIKE '%Terminal 1%' THEN 'Terminal 1'
            WHEN location ILIKE '%Terminal 2%' THEN 'Terminal 2'
            ELSE 'Unassigned'
          END AS terminal,
          COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY terminal
        ORDER BY samples DESC, terminal ASC`,
        filters.params
      ),
      query(
        `SELECT
          CASE
            WHEN location ILIKE '%Departures%' THEN 'Departures'
            WHEN location ILIKE '%Arrivals%' THEN 'Arrivals'
            ELSE 'Unassigned'
          END AS movement,
          COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY movement
        ORDER BY samples DESC, movement ASC`,
        filters.params
      ),
      query(
        `SELECT
          CASE
            WHEN location ILIKE '%Arrival gate%' THEN 'Arrival gate'
            WHEN location ILIKE '%Departure gate%' THEN 'Departure gates'
            WHEN location ILIKE '%Cab/Taxi point%' THEN 'Cab/Taxi points'
            WHEN location ILIKE '%Bus point%' OR location ILIKE '%Bus station%' THEN 'Bus station'
            WHEN location ILIKE '%Other%' THEN 'Other'
            ELSE 'Unassigned'
          END AS survey_point,
          COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY survey_point
        ORDER BY samples DESC, survey_point ASC`,
        filters.params
      ),
      query(
        `SELECT location, COUNT(*)::int AS samples
        FROM survey_responses
        ${filters.where}
        GROUP BY location
        ORDER BY samples DESC, location ASC`,
        filters.params
      )
    ]);

    res.json({
      totals: totals.rows[0],
      byDate: byDate.rows,
      byTerminal: byTerminal.rows,
      byMovement: byMovement.rows,
      bySurveyPoint: bySurveyPoint.rows,
      byLocation: byLocation.rows
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/responses/export.csv', requireAdmin, requireAnyAdminPermission('responses.export'), async (req, res, next) => {
  try {
    const { rows, questions } = await loadExportRows(req.query, assignedProjectIdsForAdmin(req.admin));
    const headerFormat = req.query.headerFormat === 'raw' ? 'raw' : 'labels';
    const records = rows.map((row) => flattenResponse(row, questions, headerFormat));
    const csv = stringify(records, { header: true, columns: Object.keys(records[0] || defaultExportRow(questions, headerFormat)) });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="vtrac-survey-responses.csv"');
    res.send(csv);
  } catch (error) {
    next(error);
  }
});

app.get('/api/responses/export.xlsx', requireAdmin, requireAnyAdminPermission('responses.export'), async (req, res, next) => {
  let exportFilePath = '';
  try {
    const { rows, questions } = await loadExportRows(req.query, assignedProjectIdsForAdmin(req.admin));
    const headerFormat = req.query.headerFormat === 'raw' ? 'raw' : 'labels';
    exportFilePath = path.join(os.tmpdir(), `vtrac-responses-${Date.now()}-${crypto.randomUUID()}.xlsx`);
    const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
      filename: exportFilePath,
      useStyles: false,
      useSharedStrings: false
    });

    addStreamingExportWorksheet(workbook, 'All Responses', rows, questions, headerFormat);
    addStreamingExportWorksheet(
      workbook,
      'Departures',
      rows,
      questions,
      headerFormat,
      (row) => String(row.location || '').includes(' - Departures')
    );
    addStreamingExportWorksheet(
      workbook,
      'Arrivals',
      rows,
      questions,
      headerFormat,
      (row) => String(row.location || '').includes(' - Arrivals')
    );

    await workbook.commit();
    res.download(exportFilePath, 'vtrac-survey-responses.xlsx', async (error) => {
      await fs.unlink(exportFilePath).catch(() => {});
      if (error && !res.headersSent) next(error);
    });
  } catch (error) {
    if (exportFilePath) await fs.unlink(exportFilePath).catch(() => {});
    next(error);
  }
});

app.get('/api/responses/export.geojson', requireAdmin, requireAnyAdminPermission('responses.export'), async (req, res, next) => {
  try {
    const { rows } = await loadExportRows(req.query, assignedProjectIdsForAdmin(req.admin));
    const features = rows
      .filter((row) => row.latitude !== null && row.longitude !== null)
      .map((row) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [Number(row.longitude), Number(row.latitude)]
        },
        properties: {
          id: row.id,
          submitted_at: formatTimestamp(row.submitted_at),
          enumerator_name: row.enumerator_name || '',
          location: row.location || '',
          respondent_name: row.respondent_name || '',
          gps_accuracy: row.gps_accuracy ?? ''
        }
      }));
    res.setHeader('Content-Type', 'application/geo+json');
    res.setHeader('Content-Disposition', 'attachment; filename="vtrac-survey-responses.geojson"');
    res.json({ type: 'FeatureCollection', features });
  } catch (error) {
    next(error);
  }
});

app.get('/api/responses/export.kml', requireAdmin, requireAnyAdminPermission('responses.export'), async (req, res, next) => {
  try {
    const { rows } = await loadExportRows(req.query, assignedProjectIdsForAdmin(req.admin));
    const placemarks = rows
      .filter((row) => row.latitude !== null && row.longitude !== null)
      .map((row) => `
        <Placemark>
          <name>${escapeXml(row.enumerator_name || `Response ${row.id}`)}</name>
          <description>${escapeXml(`${row.location || ''}\nSubmitted: ${formatTimestamp(row.submitted_at)}`)}</description>
          <Point><coordinates>${Number(row.longitude)},${Number(row.latitude)},0</coordinates></Point>
        </Placemark>
      `)
      .join('');
    const kml = `<?xml version="1.0" encoding="UTF-8"?>
      <kml xmlns="http://www.opengis.net/kml/2.2">
        <Document>
          <name>VTRAC Survey GPS Coordinates</name>
          ${placemarks}
        </Document>
      </kml>`;
    res.setHeader('Content-Type', 'application/vnd.google-earth.kml+xml');
    res.setHeader('Content-Disposition', 'attachment; filename="vtrac-survey-responses.kml"');
    res.send(kml);
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  const message = error.status && error.message
    ? error.message
    : error.type === 'entity.too.large'
    ? 'Recording upload is too large. Please refresh and submit again.'
    : error.code === '23505'
    ? 'A project slug, username, or email already exists.'
    : 'Something went wrong. Please try again.';
  res.status(error.status || 500).json({ error: message });
});

export async function startServer() {
  await ensureDatabase();
  return app.listen(port, () => {
    console.log(`VTRAC Survey API listening on ${port}`);
  });
}

export { app, ensureDatabase };

if (process.env.SURVEYOS_DISABLE_AUTO_START !== '1') {
  await startServer();
}

async function ensureDatabase() {
  await query(`CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), success BOOLEAN NOT NULL DEFAULT TRUE)`);
  await query(`
    CREATE TABLE IF NOT EXISTS survey_organisations (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      legal_name TEXT,
      website TEXT,
      primary_contact_name TEXT,
      primary_contact_email TEXT,
      primary_contact_phone TEXT,
      status TEXT NOT NULL DEFAULT 'Active',
      settings JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS survey_workspaces (
      id BIGSERIAL PRIMARY KEY,
      organisation_id BIGINT NOT NULL REFERENCES survey_organisations(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'Active',
      settings JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (organisation_id, slug)
    );

    CREATE TABLE IF NOT EXISTS platform_roles (
      id BIGSERIAL PRIMARY KEY,
      organisation_id BIGINT REFERENCES survey_organisations(id) ON DELETE CASCADE,
      role_key TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT,
      scope TEXT NOT NULL DEFAULT 'organisation',
      is_system BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS platform_role_permissions (
      role_id BIGINT NOT NULL REFERENCES platform_roles(id) ON DELETE CASCADE,
      permission_key TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (role_id, permission_key)
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id BIGSERIAL PRIMARY KEY,
      organisation_id BIGINT REFERENCES survey_organisations(id) ON DELETE SET NULL,
      workspace_id BIGINT REFERENCES survey_workspaces(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      contact_name TEXT,
      contact_email TEXT,
      contact_phone TEXT,
      service_area TEXT,
      status TEXT NOT NULL DEFAULT 'Active',
      assigned_project_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
      login_user_id BIGINT,
      login_username TEXT,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS employees (
      id BIGSERIAL PRIMARY KEY,
      employee_code TEXT NOT NULL UNIQUE,
      employee_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Analyst',
      branch TEXT,
      team TEXT,
      reporting_team_lead TEXT,
      reporting_team_lead_email TEXT,
      reporting_floor_manager TEXT,
      reporting_floor_manager_email TEXT,
      employment_status TEXT NOT NULL DEFAULT 'Active',
      join_date DATE,
      exit_date DATE,
      experience_years NUMERIC(5, 2),
      phone_optional TEXT,
      personal_email_optional TEXT,
      notes_optional TEXT,
      login_username TEXT,
      login_password_hash TEXT,
      must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS staff_accounts (
      id BIGSERIAL PRIMARY KEY,
      employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
      username TEXT NOT NULL UNIQUE,
      email TEXT,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL,
      branch TEXT,
      team TEXT,
      reporting_team_lead TEXT,
      reporting_team_lead_email TEXT,
      reporting_floor_manager TEXT,
      reporting_floor_manager_email TEXT,
      assigned_project_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
      password_hash TEXT NOT NULL,
      must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS employee_change_requests (
      id BIGSERIAL PRIMARY KEY,
      request_type TEXT NOT NULL,
      employee_code TEXT NOT NULL,
      employee_name TEXT NOT NULL,
      branch TEXT,
      team TEXT,
      requested_by_username TEXT NOT NULL,
      requested_by_role TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      comments TEXT,
      reviewed_by TEXT,
      reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS employee_notifications (
      id BIGSERIAL PRIMARY KEY,
      recipient_username TEXT NOT NULL,
      recipient_role TEXT NOT NULL,
      request_id BIGINT REFERENCES employee_change_requests(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      read_at TIMESTAMPTZ
    );

    CREATE TABLE IF NOT EXISTS survey_projects (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT,
      locations TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
      settings JSONB NOT NULL DEFAULT '{}'::jsonb,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS survey_questions (
      id BIGSERIAL PRIMARY KEY,
      project_id BIGINT NOT NULL REFERENCES survey_projects(id) ON DELETE CASCADE,
      question_key TEXT NOT NULL,
      label TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('text', 'textarea', 'select', 'radio', 'number', 'date')),
      options JSONB NOT NULL DEFAULT '[]'::jsonb,
      required BOOLEAN NOT NULL DEFAULT FALSE,
      sort_order INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (project_id, question_key)
    );

    CREATE TABLE IF NOT EXISTS survey_responses (
      id BIGSERIAL PRIMARY KEY,
      project_id BIGINT REFERENCES survey_projects(id),
      enumerator_name TEXT NOT NULL,
      location TEXT NOT NULL,
      respondent_name TEXT,
      respondent_phone TEXT,
      household_id TEXT,
      answers JSONB NOT NULL DEFAULT '{}'::jsonb,
      latitude NUMERIC(10, 7),
      longitude NUMERIC(10, 7),
      gps_accuracy NUMERIC(10, 2),
      audio_data TEXT,
      audio_mime_type TEXT,
      audio_size INT,
      survey_started_at TIMESTAMPTZ,
      survey_ended_at TIMESTAMPTZ,
      survey_duration_seconds INT,
      quality_score INT NOT NULL DEFAULT 100,
      review_status TEXT NOT NULL DEFAULT 'Accept',
      client_submission_id TEXT UNIQUE,
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS response_audit_logs (
      id BIGSERIAL PRIMARY KEY,
      response_id BIGINT NOT NULL REFERENCES survey_responses(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      changed_by_role TEXT,
      changed_fields TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
      before_snapshot JSONB,
      after_snapshot JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS response_quality_findings (
      id BIGSERIAL PRIMARY KEY,
      response_id BIGINT NOT NULL REFERENCES survey_responses(id) ON DELETE CASCADE,
      rule_key TEXT NOT NULL,
      severity TEXT NOT NULL,
      message TEXT NOT NULL,
      score_impact INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS analytical_mapping_sets (
      id TEXT PRIMARY KEY,
      organisation_id BIGINT,
      workspace_id BIGINT,
      project_id BIGINT NOT NULL REFERENCES survey_projects(id) ON DELETE RESTRICT,
      questionnaire_fingerprint TEXT NOT NULL,
      question_key TEXT NOT NULL,
      revision_no INT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('draft','published','superseded','reversed')),
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      published_at TIMESTAMPTZ,
      reversed_at TIMESTAMPTZ,
      reason TEXT,
      UNIQUE (project_id, questionnaire_fingerprint, question_key, revision_no)
    );

    CREATE TABLE IF NOT EXISTS analytical_category_mappings (
      id TEXT PRIMARY KEY,
      mapping_set_id TEXT NOT NULL REFERENCES analytical_mapping_sets(id) ON DELETE RESTRICT,
      source_value JSONB NOT NULL,
      source_normalized TEXT NOT NULL,
      standard_value JSONB NOT NULL,
      confirmation_status TEXT NOT NULL CHECK (confirmation_status IN ('suggested','confirmed','rejected')),
      confirmed_by TEXT,
      confirmed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (mapping_set_id, source_value)
    );

    CREATE TABLE IF NOT EXISTS client_accounts (
      id BIGSERIAL PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      email TEXT,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS client_project_access (
      client_id BIGINT NOT NULL REFERENCES client_accounts(id) ON DELETE CASCADE,
      project_id BIGINT NOT NULL REFERENCES survey_projects(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (client_id, project_id)
    );

    CREATE TABLE IF NOT EXISTS response_clear_backups (
      id BIGSERIAL PRIMARY KEY,
      project_id BIGINT REFERENCES survey_projects(id) ON DELETE SET NULL,
      project_name TEXT NOT NULL,
      response_count INT NOT NULL DEFAULT 0,
      backup_data JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_by TEXT NOT NULL DEFAULT 'admin',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
      restored_at TIMESTAMPTZ,
      restored_by TEXT,
      restored_count INT
    );

    CREATE TABLE IF NOT EXISTS account_recovery_requests (
      id BIGSERIAL PRIMARY KEY,
      account_type TEXT NOT NULL CHECK (account_type IN ('staff', 'client')),
      request_type TEXT NOT NULL CHECK (request_type IN ('username', 'password')),
      identifier TEXT,
      email TEXT,
      matched_account_id BIGINT,
      matched_username TEXT,
      matched_display_name TEXT,
      status TEXT NOT NULL DEFAULT 'Pending',
      requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at TIMESTAMPTZ,
      resolved_by TEXT
    );

    CREATE TABLE IF NOT EXISTS account_access_tokens (
      id BIGSERIAL PRIMARY KEY,
      account_type TEXT NOT NULL CHECK (account_type IN ('staff', 'client')),
      account_id BIGINT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      purpose TEXT NOT NULL CHECK (purpose IN ('invite', 'password_reset', 'username_recovery')),
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE survey_projects ADD COLUMN IF NOT EXISTS organisation_id BIGINT REFERENCES survey_organisations(id);
    ALTER TABLE survey_projects ADD COLUMN IF NOT EXISTS workspace_id BIGINT REFERENCES survey_workspaces(id);
    ALTER TABLE survey_projects ADD COLUMN IF NOT EXISTS owner_username TEXT;
    ALTER TABLE survey_projects ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS organisation_id BIGINT REFERENCES survey_organisations(id);
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS workspace_id BIGINT REFERENCES survey_workspaces(id);
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS project_id BIGINT REFERENCES survey_projects(id);
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS audio_data TEXT;
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS audio_mime_type TEXT;
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS audio_size INT;
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS survey_started_at TIMESTAMPTZ;
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS survey_ended_at TIMESTAMPTZ;
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS survey_duration_seconds INT;
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS quality_score INT NOT NULL DEFAULT 100;
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'Accept';
    ALTER TABLE survey_responses ADD COLUMN IF NOT EXISTS client_submission_id TEXT UNIQUE;
    ALTER TABLE response_clear_backups ADD COLUMN IF NOT EXISTS restored_at TIMESTAMPTZ;
    ALTER TABLE response_clear_backups ADD COLUMN IF NOT EXISTS restored_by TEXT;
    ALTER TABLE response_clear_backups ADD COLUMN IF NOT EXISTS restored_count INT;
    ALTER TABLE staff_accounts ADD COLUMN IF NOT EXISTS email TEXT;
    ALTER TABLE staff_accounts ADD COLUMN IF NOT EXISTS organisation_id BIGINT REFERENCES survey_organisations(id);
    ALTER TABLE staff_accounts ADD COLUMN IF NOT EXISTS workspace_id BIGINT REFERENCES survey_workspaces(id);
    ALTER TABLE staff_accounts ADD COLUMN IF NOT EXISTS assigned_project_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
    ALTER TABLE vendors ADD COLUMN IF NOT EXISTS login_user_id BIGINT;
    ALTER TABLE vendors ADD COLUMN IF NOT EXISTS login_username TEXT;
    ALTER TABLE client_accounts ADD COLUMN IF NOT EXISTS email TEXT;
    ALTER TABLE client_accounts ADD COLUMN IF NOT EXISTS organisation_id BIGINT REFERENCES survey_organisations(id);
    ALTER TABLE account_recovery_requests ADD COLUMN IF NOT EXISTS organisation_id BIGINT REFERENCES survey_organisations(id);
    ALTER TABLE account_recovery_requests ADD COLUMN IF NOT EXISTS matched_display_name TEXT;
    ALTER TABLE account_access_tokens ADD COLUMN IF NOT EXISTS organisation_id BIGINT REFERENCES survey_organisations(id);
    ALTER TABLE survey_questions DROP CONSTRAINT IF EXISTS survey_questions_type_check;
    ALTER TABLE survey_questions ADD CONSTRAINT survey_questions_type_check
      CHECK (type IN ('text', 'textarea', 'select', 'radio', 'number', 'date'));

    CREATE INDEX IF NOT EXISTS idx_survey_projects_organisation ON survey_projects (organisation_id, workspace_id);
    CREATE INDEX IF NOT EXISTS idx_survey_responses_organisation ON survey_responses (organisation_id, workspace_id);
    CREATE INDEX IF NOT EXISTS idx_staff_accounts_organisation ON staff_accounts (organisation_id, workspace_id);
    CREATE INDEX IF NOT EXISTS idx_client_accounts_organisation ON client_accounts (organisation_id);
    CREATE INDEX IF NOT EXISTS idx_vendors_organisation ON vendors (organisation_id, workspace_id);
    CREATE INDEX IF NOT EXISTS idx_vendors_login_user ON vendors (login_user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_vendors_login_username_unique ON vendors (LOWER(login_username)) WHERE login_username IS NOT NULL AND login_username <> '';
    CREATE INDEX IF NOT EXISTS idx_survey_responses_project ON survey_responses (project_id);
    CREATE INDEX IF NOT EXISTS idx_survey_responses_submitted_at ON survey_responses (submitted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_survey_responses_enumerator ON survey_responses (LOWER(enumerator_name));
    CREATE INDEX IF NOT EXISTS idx_survey_responses_location ON survey_responses (location);
    CREATE INDEX IF NOT EXISTS idx_survey_responses_answers ON survey_responses USING GIN (answers);
    CREATE INDEX IF NOT EXISTS idx_survey_responses_quality ON survey_responses (review_status, quality_score);
    CREATE INDEX IF NOT EXISTS idx_response_audit_logs_response ON response_audit_logs (response_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_response_quality_findings_response ON response_quality_findings (response_id, severity);
    CREATE INDEX IF NOT EXISTS idx_analytical_mapping_sets_scope ON analytical_mapping_sets (project_id, questionnaire_fingerprint, question_key, status, revision_no DESC);
    CREATE INDEX IF NOT EXISTS idx_analytical_category_mappings_set ON analytical_category_mappings (mapping_set_id, source_normalized);
    CREATE INDEX IF NOT EXISTS idx_client_project_access_client ON client_project_access (client_id);
    CREATE INDEX IF NOT EXISTS idx_client_project_access_project ON client_project_access (project_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_client_accounts_email_unique ON client_accounts (LOWER(email)) WHERE email IS NOT NULL AND email <> '';
    CREATE INDEX IF NOT EXISTS idx_account_recovery_requests_status ON account_recovery_requests (status, requested_at DESC);
    CREATE INDEX IF NOT EXISTS idx_account_access_tokens_lookup ON account_access_tokens (token_hash, used_at, expires_at);
    CREATE INDEX IF NOT EXISTS idx_account_access_tokens_account ON account_access_tokens (account_type, account_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_response_clear_backups_project ON response_clear_backups (project_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_response_clear_backups_expires ON response_clear_backups (expires_at);
    CREATE INDEX IF NOT EXISTS idx_employees_branch ON employees (branch);
    CREATE INDEX IF NOT EXISTS idx_employees_team ON employees (team);
    CREATE INDEX IF NOT EXISTS idx_employees_reporting_fm ON employees (reporting_floor_manager_email);
    CREATE INDEX IF NOT EXISTS idx_staff_accounts_username ON staff_accounts (LOWER(username));
    CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_accounts_email_unique ON staff_accounts (LOWER(email)) WHERE email IS NOT NULL AND email <> '';
    CREATE INDEX IF NOT EXISTS idx_staff_accounts_role ON staff_accounts (role);
    CREATE INDEX IF NOT EXISTS idx_employee_requests_status ON employee_change_requests (status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_employee_notifications_recipient ON employee_notifications (recipient_username, is_read, created_at DESC);
  `);

  const foundationContext = await ensureDefaultOrganisationContext();
  await ensurePhaseOneRoles(foundationContext.organisationId);
  await backfillOrganisationContext(foundationContext);

  const existing = await query(`SELECT id FROM survey_projects WHERE slug = 'pilot-survey' LIMIT 1`);
  let projectId = existing.rows[0]?.id;

  if (!projectId) {
    const created = await query(
      `INSERT INTO survey_projects (organisation_id, workspace_id, owner_username, name, slug, description, locations)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id`,
      [foundationContext.organisationId, foundationContext.workspaceId, adminUsername, 'Pilot Survey', 'pilot-survey', 'Default VTRAC pilot survey', defaultLocations]
    );
    projectId = created.rows[0].id;
  }

  const questionCount = await query(`SELECT COUNT(*)::int AS count FROM survey_questions WHERE project_id = $1`, [projectId]);
  if (questionCount.rows[0].count === 0) {
    for (const [index, question] of defaultQuestions.entries()) {
      await query(
        `INSERT INTO survey_questions (project_id, question_key, label, type, options, required, sort_order)
        VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [projectId, question.id, question.label, question.type, JSON.stringify(question.options), question.required, index + 1]
      );
    }
  }

  await query(`UPDATE survey_responses SET project_id = $1 WHERE project_id IS NULL`, [projectId]);
  await ensureBengaluruTransportQuestions();
  await ensureRagiGuddaDirectionQuestion();
  await ensureDefaultClientAccount();
  await ensureEnvironmentAdminAccount();
  await ensureStaffAccountsFromEmployees();
  await backfillOrganisationContext(foundationContext);
}

async function ensureBengaluruTransportQuestions() {
  const projectResult = await query(`SELECT id FROM survey_projects WHERE slug = $1 LIMIT 1`, [defaultProjectSlug]);
  const projectId = projectResult.rows[0]?.id;
  if (!projectId) return;

  await ensureQuestionAfter(projectId, 'travel_purpose', {
    id: 'departure_transport_mode_to_airport',
    label: 'Mode of transport used to reach the airport',
    type: 'select',
    options: transportModeOptions,
    required: true
  });

  await ensureQuestionAfter(projectId, 'departure_transport_mode_to_airport', {
    id: 'arrival_transport_mode_from_airport',
    label: 'Mode of transport willing to take from the airport',
    type: 'select',
    options: transportModeOptions,
    required: true
  });
}

async function ensureRagiGuddaDirectionQuestion() {
  const projects = await query(`
    SELECT id
    FROM survey_projects
    WHERE slug = ANY($1::text[])
       OR LOWER(name) LIKE '%ragi%'
    ORDER BY id
  `, [['origin-destination-survey', 'origin-destination-survey-copy']]);
  for (const project of projects.rows) {
    await ensureQuestionAfter(project.id, 'survey_location', {
    id: 'direction_of_movement',
    label: 'Direction of Movement',
    type: 'radio',
    options: [
      'Towards RV Road / Banashankari', 'Towards JP Nagar / Bannerghatta Road',
      'Towards South End Circle', 'Towards Banashankari', 'Towards Jayanagar', 'Towards Pipeline Road',
      'Towards Konanakunte / Kanakapura Road', 'Towards JP Nagar / Outer Ring Road', 'Towards Kadirenahalli / Outer Ring Road',
      'Towards Sarakki Junction', 'Towards Kanakapura / Raghuvanahalli', 'Towards Konanakunte Main Road',
      'Towards Konanakunte Cross', 'Towards Vajarahalli / Kanakapura Road', 'Towards Tippu Circle / BDA 60 ft Road',
      'Towards Konanakunte / Sarakki', 'Towards Thalaghattapura / Kanakapura', 'Towards Gubbalala / 80 ft Road',
      'Towards Vajarahalli / Sarakki', 'Towards Thalaghattapura / NICE Road', 'Towards Turahalli / 100 ft Road',
      'Towards Bengaluru / Thalaghattapura', 'Towards Kanakapura'
    ],
    required: true
    });
    await query(
      `UPDATE survey_questions SET type = 'radio', required = TRUE
       WHERE project_id = $1 AND question_key = 'direction_of_movement'`,
      [project.id]
    );
  }
}

async function ensureQuestionAfter(projectId, afterQuestionKey, question) {
  const existing = await query(
    `SELECT id
    FROM survey_questions
    WHERE project_id = $1
      AND question_key = $2
    LIMIT 1`,
    [projectId, question.id]
  );
  if (existing.rows[0]) return;

  const anchor = await query(
    `SELECT sort_order
    FROM survey_questions
    WHERE project_id = $1
      AND question_key = $2
    LIMIT 1`,
    [projectId, afterQuestionKey]
  );
  const maxOrder = await query(
    `SELECT COALESCE(MAX(sort_order), 0)::int AS max_order
    FROM survey_questions
    WHERE project_id = $1`,
    [projectId]
  );
  const anchorOrder = Number(anchor.rows[0]?.sort_order ?? maxOrder.rows[0]?.max_order ?? 0);

  await query(
    `UPDATE survey_questions
    SET sort_order = sort_order + 1
    WHERE project_id = $1
      AND sort_order > $2`,
    [projectId, anchorOrder]
  );
  await query(
    `INSERT INTO survey_questions (project_id, question_key, label, type, options, required, sort_order)
    VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [projectId, question.id, question.label, question.type, JSON.stringify(question.options), question.required, anchorOrder + 1]
  );
}


async function getDefaultFoundationContext() {
  const context = await query(
    `SELECT o.id AS organisation_id, w.id AS workspace_id
    FROM survey_organisations o
    JOIN survey_workspaces w ON w.organisation_id = o.id
    WHERE o.slug = $1
      AND w.slug = $2
    LIMIT 1`,
    [defaultOrganisationSlug, defaultWorkspaceSlug]
  );
  if (context.rows[0]) {
    return {
      organisationId: context.rows[0].organisation_id,
      workspaceId: context.rows[0].workspace_id
    };
  }
  return ensureDefaultOrganisationContext();
}

async function ensureDefaultOrganisationContext() {
  const organisation = await query(
    `INSERT INTO survey_organisations (
      name,
      slug,
      legal_name,
      website,
      primary_contact_name,
      primary_contact_email,
      primary_contact_phone,
      settings
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (slug) DO UPDATE SET
      name = COALESCE(NULLIF(survey_organisations.name, ''), EXCLUDED.name),
      legal_name = COALESCE(survey_organisations.legal_name, EXCLUDED.legal_name),
      website = COALESCE(survey_organisations.website, EXCLUDED.website),
      primary_contact_name = COALESCE(survey_organisations.primary_contact_name, EXCLUDED.primary_contact_name),
      primary_contact_email = COALESCE(survey_organisations.primary_contact_email, EXCLUDED.primary_contact_email),
      primary_contact_phone = COALESCE(survey_organisations.primary_contact_phone, EXCLUDED.primary_contact_phone),
      updated_at = NOW()
    RETURNING *`,
    [
      defaultOrganisationProfile.name,
      defaultOrganisationSlug,
      defaultOrganisationProfile.legalName,
      defaultOrganisationProfile.website,
      defaultOrganisationProfile.primaryContactName,
      defaultOrganisationProfile.primaryContactEmail,
      defaultOrganisationProfile.primaryContactPhone,
      JSON.stringify({ tenantType: 'internal', stage: 'phase-1-foundation' })
    ]
  );
  const organisationId = organisation.rows[0].id;
  const workspace = await query(
    `INSERT INTO survey_workspaces (organisation_id, name, slug, description, settings)
    VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (organisation_id, slug) DO UPDATE SET
      name = EXCLUDED.name,
      description = COALESCE(survey_workspaces.description, EXCLUDED.description),
      updated_at = NOW()
    RETURNING *`,
    [
      organisationId,
      'VTRAC Field Intelligence Workspace',
      defaultWorkspaceSlug,
      'Default SurveyOS workspace for VTRAC field research, mobility studies, and survey operations.',
      JSON.stringify({ defaultWorkspace: true })
    ]
  );
  return {
    organisationId,
    workspaceId: workspace.rows[0].id
  };
}

async function ensurePhaseOneRoles(organisationId) {
  for (const role of phaseOneRoles) {
    const savedRole = await query(
      `INSERT INTO platform_roles (organisation_id, role_key, name, description, scope, is_system)
      VALUES ($1,$2,$3,$4,$5,TRUE)
      ON CONFLICT (role_key) DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description,
        scope = EXCLUDED.scope,
        updated_at = NOW()
      RETURNING id`,
      [organisationId, role.key, role.name, role.description, role.scope]
    );
    const roleId = savedRole.rows[0].id;
    await query(`DELETE FROM platform_role_permissions WHERE role_id = $1`, [roleId]);
    for (const permission of role.permissions) {
      await query(
        `INSERT INTO platform_role_permissions (role_id, permission_key)
        VALUES ($1,$2)
        ON CONFLICT DO NOTHING`,
        [roleId, permission]
      );
    }
  }
}

async function backfillOrganisationContext({ organisationId, workspaceId }) {
  await query(`UPDATE survey_projects SET organisation_id = $1, workspace_id = $2 WHERE organisation_id IS NULL OR workspace_id IS NULL`, [organisationId, workspaceId]);
  await query(
    `UPDATE survey_responses r
    SET organisation_id = COALESCE(r.organisation_id, p.organisation_id, $1),
      workspace_id = COALESCE(r.workspace_id, p.workspace_id, $2)
    FROM survey_projects p
    WHERE r.project_id = p.id
      AND (r.organisation_id IS NULL OR r.workspace_id IS NULL)`,
    [organisationId, workspaceId]
  );
  await query(`UPDATE survey_responses SET organisation_id = $1, workspace_id = $2 WHERE organisation_id IS NULL OR workspace_id IS NULL`, [organisationId, workspaceId]);
  await query(`UPDATE staff_accounts SET organisation_id = $1, workspace_id = $2 WHERE organisation_id IS NULL OR workspace_id IS NULL`, [organisationId, workspaceId]);
  await query(`UPDATE client_accounts SET organisation_id = $1 WHERE organisation_id IS NULL`, [organisationId]);
  await query(`UPDATE vendors SET organisation_id = $1, workspace_id = $2 WHERE organisation_id IS NULL OR workspace_id IS NULL`, [organisationId, workspaceId]);
  await query(`UPDATE account_recovery_requests SET organisation_id = $1 WHERE organisation_id IS NULL`, [organisationId]);
  await query(`UPDATE account_access_tokens SET organisation_id = $1 WHERE organisation_id IS NULL`, [organisationId]);
}

async function loadOrganisationContext() {
  const context = await getDefaultFoundationContext();
  const organisation = await query(`SELECT * FROM survey_organisations WHERE id = $1 LIMIT 1`, [context.organisationId]);
  const workspace = await query(`SELECT * FROM survey_workspaces WHERE id = $1 LIMIT 1`, [context.workspaceId]);
  return {
    organisation: normalizeOrganisation(organisation.rows[0]),
    workspace: normalizeWorkspace(workspace.rows[0])
  };
}

async function loadFoundation(adminContext = 'admin') {
  const context = await getDefaultFoundationContext();
  await ensurePhaseOneRoles(context.organisationId);
  await backfillOrganisationContext(context);
  const admin = typeof adminContext === 'object' ? adminContext : { role: adminContext };
  const adminRole = admin.role || 'admin';
  const canManageUsers = roleHasPermission(adminRole, 'users.manage');
  const canManageVendors = roleHasPermission(adminRole, 'vendors.manage');
  const canManageClients = roleHasPermission(adminRole, 'clients.manage');
  const [{ organisation, workspace }, roles, users, vendors, clients, allProjects, counts] = await Promise.all([
    loadOrganisationContext(),
    loadRoles(),
    canManageUsers ? loadUsers() : Promise.resolve([]),
    canManageVendors ? loadVendors() : Promise.resolve([]),
    canManageClients ? loadClients() : Promise.resolve([]),
    loadProjects(),
    loadFoundationCounts()
  ]);
  const projects = filterProjectsForAdmin(admin, allProjects);
  return {
    organisation,
    workspace,
    roles,
    permissions: phaseOnePermissions,
    navigation: phaseOneNavigation,
    users,
    vendors,
    clients,
    counts: {
      projects: projects.length,
      activeProjects: projects.filter((project) => project.isActive).length,
      users: counts.users,
      clients: counts.clients,
      vendors: counts.vendors
    }
  };
}

async function loadFoundationCounts() {
  const [users, clients, vendors] = await Promise.all([
    query(`SELECT COUNT(*)::int AS count FROM staff_accounts`),
    query(`SELECT COUNT(*)::int AS count FROM client_accounts`),
    query(`SELECT COUNT(*)::int AS count FROM vendors`)
  ]);
  return {
    users: users.rows[0]?.count || 0,
    clients: clients.rows[0]?.count || 0,
    vendors: vendors.rows[0]?.count || 0
  };
}

async function loadRoles() {
  const roles = await query(`
    SELECT *
    FROM platform_roles
    ORDER BY is_system DESC, name ASC
  `);
  const permissions = await query(`
    SELECT pr.role_key, prp.permission_key
    FROM platform_roles pr
    LEFT JOIN platform_role_permissions prp ON prp.role_id = pr.id
    ORDER BY pr.role_key, prp.permission_key
  `);
  return roles.rows.map((role) => ({
    id: String(role.id),
    key: role.role_key,
    name: role.name,
    description: role.description || '',
    scope: role.scope,
    isSystem: role.is_system,
    permissions: permissions.rows
      .filter((permission) => permission.role_key === role.role_key && permission.permission_key)
      .map((permission) => permission.permission_key)
  }));
}

async function saveOrganisation(payload = {}) {
  const context = await getDefaultFoundationContext();
  const name = String(payload.name || defaultOrganisationProfile.name).trim();
  if (!name) {
    const error = new Error('Organisation name is required.');
    error.status = 400;
    throw error;
  }
  const email = normalizeEmail(payload.primaryContactEmail || '');
  if (email && !isLikelyEmail(email)) {
    const error = new Error('Enter a valid primary contact email.');
    error.status = 400;
    throw error;
  }
  await query(
    `UPDATE survey_organisations
    SET name = $1,
      legal_name = $2,
      website = $3,
      primary_contact_name = $4,
      primary_contact_email = $5,
      primary_contact_phone = $6,
      updated_at = NOW()
    WHERE id = $7`,
    [
      name,
      String(payload.legalName || '').trim() || null,
      String(payload.website || '').trim() || null,
      String(payload.primaryContactName || '').trim() || null,
      email || null,
      String(payload.primaryContactPhone || '').trim() || null,
      context.organisationId
    ]
  );
  if (payload.workspaceName || payload.workspaceDescription) {
    await query(
      `UPDATE survey_workspaces
      SET name = $1,
        description = $2,
        updated_at = NOW()
      WHERE id = $3`,
      [
        String(payload.workspaceName || 'VTRAC Field Intelligence Workspace').trim(),
        String(payload.workspaceDescription || '').trim() || null,
        context.workspaceId
      ]
    );
  }
  return (await loadOrganisationContext()).organisation;
}

async function loadUsers() {
  const users = await query(`
    SELECT *
    FROM staff_accounts
    ORDER BY created_at DESC
  `);
  return users.rows.map(normalizeUser);
}

async function saveUser(payload = {}) {
  const context = await getDefaultFoundationContext();
  const username = String(payload.username || '').trim().toLowerCase();
  const displayName = String(payload.displayName || payload.display_name || username).trim();
  const email = normalizeEmail(payload.email || '');
  const role = normalizePlatformRoleKey(payload.role || 'analyst');
  const password = String(payload.password || '');
  const assignedProjectIds = Array.isArray(payload.assignedProjectIds)
    ? payload.assignedProjectIds.map(String).filter(Boolean)
    : Array.isArray(payload.projectIds)
      ? payload.projectIds.map(String).filter(Boolean)
      : [];
  if (!username || !displayName) {
    const error = new Error('Username and display name are required.');
    error.status = 400;
    throw error;
  }
  if (email && !isLikelyEmail(email)) {
    const error = new Error('Enter a valid user email address.');
    error.status = 400;
    throw error;
  }
  if (!payload.id && password.length < 8) {
    const error = new Error('New user password must be at least 8 characters.');
    error.status = 400;
    throw error;
  }
  const result = payload.id
    ? password
      ? await query(
        `UPDATE staff_accounts
        SET username = $1, email = $2, display_name = $3, role = $4, branch = $5, team = $6, password_hash = $7, is_active = $8, organisation_id = $9, workspace_id = $10, assigned_project_ids = $11, updated_at = NOW()
        WHERE id = $12
        RETURNING *`,
        [username, email || null, displayName, role, payload.branch || null, payload.team || null, hashPassword(password), payload.isActive !== false, context.organisationId, context.workspaceId, assignedProjectIds, payload.id]
      )
      : await query(
        `UPDATE staff_accounts
        SET username = $1, email = $2, display_name = $3, role = $4, branch = $5, team = $6, is_active = $7, organisation_id = $8, workspace_id = $9, assigned_project_ids = $10, updated_at = NOW()
        WHERE id = $11
        RETURNING *`,
        [username, email || null, displayName, role, payload.branch || null, payload.team || null, payload.isActive !== false, context.organisationId, context.workspaceId, assignedProjectIds, payload.id]
      )
    : await query(
      `INSERT INTO staff_accounts (organisation_id, workspace_id, username, email, display_name, role, branch, team, assigned_project_ids, password_hash, must_change_password, is_active)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,FALSE,$11)
      RETURNING *`,
      [context.organisationId, context.workspaceId, username, email || null, displayName, role, payload.branch || null, payload.team || null, assignedProjectIds, hashPassword(password), payload.isActive !== false]
    );
  const row = result.rows[0];
  if (!row) {
    const error = new Error('User not found.');
    error.status = 404;
    throw error;
  }
  return normalizeUser(row);
}

async function loadVendors() {
  const vendors = await query(`
    SELECT *
    FROM vendors
    ORDER BY created_at DESC
  `);
  return vendors.rows.map(normalizeVendor);
}

async function saveVendor(payload = {}) {
  const context = await getDefaultFoundationContext();
  const name = String(payload.name || '').trim();
  const contactEmail = normalizeEmail(payload.contactEmail || '');
  const projectIds = Array.isArray(payload.assignedProjectIds) ? payload.assignedProjectIds.map(String).filter(Boolean) : [];
  const loginUsername = normalizeLoginIdentifier(payload.loginUsername || '');
  const loginPassword = String(payload.loginPassword || '');
  const status = payload.status || 'Active';
  if (!name) {
    const error = new Error('Vendor name is required.');
    error.status = 400;
    throw error;
  }
  if (contactEmail && !isLikelyEmail(contactEmail)) {
    const error = new Error('Enter a valid vendor email address.');
    error.status = 400;
    throw error;
  }
  if (loginUsername && !/^[a-z0-9._-]{3,64}$/.test(loginUsername)) {
    const error = new Error('Vendor login username can use letters, numbers, dot, underscore, or hyphen.');
    error.status = 400;
    throw error;
  }
  const existingVendor = payload.id
    ? (await query('SELECT * FROM vendors WHERE id = $1', [payload.id])).rows[0] || null
    : null;
  if (loginUsername) {
    const existingLoginUser = existingVendor?.login_user_id
      ? (await query('SELECT * FROM staff_accounts WHERE id = $1', [existingVendor.login_user_id])).rows[0] || null
      : (await query('SELECT * FROM staff_accounts WHERE LOWER(username) = LOWER($1)', [loginUsername])).rows[0] || null;
    const conflictingLoginUser = existingVendor?.login_user_id
      ? (await query('SELECT * FROM staff_accounts WHERE LOWER(username) = LOWER($1) AND id <> $2', [loginUsername, existingVendor.login_user_id])).rows[0] || null
      : null;
    if (conflictingLoginUser) {
      const error = new Error('That username already belongs to another staff account.');
      error.status = 409;
      throw error;
    }
    if (existingLoginUser && existingLoginUser.role !== 'vendorAdmin') {
      const error = new Error('That username already belongs to a non-vendor staff account.');
      error.status = 409;
      throw error;
    }
    if (!existingLoginUser && loginPassword.length < 8) {
      const error = new Error('New vendor login password must be at least 8 characters.');
      error.status = 400;
      throw error;
    }
  }
  const result = payload.id
    ? await query(
      `UPDATE vendors
      SET organisation_id = $1, workspace_id = $2, name = $3, contact_name = $4, contact_email = $5, contact_phone = $6, service_area = $7, status = $8, assigned_project_ids = $9, login_username = $10, notes = $11, updated_at = NOW()
      WHERE id = $12
      RETURNING *`,
      [context.organisationId, context.workspaceId, name, payload.contactName || null, contactEmail || null, payload.contactPhone || null, payload.serviceArea || null, status, projectIds, loginUsername || null, payload.notes || null, payload.id]
    )
    : await query(
      `INSERT INTO vendors (organisation_id, workspace_id, name, contact_name, contact_email, contact_phone, service_area, status, assigned_project_ids, login_username, notes)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      RETURNING *`,
      [context.organisationId, context.workspaceId, name, payload.contactName || null, contactEmail || null, payload.contactPhone || null, payload.serviceArea || null, status, projectIds, loginUsername || null, payload.notes || null]
    );
  let vendor = result.rows[0];
  if (!vendor) {
    const error = new Error('Vendor not found.');
    error.status = 404;
    throw error;
  }
  if (loginUsername) {
    const linkedUser = await upsertVendorStaffLogin({
      vendor,
      context,
      loginUsername,
      loginPassword,
      projectIds,
      contactEmail,
      contactName: payload.contactName,
      status
    });
    const linkedVendor = await query(
      `UPDATE vendors
      SET login_user_id = $1, login_username = $2, updated_at = NOW()
      WHERE id = $3
      RETURNING *`,
      [linkedUser.id, linkedUser.username, vendor.id]
    );
    return normalizeVendor(linkedVendor.rows[0]);
  }
  if (!loginUsername && existingVendor?.login_user_id) {
    await query(
      `UPDATE staff_accounts
      SET is_active = FALSE, assigned_project_ids = ARRAY[]::TEXT[], updated_at = NOW()
      WHERE id = $1 AND role = 'vendorAdmin'`,
      [existingVendor.login_user_id]
    );
    const clearedVendor = await query(
      `UPDATE vendors
      SET login_user_id = NULL, login_username = NULL, updated_at = NOW()
      WHERE id = $1
      RETURNING *`,
      [vendor.id]
    );
    vendor = clearedVendor.rows[0] || vendor;
  }
  return normalizeVendor(vendor);
}

async function upsertVendorStaffLogin({ vendor, context, loginUsername, loginPassword, projectIds, contactEmail, contactName, status }) {
  const displayName = String(contactName || vendor.contact_name || vendor.name || loginUsername).trim();
  const active = status === 'Active';
  let existingUser = null;
  if (vendor.login_user_id) {
    existingUser = (await query('SELECT * FROM staff_accounts WHERE id = $1', [vendor.login_user_id])).rows[0] || null;
  }
  if (!existingUser) {
    existingUser = (await query('SELECT * FROM staff_accounts WHERE LOWER(username) = LOWER($1)', [loginUsername])).rows[0] || null;
  }
  if (existingUser && existingUser.role !== 'vendorAdmin') {
    const error = new Error('That username already belongs to a non-vendor staff account.');
    error.status = 409;
    throw error;
  }
  if (!existingUser && loginPassword.length < 8) {
    const error = new Error('New vendor login password must be at least 8 characters.');
    error.status = 400;
    throw error;
  }

  const branch = vendor.service_area || 'Vendor';
  const team = vendor.name || 'Vendor partner';
  const result = existingUser
    ? loginPassword
      ? await query(
        `UPDATE staff_accounts
        SET organisation_id = $1, workspace_id = $2, username = $3, email = $4, display_name = $5, role = 'vendorAdmin', branch = $6, team = $7, assigned_project_ids = $8, password_hash = $9, is_active = $10, updated_at = NOW()
        WHERE id = $11
        RETURNING *`,
        [context.organisationId, context.workspaceId, loginUsername, contactEmail || null, displayName, branch, team, projectIds, hashPassword(loginPassword), active, existingUser.id]
      )
      : await query(
        `UPDATE staff_accounts
        SET organisation_id = $1, workspace_id = $2, username = $3, email = $4, display_name = $5, role = 'vendorAdmin', branch = $6, team = $7, assigned_project_ids = $8, is_active = $9, updated_at = NOW()
        WHERE id = $10
        RETURNING *`,
        [context.organisationId, context.workspaceId, loginUsername, contactEmail || null, displayName, branch, team, projectIds, active, existingUser.id]
      )
    : await query(
      `INSERT INTO staff_accounts (organisation_id, workspace_id, username, email, display_name, role, branch, team, assigned_project_ids, password_hash, must_change_password, is_active)
      VALUES ($1,$2,$3,$4,$5,'vendorAdmin',$6,$7,$8,$9,FALSE,$10)
      RETURNING *`,
      [context.organisationId, context.workspaceId, loginUsername, contactEmail || null, displayName, branch, team, projectIds, hashPassword(loginPassword), active]
    );
  return normalizeUser(result.rows[0]);
}

function normalizeOrganisation(row = {}) {
  return {
    id: row.id ? String(row.id) : '',
    name: row.name || defaultOrganisationProfile.name,
    slug: row.slug || defaultOrganisationSlug,
    legalName: row.legal_name || '',
    website: row.website || '',
    primaryContactName: row.primary_contact_name || '',
    primaryContactEmail: row.primary_contact_email || '',
    primaryContactPhone: row.primary_contact_phone || '',
    status: row.status || 'Active',
    settings: row.settings || {}
  };
}

function normalizeWorkspace(row = {}) {
  return {
    id: row.id ? String(row.id) : '',
    organisationId: row.organisation_id ? String(row.organisation_id) : '',
    name: row.name || 'VTRAC Field Intelligence Workspace',
    slug: row.slug || defaultWorkspaceSlug,
    description: row.description || '',
    status: row.status || 'Active',
    settings: row.settings || {}
  };
}

function normalizeUser(row = {}) {
  return {
    id: String(row.id),
    organisationId: row.organisation_id ? String(row.organisation_id) : '',
    workspaceId: row.workspace_id ? String(row.workspace_id) : '',
    employeeId: row.employee_id ? String(row.employee_id) : '',
    username: row.username,
    email: row.email || '',
    displayName: row.display_name,
    role: row.role,
    branch: row.branch || '',
    team: row.team || '',
    assignedProjectIds: Array.isArray(row.assigned_project_ids) ? row.assigned_project_ids.map(String) : [],
    isActive: row.is_active,
    mustChangePassword: row.must_change_password,
    createdAt: formatTimestamp(row.created_at),
    updatedAt: formatTimestamp(row.updated_at)
  };
}

function normalizeVendor(row = {}) {
  return {
    id: String(row.id),
    organisationId: row.organisation_id ? String(row.organisation_id) : '',
    workspaceId: row.workspace_id ? String(row.workspace_id) : '',
    name: row.name || '',
    contactName: row.contact_name || '',
    contactEmail: row.contact_email || '',
    contactPhone: row.contact_phone || '',
    serviceArea: row.service_area || '',
    status: row.status || 'Active',
    assignedProjectIds: Array.isArray(row.assigned_project_ids) ? row.assigned_project_ids.map(String) : [],
    loginUserId: row.login_user_id ? String(row.login_user_id) : '',
    loginUsername: row.login_username || '',
    hasLogin: Boolean(row.login_user_id || row.login_username),
    notes: row.notes || '',
    createdAt: formatTimestamp(row.created_at),
    updatedAt: formatTimestamp(row.updated_at)
  };
}

function normalizePlatformRoleKey(role) {
  const value = String(role || '').trim();
  if (!value) return 'analyst';
  const lower = value.toLowerCase();
  const found = phaseOneRoles.find((item) => item.key.toLowerCase() === lower || item.name.toLowerCase() === lower);
  if (found) return found.key;
  if (['admin', 'analyst', 'teamLead', 'floorManager', 'qaQc'].includes(value)) return value;
  return normalizeStaffRole(value);
}

async function loadProjects() {
  const projects = await query(`
    SELECT p.*,
      COUNT(r.id)::int AS response_count
    FROM survey_projects p
    LEFT JOIN survey_responses r ON r.project_id = p.id
    GROUP BY p.id
    ORDER BY p.created_at DESC
  `);
  const questions = await query(`
    SELECT *
    FROM survey_questions
    ORDER BY project_id ASC, sort_order ASC, id ASC
  `);

  return projects.rows.map((project) => ({
    ...normalizeProject(project),
    questions: questions.rows
      .filter((question) => String(question.project_id) === String(project.id))
      .map(normalizeQuestion)
  }));
}

async function loadProjectForPublic(identifier) {
  const value = identifier || defaultProjectSlug;
  const projectResult = await query(
    `SELECT *
    FROM survey_projects
    WHERE is_active = TRUE
      AND (slug = $1 OR id::text = $1)
    LIMIT 1`,
    [String(value)]
  );
  const project = projectResult.rows[0];
  if (!project) return null;

  const questions = await query(
    `SELECT *
    FROM survey_questions
    WHERE project_id = $1
    ORDER BY sort_order ASC, id ASC`,
    [project.id]
  );

  return {
    ...normalizeProject(project),
    questions: questions.rows.map(normalizeQuestion)
  };
}

async function loadProjectForAdmin(identifier) {
  const projectResult = await query(
    `SELECT *
    FROM survey_projects
    WHERE slug = $1 OR id::text = $1
    LIMIT 1`,
    [String(identifier)]
  );
  const project = projectResult.rows[0];
  if (!project) return null;

  const questions = await query(
    `SELECT *
    FROM survey_questions
    WHERE project_id = $1
    ORDER BY sort_order ASC, id ASC`,
    [project.id]
  );

  return {
    ...normalizeProject(project),
    questions: questions.rows.map(normalizeQuestion)
  };
}

async function ensureDefaultClientAccount() {
  const foundationContext = await getDefaultFoundationContext();
  const existing = await query(`SELECT id FROM client_accounts WHERE username = $1 LIMIT 1`, [clientUsername]);
  let clientId = existing.rows[0]?.id;

  if (!clientId) {
    const created = await query(
      `INSERT INTO client_accounts (organisation_id, username, display_name, password_hash)
      VALUES ($1, $2, $3, $4)
      RETURNING id`,
      [foundationContext.organisationId, clientUsername, 'Client Viewer', hashPassword(clientPassword)]
    );
    clientId = created.rows[0].id;
  }

  await query(
    `INSERT INTO client_project_access (client_id, project_id)
    SELECT $1, id
    FROM survey_projects
    ON CONFLICT DO NOTHING`,
    [clientId]
  );
}

async function ensureEnvironmentAdminAccount() {
  const username = String(adminUsername || 'admin').trim().toLowerCase();
  if (!username || !adminPassword) return;
  const foundationContext = await getDefaultFoundationContext();
  await query(
    `INSERT INTO staff_accounts (organisation_id, workspace_id, username, email, display_name, role, password_hash, must_change_password, is_active)
    VALUES ($1, $2, $3, $4, $5, 'admin', $6, FALSE, TRUE)
    ON CONFLICT (username) DO UPDATE SET
      organisation_id = COALESCE(staff_accounts.organisation_id, EXCLUDED.organisation_id),
      workspace_id = COALESCE(staff_accounts.workspace_id, EXCLUDED.workspace_id),
      email = COALESCE(EXCLUDED.email, staff_accounts.email),
      display_name = EXCLUDED.display_name,
      role = 'admin',
      password_hash = COALESCE(staff_accounts.password_hash, EXCLUDED.password_hash),
      must_change_password = FALSE,
      is_active = TRUE,
      updated_at = NOW()`,
    [foundationContext.organisationId, foundationContext.workspaceId, username, adminEmail || null, adminDisplayName, hashPassword(adminPassword)]
  );
}

async function ensureStaffAccountsFromEmployees() {
  const existingEmployees = await query(
    `SELECT
      id,
      employee_code,
      employee_name,
      role,
      branch,
      team,
      reporting_team_lead,
      reporting_team_lead_email,
      reporting_floor_manager,
      reporting_floor_manager_email,
      personal_email_optional,
      login_username,
      login_password_hash,
      must_change_password,
      employment_status
    FROM employees`
  );

  for (const employee of existingEmployees.rows) {
    const username = String(employee.login_username || employee.employee_code || '').trim().toLowerCase();
    if (!username) continue;
    const displayName = String(employee.employee_name || username).trim();
    const role = normalizeStaffRole(employee.role);
    const passwordHash = employee.login_password_hash || hashPassword(defaultStaffPassword);
    await query(
      `INSERT INTO staff_accounts (
        employee_id,
        username,
        display_name,
        role,
        branch,
        team,
        reporting_team_lead,
        reporting_team_lead_email,
        reporting_floor_manager,
        reporting_floor_manager_email,
        email,
        password_hash,
        must_change_password,
        is_active
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      ON CONFLICT (username) DO UPDATE SET
        employee_id = EXCLUDED.employee_id,
        display_name = EXCLUDED.display_name,
        role = EXCLUDED.role,
        branch = EXCLUDED.branch,
        team = EXCLUDED.team,
        reporting_team_lead = EXCLUDED.reporting_team_lead,
        reporting_team_lead_email = EXCLUDED.reporting_team_lead_email,
        reporting_floor_manager = EXCLUDED.reporting_floor_manager,
        reporting_floor_manager_email = EXCLUDED.reporting_floor_manager_email,
        email = EXCLUDED.email,
        password_hash = COALESCE(staff_accounts.password_hash, EXCLUDED.password_hash),
        must_change_password = COALESCE(staff_accounts.must_change_password, EXCLUDED.must_change_password),
        is_active = EXCLUDED.is_active,
        updated_at = NOW()`,
      [
        employee.id,
        username,
        displayName,
        role,
        employee.branch || null,
        employee.team || null,
        employee.reporting_team_lead || null,
        employee.reporting_team_lead_email || null,
        employee.reporting_floor_manager || null,
        employee.reporting_floor_manager_email || null,
        normalizeEmail(employee.personal_email_optional || ''),
        passwordHash,
        employee.must_change_password !== false,
        String(employee.employment_status || 'Active').toLowerCase() === 'active'
      ]
    );
  }
}

async function authenticateStaffLogin(identifier, password) {
  const normalized = normalizeLoginIdentifier(identifier);
  const result = await query(
    `SELECT *
    FROM staff_accounts
    WHERE (LOWER(username) = LOWER($1) OR LOWER(COALESCE(email, '')) = LOWER($1))
      AND is_active = TRUE
    LIMIT 1`,
    [normalized]
  );
  const staff = result.rows[0];
  if (!staff || !verifyPassword(password || '', staff.password_hash)) return null;
  return staff;
}

async function authenticateClient(identifier, password) {
  const normalized = normalizeLoginIdentifier(identifier);
  const result = await query(
    `SELECT *
    FROM client_accounts
    WHERE (LOWER(username) = LOWER($1) OR LOWER(COALESCE(email, '')) = LOWER($1))
      AND is_active = TRUE
    LIMIT 1`,
    [normalized]
  );
  const client = result.rows[0];
  if (!client || !verifyPassword(password || '', client.password_hash)) return null;
  return { id: String(client.id), username: client.username, displayName: client.display_name, email: client.email || null };
}

async function loadProjectsForClient(clientId) {
  const result = await query(
    `SELECT p.*,
      COUNT(r.id)::int AS response_count
    FROM client_project_access cpa
    JOIN survey_projects p ON p.id = cpa.project_id
    LEFT JOIN survey_responses r ON r.project_id = p.id
    WHERE cpa.client_id = $1
      AND p.is_active = TRUE
    GROUP BY p.id
    ORDER BY p.created_at DESC`,
    [clientId]
  );

  return result.rows.map((project) => {
    const normalized = normalizeProject(project);
    return {
      id: normalized.id,
      name: normalized.name,
      slug: normalized.slug,
      responseCount: normalized.responseCount
    };
  });
}

async function loadClients() {
  const clients = await query(`
    SELECT *
    FROM client_accounts
    ORDER BY created_at DESC
  `);
  const access = await query(`
    SELECT client_id, project_id
    FROM client_project_access
    ORDER BY client_id, project_id
  `);

  return clients.rows.map((client) => ({
    id: String(client.id),
    username: client.username,
    email: client.email || '',
    displayName: client.display_name,
    isActive: client.is_active,
    projectIds: access.rows
      .filter((row) => String(row.client_id) === String(client.id))
      .map((row) => String(row.project_id))
  }));
}

async function saveClient(payload) {
  const foundationContext = await getDefaultFoundationContext();
  const username = String(payload.username || '').trim();
  const email = normalizeEmail(payload.email || '');
  const displayName = String(payload.displayName || payload.username || '').trim();
  const password = String(payload.password || '');
  const projectIds = Array.isArray(payload.projectIds) ? payload.projectIds.map(String) : [];
  const isNewClient = !payload.id;
  const shouldSendAccessEmail = Boolean(email && (isNewClient || password));

  if (!username || !displayName) {
    const error = new Error('Client username and display name are required.');
    error.status = 400;
    throw error;
  }
  if (email && !isLikelyEmail(email)) {
    const error = new Error('Enter a valid client email address.');
    error.status = 400;
    throw error;
  }

  if (!payload.id && password.length < 8) {
    const error = new Error('New client password must be at least 8 characters.');
    error.status = 400;
    throw error;
  }

  const result = payload.id
    ? password
      ? await query(
        `UPDATE client_accounts
        SET username = $1, email = $2, display_name = $3, password_hash = $4, is_active = $5, updated_at = NOW()
        WHERE id = $6
        RETURNING *`,
        [username, email || null, displayName, hashPassword(password), payload.isActive !== false, payload.id]
      )
      : await query(
        `UPDATE client_accounts
        SET username = $1, email = $2, display_name = $3, is_active = $4, updated_at = NOW()
        WHERE id = $5
        RETURNING *`,
        [username, email || null, displayName, payload.isActive !== false, payload.id]
      )
    : await query(
      `INSERT INTO client_accounts (organisation_id, username, email, display_name, password_hash, is_active)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *`,
      [foundationContext.organisationId, username, email || null, displayName, hashPassword(password), payload.isActive !== false]
    );

  const client = result.rows[0];
  if (!client) {
    const error = new Error('Client not found.');
    error.status = 404;
    throw error;
  }

  await query(`DELETE FROM client_project_access WHERE client_id = $1`, [client.id]);
  for (const projectId of projectIds) {
    await query(
      `INSERT INTO client_project_access (client_id, project_id)
      VALUES ($1, $2)
      ON CONFLICT DO NOTHING`,
      [client.id, projectId]
    );
  }

  const savedClient = (await loadClients()).find((item) => item.id === String(client.id));
  if (savedClient && shouldSendAccessEmail) {
    const emailResult = await sendAccountAccessEmail({
      accountType: 'client',
      accountId: client.id,
      email,
      username,
      displayName,
      purpose: isNewClient ? 'invite' : 'password_reset'
    });
    savedClient.emailNotice = emailResult.sent
      ? (isNewClient ? 'Client access saved and setup email sent.' : 'Client access saved and reset email sent.')
      : 'Client access saved, but the setup/reset email could not be delivered. Please share the temporary password manually and check SMTP settings.';
  } else if (savedClient && !email && password) {
    savedClient.emailNotice = 'Client access saved. Add an email address to send setup/reset links automatically.';
  }
  return savedClient;
}


async function loadRecoveryRequests() {
  const result = await query(
    `SELECT *
    FROM account_recovery_requests
    ORDER BY requested_at DESC
    LIMIT 50`
  );
  return result.rows.map((request) => ({
    id: String(request.id),
    accountType: request.account_type,
    requestType: request.request_type,
    identifier: request.identifier || '',
    email: request.email || '',
    matchedAccountId: request.matched_account_id ? String(request.matched_account_id) : '',
    matchedUsername: request.matched_username || '',
    matchedDisplayName: request.matched_display_name || '',
    status: request.status,
    requestedAt: request.requested_at,
    resolvedAt: request.resolved_at,
    resolvedBy: request.resolved_by || ''
  }));
}

async function resolveRecoveryRequest(id, resolvedBy) {
  await query(
    `UPDATE account_recovery_requests
    SET status = 'Resolved', resolved_at = NOW(), resolved_by = $2
    WHERE id = $1`,
    [id, resolvedBy || 'admin']
  );
}

async function createRecoveryRequest(payload = {}) {
  const accountType = normalizeAccountType(payload.accountType);
  const requestType = normalizeRecoveryType(payload.requestType);
  const identifier = normalizeLoginIdentifier(payload.identifier || payload.username || '');
  const email = normalizeEmail(payload.email || '');
  if (!identifier && !email) {
    const error = new Error('Enter your username or email so the admin can identify the account.');
    error.status = 400;
    throw error;
  }
  if (email && !isLikelyEmail(email)) {
    const error = new Error('Enter a valid email address.');
    error.status = 400;
    throw error;
  }

  const matched = accountType === 'client'
    ? await findClientForRecovery(identifier, email)
    : await findStaffForRecovery(identifier, email);

  const result = await query(
    `INSERT INTO account_recovery_requests (
      account_type,
      request_type,
      identifier,
      email,
      matched_account_id,
      matched_username,
      matched_display_name
    ) VALUES ($1,$2,$3,$4,$5,$6,$7)
    RETURNING *`,
    [
      accountType,
      requestType,
      identifier || null,
      email || null,
      matched?.id || null,
      matched?.username || null,
      matched?.displayName || null
    ]
  );

  const emailResult = await sendRecoveryEmails(result.rows[0], matched);
  const baseMessage = matched
    ? 'Recovery request recorded. If the mapped email is available, a secure email has been sent. Admin can also reset access from User Access.'
    : 'Recovery request recorded. A portal admin will review the details you submitted.';

  return {
    message: emailResult.sent
      ? `${baseMessage} Admin alert sent.`
      : `${baseMessage} Email could not be delivered, but the request is visible to admin.`
  };
}

async function findClientForRecovery(identifier, email) {
  const result = await query(
    `SELECT id, username, email, display_name
    FROM client_accounts
    WHERE is_active = TRUE
      AND (($1 <> '' AND LOWER(username) = LOWER($1)) OR ($2 <> '' AND LOWER(COALESCE(email, '')) = LOWER($2)))
    LIMIT 1`,
    [identifier, email]
  );
  const row = result.rows[0];
  return row ? { id: row.id, username: row.username, email: row.email || '', displayName: row.display_name } : null;
}

async function findStaffForRecovery(identifier, email) {
  const result = await query(
    `SELECT id, username, email, display_name
    FROM staff_accounts
    WHERE is_active = TRUE
      AND (($1 <> '' AND LOWER(username) = LOWER($1)) OR ($2 <> '' AND LOWER(COALESCE(email, '')) = LOWER($2)))
    LIMIT 1`,
    [identifier, email]
  );
  const row = result.rows[0];
  if (row) return { id: row.id, username: row.username, email: row.email || '', displayName: row.display_name };
  if (
    (identifier && identifier === normalizeLoginIdentifier(adminUsername)) ||
    (email && adminEmail && email === adminEmail)
  ) {
    return { id: null, username: adminUsername, email: adminEmail || '', displayName: adminDisplayName };
  }
  return null;
}

async function saveProject(payload) {
  const foundationContext = await getDefaultFoundationContext();
  const name = payload.name?.trim();
  const slug = slugify(payload.slug || payload.name);
  const locations = normalizeLines(payload.locations);
  const questions = normalizeQuestions(payload.questions);
  const settings = normalizeProjectSettings(payload.settings, slug);

  if (!name || !slug) {
    const error = new Error('Project name is required.');
    error.status = 400;
    throw error;
  }
  if (locations.length === 0) {
    const error = new Error('At least one location is required.');
    error.status = 400;
    throw error;
  }
  if (questions.length === 0) {
    const error = new Error('At least one question is required.');
    error.status = 400;
    throw error;
  }

  const result = payload.id
    ? await query(
      `UPDATE survey_projects
      SET name = $1, slug = $2, description = $3, locations = $4, settings = $5, is_active = $6, organisation_id = COALESCE(organisation_id, $7), workspace_id = COALESCE(workspace_id, $8), updated_at = NOW()
      WHERE id = $9
      RETURNING *`,
      [name, slug, payload.description?.trim() || null, locations, JSON.stringify(settings), payload.isActive !== false, foundationContext.organisationId, foundationContext.workspaceId, payload.id]
    )
    : await query(
      `INSERT INTO survey_projects (organisation_id, workspace_id, owner_username, name, slug, description, locations, settings, is_active)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *`,
      [foundationContext.organisationId, foundationContext.workspaceId, payload.ownerUsername || adminUsername, name, slug, payload.description?.trim() || null, locations, JSON.stringify(settings), payload.isActive !== false]
    );

  const project = result.rows[0];
  if (!project) {
    const error = new Error('Project not found.');
    error.status = 404;
    throw error;
  }

  await query(`DELETE FROM survey_questions WHERE project_id = $1`, [project.id]);
  for (const [index, question] of questions.entries()) {
    await query(
      `INSERT INTO survey_questions (project_id, question_key, label, type, options, required, sort_order)
      VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [project.id, question.id, question.label, question.type, JSON.stringify(question.options), question.required, index + 1]
    );
  }

  return loadProjectForAdmin(project.id);
}

function buildFilters(queryParams, assignedProjectIds = null) {
  const conditions = [];
  const params = [];

  if (Array.isArray(assignedProjectIds)) {
    if (assignedProjectIds.length === 0) {
      conditions.push('FALSE');
    } else {
      params.push(assignedProjectIds);
      conditions.push(`project_id = ANY($${params.length}::bigint[])`);
    }
  }

  if (queryParams.projectId) {
    params.push(queryParams.projectId);
    conditions.push(`project_id = $${params.length}::bigint`);
  }

  if (queryParams.excludePilot === '1') {
    conditions.push(`project_id NOT IN (SELECT id FROM survey_projects WHERE slug = 'pilot-survey')`);
  }

  if (queryParams.location) {
    params.push(queryParams.location);
    conditions.push(`location = $${params.length}`);
  }

  if (queryParams.enumerator) {
    params.push(`%${String(queryParams.enumerator).toLowerCase()}%`);
    conditions.push(`LOWER(enumerator_name) LIKE $${params.length}`);
  }

  if (queryParams.dateFrom) {
    params.push(queryParams.dateFrom);
    conditions.push(`${localDateExpression} >= $${params.length}::date`);
  }

  if (queryParams.dateTo) {
    params.push(queryParams.dateTo);
    conditions.push(`${localDateExpression} <= $${params.length}::date`);
  }

  if (queryParams.submittedFrom) {
    params.push(queryParams.submittedFrom);
    conditions.push(`submitted_at >= $${params.length}::timestamptz`);
  }

  if (queryParams.submittedTo) {
    params.push(queryParams.submittedTo);
    conditions.push(`submitted_at <= $${params.length}::timestamptz`);
  }

  if (queryParams.search) {
    params.push(`%${String(queryParams.search).toLowerCase()}%`);
    conditions.push(`(
      LOWER(enumerator_name) LIKE $${params.length}
      OR LOWER(location) LIKE $${params.length}
      OR LOWER(COALESCE(respondent_name, '')) LIKE $${params.length}
      OR LOWER(COALESCE(household_id, '')) LIKE $${params.length}
    )`);
  }

  return {
    where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    params
  };
}

async function loadQuestionAnalytics(filters, topN = 20, analyticalMode = 'original') {
  const [questionResult, responseResult] = await Promise.all([
    query(
      `SELECT project_id, question_key, label, type, options, required, sort_order
       FROM survey_questions
       WHERE project_id IN (SELECT DISTINCT project_id FROM survey_responses ${filters.where})
       ORDER BY project_id, sort_order, id`,
      filters.params
    ),
    query(
      `SELECT project_id, answers, latitude, longitude, gps_accuracy
       FROM survey_responses
       ${filters.where}`,
      filters.params
    )
  ]);

  const rowsByProject = new Map();
  for (const row of responseResult.rows) {
    const key = String(row.project_id || '');
    const projectRows = rowsByProject.get(key) || [];
    projectRows.push(row);
    rowsByProject.set(key, projectRows);
  }

  const output = [];
  for (const question of questionResult.rows) {
    const rows = rowsByProject.get(String(question.project_id)) || [];
    let analyticalRows = rows;
    let mappingRevision = null;
    if (analyticalMode === 'standardised') {
      const mapping = await loadPublishedStandardisation(question.project_id, question.question_key);
      analyticalRows = rows.map((row) => ({ ...row, answers: applyPublishedMapping(row.answers, question.question_key, mapping) }));
      mappingRevision = mapping?.revision_no || null;
    }
    const result = aggregateQuestions([{
      id: question.question_key,
      label: question.label,
      type: question.type,
      options: Array.isArray(question.options) ? question.options : []
    }], analyticalRows, { topN })[0];
    output.push({ projectId: String(question.project_id), label: question.label, required: question.required, analyticalMode, mappingRevision, ...result });
  }

  const validCoordinates = responseResult.rows.filter((row) => Number.isFinite(Number(row.latitude)) && Number.isFinite(Number(row.longitude)));
  const gps = {
    eligible: responseResult.rows.length,
    recorded: responseResult.rows.filter((row) => row.latitude !== null || row.longitude !== null).length,
    valid: validCoordinates.length,
    invalid: responseResult.rows.filter((row) => (row.latitude !== null || row.longitude !== null) && !validCoordinates.includes(row)).length,
    missing: responseResult.rows.filter((row) => row.latitude === null && row.longitude === null).length,
    accuracyRecorded: responseResult.rows.filter((row) => row.gps_accuracy !== null).length
  };
  return { questions: output, gps, responseCount: responseResult.rows.length, analyticalMode, aggregationLimit: null, source: 'authorised database-filtered response set' };
}

function buildClientFilters(queryParams) {
  const conditions = [];
  const params = [];

  if (queryParams.projectId) {
    params.push(queryParams.projectId);
    conditions.push(`project_id = $${params.length}`);
  }

  if (queryParams.dateFrom) {
    params.push(queryParams.dateFrom);
    conditions.push(`${localDateExpression} >= $${params.length}::date`);
  }

  if (queryParams.dateTo) {
    params.push(queryParams.dateTo);
    conditions.push(`${localDateExpression} <= $${params.length}::date`);
  }

  return {
    where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    params
  };
}

async function loadExportRows(queryParams, assignedProjectIds = null) {
  const filters = buildFilters(queryParams, assignedProjectIds);
  const project = queryParams.projectId ? await loadProjectForPublic(queryParams.projectId) : null;
  const questions = project?.questions || defaultQuestions;
  const result = await query(
    `SELECT
      id,
      project_id,
      enumerator_name,
      location,
      respondent_name,
      respondent_phone,
      household_id,
      answers,
      latitude,
      longitude,
      gps_accuracy,
      submitted_at,
      created_at,
      audio_mime_type,
      audio_size,
      client_submission_id,
      survey_started_at,
      survey_ended_at,
      survey_duration_seconds,
      quality_score,
      review_status
    FROM survey_responses
    ${filters.where}
    ORDER BY submitted_at DESC`,
    filters.params
  );
  return { rows: result.rows, questions };
}

function flattenResponse(row, questions, headerFormat = 'labels') {
  const base = {
    id: row.id || '',
    submitted_at: formatExportTimestamp(row.submitted_at),
    submitted_at_iso: formatTimestamp(row.submitted_at),
    survey_started_at: formatExportTimestamp(row.survey_started_at),
    survey_ended_at: formatExportTimestamp(row.survey_ended_at),
    survey_duration_seconds: row.survey_duration_seconds ?? '',
    survey_duration: formatDuration(row.survey_duration_seconds),
    quality_score: row.quality_score ?? '',
    review_status: row.review_status || '',
    enumerator_name: row.enumerator_name || '',
    location: row.location || '',
    respondent_name: row.respondent_name || '',
    respondent_phone: row.respondent_phone || '',
    household_id: row.household_id || '',
    latitude: row.latitude ?? '',
    longitude: row.longitude ?? '',
    gps_accuracy: row.gps_accuracy ?? '',
    audio_size_bytes: row.audio_size ?? '',
    audio_mime_type: row.audio_mime_type || '',
  };

  for (const question of questions) {
    if (question.id === 'google_coordinates') continue;
    base[headerFormat === 'raw' ? question.id : question.label] = row.answers?.[question.id] ?? '';
  }

  return base;
}

async function loadResponseReviewDetails(responseId) {
  const [findings, auditLogs] = await Promise.all([
    query(
      `SELECT rule_key, severity, message, score_impact, created_at
      FROM response_quality_findings
      WHERE response_id = $1
      ORDER BY score_impact DESC, created_at DESC`,
      [responseId]
    ),
    query(
      `SELECT id, action, changed_by, changed_by_role, changed_fields, before_snapshot, after_snapshot, created_at
      FROM response_audit_logs
      WHERE response_id = $1
      ORDER BY created_at DESC
      LIMIT 25`,
      [responseId]
    )
  ]);

  return {
    quality_findings: findings.rows,
    audit_logs: auditLogs.rows
  };
}

function responseAuditSnapshot(row) {
  return {
    enumeratorName: row.enumerator_name || '',
    location: row.location || '',
    respondentName: row.respondent_name || '',
    respondentPhone: row.respondent_phone || '',
    householdId: row.household_id || '',
    answers: row.answers || {},
    qualityScore: row.quality_score ?? null,
    reviewStatus: row.review_status || ''
  };
}

function diffAuditSnapshots(before, after) {
  return Object.keys(after).filter((key) => JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null));
}

function buildQualityFindings(row) {
  const findings = [];
  const add = (ruleKey, severity, message, scoreImpact) => findings.push({ ruleKey, severity, message, scoreImpact });
  const answers = row.answers && typeof row.answers === 'object' ? row.answers : {};
  const meaningfulAnswers = Object.entries(answers)
    .filter(([key, value]) => !String(key).includes('validation') && String(value || '').trim() !== '');

  if (!String(row.respondent_name || '').trim()) {
    add('missing_respondent_name', 'low', 'Respondent name is blank. Confirm whether this was intentional.', 5);
  }

  if (!meaningfulAnswers.length) {
    add('empty_answers', 'high', 'No substantive question answers were captured.', 30);
  }

  const duration = Number(row.survey_duration_seconds);
  if (Number.isFinite(duration) && duration > 0) {
    if (duration < 60) add('duration_too_short', 'high', 'Interview duration is below 1 minute. Verify whether the interview was genuine.', 25);
    else if (duration < 120) add('duration_short', 'medium', 'Interview duration is below 2 minutes. Review for rushed collection.', 12);
    else if (duration > 7200) add('duration_too_long', 'medium', 'Interview duration is above 2 hours. Check for idle time or delayed submission.', 10);
  }

  for (const key of ['travel_time_validation', 'final_destination_time_validation']) {
    const value = String(answers[key] || '');
    if (value.toLowerCase().includes('too low') || value.toLowerCase().includes('too high')) {
      add(key, 'medium', `${value}. Travel time entry needs supervisor review.`, 12);
    }
  }

  const location = String(row.location || '');
  if (location.includes('Kempegowda International Airport') && (!/Terminal [12]/.test(location) || !/(Arrivals|Departures)/.test(location))) {
    add('airport_location_incomplete', 'medium', 'Airport location does not include terminal and movement branch.', 10);
  }

  return findings;
}

function calculateQualityScore(findings) {
  const impact = findings.reduce((total, finding) => total + Number(finding.scoreImpact || 0), 0);
  return Math.max(0, Math.min(100, 100 - impact));
}

function reviewStatusForQuality(score) {
  if (score < 60) return 'Reject';
  if (score < 85) return 'Review';
  return 'Accept';
}

function normalizeResponse(row) {
  return {
    id: String(row.id),
    projectId: String(row.project_id || ''),
    enumeratorName: row.enumerator_name || '',
    location: row.location || '',
    respondentName: row.respondent_name || '',
    respondentPhone: row.respondent_phone || '',
    householdId: row.household_id || '',
    answers: row.answers || {},
    latitude: row.latitude,
    longitude: row.longitude,
    gpsAccuracy: row.gps_accuracy,
    surveyStartedAt: formatTimestamp(row.survey_started_at),
    surveyEndedAt: formatTimestamp(row.survey_ended_at),
    surveyDurationSeconds: row.survey_duration_seconds ?? null,
    qualityScore: row.quality_score ?? 100,
    reviewStatus: row.review_status || 'Accept',
    qualityFindings: (row.quality_findings || []).map((finding) => ({
      ruleKey: finding.rule_key,
      severity: finding.severity,
      message: finding.message,
      scoreImpact: finding.score_impact,
      createdAt: formatTimestamp(finding.created_at)
    })),
    auditLogs: (row.audit_logs || []).map((log) => ({
      id: String(log.id),
      action: log.action,
      changedBy: log.changed_by,
      changedByRole: log.changed_by_role,
      changedFields: log.changed_fields || [],
      beforeSnapshot: log.before_snapshot || {},
      afterSnapshot: log.after_snapshot || {},
      createdAt: formatTimestamp(log.created_at)
    })),
    hasAudio: Boolean(row.audio_data),
    audioMimeType: row.audio_mime_type || '',
    submittedAt: formatTimestamp(row.submitted_at)
  };
}

function normalizeAudioData(audio) {
  if (!audio?.dataUrl) return null;
  const match = String(audio.dataUrl).match(/^data:([^;,]+)(?:;[^,]*)?;base64,(.+)$/);
  if (!match) return null;
  const payloadMimeType = String(audio.mimeType || '');
  const mimeType = match[1].startsWith('audio/')
    ? match[1]
    : payloadMimeType.startsWith('audio/')
    ? payloadMimeType
    : inferAudioMimeType(match[1]);
  if (!mimeType) return null;
  return {
    mimeType,
    data: match[2],
    size: Number(audio.size || 0) || null
  };
}

function inferAudioMimeType(mimeType) {
  const value = String(mimeType || '').toLowerCase();
  if (value.includes('webm')) return 'audio/webm';
  if (value.includes('mp4')) return 'audio/mp4';
  if (value.includes('ogg')) return 'audio/ogg';
  if (value.includes('aac')) return 'audio/aac';
  if (value === 'application/octet-stream') return 'audio/webm';
  return '';
}

function normalizeStoredAudioMimeType(mimeType) {
  const value = String(mimeType || '').toLowerCase();
  if (value.startsWith('audio/')) return value;
  return inferAudioMimeType(value) || 'audio/webm';
}

function audioExtensionFromMime(mimeType) {
  const value = String(mimeType || '').toLowerCase();
  if (value.includes('mp4') || value.includes('aac')) return 'm4a';
  if (value.includes('ogg')) return 'ogg';
  if (value.includes('wav')) return 'wav';
  return 'webm';
}

function defaultExportRow(questions, headerFormat = 'labels') {
  return flattenResponse({ answers: {} }, questions, headerFormat);
}

function addExportWorksheet(workbook, name, records, questions = [], headerFormat = 'labels') {
  const sheet = workbook.addWorksheet(name);
  const columns = Object.keys(records[0] || defaultExportRow(questions, headerFormat)).map((key) => ({
    header: key,
    key,
    width: Math.min(Math.max(key.length + 4, 14), 36)
  }));
  sheet.columns = columns;
  sheet.addRows(records);
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: Math.max(columns.length, 1) }
  };
}

function addStreamingExportWorksheet(
  workbook,
  name,
  rows,
  questions = [],
  headerFormat = 'labels',
  predicate = () => true
) {
  const sheet = workbook.addWorksheet(name);
  const columns = Object.keys(defaultExportRow(questions, headerFormat)).map((key) => ({
    header: key,
    key,
    width: Math.min(Math.max(key.length + 4, 14), 36)
  }));
  sheet.columns = columns;

  for (const row of rows) {
    if (!predicate(row)) continue;
    sheet.addRow(flattenResponse(row, questions, headerFormat)).commit();
  }

  sheet.commit();
}

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function questionAppliesToLocation(questionId, location = '') {
  const isArrival = location.includes(' - Arrivals - ') || location.includes(' - Arrivals');
  const isDeparture = location.includes(' - Departures - ') || location.includes(' - Departures');

  const arrivalQuestionIds = new Set([
    'destination_street_exact_final_place',
    'destination_locality',
    'destination_zone_number',
    'destination_mapped_area',
    'destination_division',
    'coming_from_city_name',
    'arrival_transport_mode_from_airport',
    'time_to_reach_final_destination_hours',
    'time_to_reach_final_destination_minutes',
    'final_destination_time_total_minutes',
    'final_destination_time_expected_range',
    'final_destination_time_validation'
  ]);

  const departureQuestionIds = new Set([
    'origin_street_exact_pickup_place',
    'origin_locality',
    'origin_zone_number',
    'origin_mapped_area',
    'origin_division',
    'travelling_to_city_name',
    'departure_transport_mode_to_airport',
    'time_taken_to_reach_airport_hours',
    'time_taken_to_reach_airport_minutes',
    'travel_time_total_minutes',
    'travel_time_expected_range',
    'travel_time_validation'
  ]);

  if (isArrival && departureQuestionIds.has(questionId)) return false;
  if (isDeparture && arrivalQuestionIds.has(questionId)) return false;
  return true;
}

const RAGI_GUDDA_DIRECTION_OPTIONS = {
  'ragigudda': ['Towards RV Road / Banashankari', 'Towards JP Nagar / Bannerghatta Road'],
  'ragi gudda': ['Towards RV Road / Banashankari', 'Towards JP Nagar / Bannerghatta Road'],
  'rose garden junction, rv road': ['Towards South End Circle', 'Towards Banashankari', 'Towards Jayanagar', 'Towards Pipeline Road'],
  'sarakki junction': ['Towards Banashankari', 'Towards Konanakunte / Kanakapura Road', 'Towards JP Nagar / Outer Ring Road', 'Towards Kadirenahalli / Outer Ring Road'],
  'konankunte cross': ['Towards Sarakki Junction', 'Towards Kanakapura / Raghuvanahalli', 'Towards Konanakunte Main Road'],
  'konanakunte cross': ['Towards Sarakki Junction', 'Towards Kanakapura / Raghuvanahalli', 'Towards Konanakunte Main Road'],
  'a to b junction': ['Towards Konanakunte Cross', 'Towards Vajarahalli / Kanakapura Road', 'Towards Tippu Circle / BDA 60 ft Road'],
  '80 ft road': ['Towards Konanakunte / Sarakki', 'Towards Thalaghattapura / Kanakapura', 'Towards Gubbalala / 80 ft Road'],
  '100 ft road': ['Towards Vajarahalli / Sarakki', 'Towards Thalaghattapura / NICE Road', 'Towards Turahalli / 100 ft Road'],
  'nice road': ['Towards Bengaluru / Thalaghattapura', 'Towards Kanakapura']
};

function normaliseDirectionLocation(value = '') {
  return String(value).trim().toLowerCase().replace(/\s+/g, ' ');
}

function isRagiGuddaProject(project) {
  const identity = `${project?.name || ''} ${project?.slug || ''}`.toLowerCase();
  return identity.includes('ragi') || identity.includes('ragigudda') || identity.includes('origin-destination-survey');
}

function isTravelDirectionQuestion(question = {}) {
  const identity = `${question.question_key || question.id || ''} ${question.label || ''}`.toLowerCase();
  return identity.includes('direction') && identity.includes('movement') || identity.includes('travel direction');
}

function directionOptionsForProject(project, question, location) {
  if (!isRagiGuddaProject(project) || !isTravelDirectionQuestion(question)) return null;
  const normalized = normaliseDirectionLocation(location);
  const options = RAGI_GUDDA_DIRECTION_OPTIONS[normalized]
    || RAGI_GUDDA_DIRECTION_OPTIONS[Object.keys(RAGI_GUDDA_DIRECTION_OPTIONS).find((key) => normalized.includes(key) || key.includes(normalized))]
    || [];
  return [...options, 'Others (Please specify)'];
}

function createToken(username, role, clientId = null, extraClaims = {}) {
  const payload = {
    username,
    role,
    ...(clientId ? { clientId } : {}),
    ...extraClaims,
    exp: Date.now() + 1000 * 60 * 60 * 12
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', tokenSecret).update(body).digest('base64url');
  return `${body}.${signature}`;
}

function canUseEnterprisePreview(username, email = '') {
  if (!enterprisePreviewEnabled) return false;
  return enterprisePreviewUsers.has(normalizeLoginIdentifier(username)) || enterprisePreviewUsers.has(normalizeLoginIdentifier(email));
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [body, signature] = token.split('.');
  const expected = crypto.createHmac('sha256', tokenSecret).update(body).digest('base64url');
  if (Buffer.byteLength(signature) !== Buffer.byteLength(expected)) return null;
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  if (!payload.exp || payload.exp < Date.now()) return null;
  return payload;
}

function rolePermissionsFor(role) {
  const normalizedRole = normalizePlatformRoleKey(role);
  if (role === 'admin' || normalizedRole === 'platformSuperAdmin') return new Set(['*']);
  const roleDefinition = phaseOneRoles.find((item) => item.key === normalizedRole || item.key === role);
  return new Set(roleDefinition?.permissions || legacyRolePermissionMap[role] || []);
}

function roleHasPermission(role, permission) {
  const permissions = rolePermissionsFor(role);
  return permissions.has('*') || permissions.has(permission);
}

function assignedProjectIdsForAdmin(admin = {}) {
  const normalizedRole = normalizePlatformRoleKey(admin.role);
  if (admin.role === 'admin' || normalizedRole === 'platformSuperAdmin') return null;
  return Array.isArray(admin.assignedProjectIds) ? admin.assignedProjectIds.map(String).filter(Boolean) : [];
}

function adminCanAccessProject(admin = {}, projectId) {
  const assignedProjectIds = assignedProjectIdsForAdmin(admin);
  if (!Array.isArray(assignedProjectIds)) return true;
  return assignedProjectIds.includes(String(projectId));
}

function filterProjectsForAdmin(admin = {}, projects = []) {
  const assignedProjectIds = assignedProjectIdsForAdmin(admin);
  if (!Array.isArray(assignedProjectIds)) return projects;
  const allowed = new Set(assignedProjectIds);
  return projects.filter((project) => allowed.has(String(project.id)));
}

function requireAnyAdminPermission(...permissions) {
  return (req, res, next) => {
    const role = req.admin?.role;
    if (!role) return res.status(401).json({ error: 'Staff login required.' });
    if (permissions.length === 0 || permissions.some((permission) => roleHasPermission(role, permission))) return next();
    return res.status(403).json({
      error: 'Your role does not have permission to perform this action.',
      requiredPermissions: permissions
    });
  };
}

function requireAdmin(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  const admin = verifyToken(token);
  const allowedRoles = new Set(['admin', 'analyst', 'teamLead', 'floorManager', 'qaQc', ...phaseOneRoles.map((role) => role.key)]);
  if (!admin || !allowedRoles.has(admin.role)) return res.status(401).json({ error: 'Staff login required.' });
  req.admin = admin;
  next();
}

function requireClient(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  const client = verifyToken(token);
  if (!client || client.role !== 'client' || !client.clientId) return res.status(401).json({ error: 'Client login required.' });
  req.client = client;
  next();
}


function createMailTransport() {
  if (!smtpHost) return null;
  const options = {
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    requireTLS: !smtpSecure,
    name: smtpHeloName
  };
  if (smtpUser && smtpPassword) {
    options.auth = { user: smtpUser, pass: smtpPassword };
  }
  return nodemailer.createTransport(options);
}

function normalizeEmailRecipients(value) {
  return String(Array.isArray(value) ? value.join(',') : value || '')
    .split(/[;,]/)
    .map((item) => normalizeEmail(item))
    .filter((item, index, all) => item && isLikelyEmail(item) && all.indexOf(item) === index);
}

async function sendPortalEmail({ to, subject, text, html }) {
  const recipients = normalizeEmailRecipients(to);
  if (!recipients.length) return { sent: false, reason: 'no-recipient' };
  if (!mailTransport) return { sent: false, reason: 'not-configured' };
  try {
    await mailTransport.sendMail({ from: mailFrom, to: recipients, subject, text, html });
    return { sent: true };
  } catch (error) {
    console.error('VTRAC email delivery failed:', error.message);
    return { sent: false, reason: 'delivery-failed' };
  }
}

async function createAccessToken(accountType, accountId, purpose, expiresInHours = 48) {
  const token = crypto.randomBytes(32).toString('base64url');
  await query(
    `UPDATE account_access_tokens
    SET used_at = NOW()
    WHERE account_type = $1 AND account_id = $2 AND purpose = $3 AND used_at IS NULL`,
    [accountType, accountId, purpose]
  );
  await query(
    `INSERT INTO account_access_tokens (account_type, account_id, token_hash, purpose, expires_at)
    VALUES ($1, $2, $3, $4, NOW() + ($5 || ' hours')::interval)`,
    [accountType, accountId, hashToken(token), purpose, String(expiresInHours)]
  );
  return token;
}

async function loadAccessToken(token) {
  const tokenHash = hashToken(token);
  const tokenResult = await query(
    `SELECT *
    FROM account_access_tokens
    WHERE token_hash = $1
      AND used_at IS NULL
      AND expires_at > NOW()
    LIMIT 1`,
    [tokenHash]
  );
  const record = tokenResult.rows[0];
  if (!record) return null;
  const account = await loadAccessTokenAccount(record.account_type, record.account_id);
  if (!account) return null;
  return {
    id: record.id,
    accountType: record.account_type,
    accountId: record.account_id,
    purpose: record.purpose,
    expiresAt: record.expires_at,
    ...account
  };
}

async function loadAccessTokenAccount(accountType, accountId) {
  const result = accountType === 'client'
    ? await query(
      `SELECT id, username, email, display_name
      FROM client_accounts
      WHERE id = $1 AND is_active = TRUE
      LIMIT 1`,
      [accountId]
    )
    : await query(
      `SELECT id, username, email, display_name
      FROM staff_accounts
      WHERE id = $1 AND is_active = TRUE
      LIMIT 1`,
      [accountId]
    );
  const row = result.rows[0];
  return row ? { username: row.username, email: row.email || '', displayName: row.display_name } : null;
}

async function resetPasswordWithAccessToken(token, password) {
  const nextPassword = String(password || '');
  if (nextPassword.length < 8) {
    const error = new Error('Password must be at least 8 characters.');
    error.status = 400;
    throw error;
  }
  const record = await loadAccessToken(token);
  if (!record) {
    const error = new Error('This access link is invalid or expired.');
    error.status = 400;
    throw error;
  }
  const used = await query(
    `UPDATE account_access_tokens
    SET used_at = NOW()
    WHERE id = $1 AND used_at IS NULL
    RETURNING id`,
    [record.id]
  );
  if (!used.rows[0]) {
    const error = new Error('This access link has already been used.');
    error.status = 400;
    throw error;
  }
  if (record.accountType === 'client') {
    await query(
      `UPDATE client_accounts
      SET password_hash = $1, updated_at = NOW()
      WHERE id = $2`,
      [hashPassword(nextPassword), record.accountId]
    );
  } else {
    await query(
      `UPDATE staff_accounts
      SET password_hash = $1, must_change_password = FALSE, updated_at = NOW()
      WHERE id = $2`,
      [hashPassword(nextPassword), record.accountId]
    );
  }
  return {
    ok: true,
    message: 'Password updated. You can now sign in.',
    loginPath: record.accountType === 'client' ? '/client' : '/admin'
  };
}

async function sendAccountAccessEmail({ accountType, accountId, email, username, displayName, purpose }) {
  if (!email || !accountId) return { sent: false, reason: 'missing-email-or-account' };
  const token = await createAccessToken(accountType, accountId, purpose);
  const setupUrl = `${publicAppUrl}/reset-access?token=${encodeURIComponent(token)}`;
  const isInvite = purpose === 'invite';
  return sendPortalEmail({
    to: email,
    subject: isInvite ? 'Set up your VTRAC Survey Portal access' : 'Reset your VTRAC Survey Portal password',
    text: [
      `Hello ${displayName || username},`,
      isInvite ? 'Your VTRAC Survey Portal client access has been created.' : 'A VTRAC Survey Portal password reset was requested for your account.',
      `Username: ${username}`,
      `Set/reset password: ${setupUrl}`,
      'This secure link expires in 48 hours and can be used once.'
    ].join('\n'),
    html: mailShell(isInvite ? 'Set up your access' : 'Reset your password', `
      <p>Hello ${escapeHtml(displayName || username)},</p>
      <p>${isInvite ? 'Your VTRAC Survey Portal access has been created.' : 'A password reset was requested for your VTRAC Survey Portal account.'}</p>
      <table role="presentation" style="width:100%;border-collapse:collapse;margin-top:14px">
        ${mailTableRow('Username', username)}
        ${mailTableRow('Email', email)}
      </table>
      <p style="margin:24px 0 0"><a href="${escapeHtml(setupUrl)}" style="display:inline-block;background:#087f8c;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:700">Set password</a></p>
      <p style="font-size:13px;color:#6b7890;margin-top:18px">This single-use link expires in 48 hours. If you did not expect this email, contact VTRAC.</p>
    `)
  });
}

async function sendRecoveryEmails(request, matched) {
  if (!request) return { sent: false, reason: 'no-request' };
  const requestLabel = request.request_type === 'username' ? 'Forgot username' : 'Forgot password';
  const accountLabel = request.account_type === 'client' ? 'Client' : 'Staff/Admin';
  const requestedAt = formatExportTimestamp(request.requested_at || new Date()) || new Date().toISOString();
  const matchedLabel = matched
    ? `${matched.displayName || matched.username} (${matched.username})`
    : 'No account matched automatically';

  const adminResult = await sendPortalEmail({
    to: recoveryNotifyEmail,
    subject: `[VTRAC Survey] ${requestLabel} request - ${accountLabel}`,
    text: [
      `${requestLabel} request received in VTRAC Survey Portal.`,
      `Account type: ${accountLabel}`,
      `Identifier: ${request.identifier || '-'}`,
      `Submitted email: ${request.email || '-'}`,
      `Matched account: ${matchedLabel}`,
      `Requested at: ${requestedAt}`,
      `Open admin: ${publicAppUrl}/admin`
    ].join('\n'),
    html: mailShell(`${requestLabel} request`, `
      <p>A ${escapeHtml(requestLabel.toLowerCase())} request was submitted in the VTRAC Survey Portal.</p>
      <table role="presentation" style="width:100%;border-collapse:collapse;margin-top:14px">
        ${mailTableRow('Account type', accountLabel)}
        ${mailTableRow('Identifier', request.identifier || '-')}
        ${mailTableRow('Submitted email', request.email || '-')}
        ${mailTableRow('Matched account', matchedLabel)}
        ${mailTableRow('Requested at', requestedAt)}
      </table>
      <p style="margin:24px 0 0"><a href="${escapeHtml(publicAppUrl)}/admin" style="display:inline-block;background:#1645aa;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:700">Open User Access</a></p>
    `)
  });

  let accountResult = { sent: false, reason: 'no-matched-account-email' };
  if (matched?.email && matched?.id) {
    if (request.request_type === 'password') {
      accountResult = await sendAccountAccessEmail({
        accountType: request.account_type,
        accountId: matched.id,
        email: matched.email,
        username: matched.username,
        displayName: matched.displayName,
        purpose: 'password_reset'
      });
    } else {
      accountResult = await sendPortalEmail({
        to: matched.email,
        subject: 'Your VTRAC Survey Portal username',
        text: [
          `Hello ${matched.displayName || matched.username},`,
          `Your VTRAC Survey Portal username is: ${matched.username}`,
          `Portal: ${publicAppUrl}`
        ].join('\n'),
        html: mailShell('Your username', `
          <p>Hello ${escapeHtml(matched.displayName || matched.username)},</p>
          <p>Your VTRAC Survey Portal username is:</p>
          <p style="font-size:20px;font-weight:700;color:#14244a">${escapeHtml(matched.username)}</p>
          <p><a href="${escapeHtml(publicAppUrl)}" style="color:#087f8c;font-weight:700">Open VTRAC Survey Portal</a></p>
        `)
      });
    }
  }

  return { sent: adminResult.sent || accountResult.sent, adminResult, accountResult };
}

function mailShell(title, bodyHtml) {
  return `
    <div style="background:#f4f7fb;padding:34px 16px;font-family:Arial,sans-serif;color:#12233f">
      <div style="max-width:620px;margin:auto;background:#fff;border-radius:14px;padding:34px;border:1px solid #dce5f0">
        <div style="color:#087f8c;font-size:13px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase">VTRAC Worldwide</div>
        <h1 style="font-size:25px;line-height:1.25;margin:12px 0 14px;color:#14244a">${escapeHtml(title)}</h1>
        <div style="font-size:15px;line-height:1.6;color:#53627a">${bodyHtml}</div>
      </div>
    </div>`;
}

function mailTableRow(label, value) {
  return `
    <tr>
      <td style="padding:10px 12px;border-top:1px solid #e4ecf4;color:#6b7890;width:36%;font-weight:700">${escapeHtml(label)}</td>
      <td style="padding:10px 12px;border-top:1px solid #e4ecf4;color:#12233f">${escapeHtml(value)}</td>
    </tr>`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('base64url');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('base64url');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, storedHash) {
  const [method, salt, hash] = String(storedHash || '').split('$');
  if (method !== 'scrypt' || !salt || !hash) return false;
  const actual = crypto.scryptSync(String(password), salt, 64).toString('base64url');
  if (Buffer.byteLength(actual) !== Buffer.byteLength(hash)) return false;
  return crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(hash));
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeLoginIdentifier(value) {
  return String(value || '').trim().toLowerCase();
}

function isLikelyEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
}

function normalizeAccountType(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return normalized === 'client' ? 'client' : 'staff';
}

function normalizeRecoveryType(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return normalized === 'username' ? 'username' : 'password';
}

function normalizeStaffRole(role) {
  const normalized = String(role || '').trim().toLowerCase();
  const phaseRole = phaseOneRoles.find((item) => item.key.toLowerCase() === normalized || item.name.toLowerCase() === normalized);
  if (phaseRole) return phaseRole.key;
  if (normalized === 'team lead' || normalized === 'tl') return 'teamLead';
  if (normalized === 'floor manager' || normalized === 'fm') return 'floorManager';
  if (normalized === 'admin') return 'admin';
  if (normalized === 'qa/qc' || normalized === 'qc') return 'qaQc';
  return 'analyst';
}

function normalizeProject(project) {
  return {
    id: String(project.id),
    name: project.name,
    slug: project.slug,
    description: project.description || '',
    locations: project.locations || [],
    settings: normalizeProjectSettings(project.settings, project.slug),
    isActive: project.is_active,
    organisationId: project.organisation_id ? String(project.organisation_id) : '',
    workspaceId: project.workspace_id ? String(project.workspace_id) : '',
    ownerUsername: project.owner_username || '',
    responseCount: project.response_count || 0,
    createdAt: formatTimestamp(project.created_at),
    updatedAt: formatTimestamp(project.updated_at),
    publicUrl: `/p/${project.slug}`
  };
}

function normalizeProjectSettings(settings = {}, slug = '') {
  const parsed = typeof settings === 'string' ? safeJsonParse(settings, {}) : settings || {};
  const status = parsed.status === 'archived' ? 'archived' : (parsed.status === 'draft' ? 'draft' : 'deployed');
  const componentPolicy = normalizeComponentPolicy(parsed, slug);
  return {
    ...defaultProjectSettings,
    ...parsed,
    componentPolicy,
    airportLocationMode: componentPolicy.airportLocationFlow !== 'off',
    captureGps: componentPolicy.gps !== 'off',
    captureAudio: componentPolicy.audio !== 'off',
    showRespondentName: componentPolicy.respondentName !== 'off',
    showRespondentPhone: componentPolicy.respondentPhone !== 'off',
    showHouseholdId: componentPolicy.householdId !== 'off',
    sector: parsed.sector?.trim?.() || 'Other',
    country: parsed.country?.trim?.() || 'India',
    status,
    archivedAt: status === 'archived' ? String(parsed.archivedAt || '') : ''
  };
}

function normalizeComponentPolicy(settings = {}, slug = '') {
  const providedPolicy = settings.componentPolicy || {};
  return {
    airportLocationFlow: normalizeComponentMode(
      providedPolicy.airportLocationFlow,
      settings.airportLocationMode === undefined
        ? (slug === defaultProjectSlug ? 'mandatory' : defaultComponentPolicy.airportLocationFlow)
        : (settings.airportLocationMode ? 'mandatory' : 'off')
    ),
    gps: normalizeComponentMode(providedPolicy.gps, settings.captureGps ? 'optional' : defaultComponentPolicy.gps),
    audio: normalizeComponentMode(providedPolicy.audio, settings.captureAudio ? 'optional' : defaultComponentPolicy.audio),
    respondentName: normalizeComponentMode(
      providedPolicy.respondentName,
      settings.showRespondentName === false ? 'off' : defaultComponentPolicy.respondentName
    ),
    respondentPhone: normalizeComponentMode(
      providedPolicy.respondentPhone,
      settings.showRespondentPhone === false ? 'off' : defaultComponentPolicy.respondentPhone
    ),
    householdId: normalizeComponentMode(providedPolicy.householdId, settings.showHouseholdId ? 'optional' : defaultComponentPolicy.householdId)
  };
}

function normalizeComponentMode(value, fallback = 'off') {
  return componentModes.has(value) ? value : fallback;
}

function getComponentMode(settings, key) {
  return normalizeComponentMode(settings?.componentPolicy?.[key], defaultComponentPolicy[key] || 'off');
}

function isComponentEnabled(settings, key) {
  return getComponentMode(settings, key) !== 'off';
}

function isComponentMandatory(settings, key) {
  return getComponentMode(settings, key) === 'mandatory';
}

function safeJsonParse(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function normalizeQuestion(question) {
  return {
    id: question.question_key,
    label: question.label,
    type: question.type,
    options: Array.isArray(question.options) ? question.options : [],
    required: question.required
  };
}

function normalizeQuestions(questions = []) {
  return questions
    .map((question, index) => {
      const label = question.label?.trim();
      const type = ['text', 'textarea', 'select', 'radio', 'number', 'date'].includes(question.type) ? question.type : 'text';
      return {
        id: slugify(question.id || label || `question-${index + 1}`).replaceAll('-', '_'),
        label,
        type,
        options: ['select', 'radio'].includes(type) ? normalizeLines(question.options) : [],
        required: Boolean(question.required)
      };
    })
    .filter((question) => question.label);
}

function normalizeLines(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value || '')
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseOptionalDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeOptionalNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function formatTimestamp(value) {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function formatExportTimestamp(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value || '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

function formatDuration(value) {
  const total = Number(value);
  if (!Number.isFinite(total)) return '';
  const seconds = Math.max(0, Math.round(total));
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours > 0) return `${hours}h ${remainingMinutes}m ${remainingSeconds}s`;
  if (remainingMinutes > 0) return `${remainingMinutes}m ${remainingSeconds}s`;
  return `${remainingSeconds}s`;
}
