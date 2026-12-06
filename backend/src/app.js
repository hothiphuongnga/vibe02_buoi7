import cookieParser from 'cookie-parser';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { openapiSpec } from './docs/openapi.js';
import { authenticate, authorize } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/error.js';
import { authRouter } from './routes/auth.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { ordersRouter } from './routes/orders.routes.js';
import { paymentsRouter } from './routes/payments.routes.js';
import { categoriesRouter, productsRouter } from './routes/products.routes.js';
import { reportsRouter } from './routes/reports.routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Tài liệu API: /api/docs (giao diện Swagger), /api/docs.json (đặc tả OpenAPI)
  app.get('/api/docs.json', (_req, res) => res.json(openapiSpec));
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(openapiSpec, {
      customSiteTitle: 'CoffeePOS API',
      swaggerOptions: { withCredentials: true, persistAuthorization: true },
    }),
  );

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  // Luật quán: chỉ nhân viên đã đăng nhập mới dùng được các API nghiệp vụ.
  app.use('/api/categories', authenticate, categoriesRouter);
  app.use('/api/products', authenticate, productsRouter);
  app.use('/api/orders', authenticate, ordersRouter);
  app.use('/api/reports', authenticate, authorize('manager', 'admin'), reportsRouter);
  // Webhook do SePay gọi (không có phiên đăng nhập) → tự xác thực bằng API key trong router.
  app.use('/api/payments', paymentsRouter);

  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}
