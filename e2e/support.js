import { expect, request } from '@playwright/test';

// Khớp backend/test/fixtures.js
export const PASSWORD = 'matkhau123';
export const PRODUCT = { bacXiu: 1, caPheSua: 2, traDao: 3, croissant: 4 };

export async function loginUI(page, username) {
  await page.goto('/login');
  await page.getByLabel('Tên đăng nhập').fill(username);
  await page.getByLabel('Mật khẩu').fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Context API đã đăng nhập (cookie lưu trong context), dùng để chuẩn bị dữ liệu. */
export async function apiAs(baseURL, username) {
  const ctx = await request.newContext({ baseURL });
  const res = await ctx.post('/api/auth/login', { data: { username, password: PASSWORD } });
  expect(res.ok()).toBeTruthy();
  return ctx;
}

export const menu = (page) => page.getByRole('region', { name: 'Thực đơn' });
export const cart = (page) => page.getByRole('complementary', { name: 'Đơn hiện tại' });
