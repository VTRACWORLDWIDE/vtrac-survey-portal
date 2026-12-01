-- SurveyOS P3B.2 analytical standardisation foundation.
-- Reviewable additive migration. Execute only through the controlled migration
-- runner against an isolated database during development/test validation.
-- No source survey response is updated or deleted by this migration.

BEGIN;
SELECT pg_advisory_xact_lock(hashtext('surveyos-schema-migrations'));

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  success BOOLEAN NOT NULL DEFAULT TRUE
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

CREATE INDEX IF NOT EXISTS idx_analytical_mapping_sets_scope
  ON analytical_mapping_sets (project_id, questionnaire_fingerprint, question_key, status, revision_no DESC);
CREATE INDEX IF NOT EXISTS idx_analytical_category_mappings_set
  ON analytical_category_mappings (mapping_set_id, source_normalized);

INSERT INTO schema_migrations(version, checksum)
VALUES ('0001_analytical_standardisation', 'review-required')
ON CONFLICT (version) DO NOTHING;

COMMIT;
