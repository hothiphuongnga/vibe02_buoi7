import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { openapiSpec } from '../src/docs/openapi.js';

// Danh sách endpoint thật (cập nhật khi thêm route) — test đỏ nếu quên viết tài liệu.
const ROUTES = [
  'get /health',
  'post /auth/login',
  'post /auth/logout',
  'get /auth/me',
  'get /categories',
  'get /products',
  'post /products',
  'patch /products/{id}',
  'patch /products/{id}/price',
  'get /products/{id}/price-history',
  'post /orders',
  'get /orders',
  'get /orders/queue',
  'get /orders/{code}',
  'patch /orders/{id}/status',
  'get /orders/{code}/payment',
  'post /orders/{code}/payment/confirm',
  'post /orders/{code}/payment/cash',
  'post /orders/{code}/payment/cancel',
  'post /payments/sepay/webhook',
  'get /reports/summary',
];

function collectRefs(node, out = []) {
  if (Array.isArray(node)) node.forEach((n) => collectRefs(n, out));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) k === '$ref' ? out.push(v) : collectRefs(v, out);
  }
  return out;
}

describe('Swagger / OpenAPI', () => {
  it('tài liệu đủ mọi endpoint và không thừa', () => {
    const documented = Object.entries(openapiSpec.paths).flatMap(([path, ops]) =>
      Object.keys(ops).map((method) => `${method} ${path}`),
    );
    assert.deepEqual(documented.sort(), [...ROUTES].sort());
  });

  it('mọi $ref đều trỏ tới schema có thật', () => {
    for (const r of collectRefs(openapiSpec)) {
      const name = r.replace('#/components/schemas/', '');
      assert.ok(openapiSpec.components.schemas[name], `Thiếu schema ${name}`);
    }
  });

  it('phục vụ /api/docs.json và giao diện /api/docs/', async () => {
    process.env.JWT_SECRET ??= 'test-secret';
    const app = createApp();
    const spec = await request(app).get('/api/docs.json');
    assert.equal(spec.status, 200);
    assert.equal(spec.body.openapi, '3.0.3');
    const ui = await request(app).get('/api/docs/');
    assert.equal(ui.status, 200);
    assert.match(ui.text, /swagger-ui/);
  });
});
