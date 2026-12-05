'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { HOME_BY_ROLE, NAV_ITEMS, ROLE_LABEL } from '@/lib/roles';
import styles from './AppShell.module.css';

const UserContext = createContext(null);
export const useCurrentUser = () => useContext(UserContext);

/**
 * Khung chung: navbar + kiểm tra đăng nhập/phân quyền phía giao diện.
 * Phân quyền thật nằm ở backend — đây chỉ để không hiện màn hình người dùng không dùng được.
 */
export default function AppShell({ title, roles, children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  // Mảng roles là literal mới mỗi lần render → dùng chuỗi để effect không chạy lại vô ích.
  const rolesKey = roles?.join(',') ?? '';

  useEffect(() => {
    api('/auth/me')
      .then(({ user: me }) => {
        if (rolesKey && !rolesKey.split(',').includes(me.role)) {
          router.replace(HOME_BY_ROLE[me.role] ?? '/login');
          return;
        }
        setUser(me);
      })
      .catch(() => router.replace('/login'));
  }, [rolesKey, router]);

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    router.replace('/login');
  }

  if (!user) return <p className="center-screen muted">Đang tải…</p>;

  const nav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  return (
    <UserContext.Provider value={user}>
      <header className={`${styles.nav} no-print`}>
        <div className={styles.brand}>
          <span aria-hidden>☕</span> CoffeePOS <span className={styles.title}>— {title}</span>
        </div>
        {nav.length > 1 && (
          <nav className={styles.links} aria-label="Điều hướng chính">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={styles.link}
                aria-current={pathname.startsWith(item.href) ? 'page' : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}
        <div className={styles.user}>
          <span>
            {user.role === 'cashier' ? `Quầy ${user.counterNo} · ` : ''}
            {ROLE_LABEL[user.role]}: <b>{user.fullName}</b>
          </span>
          <button type="button" className={`btn btn-sm ${styles.logout}`} onClick={logout}>
            Đăng xuất
          </button>
        </div>
      </header>
      <main>{children}</main>
    </UserContext.Provider>
  );
}
