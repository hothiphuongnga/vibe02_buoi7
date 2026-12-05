import { expect, test } from '@playwright/test';
import { apiAs, cart, loginUI, menu, PRODUCT } from './support.js';

test.describe('Luồng đặt món (thu ngân nhập đơn cho khách)', () => {
  test.beforeEach(async ({ page }) => {
    await loginUI(page, 'lan');
    await expect(page).toHaveURL(/\/checkout/);
  });

  test('menu → thêm món → đổi số lượng → tổng tiền → đặt món → thấy mã đơn, giỏ trống', async ({ page }) => {
    await expect(cart(page).getByText('Chưa có món nào')).toBeVisible();

    // Tìm kiếm & lọc danh mục trên giao diện
    await menu(page).getByLabel('Tìm món').fill('bạc');
    await expect(menu(page).getByRole('button', { name: /Cà phê sữa/ })).toHaveCount(0);
    await menu(page).getByLabel('Tìm món').fill('');
    await menu(page).getByRole('button', { name: 'Trà', exact: true }).click();
    await expect(menu(page).getByRole('button', { name: /Trà đào/ })).toBeVisible();
    await expect(menu(page).getByRole('button', { name: /Bạc xỉu/ })).toHaveCount(0);
    await menu(page).getByRole('button', { name: 'Tất cả', exact: true }).click();

    // Thêm 1 ly Bạc xỉu rồi tăng lên 2
    await menu(page).getByRole('button', { name: /Bạc xỉu/ }).click();
    const qty = cart(page).getByLabel('Số lượng Bạc xỉu');
    await expect(qty).toHaveValue('1');
    await cart(page).getByRole('button', { name: 'Tăng' }).click();
    await expect(qty).toHaveValue('2');

    // Tổng tiền: 2 × 35.000đ = 70.000đ
    const payButton = cart(page).getByRole('button', { name: /Thanh toán/ });
    await expect(payButton).toHaveText(/70\.000đ/);

    // Kênh bán (thay cho "nhập thông tin khách" — repo không có form thông tin khách)
    await cart(page).getByRole('button', { name: 'GrabFood' }).click();

    await payButton.click();
    await expect(page).toHaveURL(/\/receipt\/CP-\d{6}$/);
    await expect(page.getByText('Thanh toán thành công')).toBeVisible();
    const code = page.url().split('/').pop();
    await expect(page.getByText(code)).toBeVisible();
    await expect(page.getByText('70.000đ').last()).toBeVisible();
    await expect(page.getByText('GrabFood')).toBeVisible();

    await page.getByRole('link', { name: '+ Đơn mới' }).click();
    await expect(page).toHaveURL(/\/checkout/);
    await expect(cart(page).getByText('Chưa có món nào')).toBeVisible();
    await expect(cart(page).getByRole('button', { name: /Thanh toán/ })).toBeDisabled();
  });

  test('số lượng ngoài 1–50 → báo lỗi, khóa nút Thanh toán', async ({ page }) => {
    await menu(page).getByRole('button', { name: /Bạc xỉu/ }).click();
    const qty = cart(page).getByLabel('Số lượng Bạc xỉu');
    await qty.fill('51');
    await expect(cart(page).getByRole('alert')).toContainText('Số lượng phải từ 1 đến 50');
    await expect(cart(page).getByRole('button', { name: /Thanh toán/ })).toBeDisabled();
    await qty.fill('50');
    await expect(cart(page).getByRole('button', { name: /Thanh toán/ })).toBeEnabled();
  });

  test('món bị tắt bán sau khi đã vào giỏ → báo lỗi, giỏ hàng giữ nguyên', async ({ page, baseURL }) => {
    const admin = await apiAs(baseURL, 'admin');
    try {
      await menu(page).getByRole('button', { name: /Trà đào/ }).click();
      await menu(page).getByRole('button', { name: /Bạc xỉu/ }).click();
      await expect(cart(page).getByRole('listitem')).toHaveCount(2);

      const off = await admin.patch(`/api/products/${PRODUCT.traDao}`, { data: { isActive: false } });
      expect(off.ok()).toBeTruthy();

      await cart(page).getByRole('button', { name: /Thanh toán/ }).click();
      await expect(cart(page).getByRole('alert')).toContainText('ngừng bán');
      await expect(page).toHaveURL(/\/checkout/);
      await expect(cart(page).getByRole('listitem')).toHaveCount(2);
      await expect(cart(page).getByLabel('Số lượng Trà đào')).toHaveValue('1');
      await expect(cart(page).getByRole('button', { name: /Thanh toán/ })).toBeEnabled();
    } finally {
      await admin.patch(`/api/products/${PRODUCT.traDao}`, { data: { isActive: true } });
      await admin.dispose();
    }
  });
});
