import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotelId = '00000000-0000-4000-8000-000000000001';
const user = { id: 'motion-user', username: 'motion_demo', fullName: 'Khách Kiểm Thử', email: 'motion@example.com', phone: null, role: 'CUSTOMER', status: 'ACTIVE', hotelId: null };
const hotel = { id: hotelId, name: 'Khách sạn chuyển động', city: 'Hà Nội', address: '12 Phố Kiểm Thử', phone: '0901234567', description: 'Khách sạn dùng trong kiểm thử giao diện.', status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30 };
const booking = { id: '20000000-0000-4000-8000-000000000001', userId: user.id, userName: user.fullName, hotelId, hotelName: hotel.name, roomId: '30000000-0000-4000-8000-000000000001', roomName: 'Phòng 101', roomTypeName: 'Phòng đôi', guestCount: 2, startTime: '2099-12-02T03:00:00Z', endTime: '2099-12-02T05:00:00Z', totalPrice: 200000, status: 'PENDING', cancellationFee: 0, createdAt: '2099-11-01T03:00:00Z', cancelledAt: null };
const historyPath = '/lich-su-dat-phong';

async function setup(page: Page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'motion-test-token', expiresAt: Date.now() + 3_600_000 })));
  const writes: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/users/me') return route.fulfill({ json: user });
    if (path === '/api/hotels' || path === '/api/hotels/filter') return route.fulfill({ json: [hotel] });
    if (path === '/api/bookings/me') return route.fulfill({ json: [booking] });
    if (path.endsWith('/cancellation-quote')) return route.fulfill({ json: { bookingId: booking.id, hotelId, status: booking.status, startTime: booking.startTime, totalPrice: booking.totalPrice, freeCancellationHours: 24, cancellationFeePercent: 30, freeCancellationUntil: '2099-12-01T03:00:00Z', estimatedCancellationFee: 0, quotedAt: '2099-11-01T03:00:00Z' } });
    if (route.request().method() === 'PATCH' || route.request().method() === 'POST') { writes.push(path); return route.fulfill({ status: 500, json: { message: 'Unexpected mutation' } }); }
    return route.fulfill({ status: 404, json: { message: 'Không có dữ liệu' } });
  });
  return { writes, errors };
}

test('animated dismissal cannot submit a cancellation while the dialog is closing and restores focus', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto('/');
  const hotelCard = page.locator('.hotel-card-link');
  await hotelCard.hover();
  await hotelCard.screenshot({ path: 'test-results/motion-hotel-hover.png', animations: 'disabled' });
  await page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Lịch sử đặt phòng', exact: true }).click();
  const trigger = page.getByRole('button', { name: 'Hủy đặt phòng', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Hủy yêu cầu đặt phòng?' });
  await expect(dialog.getByRole('button', { name: 'Xác nhận hủy' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Giữ đặt phòng' }).hover();
  await page.screenshot({ path: 'test-results/motion-cancel-dialog.png', animations: 'disabled' });
  await dialog.evaluate(element => {
    const buttons = element.querySelectorAll('button');
    buttons[0].click();
    buttons[1].click();
  });
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  expect(fixture.writes).toEqual([]);
  expect(fixture.errors).toEqual([]);
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
});

for (const method of ['button', 'escape', 'backdrop']) {
  test(`mobile menu ${method} dismissal restores focus and can be opened again`, async ({ page }) => {
    const fixture = await setup(page);
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto(historyPath);
    const trigger = page.getByRole('button', { name: 'Mở menu điều hướng' });
    const drawer = page.getByRole('dialog', { name: 'Menu tài khoản' });
    await trigger.click();
    await expect(drawer).toBeVisible();
    if (method === 'button') {
      await page.screenshot({ path: 'test-results/motion-mobile-menu.png', animations: 'disabled' });
      await drawer.evaluate(element => {
        element.querySelector<HTMLButtonElement>('button[aria-label="Đóng menu điều hướng"]')?.click();
        element.querySelector<HTMLAnchorElement>('a[href="/dat-phong"]')?.click();
      });
    } else if (method === 'escape') {
      await page.keyboard.press('Escape');
    } else {
      await page.mouse.click(365, 400);
    }
    await expect(drawer).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await expect(page).toHaveURL(historyPath);
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
    await trigger.click();
    await expect(drawer).toBeVisible();
    await drawer.getByRole('link', { name: 'Thông tin tài khoản', exact: true }).click();
    await expect(drawer).not.toBeVisible();
    await expect(page.getByRole('heading', { name: 'Thông tin tài khoản', exact: true })).toBeFocused();
    expect(fixture.errors).toEqual([]);
  });
}

test('reduced motion disables decorative animations and dismisses without an exit animation', async ({ page }) => {
  const fixture = await setup(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(historyPath);
  const trigger = page.getByRole('button', { name: 'Hủy đặt phòng', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Hủy yêu cầu đặt phòng?' });
  await expect(dialog.getByRole('button', { name: 'Xác nhận hủy' })).toBeEnabled();
  expect(await dialog.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
  const exitAnimations = await dialog.evaluate(element => {
    element.querySelector<HTMLButtonElement>('button')?.click();
    return element.getAnimations().length;
  });
  expect(exitAnimations).toBe(0);
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  expect(fixture.writes).toEqual([]);
});

test('navigating away during an animated dismissal cancels its callback and releases scroll locking', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto(historyPath);
  await page.getByRole('button', { name: 'Hủy đặt phòng', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Hủy yêu cầu đặt phòng?' });
  await expect(dialog.getByRole('button', { name: 'Xác nhận hủy' })).toBeEnabled();
  await dialog.evaluate(element => {
    element.querySelector<HTMLButtonElement>('button')?.click();
    window.history.pushState(null, '', '/dat-phong');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page).toHaveURL('/dat-phong');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Đặt phòng', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
  expect(fixture.writes).toEqual([]);
  expect(fixture.errors).toEqual([]);
});
