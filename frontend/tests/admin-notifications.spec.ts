import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const admin = { id: 'admin-user', username: 'admin', fullName: 'Quản trị viên', email: 'admin@example.com', phone: null, role: 'ADMIN', status: 'ACTIVE', hotelId: null };
const input = { title: 'Lịch bảo trì hệ thống', message: 'Hệ thống sẽ bảo trì vào cuối tuần.\nCảm ơn bạn đã đồng hành.' };
const globalNotification = { id: 'global-notification', senderId: admin.id, senderName: admin.fullName, receiverId: null, receiverName: null, ...input, createdAt: '2026-12-07T05:00:00.000Z' };

async function openComposer(page: Page): Promise<void> {
  await page.goto('/thong-bao', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Tạo thông báo', exact: true }).click();
}

async function fillComposer(page: Page): Promise<void> {
  await page.getByLabel('Tiêu đề thông báo', { exact: true }).fill(input.title);
  await page.getByLabel('Nội dung thông báo', { exact: true }).fill(input.message);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'admin-notifications-token', expiresAt: Date.now() + 3_600_000 })));
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/users/me') return route.fulfill({ json: admin });
    if (url.pathname === '/api/notifications/me') return route.fulfill({ json: [] });
    if (url.pathname === '/api/notifications' && route.request().method() === 'POST') return route.fulfill({ status: 201, contentType: 'text/plain', body: 'tạo thông báo thành công' });
    return route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } });
  });
});

for (const role of ['CUSTOMER', 'STAFF', 'MANAGER']) {
  test(`${role} has no global notification creation control`, async ({ page }) => {
    await page.route('**/api/users/me', route => route.fulfill({ json: { ...admin, role, hotelId: role === 'CUSTOMER' ? null : 'hotel-id' } }));
    await page.goto('/thong-bao', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Bạn chưa có thông báo nào' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tạo thông báo', exact: true })).toHaveCount(0);
  });
}

test('admin writes a global notification and refreshes the inbox after one POST', async ({ page }) => {
  let writes = 0;
  let published = false;
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  const reads: string[] = [];
  page.on('request', request => { if (request.method() === 'GET' && request.url().includes('/api/')) reads.push(new URL(request.url()).pathname); });
  await page.route('**/api/notifications/me', route => route.fulfill({ json: published ? [globalNotification] : [] }));
  await page.route('**/api/notifications', async route => {
    writes++;
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers().authorization).toBe('Bearer admin-notifications-token');
    expect(route.request().postDataJSON()).toEqual(input);
    expect(new URL(route.request().url()).search).toBe('');
    await gate;
    published = true;
    return route.fulfill({ status: 201, contentType: 'text/plain', body: 'tạo thông báo thành công' });
  });
  await openComposer(page);
  const dialog = page.getByRole('dialog', { name: 'Tạo thông báo toàn cục', exact: true });
  await expect(dialog).toContainText('tất cả người dùng');
  await expect(dialog.getByRole('textbox')).toHaveCount(2);
  await expect(dialog.getByRole('combobox')).toHaveCount(0);
  await expect(dialog.getByLabel('Tiêu đề thông báo')).toHaveValue('');
  await expect(dialog.getByLabel('Nội dung thông báo')).toHaveValue('');
  await dialog.getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  await expect(dialog.getByText('Vui lòng nhập tiêu đề thông báo.')).toBeVisible();
  await dialog.getByLabel('Tiêu đề thông báo').fill(input.title);
  await dialog.getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  await expect(dialog.getByText('Vui lòng nhập nội dung thông báo.')).toBeVisible();
  expect(writes).toBe(0);
  await dialog.getByLabel('Nội dung thông báo').fill(input.message);
  await dialog.getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Đang gửi…', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Hủy', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('.feedback[role="status"]')).toContainText('tạo thông báo thành công');
  const card = page.getByRole('article');
  await expect(card).toContainText(input.title);
  await expect(card).toContainText('Toàn hệ thống');
  await expect(card.locator('.notification-message')).toBeHidden();
  await card.getByRole('button', { name: 'Xem thêm', exact: true }).click();
  await expect(card.locator('.notification-message')).toHaveText(input.message);
  expect(writes).toBe(1);
  expect(reads.every(path => path === '/api/users/me' || path === '/api/notifications/me')).toBe(true);
});

test('cancelling keeps the inbox unchanged and resets the composer on reopening', async ({ page }) => {
  let writes = 0;
  page.on('request', request => { if (request.method() === 'POST') writes++; });
  await openComposer(page);
  await fillComposer(page);
  await page.keyboard.press('Escape');
  const trigger = page.getByRole('button', { name: 'Tạo thông báo', exact: true });
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(page.getByLabel('Tiêu đề thông báo')).toHaveValue('');
  await expect(page.getByLabel('Nội dung thông báo')).toHaveValue('');
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(trigger).toBeFocused();
  expect(writes).toBe(0);
});

for (const status of [403, 500]) {
  test(`a global notification error ${status} preserves the admin draft`, async ({ page }) => {
    await page.route('**/api/notifications', route => route.fulfill({ status, json: { message: 'Không được gửi thông báo' } }));
    await openComposer(page);
    await fillComposer(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText(status === 500 ? 'Hãy làm mới danh sách thông báo' : 'Không được gửi thông báo');
    await expect(dialog.getByLabel('Tiêu đề thông báo')).toHaveValue(input.title);
    await expect(dialog.getByLabel('Nội dung thông báo')).toHaveValue(input.message);
    await expect(dialog.getByRole('button', { name: 'Gửi thông báo', exact: true })).toBeEnabled();
  });
}

test('a successful send followed by an inbox error does not repeat the POST', async ({ page }) => {
  let writes = 0;
  await page.route('**/api/notifications', route => { writes++; return route.fulfill({ status: 201, contentType: 'text/plain', body: 'tạo thông báo thành công' }); });
  await openComposer(page);
  await fillComposer(page);
  await page.route('**/api/notifications/me', route => route.fulfill({ status: 500, json: { message: 'Chưa thể tải danh sách mới' } }));
  await page.getByRole('dialog').getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Chưa thể tải danh sách mới');
  await expect(page.locator('.feedback[role="status"]')).toContainText('tạo thông báo thành công');
  await page.route('**/api/notifications/me', route => route.fulfill({ json: [globalNotification] }));
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByRole('article')).toContainText(input.title);
  expect(writes).toBe(1);
});

test('an expired admin session removes the global composer', async ({ page }) => {
  await page.route('**/api/notifications', route => route.fulfill({ status: 401, json: { message: 'Phiên hết hạn' } }));
  await openComposer(page);
  await fillComposer(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập để xem thông báo' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tạo thông báo', exact: true })).toHaveCount(0);
});

for (const width of [320, 768, 1440]) {
  test(`global notification creation fits ${width}px`, async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 1000 });
    await openComposer(page);
    await expect(page.getByLabel('Tiêu đề thông báo')).toBeFocused();
    await fillComposer(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.getByRole('dialog').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`global-notification-${width}.png`), fullPage: true });
    await page.getByRole('dialog').getByRole('button', { name: 'Hủy', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Tạo thông báo', exact: true })).toBeFocused();
  });
}
