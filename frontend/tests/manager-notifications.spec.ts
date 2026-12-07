import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotelId = '00000000-0000-4000-8000-000000000001';
const staffId = '10000000-0000-4000-8000-000000000001';
const manager = { id: 'manager-user', username: 'quanly', fullName: 'Nguyễn Quản Lý', email: 'manager@example.com', phone: null, role: 'MANAGER', status: 'ACTIVE', hotelId };
const employee = { ...manager, id: staffId, username: 'nhanvien', fullName: 'Trần Nhân Viên', email: 'staff@example.com', role: 'STAFF' };
const hotel = { id: hotelId, name: 'Khách sạn quản lý', city: 'Hà Nội', address: '12 Phố Kiểm Thử', phone: '0901234567', description: null, status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30, roomTypes: [] };
const path = '/quan-ly/nhan-vien';
const input = { title: 'Lịch làm việc tuần tới', message: 'Vui lòng kiểm tra lịch làm việc.\nCảm ơn bạn!' };

async function openComposer(page: Page): Promise<void> {
  await page.goto(path);
  await page.getByRole('article', { name: 'Tài khoản nhanvien', exact: true }).getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
}

async function fillComposer(page: Page): Promise<void> {
  await page.getByLabel('Tiêu đề thông báo', { exact: true }).fill(input.title);
  await page.getByLabel('Nội dung thông báo', { exact: true }).fill(input.message);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'manager-notifications-token', expiresAt: Date.now() + 3_600_000 })));
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/users/me') return route.fulfill({ json: manager });
    if (url.pathname === `/api/hotels/${hotelId}`) return route.fulfill({ json: hotel });
    if (url.pathname === '/api/users/staff') return route.fulfill({ json: { users: [employee], total: 1 } });
    if (url.pathname === `/api/notifications/${staffId}` && route.request().method() === 'POST') return route.fulfill({ status: 201, contentType: 'text/plain', body: 'tạo thông báo thành công' });
    return route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } });
  });
});

test('validates an empty composer then sends one personal notification with only title and message', async ({ page }) => {
  let writes = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/api/notifications/${staffId}`, async route => {
    writes++;
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers().authorization).toBe('Bearer manager-notifications-token');
    expect(route.request().postDataJSON()).toEqual(input);
    await gate;
    return route.fulfill({ status: 201, contentType: 'text/plain', body: 'tạo thông báo thành công' });
  });
  await openComposer(page);
  const dialog = page.getByRole('dialog', { name: 'Gửi thông báo', exact: true });
  await expect(dialog).toContainText(employee.fullName);
  await expect(dialog).toContainText(employee.username);
  await expect(dialog.getByRole('textbox')).toHaveCount(2);
  await expect(dialog.getByLabel('Tiêu đề thông báo')).toHaveValue('');
  await expect(dialog.getByLabel('Nội dung thông báo')).toHaveValue('');
  await dialog.getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  await expect(dialog.getByText('Vui lòng nhập tiêu đề thông báo.')).toBeVisible();
  await expect(dialog.getByLabel('Tiêu đề thông báo')).toBeFocused();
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
  expect(writes).toBe(1);
});

test('cancels without sending and restores focus to the staff action', async ({ page }) => {
  let writes = 0;
  page.on('request', request => { if (request.method() === 'POST') writes++; });
  await openComposer(page);
  await fillComposer(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  const trigger = page.getByRole('article').getByRole('button', { name: 'Gửi thông báo', exact: true });
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(page.getByLabel('Tiêu đề thông báo')).toHaveValue('');
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(trigger).toBeFocused();
  expect(writes).toBe(0);
});

test('uses the selected staff ID when several staff are listed', async ({ page }) => {
  const second = { ...employee, id: '10000000-0000-4000-8000-000000000002', username: 'nhanvien2', fullName: 'Nhân viên thứ hai' };
  await page.route('**/api/users/staff?*', route => route.fulfill({ json: { users: [employee, second], total: 2 } }));
  await page.route(`**/api/notifications/${second.id}`, route => route.fulfill({ status: 201, contentType: 'text/plain', body: 'tạo thông báo thành công' }));
  await page.goto(path);
  await page.getByRole('article', { name: 'Tài khoản nhanvien2', exact: true }).getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText(second.fullName);
  await fillComposer(page);
  const sent = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith(`/notifications/${second.id}`));
  await page.getByRole('dialog').getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  expect((await sent).postDataJSON()).toEqual(input);
  await expect(page.getByRole('dialog')).not.toBeVisible();
});

test('can address an inactive staff account in the same hotel', async ({ page }) => {
  await page.route('**/api/users/staff?*', route => route.fulfill({ json: { users: [{ ...employee, status: 'INACTIVE' }], total: 1 } }));
  await openComposer(page);
  await fillComposer(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  await expect(page.locator('.feedback[role="status"]')).toContainText('tạo thông báo thành công');
});

for (const status of [403, 404, 500]) {
  test(`a notification error ${status} preserves the entered content`, async ({ page }) => {
    await page.route(`**/api/notifications/${staffId}`, route => route.fulfill({ status, json: { message: `Không thể gửi: ${status}` } }));
    await openComposer(page);
    await fillComposer(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText(status === 500 ? 'Chưa xác định được thông báo đã gửi hay chưa' : `Không thể gửi: ${status}`);
    await expect(dialog.getByLabel('Tiêu đề thông báo')).toHaveValue(input.title);
    await expect(dialog.getByLabel('Nội dung thông báo')).toHaveValue(input.message);
    await expect(dialog.getByRole('button', { name: 'Gửi thông báo', exact: true })).toBeEnabled();
    if (status !== 500) {
      await page.route(`**/api/notifications/${staffId}`, route => route.fulfill({ status: 201, contentType: 'text/plain', body: 'tạo thông báo thành công' }));
      await dialog.getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
      await expect(dialog).not.toBeVisible();
    }
  });
}

test('an expired manager session closes the composer and clears private data', async ({ page }) => {
  await page.route(`**/api/notifications/${staffId}`, route => route.fulfill({ status: 401, json: { message: 'Phiên hết hạn' } }));
  await openComposer(page);
  await fillComposer(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập bằng tài khoản quản lý' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

for (const width of [320, 768, 1440]) {
  test(`the staff send action and notification composer fit ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await openComposer(page);
    await expect(page.getByLabel('Tiêu đề thông báo')).toBeFocused();
    await fillComposer(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.getByRole('dialog').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`staff-notification-${width}.png`), fullPage: true });
    await page.getByRole('dialog').getByRole('button', { name: 'Hủy', exact: true }).click();
    await expect(page.getByRole('article').getByRole('button', { name: 'Gửi thông báo', exact: true })).toBeFocused();
  });
}
