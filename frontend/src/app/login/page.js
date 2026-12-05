'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { HOME_BY_ROLE } from '@/lib/roles';
import styles from './login.module.css';

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState({ username: '', password: '', counterNo: '1' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { user } = await api('/auth/login', {
        method: 'POST',
        body: { username: form.username, password: form.password, counterNo: Number(form.counterNo) },
      });
      router.replace(HOME_BY_ROLE[user.role]);
    } catch (err) {
      setError(err.message);
      setForm((f) => ({ ...f, password: '' }));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="center-screen">
      <form className={`card ${styles.box}`} onSubmit={onSubmit}>
        <div className={styles.logo} aria-hidden>
          ☕
        </div>
        <h1 className={styles.title}>CoffeePOS</h1>
        <p className="muted" style={{ textAlign: 'center', marginTop: 0 }}>
          Đăng nhập để bắt đầu ca bán hàng
        </p>

        <label className="label" htmlFor="username">
          Tên đăng nhập
        </label>
        <input
          id="username"
          className="input"
          autoComplete="username"
          autoFocus
          value={form.username}
          onChange={update('username')}
          required
        />

        <label className="label" htmlFor="password">
          Mật khẩu
        </label>
        <input
          id="password"
          type="password"
          className="input"
          autoComplete="current-password"
          value={form.password}
          onChange={update('password')}
          required
        />

        <label className="label" htmlFor="counter">
          Quầy (dành cho thu ngân)
        </label>
        <select id="counter" className="select" value={form.counterNo} onChange={update('counterNo')}>
          <option value="1">Quầy 1</option>
          <option value="2">Quầy 2</option>
        </select>

        {error && (
          <p className="alert alert-error" role="alert">
            ⚠ {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
          {loading ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
      </form>
    </div>
  );
}
