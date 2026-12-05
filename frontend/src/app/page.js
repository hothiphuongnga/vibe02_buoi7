'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { api } from '@/lib/api';
import { HOME_BY_ROLE } from '@/lib/roles';

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    api('/auth/me')
      .then(({ user }) => router.replace(HOME_BY_ROLE[user.role] ?? '/login'))
      .catch(() => router.replace('/login'));
  }, [router]);
  return <p className="center-screen muted">Đang tải…</p>;
}
