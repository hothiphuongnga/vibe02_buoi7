import { CHANNELS, TIME_ZONE } from './constants.js';
import { parseDateParam } from './dates.js';
import { HttpError } from './http-error.js';

/**
 * Dựng mệnh đề WHERE cho danh sách đơn / báo cáo theo ngày giờ Việt Nam.
 * Query: from, to (YYYY-MM-DD), channel, counter.
 */
export function buildOrderFilter(q = {}) {
  const from = parseDateParam(q.from, 'from');
  const to = parseDateParam(q.to, 'to');
  if (from > to) throw new HttpError(400, 'Ngày bắt đầu phải trước ngày kết thúc');

  const params = [from, to, TIME_ZONE];
  const where = [
    `o.created_at >= ($1::date)::timestamp AT TIME ZONE $3`,
    `o.created_at < ($2::date + 1)::timestamp AT TIME ZONE $3`,
  ];

  if (q.channel) {
    if (!CHANNELS.includes(q.channel)) throw new HttpError(400, 'Kênh bán không hợp lệ');
    params.push(q.channel);
    where.push(`o.channel = $${params.length}`);
  }
  if (q.counter) {
    const counter = Number(q.counter);
    if (![1, 2].includes(counter)) throw new HttpError(400, 'Quầy chỉ được là 1 hoặc 2');
    params.push(counter);
    where.push(`o.counter_no = $${params.length}`);
  }
  return { where: where.join(' AND '), params, from, to };
}
