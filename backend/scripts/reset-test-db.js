// Reset + seed DB test cho E2E. Dùng: node --env-file-if-exists=../.env scripts/reset-test-db.js
import { closePool, query } from '../src/db.js';
import { logger } from '../src/lib/logger.js';
import { assertTestDatabase, resetAndSeed } from '../test/fixtures.js';

const dbName = assertTestDatabase(process.env.DATABASE_URL_TEST);
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
await resetAndSeed(query);
logger.info(`Đã reset và seed DB test "${dbName}"`);
await closePool();
