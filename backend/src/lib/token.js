import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signToken(user) {
  const payload = {
    sub: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    counterNo: user.counterNo ?? 1,
  };
  return jwt.sign(payload, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

export function verifyToken(token) {
  const { sub, username, fullName, role, counterNo } = jwt.verify(token, config.jwtSecret);
  return { id: sub, username, fullName, role, counterNo };
}
