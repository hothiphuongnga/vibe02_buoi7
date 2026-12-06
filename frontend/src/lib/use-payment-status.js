'use client';

import { useCallback, useEffect, useState } from 'react';
import { getPayment, PAYMENT_POLL_MS } from '@/lib/payments';

const MAX_BACKOFF_MS = 15_000;

export const isSettled = (p) => Boolean(p) && (p.paymentStatus === 'paid' || p.status === 'cancelled');

/**
 * Hỏi trạng thái thanh toán của đơn theo chu kỳ cho tới khi đã trả hoặc đã huỷ.
 * - setTimeout nối tiếp (không setInterval) để request chậm không chồng lên nhau.
 * - Đã chốt (paid/cancelled) thì không cho phản hồi về muộn ghi đè ngược lại.
 * - Lỗi 4xx (hết phiên, mất quyền, không có đơn) không tự khỏi → dừng hỏi; lỗi mạng thì giãn dần.
 */
export function usePaymentStatus(code) {
  const [payment, setPaymentState] = useState(null);
  const [error, setError] = useState('');
  const [fatal, setFatal] = useState(false);

  const setPayment = useCallback((next) => setPaymentState((prev) => (isSettled(prev) ? prev : next)), []);

  useEffect(() => {
    let timer;
    let stopped = false;
    let failures = 0;

    async function poll() {
      try {
        const next = await getPayment(code);
        if (stopped) return;
        failures = 0;
        setPayment(next);
        setError('');
        if (isSettled(next)) return;
      } catch (err) {
        if (stopped) return;
        setError(err.message);
        if (err.status >= 400 && err.status < 500) {
          setFatal(true);
          return;
        }
        failures += 1;
      }
      timer = setTimeout(poll, Math.min(PAYMENT_POLL_MS * 2 ** failures, MAX_BACKOFF_MS));
    }

    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [code, setPayment]);

  return { payment, setPayment, error, fatal };
}
