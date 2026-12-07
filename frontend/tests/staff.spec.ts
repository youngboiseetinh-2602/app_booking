import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotelId = '00000000-0000-4000-8000-000000000001';
const otherHotelId = '00000000-0000-4000-8000-000000000002';
const typeId = '10000000-0000-4000-8000-000000000001';
const secondTypeId = '10000000-0000-4000-8000-000000000002';
const bookingId = '30000000-0000-4000-8000-000000000001';
const roomId = '20000000-0000-4000-8000-000000000001';
const bookingsPath = '/nhan-vien/booking';
const roomsPath = '/nhan-vien/phong';
const selectedRoomsPath = `${roomsPath}?roomTypeId=${typeId}`;
const staff = { id: 'staff-user', username: 'nhanvien', fullName: 'Nguyễn Nhân Viên', email: 'staff@example.com', phone: null, role: 'STAFF', status: 'ACTIVE', hotelId };
const notificationInput = { title: 'Thông báo từ nhân viên', message: 'Nội dung nhân viên nhập cho khách hàng.' };
const hotel = { id: hotelId, name: 'Khách sạn nhân viên', city: 'Hà Nội', address: '12 Phố Kiểm Thử', phone: '0901234567', description: 'Dữ liệu kiểm thử.', status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30 };
const type = { id: typeId, hotelId, name: 'Phòng đôi', description: null, capacity: 2, pricePerHour: 50_000, isActive: true };
const room = { id: roomId, roomTypeId: typeId, name: 'Phòng 101', status: 'ACTIVE' };
const booking = { id: bookingId, userId: 'customer-user', userName: 'Trần Khách Hàng', hotelId, hotelName: hotel.name,
  roomId, roomName: room.name, roomTypeName: type.name, guestCount: 2,
  startTime: '2099-12-01T03:00:00.000Z', endTime: '2099-12-01T05:00:00.000Z', totalPrice: 100_000,
  status: 'PENDING', cancellationFee: 0, createdAt: '2099-11-01T03:00:00.000Z', cancelledAt: null };

async function authenticate(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'staff-test-token', expiresAt: Date.now() + 3_600_000 })));
}

async function fillBookingNotification(page: Page): Promise<void> {
  await page.getByLabel('Tiêu đề thông báo', { exact: true }).fill(notificationInput.title);
  await page.getByLabel('Nội dung thông báo', { exact: true }).fill(notificationInput.message);
}

async function fillCreatedAt(page: Page, bound: 'từ' | 'đến', value: string): Promise<void> {
  const [date, time] = value.split('T');
  await page.getByLabel(`Ngày tạo ${bound}`, { exact: true }).fill(date);
  await page.getByLabel(`Giờ tạo ${bound} (24 giờ)`, { exact: true }).fill(time);
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/users/me') return route.fulfill({ json: staff });
    if (path === '/api/auth/login') return route.fulfill({ json: { accessToken: 'staff-test-token', tokenType: 'Bearer', expiresIn: 1800 } });
    if (path === `/api/hotels/${hotelId}`) return route.fulfill({ json: { ...hotel, roomTypes: [type] } });
    if (path === `/api/hotels/${hotelId}/room-types`) return route.fulfill({ json: [type, { ...type, id: secondTypeId, name: 'Phòng gia đình', isActive: false }] });
    if (path === '/api/bookings/hotel') return route.fulfill({ json: { bookings: [booking], total: 1 } });
    if (path === `/api/bookings/${bookingId}/status`) return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật trạng thái booking thành công' });
    if (path === `/api/room-types/${typeId}`) return route.fulfill({ json: { ...type, rooms: [room] } });
    if (path === `/api/room-types/${secondTypeId}`) return route.fulfill({ json: { ...type, id: secondTypeId, name: 'Phòng gia đình', isActive: false, rooms: [{ ...room, id: 'second-room', roomTypeId: secondTypeId, name: 'Phòng 202' }] } });
    if (path === `/api/rooms/${roomId}/status`) return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật thông tin phòng thành công' });
    return route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } });
  });
});

test('guests make no staff data requests and resume the requested route after login', async ({ page }) => {
  let reads = 0;
  page.on('request', request => { if (request.url().includes('/api/bookings/hotel')) reads++; });
  await page.goto(`${bookingsPath}?status=PENDING`);
  await expect(page.getByRole('heading', { name: 'Đăng nhập bằng tài khoản nhân viên' })).toBeVisible();
  expect(reads).toBe(0);
  await page.getByRole('link', { name: 'Đăng nhập để tiếp tục' }).click();
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill('nhanvien');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(`${bookingsPath}?status=PENDING`);
  await expect(page.getByRole('article')).toContainText(booking.userName);
});

for (const role of ['CUSTOMER', 'MANAGER', 'ADMIN']) {
  test(`${role} sees no staff work menu and cannot access either staff route`, async ({ page }) => {
    await authenticate(page);
    await page.route('**/api/users/me', route => route.fulfill({ json: { ...staff, role } }));
    let requests = 0;
    page.on('request', request => { if (/\/api\/(bookings\/hotel|hotels\/|room-types\/)/.test(request.url())) requests++; });
    for (const path of [bookingsPath, roomsPath]) {
      await page.goto(path);
      await expect(page.getByRole('alert')).toContainText('dành cho nhân viên STAFF');
      await expect(page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Booking khách sạn', exact: true })).toHaveCount(0);
    }
    expect(requests).toBe(0);
  });
}

test('staff without a hotel assignment cannot fetch bookings or rooms', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/users/me', route => route.fulfill({ json: { ...staff, hotelId: null } }));
  let requests = 0;
  page.on('request', request => { if (request.url().includes('/api/') && !request.url().includes('/users/me')) requests++; });
  await page.goto(bookingsPath);
  await expect(page.getByRole('alert')).toContainText('chưa được phân công khách sạn');
  expect(requests).toBe(0);
});

test('assigned hotel context comes from the profile, ignoring a client hotelId', async ({ page }) => {
  await authenticate(page);
  const request = page.waitForRequest('**/api/bookings/hotel?*');
  await page.goto(`${bookingsPath}?hotelId=${otherHotelId}`);
  const sent = await request;
  expect(sent.headers().authorization).toBe('Bearer staff-test-token');
  expect([...new URL(sent.url()).searchParams.keys()]).toEqual(['page']);
  await expect(page.locator('.staff-hotel-context')).toContainText(hotel.name);
  await expect(page.getByRole('article')).toContainText(booking.userName);
  await page.getByText('Xem chi tiết booking', { exact: true }).click();
  await expect(page.getByRole('article')).toContainText(bookingId);
  await expect(page.getByRole('article')).toContainText('Ngày tạo đơn');
  await expect(page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Booking khách sạn', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('filters send status and zoned created-at bounds, preserve pagination and reset to page 1', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/bookings/hotel?*', route => {
    const query = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: { bookings: [{ ...booking, id: `page-${query.get('page')}` }], total: 22 } });
  });
  await page.goto(bookingsPath);
  await page.getByLabel('Trạng thái booking').selectOption('PENDING');
  await fillCreatedAt(page, 'từ', '2099-11-01T08:00');
  await fillCreatedAt(page, 'đến', '2099-11-10T08:00');
  const request = page.waitForRequest(request => request.url().includes('/api/bookings/hotel?') && new URL(request.url()).searchParams.has('start'));
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  const query = new URL((await request).url()).searchParams;
  expect(query.get('status')).toBe('PENDING');
  expect(query.get('start')).toMatch(/Z$/);
  const expectedStart = await page.evaluate(() => new Date('2099-11-01T08:00').toISOString());
  expect(query.get('start')).toBe(expectedStart);
  expect(query.get('page')).toBe('1');
  await page.getByRole('link', { name: 'Trang sau', exact: true }).click();
  await expect(page.getByRole('article')).toContainText('Trần Khách Hàng');
  expect(new URL(page.url()).searchParams.get('page')).toBe('2');
  expect(new URL(page.url()).searchParams.get('start')).toBe(expectedStart);
  await page.reload();
  await expect(page.getByLabel('Ngày tạo từ', { exact: true })).toHaveValue('2099-11-01');
  await expect(page.getByLabel('Giờ tạo từ (24 giờ)', { exact: true })).toHaveValue('08:00');
  await page.goBack();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('link', { name: 'Xóa bộ lọc' }).click();
  await expect(page).toHaveURL(bookingsPath);
  await expect(page.getByLabel('Ngày tạo từ', { exact: true })).toHaveValue('');
});

for (const scenario of [
  { zone: 'Asia/Bangkok', now: '2026-12-31T18:30:00Z', start: '2026-12-31T17:00:00.000Z', end: '2027-01-01T17:00:00.000Z', localStart: '2027-01-01T00:00', localEnd: '2027-01-02T00:00' },
  { zone: 'America/New_York', now: '2026-03-08T16:00:00Z', start: '2026-03-08T05:00:00.000Z', end: '2026-03-09T04:00:00.000Z', localStart: '2026-03-08T00:00', localEnd: '2026-03-09T00:00' },
]) {
  test.describe(`today shortcut in ${scenario.zone}`, () => {
    test.use({ timezoneId: scenario.zone, locale: 'en-US' });
    test('applies local calendar bounds, keeps draft status, resets pagination and clears errors', async ({ page }) => {
      await page.clock.setFixedTime(new Date(scenario.now));
      await authenticate(page);
      await page.goto(`${bookingsPath}?page=2`);
      await page.getByLabel('Trạng thái booking').selectOption('PENDING');
      await fillCreatedAt(page, 'từ', '2026-01-01T08:00');
      await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
      await expect(page.getByText('Vui lòng chọn mốc kết thúc.', { exact: true })).toBeVisible();
      const request = page.waitForRequest(request => request.url().includes('/api/bookings/hotel?') && new URL(request.url()).searchParams.has('start'));
      await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
      const query = new URL((await request).url()).searchParams;
      expect(Object.fromEntries(query)).toEqual({ page: '1', status: 'PENDING', start: scenario.start, end: scenario.end });
      await expect(page.getByText('Vui lòng chọn mốc kết thúc.', { exact: true })).toHaveCount(0);
      await expect(page.getByLabel('Ngày tạo từ', { exact: true })).toHaveValue(scenario.localStart.split('T')[0]);
      await expect(page.getByLabel('Ngày tạo đến', { exact: true })).toHaveValue(scenario.localEnd.split('T')[0]);
      await expect(page.getByRole('textbox', { name: 'Giờ tạo từ (24 giờ)', exact: true })).toHaveValue('00:00');
      await expect(page.getByRole('textbox', { name: 'Giờ tạo đến (24 giờ)', exact: true })).toHaveValue('00:00');
      await page.reload();
      await expect(page.getByLabel('Ngày tạo từ', { exact: true })).toHaveValue(scenario.localStart.split('T')[0]);
      await expect(page.getByLabel('Giờ tạo từ (24 giờ)', { exact: true })).toHaveValue('00:00');
      await page.getByRole('link', { name: 'Xóa bộ lọc', exact: true }).click();
      await expect(page).toHaveURL(bookingsPath);
      await expect(page.getByLabel('Ngày tạo từ', { exact: true })).toHaveValue('');
      await expect(page.getByLabel('Ngày tạo đến', { exact: true })).toHaveValue('');
      await expect(page.getByLabel('Giờ tạo từ (24 giờ)', { exact: true })).toHaveValue('');
      await expect(page.getByLabel('Giờ tạo đến (24 giờ)', { exact: true })).toHaveValue('');
    });
  });
}

test('24-hour fields validate hours and minutes before sending the selected local times', async ({ page }) => {
  await authenticate(page);
  await page.goto(bookingsPath);
  await expect(page.getByRole('article')).toHaveCount(1);
  let calls = 0;
  page.on('request', request => { if (request.url().includes('/api/bookings/hotel?')) calls++; });
  await fillCreatedAt(page, 'từ', '2099-11-10T13:45');
  await fillCreatedAt(page, 'đến', '2099-11-10T23:59');
  const startTime = page.getByRole('textbox', { name: 'Giờ tạo từ (24 giờ)', exact: true });
  for (const invalid of ['24:00', '23:60', '12:xx', '']) {
    await startTime.fill(invalid);
    await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
    await expect(page.getByText('Vui lòng chọn ngày và nhập giờ bắt đầu hợp lệ (HH:mm, 00:00–23:59).', { exact: true })).toBeVisible();
    await expect(startTime).toHaveAttribute('aria-invalid', 'true');
  }
  expect(calls).toBe(0);
  await startTime.fill('13:45');
  await page.getByLabel('Giờ tạo đến (24 giờ)', { exact: true }).fill('25:00');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await expect(page.getByText('Vui lòng chọn ngày và nhập giờ kết thúc hợp lệ (HH:mm, 00:00–23:59).', { exact: true })).toBeVisible();
  expect(calls).toBe(0);
  await page.getByLabel('Giờ tạo đến (24 giờ)', { exact: true }).fill('23:59');
  const request = page.waitForRequest(request => request.url().includes('/api/bookings/hotel?') && new URL(request.url()).searchParams.has('start'));
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  const query = new URL((await request).url()).searchParams;
  const expected = await page.evaluate(() => ({ start: new Date('2099-11-10T13:45').toISOString(), end: new Date('2099-11-10T23:59').toISOString() }));
  expect(query.get('start')).toBe(expected.start);
  expect(query.get('end')).toBe(expected.end);
  await expect(page.getByLabel('Giờ tạo từ (24 giờ)', { exact: true })).toHaveValue('13:45');
  await expect(page.getByLabel('Giờ tạo đến (24 giờ)', { exact: true })).toHaveValue('23:59');
});

test('incomplete and reversed ranges do not request filtered data; clearing an unsubmitted draft works', async ({ page }) => {
  await authenticate(page);
  await page.goto(bookingsPath);
  await expect(page.getByRole('article')).toHaveCount(1);
  let calls = 0;
  page.on('request', request => { if (request.url().includes('/api/bookings/hotel?')) calls++; });
  await fillCreatedAt(page, 'từ', '2099-11-10T08:00');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await expect(page.getByText('Vui lòng chọn mốc kết thúc.')).toBeVisible();
  await fillCreatedAt(page, 'đến', '2099-11-01T08:00');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await expect(page.getByText('Mốc kết thúc phải sau mốc bắt đầu.')).toBeVisible();
  expect(calls).toBe(0);
  await page.getByRole('link', { name: 'Xóa bộ lọc' }).click();
  await expect(page.getByLabel('Ngày tạo từ', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Ngày tạo đến', { exact: true })).toHaveValue('');
});

test('invalid filter URLs are actionable and do not trigger business requests', async ({ page }) => {
  await authenticate(page);
  let reads = 0;
  page.on('request', request => { if (request.url().includes('/api/bookings/hotel')) reads++; });
  await page.goto(`${bookingsPath}?status=UNKNOWN`);
  await expect(page.getByRole('alert')).toContainText('Trạng thái trong bộ lọc không hợp lệ');
  expect(reads).toBe(0);
  await page.getByRole('link', { name: 'Xóa bộ lọc' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
});

test('empty results use the API total without inventing statistics', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/bookings/hotel?*', route => route.fulfill({ json: { bookings: [], total: 0 } }));
  await page.goto(bookingsPath);
  await expect(page.getByRole('heading', { name: 'Không có booking ở trang này' })).toBeVisible();
  await expect(page.locator('.history-toolbar')).toContainText('0 booking');
  await expect(page.getByRole('link', { name: 'Trang sau', exact: true })).toHaveCount(0);
});

for (const decision of ['ACCEPT', 'CANCEL']) {
  test(`${decision} requires confirmation, sends one PATCH, and refreshes the result`, async ({ page }) => {
    await authenticate(page);
    let current = { ...booking };
    let writes = 0;
    await page.route('**/api/bookings/hotel?*', route => route.fulfill({ json: { bookings: [current], total: 1 } }));
    let release: () => void = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(`**/api/bookings/${bookingId}/status`, async route => {
      writes++;
      expect(route.request().method()).toBe('PATCH');
      expect(route.request().postDataJSON()).toEqual({ status: decision, ...notificationInput });
      expect(route.request().headers().authorization).toBe('Bearer staff-test-token');
      await gate;
      current = { ...current, status: decision };
      return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật trạng thái booking thành công' });
    });
    await page.goto(bookingsPath);
    const action = page.getByRole('button', { name: decision === 'ACCEPT' ? 'Duyệt yêu cầu' : 'Từ chối yêu cầu', exact: true });
    await action.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Tiêu đề thông báo', { exact: true })).toBeFocused();
    expect(writes).toBe(0);
    await page.keyboard.press('Escape');
    await expect(action).toBeFocused();
    await action.click();
    if (decision === 'CANCEL') await expect(dialog).toContainText('không thu phí hủy');
    await expect(dialog.getByLabel('Tiêu đề thông báo', { exact: true })).toHaveValue('');
    await expect(dialog.getByLabel('Nội dung thông báo', { exact: true })).toHaveValue('');
    await dialog.getByRole('button', { name: decision === 'ACCEPT' ? 'Xác nhận duyệt' : 'Xác nhận từ chối', exact: true }).click();
    await expect(dialog.getByText('Vui lòng nhập tiêu đề thông báo.', { exact: true })).toBeVisible();
    await expect(dialog.getByLabel('Tiêu đề thông báo', { exact: true })).toBeFocused();
    expect(writes).toBe(0);
    await dialog.getByLabel('Tiêu đề thông báo', { exact: true }).fill(notificationInput.title);
    await dialog.getByRole('button', { name: decision === 'ACCEPT' ? 'Xác nhận duyệt' : 'Xác nhận từ chối', exact: true }).click();
    await expect(dialog.getByText('Vui lòng nhập nội dung thông báo.', { exact: true })).toBeVisible();
    await expect(dialog.getByLabel('Nội dung thông báo', { exact: true })).toBeFocused();
    expect(writes).toBe(0);
    await dialog.getByLabel('Nội dung thông báo', { exact: true }).fill(notificationInput.message);
    await dialog.getByRole('button', { name: decision === 'ACCEPT' ? 'Xác nhận duyệt' : 'Xác nhận từ chối', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Đang xử lý…', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    release();
    await expect(page.locator('.feedback[role="status"]')).toContainText(decision === 'ACCEPT' ? 'Đã duyệt' : 'Đã từ chối');
    await expect(page.getByRole('article')).toContainText(decision === 'ACCEPT' ? 'Đã duyệt' : 'Đã hủy / từ chối');
    await expect(page.getByRole('button', { name: 'Duyệt yêu cầu', exact: true })).toHaveCount(0);
    expect(writes).toBe(1);
  });
}

for (const status of [403, 404, 409]) {
  test(`booking decision ${status} refreshes the current state and reports the backend error`, async ({ page }) => {
    await authenticate(page);
    let processed = false;
    await page.route('**/api/bookings/hotel?*', route => route.fulfill({ json: { bookings: [{ ...booking, status: processed ? 'ACCEPT' : 'PENDING' }], total: 1 } }));
    await page.route(`**/api/bookings/${bookingId}/status`, route => { processed = true; return route.fulfill({ status, json: { message: `Không được xử lý: ${status}` } }); });
    await page.goto(bookingsPath);
    await page.getByRole('button', { name: 'Duyệt yêu cầu', exact: true }).click();
    await fillBookingNotification(page);
    await page.getByRole('button', { name: 'Xác nhận duyệt', exact: true }).click();
    await expect(page.locator('.feedback[role="alert"]')).toContainText(`Không được xử lý: ${status}`);
    await expect(page.getByRole('article')).toContainText('Đã duyệt');
    await expect(page.getByRole('button', { name: 'Duyệt yêu cầu', exact: true })).toHaveCount(0);
  });
}

test('an uncertain booking response is checked by GET without retrying PATCH', async ({ page }) => {
  await authenticate(page);
  let processed = false;
  let writes = 0;
  await page.route('**/api/bookings/hotel?*', route => route.fulfill({ json: { bookings: [{ ...booking, status: processed ? 'ACCEPT' : 'PENDING' }], total: 1 } }));
  await page.route(`**/api/bookings/${bookingId}/status`, route => { writes++; processed = true; return route.abort('failed'); });
  await page.goto(bookingsPath);
  await page.getByRole('button', { name: 'Duyệt yêu cầu', exact: true }).click();
  await fillBookingNotification(page);
  await page.getByRole('button', { name: 'Xác nhận duyệt', exact: true }).click();
  await expect(page.locator('.feedback[role="alert"]')).toContainText('Chưa xác định được kết quả');
  await expect(page.getByRole('article')).toContainText('Đã duyệt');
  expect(writes).toBe(1);
});

for (const [index, data] of [
  { bookings: [{ ...booking, hotelId: otherHotelId }], total: 1 },
  { bookings: [booking], total: -1 },
  { bookings: [booking], total: 0 },
  { bookings: [{ ...booking, status: 'UNKNOWN' }], total: 1 },
].entries()) {
  test(`invalid or cross-hotel booking data is rejected, case ${index + 1}`, async ({ page }) => {
    await authenticate(page);
    await page.route('**/api/bookings/hotel?*', route => route.fulfill({ json: data }));
    await page.goto(bookingsPath);
    await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
    await expect(page.getByRole('article')).toHaveCount(0);
  });
}

test('hotel context mismatch stops booking data from loading', async ({ page }) => {
  await authenticate(page);
  await page.route(`**/api/hotels/${hotelId}`, route => route.fulfill({ json: { ...hotel, id: otherHotelId } }));
  let reads = 0;
  page.on('request', request => { if (request.url().includes('/api/bookings/hotel')) reads++; });
  await page.goto(bookingsPath);
  await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
  expect(reads).toBe(0);
});

test('room type selection uses assigned-hotel types, resets pages and clears the previous rooms', async ({ page }) => {
  await authenticate(page);
  await page.goto(roomsPath);
  await expect(page.getByRole('heading', { name: 'Chọn một loại phòng để tiếp tục' })).toBeVisible();
  await page.getByLabel('Loại phòng của khách sạn').selectOption(typeId);
  await expect(page.getByRole('article')).toContainText(room.name);
  await page.getByRole('button', { name: 'Cập nhật phòng' }).click();
  await page.getByLabel('Tên phòng', { exact: true }).fill('Bản nháp cũ');
  await page.getByLabel('Loại phòng của khách sạn').selectOption(secondTypeId);
  await expect(page.getByRole('article')).toContainText('Phòng 202');
  await expect(page.getByLabel('Tên phòng', { exact: true })).toHaveCount(0);
  expect(new URL(page.url()).searchParams.has('page')).toBe(false);
  await expect(page.getByText('Loại phòng đang tạm ngưng.', { exact: false })).toBeVisible();
});

test('a foreign roomTypeId in the URL cannot fetch rooms of another hotel', async ({ page }) => {
  await authenticate(page);
  let reads = 0;
  page.on('request', request => { if (request.url().includes('/api/room-types/')) reads++; });
  await page.goto(`${roomsPath}?roomTypeId=foreign-type`);
  await expect(page.getByRole('alert')).toContainText('không thuộc danh sách');
  expect(reads).toBe(0);
});

for (const [index, data] of [
  { ...type, hotelId: otherHotelId, rooms: [room] },
  { ...type, rooms: [{ ...room, roomTypeId: secondTypeId }] },
].entries()) {
  test(`room inventory rejects mixed hotel or room-type responses, case ${index + 1}`, async ({ page }) => {
    await authenticate(page);
    await page.route(`**/api/room-types/${typeId}?*`, route => route.fulfill({ json: data }));
    await page.goto(selectedRoomsPath);
    await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
    await expect(page.getByRole('article')).toHaveCount(0);
  });
}

test('name-only room updates send only changed fields and refresh saved server data', async ({ page }) => {
  await authenticate(page);
  let current = { ...room };
  await page.route(`**/api/room-types/${typeId}?*`, route => route.fulfill({ json: { ...type, rooms: [current] } }));
  await page.route(`**/api/rooms/${roomId}/status`, route => {
    expect(route.request().method()).toBe('PATCH');
    expect(route.request().headers().authorization).toBe('Bearer staff-test-token');
    expect(route.request().postDataJSON()).toEqual({ name: 'Phòng 102' });
    current = { ...current, name: 'Phòng 102' };
    return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật thông tin phòng thành công' });
  });
  await page.goto(selectedRoomsPath);
  await page.getByRole('button', { name: 'Cập nhật phòng' }).click();
  await expect(page.getByLabel('Tên phòng', { exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Lưu thay đổi phòng' })).toBeDisabled();
  await page.getByLabel('Tên phòng', { exact: true }).fill('  Phòng 102  ');
  await page.getByRole('button', { name: 'Lưu thay đổi phòng' }).click();
  await expect(page.locator('.feedback[role="status"]')).toContainText('Cập nhật thông tin phòng thành công');
  await expect(page.getByRole('heading', { name: 'Phòng 102', exact: true })).toBeVisible();
});

test('room status change requires confirmation, can return to editing, and does not submit twice', async ({ page }) => {
  await authenticate(page);
  let current = { ...room };
  let writes = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/api/room-types/${typeId}?*`, route => route.fulfill({ json: { ...type, rooms: [current] } }));
  await page.route(`**/api/rooms/${roomId}/status`, async route => {
    writes++;
    expect(route.request().postDataJSON()).toEqual({ status: 'INACTIVE' });
    await gate;
    current = { ...current, status: 'INACTIVE' };
    return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật thông tin phòng thành công' });
  });
  await page.goto(selectedRoomsPath);
  await page.getByRole('button', { name: 'Cập nhật phòng' }).click();
  await page.getByLabel('Trạng thái phòng', { exact: true }).selectOption('INACTIVE');
  await page.getByRole('button', { name: 'Lưu thay đổi phòng' }).click();
  await expect(page.getByRole('group', { name: 'Xác nhận đổi trạng thái phòng' })).toBeFocused();
  expect(writes).toBe(0);
  await page.getByRole('button', { name: 'Quay lại chỉnh sửa' }).click();
  await expect(page.getByLabel('Tên phòng', { exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Lưu thay đổi phòng' }).click();
  await page.getByRole('button', { name: 'Xác nhận cập nhật' }).click();
  await expect(page.getByRole('group', { name: 'Xác nhận đổi trạng thái phòng' }).getByRole('button', { name: 'Đang lưu…' })).toBeDisabled();
  release();
  await expect(page.locator('.feedback[role="status"]')).toContainText('thành công');
  await expect(page.getByRole('article')).toContainText('Tạm ngưng');
  expect(writes).toBe(1);
});

test('empty room names are blocked and cancelling restores saved values and focus', async ({ page }) => {
  await authenticate(page);
  let writes = 0;
  page.on('request', request => { if (request.method() === 'PATCH') writes++; });
  await page.goto(selectedRoomsPath);
  const edit = page.getByRole('button', { name: 'Cập nhật phòng' });
  await edit.click();
  await page.getByLabel('Tên phòng', { exact: true }).fill('   ');
  await page.getByRole('button', { name: 'Lưu thay đổi phòng' }).click();
  await expect(page.getByText('Vui lòng nhập tên phòng.')).toBeVisible();
  await page.getByRole('button', { name: 'Hủy chỉnh sửa' }).click();
  await expect(edit).toBeFocused();
  await expect(page.getByRole('heading', { name: room.name, exact: true })).toBeVisible();
  expect(writes).toBe(0);
});

for (const status of [403, 404, 409]) {
  test(`room update error ${status} keeps the draft for recovery`, async ({ page }) => {
    await authenticate(page);
    await page.route(`**/api/rooms/${roomId}/status`, route => route.fulfill({ status, json: { message: `Không thể cập nhật: ${status}` } }));
    await page.goto(selectedRoomsPath);
    await page.getByRole('button', { name: 'Cập nhật phòng' }).click();
    await page.getByLabel('Tên phòng', { exact: true }).fill('Phòng mới');
    await page.getByRole('button', { name: 'Lưu thay đổi phòng' }).click();
    await expect(page.getByRole('alert')).toContainText(`Không thể cập nhật: ${status}`);
    await expect(page.getByLabel('Tên phòng', { exact: true })).toHaveValue('Phòng mới');
  });
}

test('room pagination keeps the room type and handles empty pages, reload and Back', async ({ page }) => {
  await authenticate(page);
  await page.route(`**/api/room-types/${typeId}?*`, route => route.fulfill({ json: { ...type, rooms: new URL(route.request().url()).searchParams.get('page') === '2' ? [] : Array.from({ length: 10 }, (_, index) => ({ ...room, id: `room-${index}`, name: `Phòng ${index}` })) } }));
  await page.goto(selectedRoomsPath);
  await page.getByRole('link', { name: 'Trang sau', exact: true }).click();
  await expect(page).toHaveURL(`${selectedRoomsPath}&page=2`);
  await expect(page.getByRole('heading', { name: 'Không có phòng ở trang này' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Trang trước', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('article')).toHaveCount(10);
});

test('booking loading, server failure and retry do not expose stale data', async ({ page }) => {
  await authenticate(page);
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/bookings/hotel?*', async route => { await gate; return route.fulfill({ status: 500, json: { message: 'Máy chủ bận' } }); });
  await page.goto(bookingsPath);
  await expect(page.getByRole('status')).toContainText('Đang tải booking khách sạn');
  release();
  await expect(page.getByRole('alert')).toContainText('Máy chủ bận');
  await page.route('**/api/bookings/hotel?*', route => route.fulfill({ json: { bookings: [booking], total: 1 } }));
  await page.getByRole('button', { name: 'Thử lại booking' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
});

test('a 401 on staff business requests clears private data and the session', async ({ page }) => {
  await authenticate(page);
  await page.goto(bookingsPath);
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.route('**/api/bookings/hotel?*', route => route.fulfill({ status: 401, json: { message: 'Phiên hết hạn' } }));
  await page.getByRole('button', { name: 'Làm mới booking' }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập bằng tài khoản nhân viên' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

for (const width of [320, 375, 768, 1440]) {
  test(`staff booking, confirmation, room editing and navigation fit ${width}px`, async ({ page }, testInfo) => {
    await authenticate(page);
    await page.setViewportSize({ width, height: 1000 });
    await page.route('**/api/bookings/hotel?*', route => route.fulfill({ json: { bookings: [{ ...booking, userName: 'Khách hàng ' + 'A'.repeat(100) }], total: 1 } }));
    await page.goto(bookingsPath);
    await expect(page.getByRole('article')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`staff-bookings-${width}.png`), fullPage: true });
    await page.getByRole('button', { name: 'Từ chối yêu cầu', exact: true }).click();
    expect(await page.getByRole('dialog').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await expect(page.getByLabel('Tiêu đề thông báo', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Nội dung thông báo', { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`staff-decision-${width}.png`), fullPage: true });
    await page.keyboard.press('Escape');
    if (width < 1100) await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
    await page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Quản lý phòng', exact: true }).click();
    if (width < 1100) await expect(page.locator('#mobile-sidebar')).not.toBeVisible();
    await page.getByLabel('Loại phòng của khách sạn').selectOption(typeId);
    await page.getByRole('button', { name: 'Cập nhật phòng' }).click();
    await page.getByLabel('Trạng thái phòng', { exact: true }).selectOption('INACTIVE');
    await page.getByRole('button', { name: 'Lưu thay đổi phòng' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`staff-rooms-${width}.png`), fullPage: true });
  });
}
