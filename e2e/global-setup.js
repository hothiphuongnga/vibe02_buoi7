import { execFileSync } from 'node:child_process';

// Reset + seed DB test trước mỗi lần chạy E2E (script tự kiểm tra tên DB phải kết thúc bằng _test).
export default function globalSetup() {
  execFileSync('node', ['scripts/reset-test-db.js'], {
    cwd: 'backend',
    stdio: 'inherit',
    env: { ...process.env },
  });
}
