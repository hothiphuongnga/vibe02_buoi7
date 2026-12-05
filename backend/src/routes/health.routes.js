import { Router } from 'express';
import { query } from '../db.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  try {
    await query('SELECT 1');
    res.json({ success: true, data: { status: 'ok', db: 'ok' } });
  } catch {
    res.status(503).json({ success: false, data: { status: 'degraded', db: 'down' }, message: 'Mất kết nối CSDL' });
  }
});
