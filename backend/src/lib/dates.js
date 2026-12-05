import { TIME_ZONE } from './constants.js';
import { HttpError } from './http-error.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Ngày hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function todayVN() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
}

export function parseDateParam(value, name) {
  if (value === undefined || value === '') return todayVN();
  if (!DATE_RE.test(value) || Number.isNaN(Date.parse(value))) {
    throw new HttpError(400, `${name} phải có dạng YYYY-MM-DD`);
  }
  return value;
}
