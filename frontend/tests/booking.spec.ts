import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotelId = '00000000-0000-4000-8000-000000000001';
const otherHotelId = '00000000-0000-4000-8000-000000000002';
const typeId = '10000000-0000-4000-8000-000000000001';
const roomId = '20000000-0000-4000-8000-000000000001';
const hotel = { id: hotelId, name: 'Khách sạn kiểm thử', city: 'Hà Nội', address: '12 Phố Thử Nghiệm',
  phone: '0901234567', description: 'Dữ liệu chỉ dùng trong kiểm thử.', status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30 };
const roomType = { id: typeId, hotelId, name: 'Phòng đôi', description: 'Dành cho hai khách', capacity: 2, pricePerHour: 50_000, isActive: true };
const room = { id: roomId, roomTypeId: typeId, name: 'Phòng 101', status: 'ACTIVE' };
const user = { id: 'test-user', username: 'minhanh', fullName: 'Nguyễn Minh Anh', email: 'minhanh@example.com', phone: null, role: 'CUSTOMER', status: 'ACTIVE', hotelId: null };
const start = '2099-01-15T09:00';
const end = '2099-01-15T11:30';
const selectedPath = `/dat-phong?hotelId=${hotelId}`;

async function authenticate(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'booking-test-token', expiresAt: Date.now() + 3_600_000 })));
}

async function fillBooking(page: Page): Promise<void> {
  await page.getByLabel('Loại phòng', { exact: true }).selectOption(typeId);
  await page.getByLabel('Giờ nhận phòng', { exact: true }).fill(start);
  await page.getByLabel('Giờ trả phòng', { exact: true }).fill(end);
  await page.getByLabel('Số khách', { exact: true }).fill('2');
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/users/me') return route.fulfill({ json: user });
    if (path.startsWith('/api/reviews/hotel/')) return route.fulfill({ status: 404, json: { message: 'Không có đánh giá nào ở trang này' } });
    if (path === '/api/auth/login') return route.fulfill({ json: { accessToken: 'booking-test-token', expiresIn: 1800, tokenType: 'Bearer' } });
    if (path === '/api/hotels' || path === '/api/hotels/filter') return route.fulfill({ json: [hotel, { ...hotel, id: otherHotelId, name: 'Khách sạn thứ hai', city: 'Đà Nẵng' }] });
    if (path === `/api/hotels/${hotelId}`) return route.fulfill({ json: { ...hotel, roomTypes: [roomType] } });
    if (path === `/api/hotels/${hotelId}/room-types`) return route.fulfill({ json: [roomType] });
    if (path === `/api/hotels/${otherHotelId}`) return route.fulfill({ json: { ...hotel, id: otherHotelId, name: 'Khách sạn thứ hai', city: 'Đà Nẵng', roomTypes: [] } });
    if (path === `/api/hotels/${otherHotelId}/room-types`) return route.fulfill({ json: [] });
    if (path === `/api/bookings/room-types/${typeId}/availability`) return route.fulfill({ json: [room] });
    if (path === '/api/bookings' && route.request().method() === 'POST') return route.fulfill({ status: 201, contentType: 'text/plain', body: 'Tạo yêu cầu thành công, chờ thông báo từ khách sạn' });
    return route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } });
  });
});

for (const width of [375, 1440]) {
  test(`global header search stays visible on every public route at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/dat-phong', `/khach-san/${hotelId}`, '/dang-nhap', '/dang-ky', '/trang-khong-ton-tai']) {
      await page.goto(path);
      await expect(page.getByRole('search')).toHaveCount(1);
      await expect(page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.evaluate(() => window.scrollTo(0, 1200));
      const box = await page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true }).boundingBox();
      expect(box?.y).toBeGreaterThanOrEqual(0);
      expect(box?.y).toBeLessThan(140);
    }
  });
}

test('searching from an account page opens booking results with the query', async ({ page }) => {
  await authenticate(page);
  await page.goto('/tai-khoan');
  await expect(page.getByRole('heading', { name: 'Thông tin tài khoản', exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true }).fill('Đà Nẵng');
  await page.getByRole('button', { name: 'Tìm khách sạn', exact: true }).click();
  await expect(page).toHaveURL(/\/dat-phong\?q=/);
  await expect(page.getByRole('heading', { name: 'Đặt phòng', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true })).toHaveValue('Đà Nẵng');
  await expect(page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Đặt phòng', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('selecting a hotel, checking availability and creating a booking uses the real API contract', async ({ page }) => {
  await authenticate(page);
  await page.goto('/dat-phong');
  await page.getByRole('link', { name: `Xem chi tiết ${hotel.name}`, exact: true }).click();
  await expect(page).toHaveURL(`/khach-san/${hotelId}`);
  await page.getByRole('link', { name: 'Đặt phòng tại đây', exact: true }).click();
  await expect(page).toHaveURL(selectedPath);
  await fillBooking(page);
  const availability = page.waitForRequest('**/api/bookings/room-types/*/availability?*');
  await page.getByRole('button', { name: 'Kiểm tra phòng trống', exact: true }).click();
  const params = new URL((await availability).url()).searchParams;
  expect([...params.keys()].sort()).toEqual(['endTime', 'startTime']);
  expect(params.get('startTime')).toMatch(/Z$/);
  await page.getByRole('radio', { name: /Phòng 101/ }).check();
  await expect(page.locator('.booking-total')).toContainText('150.000');
  const payload = page.waitForRequest(request => request.url().endsWith('/api/bookings') && request.method() === 'POST');
  await page.getByRole('button', { name: 'Gửi yêu cầu đặt phòng', exact: true }).click();
  const sent = await payload;
  const times = await page.evaluate(({ start, end }) => ({ start: new Date(start).toISOString(), end: new Date(end).toISOString() }), { start, end });
  expect(sent.headers().authorization).toBe('Bearer booking-test-token');
  expect(sent.postDataJSON()).toEqual({ roomId, guestCount: 2, startTime: times.start, endTime: times.end });
  await expect(page.getByText('Chờ khách sạn duyệt', { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Tạo yêu cầu thành công');
});

test('time range and capacity validation prevent unavailable booking requests', async ({ page }) => {
  await authenticate(page);
  await page.goto(selectedPath);
  await fillBooking(page);
  await page.getByLabel('Giờ trả phòng', { exact: true }).fill('2099-01-15T08:00');
  await page.getByLabel('Số khách', { exact: true }).fill('3');
  let requests = 0;
  page.on('request', request => { if (request.url().includes('/availability') || request.method() === 'POST') requests++; });
  await page.getByRole('button', { name: 'Kiểm tra phòng trống', exact: true }).click();
  await expect(page.getByText('Giờ trả phải sau giờ nhận phòng.')).toBeVisible();
  await expect(page.getByText('Loại phòng này tối đa 2 khách.')).toBeVisible();
  expect(requests).toBe(0);
});

test('changing dates invalidates old availability and an empty result cannot be booked', async ({ page }) => {
  await authenticate(page);
  await page.goto(selectedPath);
  await fillBooking(page);
  await page.getByRole('button', { name: 'Kiểm tra phòng trống', exact: true }).click();
  await page.getByRole('radio', { name: /Phòng 101/ }).check();
  await page.getByLabel('Giờ trả phòng', { exact: true }).fill('2099-01-15T13:00');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gửi yêu cầu đặt phòng', exact: true })).toBeDisabled();
  await page.route('**/api/bookings/room-types/*/availability?*', route => route.fulfill({ json: [] }));
  await page.getByRole('button', { name: 'Kiểm tra phòng trống', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Không còn phòng trống');
  await expect(page.getByRole('button', { name: 'Gửi yêu cầu đặt phòng', exact: true })).toBeDisabled();
});

test('a booking conflict clears the selected room and permits a fresh availability check', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/bookings', route => route.fulfill({ status: 409, json: { message: 'Phòng đã được đặt trong khoảng thời gian này' } }));
  await page.goto(selectedPath);
  await fillBooking(page);
  await page.getByRole('button', { name: 'Kiểm tra phòng trống', exact: true }).click();
  await page.getByRole('radio', { name: /Phòng 101/ }).check();
  await page.getByRole('button', { name: 'Gửi yêu cầu đặt phòng', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Phòng đã được đặt');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByLabel('Giờ nhận phòng', { exact: true })).toHaveValue(start);
  await expect(page.getByRole('button', { name: 'Gửi yêu cầu đặt phòng', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Kiểm tra phòng trống', exact: true }).click();
  await expect(page.getByRole('radio', { name: /Phòng 101/ })).toBeVisible();
});

test('switching hotels clears the old room and does not expose a room from another hotel', async ({ page }) => {
  await authenticate(page);
  await page.goto(selectedPath);
  await fillBooking(page);
  await page.getByRole('button', { name: 'Kiểm tra phòng trống', exact: true }).click();
  await page.getByRole('radio', { name: /Phòng 101/ }).check();
  await page.getByRole('link', { name: 'Chọn khách sạn khác', exact: true }).click();
  await page.getByRole('link', { name: 'Xem chi tiết Khách sạn thứ hai', exact: true }).click();
  await page.getByRole('link', { name: 'Đặt phòng tại đây', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Khách sạn đã chọn' })).toContainText('Khách sạn thứ hai');
  await expect(page.getByText('Khách sạn chưa có loại phòng đang hoạt động. Vui lòng chọn khách sạn khác.')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
});

test('guest login resumes the selected hotel and unlocks the booking form', async ({ page }) => {
  await page.goto(selectedPath);
  await page.getByRole('link', { name: 'Đăng nhập để tiếp tục', exact: true }).click();
  await expect(page).toHaveURL(/\/dang-nhap\?next=/);
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill('minhanh');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(selectedPath);
  await expect(page.getByLabel('Loại phòng', { exact: true })).toBeVisible();
});

for (const role of ['CUSTOMER', 'STAFF', 'MANAGER', 'ADMIN']) {
  test(`${role} can choose a room and create a personal booking without submitting ownership or role`, async ({ page }) => {
    await authenticate(page);
    await page.route('**/api/users/me', route => route.fulfill({ json: { ...user, role, hotelId: role === 'STAFF' || role === 'MANAGER' ? otherHotelId : null } }));
    await page.goto(selectedPath);
    await fillBooking(page);
    await page.getByRole('button', { name: 'Kiểm tra phòng trống', exact: true }).click();
    await page.getByRole('radio', { name: /Phòng 101/ }).check();
    const payload = page.waitForRequest(request => request.url().endsWith('/api/bookings') && request.method() === 'POST');
    await page.getByRole('button', { name: 'Gửi yêu cầu đặt phòng', exact: true }).click();
    const sent = await payload;
    expect(sent.headers().authorization).toBe('Bearer booking-test-token');
    expect(Object.keys(sent.postDataJSON()).sort()).toEqual(['endTime', 'guestCount', 'roomId', 'startTime']);
    expect(sent.postDataJSON().roomId).toBe(roomId);
    await expect(page.getByText('Chờ khách sạn duyệt', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Xem lịch sử đặt phòng', exact: true })).toHaveAttribute('href', '/lich-su-dat-phong');
  });
}

test('availability from a different room type is rejected', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/bookings/room-types/*/availability?*', route => route.fulfill({ json: [{ ...room, roomTypeId: 'wrong-type' }] }));
  await page.goto(selectedPath);
  await fillBooking(page);
  await page.getByRole('button', { name: 'Kiểm tra phòng trống', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
  await expect(page.getByRole('radio')).toHaveCount(0);
});

for (const width of [320, 375, 768, 1440]) {
  test(`booking selection and global search fit ${width}px`, async ({ page }, testInfo) => {
    await authenticate(page);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/dat-phong');
    await expect(page.getByRole('heading', { name: 'Đặt phòng', exact: true })).toBeVisible();
    await expect(page.getByRole('form', { name: 'Form tìm kiếm khách sạn', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`booking-catalog-${width}.png`), fullPage: true });
    await page.getByRole('link', { name: `Xem chi tiết ${hotel.name}`, exact: true }).click();
    await page.getByRole('link', { name: 'Đặt phòng tại đây', exact: true }).click();
    await fillBooking(page);
    await page.getByRole('button', { name: 'Kiểm tra phòng trống', exact: true }).click();
    await page.getByRole('radio', { name: /Phòng 101/ }).check();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({ path: testInfo.outputPath(`booking-form-${width}.png`), fullPage: true });
    await expect(page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true })).toBeVisible();
  });
}
