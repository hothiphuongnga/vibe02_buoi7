// Chuẩn bị CSDL test cho integration test. Chỉ chạy trên DB có tên kết thúc bằng "_test".
import { closePool, query } from '../src/db.js';
import { signToken } from '../src/lib/token.js';
import { assertTestDatabase, PRODUCT, resetAndSeed, TEST_PASSWORD } from './fixtures.js';

export const hasTestDb = Boolean(process.env.DATABASE_URL_TEST);
export { PRODUCT };

export async function setupTestDb() {
  assertTestDatabase(process.env.DATABASE_URL_TEST);
  process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
  process.env.JWT_SECRET ??= 'test-secret';

  const users = await resetAndSeed(query);
  const tokens = Object.fromEntries(
    users.map((u) => [u.role, signToken({ id: u.id, username: u.username, fullName: u.full_name, role: u.role })]),
  );
  return { tokens, password: TEST_PASSWORD };
}

export const teardownTestDb = closePool;
