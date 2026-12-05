import { HttpError } from '../lib/http-error.js';
import { logger } from '../lib/logger.js';

// Mã lỗi PostgreSQL → HTTP: ràng buộc dữ liệu là lỗi của request, không phải lỗi server.
const PG_ERRORS = {
  23514: [400, 'Dữ liệu vi phạm ràng buộc nghiệp vụ'],
  23505: [409, 'Dữ liệu đã tồn tại'],
  23503: [400, 'Dữ liệu tham chiếu không tồn tại'],
  '22P02': [400, 'Dữ liệu sai định dạng'],
};

export function notFound(_req, res) {
  res.status(404).json({ success: false, message: 'Không tìm thấy API' });
}

// eslint-disable-next-line no-unused-vars -- Express nhận diện error handler qua 4 tham số
export function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ success: false, message: err.message, errors: err.errors });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Body JSON không hợp lệ' });
  }
  const pg = PG_ERRORS[err.code];
  if (pg) {
    return res.status(pg[0]).json({ success: false, message: pg[1] });
  }
  logger.error(err);
  return res.status(500).json({ success: false, message: 'Lỗi hệ thống, vui lòng thử lại' });
}
