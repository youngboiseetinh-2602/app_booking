import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotelId = '00000000-0000-4000-8000-000000000001';
const user = { id: 'history-user', username: 'minhanh', fullName: 'Nguyễn Minh Anh', email: 'minhanh@example.com', phone: null, role: 'CUSTOMER', status: 'ACTIVE', hotelId: null };
const booking = {
  id: '30000000-0000-4000-8000-000000000001', userId: user.id, userName: user.fullName,
  hotelId, hotelName: 'Khách sạn Hà Nội', roomId: '20000000-0000-4000-8000-000000000001',
  roomName: 'Phòng 101', roomTypeName: 'Phòng đôi', guestCount: 2,
  startTime: '2099-12-01T03:00:00.000Z', endTime: '2099-12-01T05:00:00.000Z',
  totalPrice: 200_000, status: 'PENDING', cancellationFee: 0,
  createdAt: '2099-11-01T03:00:00.000Z', cancelledAt: null,
};
const path = '/lich-su-dat-phong';
const quote = {
  bookingId: booking.id, hotelId: booking.hotelId, status: 'PENDING', startTime: booking.startTime,
  totalPrice: booking.totalPrice, freeCancellationHours: 6, cancellationFeePercent: 20,
  freeCancellationUntil: '2099-11-30T21:00:00.000Z', estimatedCancellationFee: 0, quotedAt: '2099-12-01T02:00:00.000Z',
};

async function authenticate(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'history-test-token', expiresAt: Date.now() + 3_600_000 })));
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/users/me') return route.fulfill({ json: user });
    if (url.pathname === '/api/auth/login') return route.fulfill({ json: { accessToken: 'history-test-token', expiresIn: 1800, tokenType: 'Bearer' } });
    if (url.pathname === '/api/bookings/me') return route.fulfill({ json: [booking] });
    if (url.pathname === `/api/bookings/${booking.id}/cancellation-quote`) return route.fulfill({ json: quote });
    return route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } });
  });
});

test('guests do not fetch personal data and return to the requested history page after login', async ({ page }) => {
  let calls = 0;
  page.on('request', request => { if (request.url().includes('/bookings/me')) calls++; });
  await page.goto(`${path}?page=2`);
  await expect(page.getByRole('heading', { name: 'Đăng nhập để xem đặt phòng' })).toBeVisible();
  expect(calls).toBe(0);
  await page.getByRole('link', { name: 'Đăng nhập để tiếp tục' }).click();
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill('minhanh');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(`${path}?page=2`);
  await expect(page.getByRole('article')).toContainText(booking.hotelName);
});

for (const role of ['CUSTOMER', 'STAFF', 'MANAGER', 'ADMIN']) {
  test(`${role} can access only their personal history through the sidebar`, async ({ page }) => {
    await authenticate(page);
    await page.route('**/api/users/me', route => route.fulfill({ json: { ...user, role } }));
    await page.goto('/tai-khoan');
    const request = page.waitForRequest('**/api/bookings/me?page=1');
    await page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Lịch sử đặt phòng', exact: true }).click();
    const sent = await request;
    expect(sent.headers().authorization).toBe('Bearer history-test-token');
    expect([...new URL(sent.url()).searchParams.keys()]).toEqual(['page']);
    await expect(page.getByRole('article')).toContainText(booking.hotelName);
    await expect(page.getByRole('link', { name: 'Lịch sử đặt phòng', exact: true })).toHaveAttribute('aria-current', 'page');
    await page.getByText('Xem chi tiết đơn', { exact: true }).click();
    await expect(page.getByText(booking.id, { exact: true })).toBeVisible();
    await expect(page.getByRole('article')).toContainText(user.fullName);
    await expect(page.getByRole('link', { name: 'Đặt phòng mới' })).toHaveCount(role === 'CUSTOMER' ? 1 : 0);
  });
}

test('different hotels and all server statuses are distinguishable, including cancelled fees', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/bookings/me?*', route => route.fulfill({ json: [
    booking,
    { ...booking, id: 'accepted', status: 'ACCEPT', hotelId: 'hotel-da-nang', hotelName: 'Khách sạn Đà Nẵng' },
    { ...booking, id: 'cancelled', status: 'CANCEL', cancellationFee: 60_000, cancelledAt: '2099-11-02T03:00:00Z' },
    { ...booking, id: 'expired', status: 'EXPIRED' },
  ] }));
  await page.goto(path);
  await expect(page.getByRole('article')).toHaveCount(4);
  for (const label of ['Chờ duyệt', 'Đã duyệt', 'Đã hủy / từ chối', 'Hết hạn']) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Khách sạn Đà Nẵng', exact: true })).toHaveAttribute('href', '/khach-san/hotel-da-nang');
  await expect(page.getByRole('button', { name: 'Hủy đặt phòng', exact: true })).toHaveCount(2);
  const cancelled = page.getByRole('article').nth(2);
  await cancelled.getByText('Xem chi tiết đơn').click();
  await expect(cancelled).toContainText('60.000');
});

for (const status of ['PENDING', 'ACCEPT']) {
  test(`cancels ${status} once with a confirmation and shows the server fee`, async ({ page }) => {
    await authenticate(page);
    let current = { ...booking, status, cancellationFee: 0, cancelledAt: null as string | null };
    let reads = 0;
    let writes = 0;
    const estimatedCancellationFee = status === 'ACCEPT' ? 40_000 : 0;
    await page.route('**/api/bookings/me?*', route => { reads++; return route.fulfill({ json: [current] }); });
    await page.route(`**/api/bookings/${booking.id}/cancellation-quote`, route => {
      expect(route.request().method()).toBe('GET');
      expect(route.request().headers().authorization).toBe('Bearer history-test-token');
      return route.fulfill({ json: { ...quote, status, estimatedCancellationFee } });
    });
    let release: () => void = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(`**/api/bookings/${booking.id}/cancel`, async route => {
      writes++;
      expect(route.request().method()).toBe('PATCH');
      expect(route.request().headers().authorization).toBe('Bearer history-test-token');
      expect(route.request().postDataJSON()).toEqual({ expectedCancellationFee: estimatedCancellationFee });
      await gate;
      current = { ...current, status: 'CANCEL', cancellationFee: estimatedCancellationFee, cancelledAt: '2099-12-01T02:00:00Z' };
      return route.fulfill({ json: current });
    });
    await page.goto(path);
    await page.getByRole('button', { name: 'Hủy đặt phòng', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(status === 'ACCEPT' ? '40.000' : '0');
    await expect(dialog.getByRole('button', { name: 'Giữ đặt phòng' })).toBeFocused();
    await expect(dialog).toContainText('chính sách và trạng thái đơn khi xác nhận');
    await expect(dialog).toContainText('6 giờ');
    await expect(dialog).toContainText('20% tổng tiền');
    expect(writes).toBe(0);
    await dialog.getByRole('button', { name: 'Xác nhận hủy' }).click();
    await expect(dialog.getByRole('button', { name: 'Đang hủy…' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    release();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('.feedback[role="status"]')).toContainText('Đã hủy đặt phòng');
    await expect(page.locator('.feedback[role="status"]')).toContainText(status === 'ACCEPT' ? '40.000' : '0');
    await expect(page.getByRole('article')).toContainText('Đã hủy / từ chối');
    await expect(page.getByRole('button', { name: 'Hủy đặt phòng', exact: true })).toHaveCount(0);
    expect(writes).toBe(1);
    expect(reads).toBeGreaterThanOrEqual(2);
  });
}

test('Escape and keep booking dismiss the dialog without sending a cancellation', async ({ page }) => {
  await authenticate(page);
  let writes = 0;
  page.on('request', request => { if (request.method() === 'PATCH') writes++; });
  await page.goto(path);
  const button = page.getByRole('button', { name: 'Hủy đặt phòng', exact: true });
  await button.click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(button).toBeFocused();
  await button.click();
  await page.getByRole('button', { name: 'Giữ đặt phòng' }).click();
  await expect(button).toBeFocused();
  expect(writes).toBe(0);
});

test('each hotel supplies its own cancellation hours, percentage and quoted fee', async ({ page }) => {
  await authenticate(page);
  const bookings = [
    { ...booking, status: 'ACCEPT' },
    { ...booking, id: 'second-booking', hotelId: 'second-hotel', hotelName: 'Khách sạn Đà Nẵng', status: 'ACCEPT' },
  ];
  await page.route('**/api/bookings/me?*', route => route.fulfill({ json: bookings }));
  await page.route('**/api/bookings/*/cancellation-quote', route => {
    const index = route.request().url().includes('second-booking') ? 1 : 0;
    const current = bookings[index];
    const hours = index === 0 ? 6 : 12;
    const percent = index === 0 ? 20 : 45;
    return route.fulfill({ json: { ...quote, bookingId: current.id, hotelId: current.hotelId, status: 'ACCEPT', freeCancellationHours: hours, cancellationFeePercent: percent,
      freeCancellationUntil: new Date(Date.parse(current.startTime) - hours * 3_600_000).toISOString(), estimatedCancellationFee: current.totalPrice * percent / 100 } });
  });
  await page.goto(path);
  for (const [index, expected] of [{ hours: 6, percent: 20, fee: '40.000' }, { hours: 12, percent: 45, fee: '90.000' }].entries()) {
    await page.getByRole('article').nth(index).getByRole('button', { name: 'Hủy đặt phòng' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(bookings[index].hotelName);
    await expect(dialog.locator('#cancel-policy')).toContainText(`${expected.hours} giờ`);
    await expect(dialog.locator('#cancel-policy')).toContainText(`${expected.percent}% tổng tiền`);
    await expect(dialog.locator('.cancel-fee')).toContainText(expected.fee);
    await dialog.getByRole('button', { name: 'Giữ đặt phòng' }).click();
  }
});

test('accepted bookings before the hotel deadline show and confirm a free quote', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/bookings/me?*', route => route.fulfill({ json: [{ ...booking, status: 'ACCEPT' }] }));
  await page.route('**/api/bookings/*/cancellation-quote', route => route.fulfill({ json: { ...quote, status: 'ACCEPT', quotedAt: '2099-11-30T20:00:00.000Z' } }));
  await page.route(`**/api/bookings/${booking.id}/cancel`, route => {
    expect(route.request().postDataJSON()).toEqual({ expectedCancellationFee: 0 });
    return route.fulfill({ json: { ...booking, status: 'CANCEL', cancellationFee: 0, cancelledAt: '2099-11-30T20:00:00.000Z' } });
  });
  await page.goto(path);
  await page.getByRole('button', { name: 'Hủy đặt phòng' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.cancel-fee strong')).toContainText('0');
  await expect(dialog).toContainText('Trạng thái hiện tại: Đã duyệt');
  await dialog.getByRole('button', { name: 'Xác nhận hủy' }).click();
  await expect(page.locator('.feedback.success')).toContainText('Phí hủy: 0');
});

test('zero-hour and zero-percent hotel policy is displayed without a fallback', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/bookings/*/cancellation-quote', route => route.fulfill({ json: { ...quote, status: 'ACCEPT', freeCancellationHours: 0, cancellationFeePercent: 0, freeCancellationUntil: booking.startTime } }));
  await page.goto(path);
  await page.getByRole('button', { name: 'Hủy đặt phòng' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('#cancel-policy')).toContainText('0 giờ');
  await expect(dialog.locator('#cancel-policy')).toContainText('0% tổng tiền');
  await expect(dialog.locator('.cancel-fee strong')).toContainText('0');
});

test('a quote must load successfully before cancellation and can be retried', async ({ page }) => {
  await authenticate(page);
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  let writes = 0;
  page.on('request', request => { if (request.method() === 'PATCH') writes++; });
  await page.route('**/api/bookings/*/cancellation-quote', async route => { await gate; return route.fulfill({ status: 500, json: { message: 'Chưa thể đọc chính sách' } }); });
  try {
    await page.goto(path);
    await page.getByRole('button', { name: 'Hủy đặt phòng' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('status')).toContainText('Đang tải chính sách');
    await expect(dialog.getByRole('button', { name: 'Xác nhận hủy' })).toBeDisabled();
    release();
    await expect(dialog.getByRole('alert')).toContainText('Chưa thể đọc chính sách');
    await expect(dialog.getByRole('button', { name: 'Xác nhận hủy' })).toBeDisabled();
    await page.route('**/api/bookings/*/cancellation-quote', route => route.fulfill({ json: quote }));
    await dialog.getByRole('button', { name: 'Tải lại chính sách hủy' }).click();
    await expect(dialog.getByRole('button', { name: 'Xác nhận hủy' })).toBeEnabled();
    expect(writes).toBe(0);
  } finally { release(); }
});

test('a changed fee requires reopening the quote and confirming the new amount', async ({ page }) => {
  await authenticate(page);
  let percent = 20;
  let current = { ...booking, status: 'ACCEPT', cancellationFee: 0, cancelledAt: null as string | null };
  const sentFees: number[] = [];
  await page.route('**/api/bookings/me?*', route => route.fulfill({ json: [current] }));
  await page.route('**/api/bookings/*/cancellation-quote', route => route.fulfill({ json: { ...quote, status: 'ACCEPT', cancellationFeePercent: percent, estimatedCancellationFee: current.totalPrice * percent / 100 } }));
  await page.route(`**/api/bookings/${booking.id}/cancel`, route => {
    const body: { expectedCancellationFee: number } = route.request().postDataJSON();
    sentFees.push(body.expectedCancellationFee);
    if (sentFees.length === 1) {
      percent = 45;
      return route.fulfill({ status: 409, json: { message: 'Phí hủy đã thay đổi. Vui lòng xem lại chính sách và xác nhận lại.' } });
    }
    current = { ...current, status: 'CANCEL', cancellationFee: 90000, cancelledAt: quote.quotedAt };
    return route.fulfill({ json: current });
  });
  await page.goto(path);
  await page.getByRole('button', { name: 'Hủy đặt phòng' }).click();
  await page.getByRole('button', { name: 'Xác nhận hủy' }).click();
  await expect(page.getByRole('alert')).toContainText('Phí hủy đã thay đổi');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(sentFees).toEqual([40000]);
  await page.getByRole('button', { name: 'Hủy đặt phòng' }).click();
  await expect(page.getByRole('dialog').locator('.cancel-fee')).toContainText('90.000');
  await page.getByRole('button', { name: 'Xác nhận hủy' }).click();
  await expect(page.locator('.feedback.success')).toContainText('90.000');
  expect(sentFees).toEqual([40000, 90000]);
});

for (const [index, invalid] of [
  { ...quote, bookingId: 'other-booking' }, { ...quote, hotelId: 'other-hotel' },
  { ...quote, freeCancellationHours: -1 }, { ...quote, cancellationFeePercent: 101 },
  { ...quote, estimatedCancellationFee: -1 }, { ...quote, freeCancellationUntil: 'invalid-date' },
].entries()) {
  test(`invalid cancellation quote blocks confirmation, case ${index + 1}`, async ({ page }) => {
    await authenticate(page);
    await page.route('**/api/bookings/*/cancellation-quote', route => route.fulfill({ json: invalid }));
    await page.goto(path);
    await page.getByRole('button', { name: 'Hủy đặt phòng' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
    await expect(dialog.getByRole('button', { name: 'Xác nhận hủy' })).toBeDisabled();
  });
}

test('a cancellation quote 401 clears the private history and session', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/bookings/*/cancellation-quote', route => route.fulfill({ status: 401, json: { message: 'Phiên hết hạn' } }));
  await page.goto(path);
  await page.getByRole('button', { name: 'Hủy đặt phòng' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('article')).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

test('pagination, reload and browser back keep the correct page without inventing a total', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/bookings/me?*', route => {
    const pageNumber = new URL(route.request().url()).searchParams.get('page');
    return route.fulfill({ json: pageNumber === '1' ? Array.from({ length: 10 }, (_, index) => ({ ...booking, id: `page1-${index}` })) : [{ ...booking, id: 'page2', hotelName: 'Khách sạn trang hai' }] });
  });
  await page.goto(path);
  await page.getByRole('link', { name: 'Trang sau', exact: true }).click();
  await expect(page).toHaveURL(`${path}?page=2`);
  await expect(page.getByRole('article')).toContainText('Khách sạn trang hai');
  await expect(page.getByRole('link', { name: 'Trang sau', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('article')).toContainText('Khách sạn trang hai');
  await page.goBack();
  await expect(page.getByRole('article')).toHaveCount(10);
});

test('an empty history page is handled only for the known backend 404 and keeps previous-page navigation', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/bookings/me?*', route => route.fulfill({ status: 404, json: { message: 'Không có booking nào của bạn ở trang này' } }));
  await page.goto(path);
  await expect(page.getByRole('heading', { name: 'Bạn chưa có đặt phòng nào' })).toBeVisible();
  await page.goto(`${path}?page=2`);
  await expect(page.getByRole('heading', { name: 'Không có đặt phòng ở trang này' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Trang trước', exact: true })).toHaveAttribute('href', `${path}?page=1`);
  await page.route('**/api/bookings/me?*', route => route.fulfill({ status: 404, json: { message: 'Endpoint không tồn tại' } }));
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Endpoint không tồn tại');
});

test('loading, failure and retry are visible and do not retain stale bookings', async ({ page }) => {
  await authenticate(page);
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/bookings/me?*', async route => { await gate; return route.fulfill({ status: 500, json: { message: 'Máy chủ bận' } }); });
  await page.goto(path);
  await expect(page.getByRole('status')).toContainText('Đang tải lịch sử');
  release();
  await expect(page.getByRole('alert')).toContainText('Máy chủ bận');
  await page.route('**/api/bookings/me?*', route => route.fulfill({ json: [booking] }));
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
});

for (const [index, invalid] of [
  { ...booking, userId: 'another-user', hotelName: 'Không được hiển thị' },
  { ...booking, status: 'UNKNOWN' },
  { ...booking, totalPrice: -1 },
  { ...booking, hotelId: undefined },
  { ...booking, startTime: 'invalid-date' },
].entries()) {
  test(`rejects malformed or foreign-owned history, case ${index + 1}`, async ({ page }) => {
    await authenticate(page);
    await page.route('**/api/bookings/me?*', route => route.fulfill({ json: [invalid] }));
    await page.goto(path);
    await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
    await expect(page.getByRole('article')).toHaveCount(0);
  });
}

for (const status of [403, 404, 409]) {
  test(`cancellation error ${status} is shown and the list is refreshed`, async ({ page }) => {
    await authenticate(page);
    let reads = 0;
    await page.route('**/api/bookings/me?*', route => { reads++; return route.fulfill({ json: [booking] }); });
    await page.route(`**/api/bookings/${booking.id}/cancel`, route => route.fulfill({ status, json: { message: `Không thể hủy: ${status}` } }));
    await page.goto(path);
    await page.getByRole('button', { name: 'Hủy đặt phòng', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận hủy' }).click();
    await expect(page.getByRole('alert')).toContainText(`Không thể hủy: ${status}`);
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(page.getByRole('article')).toContainText('Chờ duyệt');
    expect(reads).toBeGreaterThanOrEqual(2);
  });
}

test('a lost cancellation response refreshes the server result without retrying PATCH', async ({ page }) => {
  await authenticate(page);
  let cancelled = false;
  let writes = 0;
  await page.route('**/api/bookings/me?*', route => route.fulfill({ json: [{ ...booking, ...(cancelled ? { status: 'CANCEL', cancelledAt: '2099-11-02T03:00:00Z' } : {}) }] }));
  await page.route(`**/api/bookings/${booking.id}/cancel`, route => { cancelled = true; writes++; return route.abort('failed'); });
  await page.goto(path);
  await page.getByRole('button', { name: 'Hủy đặt phòng', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận hủy' }).click();
  await expect(page.getByRole('alert')).toContainText('Chưa xác định được kết quả hủy');
  await expect(page.getByRole('article')).toContainText('Đã hủy / từ chối');
  expect(writes).toBe(1);
});

test('expired sessions remove personal data on a history API 401', async ({ page }) => {
  await authenticate(page);
  await page.goto(path);
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.route('**/api/bookings/me?*', route => route.fulfill({ status: 401, json: { message: 'Phiên đã hết hạn' } }));
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập để xem đặt phòng' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

for (const width of [320, 375, 768, 1440]) {
  test(`history and cancellation dialog fit ${width}px with long hotel names and keyboard access`, async ({ page }) => {
    await authenticate(page);
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/api/bookings/me?*', route => route.fulfill({ json: [{ ...booking, hotelName: 'Khách sạn nghỉ dưỡng ' + 'A'.repeat(100) }] }));
    await page.goto(path);
    const button = page.getByRole('button', { name: 'Hủy đặt phòng', exact: true });
    await expect(button).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width < 1100) {
      await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
      await page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Lịch sử đặt phòng', exact: true }).click();
      await expect(page.locator('#mobile-sidebar')).not.toBeVisible();
    }
    await button.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Hủy yêu cầu đặt phòng?' });
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await expect(dialog.getByRole('button', { name: 'Xác nhận hủy' })).toBeEnabled();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Xác nhận hủy' })).toBeFocused();
    // Verify reverse traversal within the dialog; browser-chrome tab stops vary in Edge.
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'Giữ đặt phòng' })).toBeFocused();
    await page.screenshot({ path: `test-results/history-${width}.png`, fullPage: true });
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/history-page-${width}.png`, fullPage: true });
  });
}
