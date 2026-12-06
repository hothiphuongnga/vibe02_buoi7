'use client';

import { useEffect } from 'react';
import styles from './Modal.module.css';

/** dismissible=false: chỉ đóng bằng nút trong footer (dùng khi đóng ngang sẽ bỏ dở nghiệp vụ). */
export default function Modal({ title, onClose, children, footer, dismissible = true }) {
  useEffect(() => {
    if (!dismissible) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, dismissible]);

  return (
    <div className={styles.overlay} onMouseDown={(e) => dismissible && e.target === e.currentTarget && onClose()}>
      <div className={`card ${styles.dialog}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className={styles.head}>
          <h2>{title}</h2>
          {dismissible && (
            <button type="button" className={styles.close} onClick={onClose} aria-label="Đóng">
              ✕
            </button>
          )}
        </div>
        <div className={styles.body}>{children}</div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>
  );
}
