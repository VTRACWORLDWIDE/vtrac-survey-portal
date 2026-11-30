# SurveyOS P1A Regression Test Foundation

## Isolation

- Branch: `feature/surveyos-p1-enterprise-foundations`
- Worktree: `/tmp/vtrac-surveyos-p1`
- Database: disposable PostgreSQL 16 container on `127.0.0.1:55433`, database `vtrac_survey_test`
- Data: deterministic synthetic records only; 2,105 bulk records plus one API submission
- Production endpoints, credentials, attachments and field systems: not used

`backend/src/test-safety.js` fails closed unless `NODE_ENV=test`, the host is local or the named Compose service, the database ends in `_test`, and `DATABASE_URL` exactly matches `TEST_DATABASE_URL`.

## Tools

- Vitest: backend and frontend unit/integration runner
- Supertest: Express API integration
- Playwright: route, viewport and visual regression
- Docker Compose: ephemeral PostgreSQL test service

## Runtime Schema Mutation

`ensureDatabase()` creates and alters application tables, indexes, seed projects, questions, roles and organisation context. It runs during ordinary `startServer()` startup exactly as before. Test imports use `SURVEYOS_DISABLE_AUTO_START=1`, pass the database guard, and invoke `ensureDatabase()` only against the disposable database. Production runtime schema behaviour was not removed or reconciled.

## Commands

```bash
docker compose -f docker-compose.test.yml up -d --wait
cd backend && npm test
cd ../frontend && npm test && npm run test:e2e && npm run build
docker compose -f docker-compose.test.yml down
```

The test database uses `tmpfs`; stopping the service discards its contents.
