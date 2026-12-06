'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useCurrentUser } from '@/components/AppShell/AppShell';
import Modal from '@/components/Modal/Modal';
import { formatVND } from '@/lib/format';
import { cancelPayment, confirmPayment, payWithCash } from '@/lib/payments';
import { usePaymentStatus } from '@/lib/use-payment-status';
import styles from './PaymentQrModal.module.css';

const MANAGER_ROLES = ['manager', 'admin'];

const REASON_FORMS = {
  cancel: {
    title: 'Lý do huỷ đơn',
    submit: 'Huỷ đơn',
    run: cancelPayment,
    placeholder: 'VD: Khách đổi ý không mua',
  },
  confirm: {
    title: 'Lý do xác nhận thủ công',
    submit: 'Xác nhận đã nhận tiền',
    run: confirmPayment,
    placeholder: 'VD: Đã kiểm tra sao kê, khách chuyển đủ',
  },
};

/**
 * Màn chờ khách quét VietQR. Tự đóng khi SePay báo đã nhận tiền (onPaid) hoặc đơn bị huỷ (onCancelled).
 * Không cho đóng ngang: đơn đang chờ tiền phải được xử lý (trả, đổi tiền mặt hoặc huỷ).
 */
export default function PaymentQrModal({ code, onPaid, onCancelled }) {
  const user = useCurrentUser();
  const { payment, setPayment, error, fatal } = usePaymentStatus(code);
  const [form, setForm] = useState(null); // 'cancel' | 'confirm' | null
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  // Poll và nút bấm có thể cùng báo "đã trả" → chỉ báo ra ngoài đúng một lần (tránh router.push lặp).
  const notified = useRef(false);
  useEffect(() => {
    if (notified.current) return;
    if (payment?.paymentStatus === 'paid') {
      notified.current = true;
      onPaid(code);
    } else if (payment?.status === 'cancelled') {
      notified.current = true;
      onCancelled(code);
    }
  }, [payment, code, onPaid, onCancelled]);

  async function run(action) {
    setBusy(true);
    setActionError('');
    try {
      setPayment(await action());
    } catch (err) {
      setActionError(err.message);
      setBusy(false);
    }
  }

  const canConfirm = MANAGER_ROLES.includes(user?.role);
  const footer = form ? null : (
    <>
      <button type="button" className="btn btn-danger" disabled={busy || !payment} onClick={() => setForm('cancel')}>
        Huỷ đơn
      </button>
      <button
        type="button"
        className="btn btn-outline"
        disabled={busy || !payment}
        onClick={() => run(() => payWithCash(code))}
      >
        Khách trả tiền mặt
      </button>
      {canConfirm && (
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || !payment}
          onClick={() => setForm('confirm')}
        >
          Xác nhận thủ công
        </button>
      )}
    </>
  );

  return (
    <Modal title={`Chuyển khoản · ${code}`} onClose={() => {}} dismissible={false} footer={footer}>
      {!payment && !error && <p className="muted">Đang tạo mã QR…</p>}
      {error && fatal && (
        <p className="alert alert-error" role="alert">
          ⚠ {error}. Mở lại đơn tại <Link href={`/receipt/${encodeURIComponent(code)}`}>trang hoá đơn</Link>.
        </p>
      )}
      {error && !fatal && (
        <p className="alert alert-warn" role="alert">
          Mất kết nối, đang thử lại… ({error})
        </p>
      )}
      {payment?.qr && <QrDetails qr={payment.qr} />}
      {payment && !payment.qr && payment.paymentStatus === 'unpaid' && (
        <p className="alert alert-error">Quán chưa cấu hình tài khoản nhận chuyển khoản.</p>
      )}
      {payment && <WaitingStatus />}
      {actionError && (
        <p className="alert alert-error" role="alert">
          ⚠ {actionError}
        </p>
      )}
      {form && (
        <ReasonForm
          {...REASON_FORMS[form]}
          busy={busy}
          onBack={() => setForm(null)}
          onSubmit={(reason) => run(() => REASON_FORMS[form].run(code, reason))}
        />
      )}
    </Modal>
  );
}

function QrDetails({ qr }) {
  return (
    <div className={styles.qrBox}>
      {/* Ảnh do VietQR sinh theo số tiền server đã tính; không cần tối ưu ảnh của Next. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={styles.qr}
        src={qr.imageUrl}
        alt={`Mã VietQR chuyển ${formatVND(qr.amount)}`}
        width={260}
        height={260}
      />
      <dl className={styles.info}>
        <dt>Số tiền</dt>
        <dd className={`price ${styles.amount}`}>{formatVND(qr.amount)}</dd>
        <dt>Ngân hàng</dt>
        <dd>
          {qr.bankCode} · {qr.accountNo}
        </dd>
        {qr.accountName && (
          <>
            <dt>Chủ tài khoản</dt>
            <dd>{qr.accountName}</dd>
          </>
        )}
        <dt>Nội dung</dt>
        <dd>
          <b className={styles.content}>{qr.content}</b>
        </dd>
      </dl>
      <p className="muted">Khách giữ nguyên số tiền và nội dung khi chuyển khoản.</p>
    </div>
  );
}

function WaitingStatus() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return (
    <p className={styles.waiting} aria-live="polite">
      <span className={styles.dot} aria-hidden /> Đang chờ khách chuyển khoản…{' '}
      <span className="muted">{`${mm}:${ss}`}</span>
    </p>
  );
}

function ReasonForm({ title, submit, placeholder, busy, onBack, onSubmit }) {
  const [reason, setReason] = useState('');
  const trimmed = reason.trim();
  return (
    <form
      className={styles.reason}
      onSubmit={(e) => {
        e.preventDefault();
        if (trimmed) onSubmit(trimmed);
      }}
    >
      <label>
        <span className="label">{title}</span>
        <textarea
          className="input"
          rows={2}
          maxLength={500}
          value={reason}
          placeholder={placeholder}
          onChange={(e) => setReason(e.target.value)}
          autoFocus
          required
        />
      </label>
      <div className={styles.reasonActions}>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={onBack}>
          Quay lại
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy || !trimmed}>
          {busy ? 'Đang xử lý…' : submit}
        </button>
      </div>
    </form>
  );
}
