import { api } from '@/lib/api';

export const PAYMENT_METHOD_LABEL = {
  cash: 'Tiền mặt',
  transfer: 'Chuyển khoản',
};

// Màn chờ hỏi lại trạng thái mỗi 3 giây: đủ nhanh để khách không phải đợi, nhẹ cho server.
export const PAYMENT_POLL_MS = 3000;

const paymentPath = (code, action = '') => `/orders/${encodeURIComponent(code)}/payment${action}`;

export const getPayment = (code) => api(paymentPath(code));

export const confirmPayment = (code, reason) =>
  api(paymentPath(code, '/confirm'), { method: 'POST', body: { reason } });

export const payWithCash = (code) => api(paymentPath(code, '/cash'), { method: 'POST', body: {} });

export const cancelPayment = (code, reason) => api(paymentPath(code, '/cancel'), { method: 'POST', body: { reason } });
