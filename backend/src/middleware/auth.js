import { AUTH_COOKIE } from '../lib/constants.js';
import { HttpError } from '../lib/http-error.js';
import { verifyToken } from '../lib/token.js';

function readToken(req) {
  const header = req.get('authorization');
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return req.cookies?.[AUTH_COOKIE];
}

/** Lỗi #1 trong đề: POST /api/orders không gọi authorize(). Mọi route nghiệp vụ đều đi qua đây. */
export function authenticate(req, _res, next) {
  const token = readToken(req);
  if (!token) throw new HttpError(401, 'Vui lòng đăng nhập');
  try {
    req.user = verifyToken(token);
  } catch {
    throw new HttpError(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
  }
  next();
}

export function authorize(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.user?.role)) {
      throw new HttpError(403, 'Bạn không có quyền thực hiện thao tác này');
    }
    next();
  };
}
