import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Dùng chung file .env ở thư mục gốc với backend. Trên CI không có .env → bỏ qua.
// Biến đã có sẵn trong môi trường (VD: BACKEND_URL của E2E) được giữ nguyên, không bị .env ghi đè.
const envFile = resolve(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: { root },
  // Bản deploy: gói server tự chạy được (kèm node_modules tối thiểu) → VPS 1GB RAM không phải build.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  outputFileTracingRoot: root,
  // E2E build vào thư mục riêng để không đụng bản dev/build thường.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Swagger UI (/api/docs/) cần dấu "/" cuối để nạp file tĩnh; không để Next.js tự bỏ nó.
  skipTrailingSlashRedirect: true,
  // Chuyển /api/* sang backend → cùng origin, cookie httpOnly hoạt động không cần CORS.
  async rewrites() {
    const backend = process.env.BACKEND_URL ?? 'http://localhost:4000';
    return [
      // Rewrite chung làm rơi dấu "/" cuối → khai báo riêng cho trang Swagger.
      { source: '/api/docs/', destination: `${backend}/api/docs/` },
      { source: '/api/:path*', destination: `${backend}/api/:path*` },
    ];
  },
};

export default nextConfig;
