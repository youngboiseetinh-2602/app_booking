import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotelId = '00000000-0000-4000-8000-000000000001';
const otherId = '00000000-0000-4000-8000-000000000002';
const managerPath = '/quan-ly/thong-ke';
const adminPath = `/quan-tri/khach-san/${hotelId}/thong-ke`;
const hotel = { id: hotelId, name: 'Aurora Hotel', city: 'Hà Nội', address: '12 Phố Kiểm Thử', phone: '0901234567', description: null, status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30, roomTypes: [] };
const rows = Array.from({ length: 18 }, (_, index) => ({
  id: `booking-${index + 1}`, userId: `customer-${index + 1}`, userName: `Khách ${index + 1}`,
  hotelId, hotelName: hotel.name, roomId: `room-${index}`, roomName: `Phòng ${index + 1}`, roomTypeName: 'Deluxe', guestCount: 2,
  startTime: '2026-12-08T07:00:00Z', endTime: '2026-12-08T10:00:00Z', totalPrice: 150000,
  status: index < 12 ? 'PENDING' : index < 15 ? 'ACCEPT' : index < 17 ? 'CANCEL' : 'EXPIRED',
  cancellationFee: 0, createdAt: '2026-12-02T07:00:00Z', cancelledAt: index >= 15 && index < 17 ? '2026-12-02T08:00:00Z' : null,
}));
const summary = { total: 18, pending: 12, accepted: 3, cancelled: 2, expired: 1 };

async function setup(page: Page, role = 'MANAGER') {
  const reads: URL[] = [];
  const writes: string[] = [];
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'report-token', expiresAt: Date.now() + 3600000 })));
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (route.request().method() !== 'GET') writes.push(url.pathname);
    if (url.pathname === '/api/users/me') return route.fulfill({ json: { id: 'viewer', username: 'viewer', fullName: 'Người quản lý', email: 'viewer@example.com', phone: null, role, status: 'ACTIVE', hotelId: role === 'ADMIN' ? null : hotelId } });
    if (url.pathname === `/api/hotels/${hotelId}`) return route.fulfill({ json: hotel });
    if (url.pathname === '/api/hotels') return route.fulfill({ json: [hotel] });
    if (url.pathname === '/api/reports/bookings') {
      reads.push(url);
      const matching = rows.filter(row => !url.searchParams.get('status') || row.status === url.searchParams.get('status'));
      const offset = (Number(url.searchParams.get('page') || 1) - 1) * 10;
      return route.fulfill({ json: { hotelId, summary, total: matching.length, bookings: matching.slice(offset, offset + 10) } });
    }
    return route.fulfill({ status: 404, json: { message: 'Unexpected endpoint' } });
  });
  return { reads, writes };
}

test('manager sees whole-period counts, filters, paginates and never writes booking data', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto(managerPath);
  await expect(page.getByRole('heading', { name: 'Thống kê booking', exact: true })).toBeVisible();
  const counts = page.getByRole('definition');
  await expect(page.locator('.booking-statistics-summary dd')).toHaveText(['18', '12', '3', '2', '1']);
  await expect(counts).not.toHaveCount(0);
  await page.getByLabel('Trạng thái booking', { exact: true }).selectOption('PENDING');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await expect(page).toHaveURL(/status=PENDING/);
  await expect(page.locator('.history-card')).toHaveCount(10);
  await page.getByRole('link', { name: 'Trang sau', exact: true }).click();
  await expect(page.locator('.history-card')).toHaveCount(2);
  await expect(page.locator('.booking-statistics-summary dd')).toHaveText(['18', '12', '3', '2', '1']);
  await expect(page.getByRole('button', { name: /Duyệt yêu cầu|Từ chối yêu cầu|Hủy đặt phòng/ })).toHaveCount(0);
  expect(fixture.reads.at(-1)?.searchParams.get('hotelId')).toBe(hotelId);
  expect(fixture.reads.at(-1)?.searchParams.get('status')).toBe('PENDING');
  expect(fixture.writes).toEqual([]);
  await page.goBack();
  await expect(page.locator('.history-card')).toHaveCount(10);
  await page.getByRole('link', { name: 'Xóa bộ lọc', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${managerPath}$`));
});

test('admin opens read-only statistics for a hotel from hotel management', async ({ page }) => {
  const fixture = await setup(page, 'ADMIN');
  await page.goto('/quan-tri/khach-san');
  await page.getByRole('link', { name: 'Thống kê booking', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${adminPath}$`));
  await expect(page.getByRole('heading', { name: hotel.name, exact: true })).toBeVisible();
  await expect(page.locator('.booking-statistics-summary dd').first()).toHaveText('18');
  await expect(page.getByRole('button', { name: /Duyệt yêu cầu|Từ chối yêu cầu|Chỉnh sửa khách sạn|Hủy đặt phòng/ })).toHaveCount(0);
  await page.locator('.history-card').first().getByText('Xem chi tiết booking').click();
  await expect(page.getByText('booking-1', { exact: true })).toBeVisible();
  expect(fixture.writes).toEqual([]);
});

test('validates dates and retains the selected hotel when filtering', async ({ page }) => {
  const fixture = await setup(page, 'ADMIN');
  await page.goto(adminPath);
  await page.getByLabel('Ngày tạo từ', { exact: true }).fill('2026-12-01');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await expect(page.getByText('Vui lòng chọn mốc kết thúc.', { exact: true })).toBeVisible();
  await page.getByLabel('Ngày tạo đến', { exact: true }).fill('2026-12-03');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await expect.poll(() => fixture.reads.at(-1)?.searchParams.get('end')).toBe(new Date('2026-12-03T00:00').toISOString());
  expect(fixture.reads.at(-1)?.searchParams.get('hotelId')).toBe(hotelId);
});

for (const role of ['MANAGER', 'ADMIN']) {
  test(`${role} applies today immediately while retaining the hotel and status`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-04T09:00:00Z'));
    const fixture = await setup(page, role);
    const path = role === 'ADMIN' ? adminPath : managerPath;
    await page.goto(`${path}?page=2&status=PENDING`);
    await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
    const expected = await page.evaluate(() => {
      const start = new Date('2026-12-04T00:00');
      const end = new Date('2026-12-05T00:00');
      return { start: start.toISOString(), end: end.toISOString() };
    });
    await expect.poll(() => fixture.reads.at(-1)?.searchParams.get('start')).toBe(expected.start);
    expect(fixture.reads.at(-1)?.searchParams.get('end')).toBe(expected.end);
    expect(fixture.reads.at(-1)?.searchParams.get('hotelId')).toBe(hotelId);
    expect(fixture.reads.at(-1)?.searchParams.get('status')).toBe('PENDING');
    expect(fixture.reads.at(-1)?.searchParams.get('page')).toBe('1');
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(page.getByLabel('Ngày tạo từ', { exact: true })).toHaveValue('2026-12-04');
    await expect(page.getByLabel('Ngày tạo đến', { exact: true })).toHaveValue('2026-12-05');
    await expect(page.getByRole('textbox', { name: 'Giờ tạo từ (24 giờ)', exact: true })).toHaveValue('00:00');
    await expect(page.getByRole('textbox', { name: 'Giờ tạo đến (24 giờ)', exact: true })).toHaveValue('00:00');
    expect(fixture.writes).toEqual([]);
  });
}

test('handles empty statistics, access errors, retries and invalid hotel responses', async ({ page }) => {
  await setup(page);
  await page.route('**/api/reports/bookings?*', route => route.fulfill({ status: 403, json: { message: 'Không được xem thống kê' } }));
  await page.goto(managerPath);
  await expect(page.getByRole('alert')).toContainText('Không được xem thống kê');
  await page.route('**/api/reports/bookings?*', route => route.fulfill({ json: { hotelId: otherId, summary, bookings: [], total: 0 } }));
  await page.getByRole('button', { name: 'Thử lại thống kê', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
  await page.route('**/api/reports/bookings?*', route => route.fulfill({ json: { hotelId, summary: { total: 0, pending: 0, accepted: 0, cancelled: 0, expired: 0 }, bookings: [], total: 0 } }));
  await page.getByRole('button', { name: 'Thử lại thống kê', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Không có booking ở trang này' })).toBeVisible();
  await expect(page.locator('.booking-statistics-summary dd')).toHaveText(['0', '0', '0', '0', '0']);
});

for (const role of ['CUSTOMER', 'STAFF']) {
  test(`${role} cannot enter manager or admin statistics`, async ({ page }) => {
    const fixture = await setup(page, role);
    await page.goto(managerPath);
    await expect(page.getByRole('alert')).toContainText('Khu vực này dành cho MANAGER');
    await page.goto(adminPath);
    await expect(page.getByRole('alert')).toContainText('Khu vực này dành cho ADMIN');
    expect(fixture.reads).toHaveLength(0);
  });
}

test('invalid query prevents a report request', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto(`${managerPath}?status=INVALID`);
  await expect(page.getByRole('alert')).toContainText('Trạng thái trong bộ lọc không hợp lệ');
  expect(fixture.reads).toHaveLength(0);
});

for (const width of [375, 768, 1440]) {
  test(`statistics fit a ${width}px viewport`, async ({ page }) => {
    await setup(page);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(managerPath);
    await expect(page.locator('.booking-statistics-summary dd').first()).toHaveText('18');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/booking-statistics-${width}.png`, fullPage: false });
    await page.getByRole('form', { name: 'Lọc booking khách sạn' }).screenshot({ path: `test-results/booking-filter-24h-${width}.png` });
  });
}
