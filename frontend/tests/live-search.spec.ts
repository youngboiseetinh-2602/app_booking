import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotel = { id: '00000000-0000-4000-8000-000000000001', name: 'Ocean Pearl Hotel', city: 'Đà Nẵng',
  address: '303 Đường Biển', phone: '0901234567', description: 'Khách sạn dùng trong kiểm thử.', status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30 };
const other = { ...hotel, id: '00000000-0000-4000-8000-000000000002', name: 'Pine Valley Retreat', city: 'Đà Lạt', address: '404 Đường Thung Lũng' };
const user = { id: 'test-user', username: 'minhanh', fullName: 'Nguyễn Minh Anh', email: 'minhanh@example.com', phone: null, role: 'CUSTOMER', status: 'ACTIVE', hotelId: null };

function searchInput(page: Page) { return page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true }); }

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/users/me') return route.fulfill({ json: user });
    if (path.startsWith('/api/reviews/hotel/')) return route.fulfill({ status: 404, json: { message: 'Không có đánh giá nào ở trang này' } });
    if (path === '/api/hotels' || path === '/api/hotels/filter') return route.fulfill({ json: [hotel, other] });
    if (path === `/api/hotels/${hotel.id}`) return route.fulfill({ json: { ...hotel, roomTypes: [] } });
    if (path === `/api/hotels/${hotel.id}/room-types`) return route.fulfill({ json: [] });
    return route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } });
  });
});

test('typing automatically filters the booking catalog after a debounce and keeps focus', async ({ page }) => {
  await page.clock.install();
  let queries = 0;
  await page.route('**/api/hotels/filter?*', route => { queries++; return route.fulfill({ json: [hotel] }); });
  await page.goto('/dat-phong?page=3');
  await searchInput(page).fill('Oc');
  await page.clock.runFor(200);
  expect(queries).toBe(0);
  await searchInput(page).fill('Ocean');
  await page.clock.runFor(250);
  expect(queries).toBe(0);
  await page.clock.runFor(100);
  await expect(page.getByRole('option', { name: /Ocean Pearl Hotel/ })).toBeVisible();
  await expect(page).toHaveURL('/dat-phong?q=Ocean');
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(searchInput(page)).toBeFocused();
  expect(queries).toBe(1);
  await searchInput(page).fill('');
  await page.clock.runFor(350);
  await expect(page).toHaveURL('/dat-phong');
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByRole('listbox')).toHaveCount(0);
});

test('suggestions on the account page do not navigate until a hotel is selected', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'test-token', expiresAt: Date.now() + 3_600_000 })));
  await page.goto('/tai-khoan');
  await expect(page.getByRole('heading', { name: 'Thông tin tài khoản', exact: true })).toBeVisible();
  await searchInput(page).fill('Ocean');
  const option = page.getByRole('option', { name: /Ocean Pearl Hotel/ });
  await expect(option).toContainText('Đà Nẵng');
  await expect(option).toContainText('303 Đường Biển');
  await expect(page).toHaveURL('/tai-khoan');
  await option.click();
  await expect(page).toHaveURL(`/khach-san/${hotel.id}`);
  await expect(searchInput(page)).toHaveValue('');
  await expect(page.getByRole('listbox')).toHaveCount(0);
});

test('navigating away from a preview resets an unsubmitted search draft', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'test-token', expiresAt: Date.now() + 3_600_000 })));
  await page.goto('/tai-khoan');
  await searchInput(page).fill('Ocean');
  await expect(page.getByRole('option')).toHaveCount(2);
  await page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Đặt phòng', exact: true }).click();
  await expect(page).toHaveURL('/dat-phong');
  await expect(searchInput(page)).toHaveValue('');
  await expect(page.getByRole('listbox')).toHaveCount(0);
});

test('arrow keys, Escape and Enter operate suggestions without moving focus out of the input', async ({ page }) => {
  await page.goto('/');
  await searchInput(page).fill('khách sạn');
  await expect(page.getByRole('option')).toHaveCount(2);
  await searchInput(page).press('ArrowUp');
  await expect(page.getByRole('option').last()).toHaveAttribute('aria-selected', 'true');
  await searchInput(page).press('ArrowDown');
  await expect(page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await expect(searchInput(page)).toBeFocused();
  await searchInput(page).press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(searchInput(page)).toHaveAttribute('aria-expanded', 'false');
  await searchInput(page).press('ArrowDown');
  await expect(page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await searchInput(page).press('Enter');
  await expect(page).toHaveURL(`/khach-san/${hotel.id}`);
});

test('an older search response cannot replace the latest suggestions or catalog', async ({ page }) => {
  let release: (() => void) | undefined;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/hotels/filter?*', async route => {
    const keyword = new URL(route.request().url()).searchParams.get('name');
    if (keyword === 'Ocean') { await pending; await route.fulfill({ json: [hotel] }).catch(() => {}); }
    else await route.fulfill({ json: [other] });
  });
  await page.goto('/dat-phong');
  const first = page.waitForRequest(request => new URL(request.url()).searchParams.get('name') === 'Ocean');
  await searchInput(page).fill('Ocean');
  await first;
  await searchInput(page).fill('Pine');
  await expect(page.getByRole('option', { name: /Pine Valley Retreat/ })).toBeVisible();
  await expect(page).toHaveURL('/dat-phong?q=Pine');
  release?.();
  await expect(page.getByRole('option', { name: /Ocean Pearl Hotel/ })).toHaveCount(0);
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('article')).toContainText('Pine Valley Retreat');
});

test('empty results and API errors provide useful feedback and retry', async ({ page }) => {
  let failing = true;
  await page.route('**/api/hotels/filter?*', route => {
    const keyword = new URL(route.request().url()).searchParams.get('name');
    if (keyword === 'không có') return route.fulfill({ status: 404, json: { message: 'Không tìm thấy khách sạn phù hợp' } });
    return failing ? route.fulfill({ status: 503, json: { message: 'Máy chủ đang bận' } }) : route.fulfill({ json: [hotel] });
  });
  await page.goto('/');
  await searchInput(page).fill('không có');
  await expect(page.locator('.search-suggestions')).toContainText('Không tìm thấy khách sạn phù hợp');
  await searchInput(page).fill('Ocean');
  await expect(page.locator('.search-suggestions').getByRole('alert')).toContainText('Máy chủ đang bận');
  failing = false;
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByRole('option', { name: /Ocean Pearl Hotel/ })).toBeVisible();
});

test('live typing replaces the current URL and Back restores the previous page and input', async ({ page }) => {
  await page.goto('/dang-nhap');
  await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Đặt phòng', exact: true }).click();
  await searchInput(page).fill('Ocean');
  await expect(page).toHaveURL('/dat-phong?q=Ocean');
  await searchInput(page).fill('Pine');
  await expect(page).toHaveURL('/dat-phong?q=Pine');
  await page.goBack();
  await expect(page).toHaveURL('/dang-nhap');
  await expect(searchInput(page)).toHaveValue('');
});

test('IME composition waits until text entry is complete', async ({ page }) => {
  await page.clock.install();
  let queries = 0;
  await page.route('**/api/hotels/filter?*', route => { queries++; return route.fulfill({ json: [hotel] }); });
  await page.goto('/');
  await searchInput(page).focus();
  await searchInput(page).dispatchEvent('compositionstart');
  await searchInput(page).fill('Đà Nẵng');
  await page.clock.runFor(500);
  expect(queries).toBe(0);
  await searchInput(page).dispatchEvent('compositionend');
  await page.clock.runFor(350);
  await expect(page.getByRole('option', { name: /Ocean Pearl Hotel/ })).toBeVisible();
  expect(queries).toBe(1);
});

for (const width of [320, 768, 1440]) {
  test(`live suggestions fit a ${width}px viewport`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/dat-phong');
    await searchInput(page).fill('Ocean');
    await expect(page.getByRole('option')).toHaveCount(2);
    const bounds = await page.locator('.search-suggestions').boundingBox();
    expect(bounds).not.toBeNull();
    if (bounds) { expect(bounds.x).toBeGreaterThanOrEqual(0); expect(bounds.x + bounds.width).toBeLessThanOrEqual(width); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`live-search-${width}.png`) });
  });
}
