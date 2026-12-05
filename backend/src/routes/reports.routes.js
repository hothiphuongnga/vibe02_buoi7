import { Router } from 'express';
import { getSummary } from '../services/report.service.js';

export const reportsRouter = Router();

reportsRouter.get('/summary', async (req, res) => {
  res.json({ success: true, data: await getSummary(req.query) });
});
