import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const user = {
  id: '8c1de0c4-d314-419b-9610-df2ba1677ae0', username: 'customer', fullName: 'Nguyễn An',
  email: 'customer@example.com', phone: null, role: 'CUSTOMER', status: 'ACTIVE', hotelId: null,
};
const personal = {
  id: 'notification-personal', senderId: 'staff-id', senderName: 'Trần Nhân Viên',
  receiverId: user.id, receiverName: user.fullName,
  title: 'Đơn đặt phòng đã được duyệt', message: 'Phòng đã được xác nhận.\nHẹn gặp bạn tại khách sạn!',
  createdAt: '2026-12-07T04:00:00.000Z',
};
const global = {
  id: 'notification-global', senderId: 'admin-id', senderName: 'Quản trị Lá Stay',
  receiverId: null, receiverName: null, title: 'Thông báo bảo trì hệ thống',
  message: 'Hệ thống sẽ được cập nhật vào cuối tuần.', createdAt: '2026-12-06T03:00:00.000Z',
};

async function authenticate(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'notifications-test-token', expiresAt: Date.now() + 3_600_000 })));
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/users/me') return route.fulfill({ json: user });
    if (path === '/api/auth/login') return route.fulfill({ json: { accessToken: 'notifications-test-token', tokenType: 'Bearer', expiresIn: 1800 } });
    if (path === '/api/notifications/me') return route.fulfill({ json: [personal, global] });
    return route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } });
  });
});

test('guests cannot fetch notifications and return to the inbox after login', async ({ page }) => {
  let reads = 0;
  page.on('request', request => { if (request.url().includes('/api/notifications/')) reads++; });
  await page.goto('/thong-bao');
  await expect(page.getByRole('heading', { name: 'Đăng nhập để xem thông báo' })).toBeVisible();
  expect(reads).toBe(0);
  await page.getByRole('link', { name: 'Đăng nhập để tiếp tục' }).click();
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill('customer');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('test-password-123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL('/thong-bao');
  await expect(page.getByRole('article')).toHaveCount(2);
});

for (const role of ['CUSTOMER', 'STAFF', 'MANAGER', 'ADMIN']) {
  test(`${role} can open notifications from the account sidebar`, async ({ page }) => {
    await authenticate(page);
    await page.route('**/api/users/me', route => route.fulfill({ json: { ...user, role, hotelId: role === 'STAFF' || role === 'MANAGER' ? 'hotel-id' : null } }));
    await page.goto('/tai-khoan');
    const link = page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Thông báo', exact: true });
    await link.click();
    await expect(page).toHaveURL('/thong-bao');
    await expect(link).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveTitle('Thông báo · Lá Stay');
    await expect(page.getByRole('article')).toHaveCount(2);
  });
}

test('expands and collapses each message independently without extra requests', async ({ page }) => {
  await authenticate(page);
  const reads: string[] = [];
  page.on('request', request => { if (request.url().includes('/api/notifications')) reads.push(request.url()); });
  await page.goto('/thong-bao');
  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText(personal.title);
  await expect(cards.first()).toContainText(personal.senderName);
  await expect(cards.first()).toContainText(personal.receiverName);
  await expect(cards.first()).toContainText('Gửi riêng');
  await expect(cards.first().locator('time')).toHaveAttribute('datetime', personal.createdAt);
  await expect(cards.first().locator('.notification-message')).toBeHidden();
  await expect(cards.last().locator('.notification-message')).toBeHidden();
  const expandPersonal = cards.first().getByRole('button', { name: 'Xem thêm', exact: true });
  await expect(expandPersonal).toHaveAttribute('aria-expanded', 'false');
  await expandPersonal.focus();
  await expandPersonal.press('Enter');
  await expect(cards.first().locator('.notification-message')).toBeVisible();
  await expect(cards.first().locator('.notification-message')).toHaveText(personal.message);
  await expect(cards.first().locator('.notification-message')).toHaveCSS('white-space', 'pre-wrap');
  await expect(cards.last().locator('.notification-message')).toBeHidden();
  const collapsePersonal = cards.first().getByRole('button', { name: 'Thu gọn', exact: true });
  await expect(collapsePersonal).toHaveAttribute('aria-expanded', 'true');
  await collapsePersonal.click();
  await expect(cards.first().locator('.notification-message')).toBeHidden();
  await expect(cards.first().getByRole('button', { name: 'Xem thêm', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await expect(cards.last()).toContainText('Toàn hệ thống');
  await expect(cards.last()).toContainText('Tất cả người dùng');
  await expect(cards.last()).toContainText(global.senderName);
  const expandGlobal = cards.last().getByRole('button', { name: 'Xem thêm', exact: true });
  await expandGlobal.focus();
  await expandGlobal.press('Space');
  await expect(cards.last().locator('.notification-message')).toBeVisible();
  await expect(cards.last().locator('.notification-message')).toHaveText(global.message);
  expect(reads.map(url => new URL(url).pathname + new URL(url).search)).toEqual(['/api/notifications/me']);
});

test('returns more than ten notifications without sending page or receiver filters', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/notifications/me*', route => {
    expect(new URL(route.request().url()).search).toBe('');
    expect(route.request().headers().authorization).toBe('Bearer notifications-test-token');
    return route.fulfill({ json: Array.from({ length: 12 }, (_, index) => ({ ...personal, id: `notification-${index}`, title: `Thông báo ${index + 1}` })) });
  });
  await page.goto(`/thong-bao?page=2&receiverId=other-user`);
  await expect(page.getByRole('article')).toHaveCount(12);
  await expect(page.getByRole('article').last()).toContainText('Thông báo 12');
  await expect(page.getByRole('navigation', { name: /Phân trang/ })).toHaveCount(0);
});

test('shows the empty inbox without inventing notifications', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/notifications/me', route => route.fulfill({ json: [] }));
  await page.goto('/thong-bao');
  await expect(page.getByRole('heading', { name: 'Bạn chưa có thông báo nào' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('handles loading, API failure, retry and refreshing without keeping stale content', async ({ page }) => {
  await authenticate(page);
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/notifications/me', async route => { await gate; return route.fulfill({ status: 500, json: { message: 'Máy chủ đang bận' } }); });
  await page.goto('/thong-bao');
  await expect(page.getByRole('status')).toContainText('Đang tải thông báo');
  await expect(page.getByRole('button', { name: 'Làm mới thông báo' })).toBeDisabled();
  release();
  await expect(page.getByRole('alert')).toContainText('Máy chủ đang bận');
  await page.route('**/api/notifications/me', route => route.fulfill({ json: [personal] }));
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByRole('article')).toContainText(personal.title);
  await page.route('**/api/notifications/me', route => route.fulfill({ json: [global] }));
  await page.getByRole('button', { name: 'Làm mới thông báo' }).click();
  await expect(page.getByRole('article')).toContainText(global.title);
  await expect(page.getByText(personal.title, { exact: true })).toHaveCount(0);
});

for (const [index, data] of [
  { notifications: [personal] },
  [{ ...personal, receiverId: 'another-user' }],
  [{ ...global, receiverName: 'Unexpected recipient' }],
  [{ ...personal, createdAt: 'not-a-date' }],
  [{ ...personal, senderName: null }],
  [personal, personal],
].entries()) {
  test(`rejects malformed or another user's notification data, case ${index + 1}`, async ({ page }) => {
    await authenticate(page);
    await page.route('**/api/notifications/me', route => route.fulfill({ json: data }));
    await page.goto('/thong-bao');
    await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
    await expect(page.getByRole('article')).toHaveCount(0);
  });
}

test('an expired session clears private notifications', async ({ page }) => {
  await authenticate(page);
  await page.goto('/thong-bao');
  await expect(page.getByRole('article')).toHaveCount(2);
  await page.route('**/api/notifications/me', route => route.fulfill({ status: 401, json: { message: 'Phiên hết hạn' } }));
  await page.getByRole('button', { name: 'Làm mới thông báo' }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập để xem thông báo' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

for (const width of [320, 768, 1440]) {
  test(`notification navigation and long messages fit ${width}px`, async ({ page }, testInfo) => {
    await authenticate(page);
    await page.setViewportSize({ width, height: 1000 });
    await page.route('**/api/notifications/me', route => route.fulfill({ json: [{ ...personal, title: 'Thông báo ' + 'A'.repeat(100), message: 'Nội dung dài\n' + 'B'.repeat(200), senderName: 'Người gửi ' + 'C'.repeat(100) }, global] }));
    await page.goto('/tai-khoan');
    if (width < 1100) await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
    await page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Thông báo', exact: true }).click();
    await expect(page).toHaveURL('/thong-bao');
    if (width < 1100) await expect(page.locator('#mobile-sidebar')).not.toBeVisible();
    await expect(page.getByRole('article')).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`notifications-${width}.png`), fullPage: true });
    await expect(page.getByRole('article').first().locator('.notification-message')).toBeHidden();
    await page.getByRole('article').first().getByRole('button', { name: 'Xem thêm', exact: true }).click();
    await expect(page.getByRole('article').first().locator('.notification-message')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`notifications-expanded-${width}.png`), fullPage: true });
    await page.getByRole('button', { name: 'Làm mới thông báo' }).focus();
    await expect(page.getByRole('button', { name: 'Làm mới thông báo' })).toBeFocused();
  });
}
