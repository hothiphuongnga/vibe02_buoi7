import { expect, test } from '@playwright/test';
import { apiAs, loginUI, PRODUCT } from './support.js';

test.describe('Luồng nhân viên xử lý đơn', () => {
  let code;

  test.beforeEach(async ({ baseURL }) => {
    const cashier = await apiAs(baseURL, 'lan');
    const res = await cashier.post('/api/orders', {
      data: { items: [{ productId: PRODUCT.bacXiu, size: 'L', qty: 2 }, { productId: PRODUCT.croissant, qty: 1 }] },
    });
    expect(res.status()).toBe(201);
    code = (await res.json()).data.code;
    await cashier.dispose();
  });

  test('pha chế: tìm đơn theo mã → đã pha xong → tải lại → trạng thái được lưu', async ({ page }) => {
    await loginUI(page, 'minh');
    await expect(page).toHaveURL(/\/barista/);

    const ticket = page.locator('article').filter({ has: page.getByRole('heading', { name: code }) });
    await expect(ticket).toBeVisible();
    await expect(ticket).toContainText('2 × Bạc xỉu (L)');
    await expect(ticket).not.toContainText(/\d+\.\d{3}đ/); // quầy pha không hiển thị giá

    await ticket.getByRole('button', { name: /Đã pha xong/ }).click();
    await expect(ticket).toHaveCount(0);

    await page.reload();
    // Chờ danh sách tải xong rồi mới khẳng định đơn không còn ở tab "Chờ pha".
    await expect(page.getByText(/cập nhật lúc/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Chờ pha/ })).toHaveText(/Chờ pha \(\d+\)/);
    await expect(page.locator('article').filter({ has: page.getByRole('heading', { name: code }) })).toHaveCount(0);
    await page.getByRole('button', { name: /Đã xong hôm nay/ }).click();
    const doneTicket = page.locator('article').filter({ has: page.getByRole('heading', { name: code }) });
    await expect(doneTicket).toBeVisible();
    await expect(doneTicket).toContainText('xong lúc');
  });

  test('hồi quy: phản hồi "chờ pha" về muộn không ghi đè tab "Đã xong" vừa chọn', async ({ page, baseURL }) => {
    const barista = await apiAs(baseURL, 'minh');
    const { data } = await (await barista.get('/api/orders/queue')).json();
    const order = data.orders.find((o) => o.code === code);
    expect((await barista.patch(`/api/orders/${order.id}/status`)).ok()).toBeTruthy();
    await barista.dispose();

    await loginUI(page, 'minh');
    await expect(page.getByText(/cập nhật lúc/)).toBeVisible();

    // Làm chậm request "chờ pha" 1,5 giây để nó về SAU request "đã xong" (tái hiện mạng chậm lúc đổi tab).
    await page.route('**/api/orders/queue?status=pending', async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue().catch(() => {});
    });
    await page.reload();
    await page.getByRole('button', { name: /Đã xong hôm nay/ }).click();
    await page.waitForTimeout(2500); // chờ phản hồi chậm về hẳn (vẫn < chu kỳ làm mới 5 giây)

    await expect(page.getByRole('button', { name: /Đã xong hôm nay/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('article').filter({ has: page.getByRole('heading', { name: code }) })).toBeVisible({
      timeout: 1000,
    });
  });

  test('quản lý: thấy đơn trong lịch sử, trạng thái cập nhật sau khi pha xong', async ({ page, baseURL }) => {
    await loginUI(page, 'hoa');
    await expect(page).toHaveURL(/\/orders/);
    const row = page.getByRole('row').filter({ hasText: code });
    await expect(row).toContainText('Chờ pha');
    await expect(row).toContainText('112.000đ'); // (35.000 + 6.000) × 2 + 30.000

    const barista = await apiAs(baseURL, 'minh');
    const { data } = await (await barista.get('/api/orders/queue')).json();
    const order = data.orders.find((o) => o.code === code);
    expect((await barista.patch(`/api/orders/${order.id}/status`)).ok()).toBeTruthy();
    await barista.dispose();

    await page.reload();
    await expect(page.getByRole('row').filter({ hasText: code })).toContainText('Đã pha');
  });
});
