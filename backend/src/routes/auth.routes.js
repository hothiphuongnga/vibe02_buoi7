import { Router } from 'express';
import { config } from '../config.js';
import { AUTH_COOKIE } from '../lib/constants.js';
import { signToken } from '../lib/token.js';
import { authenticate } from '../middleware/auth.js';
import { login } from '../services/auth.service.js';

export const authRouter = Router();

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.cookieSecure,
  path: '/',
  maxAge: 12 * 60 * 60 * 1000,
});

authRouter.post('/login', async (req, res) => {
  const user = await login(req.body ?? {});
  res.cookie(AUTH_COOKIE, signToken(user), cookieOptions());
  res.json({ success: true, data: { user }, message: 'Đăng nhập thành công' });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE, { ...cookieOptions(), maxAge: undefined });
  res.json({ success: true, message: 'Đã đăng xuất' });
});

authRouter.get('/me', authenticate, (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});
