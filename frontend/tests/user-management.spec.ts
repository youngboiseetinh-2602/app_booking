import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotelId = '00000000-0000-4000-8000-000000000001';
const staffId = '10000000-0000-4000-8000-000000000001';
const manager = { id: 'manager-user', username: 'quanly', fullName: 'Nguyễn Quản Lý', email: 'manager@example.com', phone: null, role: 'MANAGER', status: 'ACTIVE', hotelId };
const admin = { ...manager, id: 'admin-user', username: 'admin', fullName: 'Quản Trị Viên', role: 'ADMIN', hotelId: null };
const employee = { ...manager, id: staffId, username: 'nhanvien', fullName: 'Trần Nhân Viên', email: 'staff@example.com', role: 'STAFF' };
const customer = { ...employee, id: 'customer-user', username: 'khachhang', fullName: 'Khách Hàng', role: 'CUSTOMER', hotelId: null };
const hotel = { id: hotelId, name: 'Khách sạn quản lý', city: 'Hà Nội', address: '12 Phố Kiểm Thử', phone: '0901234567', description: null, status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30, roomTypes: [] };
const adminPath = '/quan-tri/nguoi-dung';
const managerPath = '/quan-ly/nhan-vien';
type Actor = 'ADMIN' | 'MANAGER';

async function setup(page: Page, actor: Actor, status = 'ACTIVE', authenticated = true) {
  const principal = actor === 'ADMIN' ? { ...admin } : { ...manager };
  const target = { ...employee, status };
  const users = actor === 'ADMIN' ? [customer, target, manager, principal] : [target];
  const writes: { path: string; body: unknown; authorization: string }[] = [];
  const reads: string[] = [];
  if (authenticated) await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'user-management-test-token', expiresAt: Date.now() + 3_600_000 })));
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === '/api/users/me') return route.fulfill({ json: principal });
    if (path === '/api/auth/login') return route.fulfill({ json: { accessToken: 'user-management-test-token', tokenType: 'Bearer', expiresIn: 1800 } });
    if (path === `/api/hotels/${hotelId}`) return route.fulfill({ json: hotel });
    if (route.request().method() === 'GET' && (path === '/api/users' || path === '/api/users/staff')) {
      reads.push(url.pathname + url.search);
      return route.fulfill({ json: { users, total: users.length } });
    }
    if (route.request().method() === 'PATCH' && path.endsWith('/status')) {
      writes.push({ path, body: route.request().postDataJSON(), authorization: route.request().headers().authorization });
      const input: { status: string } = route.request().postDataJSON();
      const updated = users.find(user => path.includes(`/${user.id}/status`));
      if (updated) updated.status = input.status;
      return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật trạng thái tài khoản thành công' });
    }
    return route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } });
  });
  return { principal, target, users, writes, reads, path: actor === 'ADMIN' ? adminPath : managerPath };
}

for (const actor of ['ADMIN', 'MANAGER'] as const) {
  test(`${actor} cancels editing without a PATCH and restores focus`, async ({ page }) => {
    const fixture = await setup(page, actor);
    await page.goto(fixture.path);
    const card = page.getByRole('article', { name: 'Tài khoản nhanvien', exact: true });
    const trigger = card.getByRole('button', { name: 'Chỉnh sửa trạng thái' });
    await trigger.click();
    await expect(card.getByLabel('Trạng thái hoạt động')).toBeFocused();
    await expect(card.getByLabel('Trạng thái hoạt động')).toHaveValue('ACTIVE');
    await expect(card.getByRole('button', { name: 'Lưu thay đổi', exact: true })).toBeDisabled();
    await card.getByLabel('Trạng thái hoạt động').selectOption('INACTIVE');
    await card.getByRole('button', { name: 'Hủy chỉnh sửa' }).click();
    await expect(trigger).toBeFocused();
    await expect(card.getByRole('form')).toHaveCount(0);
    await expect(card.locator('.status-badge')).toHaveText('Đang hoạt động');
    expect(fixture.writes).toEqual([]);
  });

  test(`${actor} confirms deactivation using its own endpoint and refreshes the saved status`, async ({ page }) => {
    const fixture = await setup(page, actor);
    await page.goto(fixture.path);
    const card = page.getByRole('article', { name: 'Tài khoản nhanvien', exact: true });
    await card.getByRole('button', { name: 'Chỉnh sửa trạng thái' }).click();
    const initialReads = fixture.reads.length;
    await card.getByLabel('Trạng thái hoạt động').selectOption('INACTIVE');
    await card.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    const confirmation = card.getByRole('group', { name: 'Xác nhận đổi trạng thái tài khoản' });
    await expect(confirmation).toBeFocused();
    await expect(confirmation).toContainText('không thể đăng nhập hoặc tiếp tục sử dụng phiên đăng nhập hiện tại');
    expect(fixture.writes).toHaveLength(0);
    await confirmation.getByRole('button', { name: 'Quay lại chỉnh sửa' }).click();
    await expect(card.getByLabel('Trạng thái hoạt động')).toBeFocused();
    await card.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await card.getByRole('button', { name: 'Xác nhận lưu' }).click();
    await expect(card.locator('.status-badge')).toHaveText('Tạm khóa');
    await expect(card.getByRole('form')).toHaveCount(0);
    await expect(page.locator('.feedback.success')).toContainText('thành công');
    expect(fixture.writes).toEqual([{ path: actor === 'ADMIN' ? `/api/users/${staffId}/status` : `/api/users/staff/${staffId}/status`, body: { status: 'INACTIVE' }, authorization: 'Bearer user-management-test-token' }]);
    expect(fixture.reads.length).toBeGreaterThan(initialReads);
    expect(fixture.reads.every(path => path === (actor === 'ADMIN' ? '/api/users?page=1' : '/api/users/staff?page=1'))).toBe(true);
  });

  test(`${actor} can reactivate an inactive account`, async ({ page }) => {
    const fixture = await setup(page, actor, 'INACTIVE');
    await page.goto(fixture.path);
    const card = page.getByRole('article', { name: 'Tài khoản nhanvien', exact: true });
    await expect(card.locator('.status-badge')).toHaveText('Tạm khóa');
    await card.getByRole('button', { name: 'Chỉnh sửa trạng thái' }).click();
    await card.getByLabel('Trạng thái hoạt động').selectOption('ACTIVE');
    await card.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await expect(card.getByRole('group', { name: 'Xác nhận đổi trạng thái tài khoản' })).toContainText('được mở lại');
    await card.getByRole('button', { name: 'Xác nhận lưu' }).click();
    await expect(card.locator('.status-badge')).toHaveText('Đang hoạt động');
    expect(fixture.writes[0]?.body).toEqual({ status: 'ACTIVE' });
  });

  for (const status of [403, 404, 500]) {
    test(`${actor} status error ${status} preserves the draft without success or automatic retry`, async ({ page }) => {
      const fixture = await setup(page, actor);
      let writes = 0;
      await page.route('**/api/users/**/status', route => { writes++; return route.fulfill({ status, json: { message: `Không thể cập nhật: ${status}` } }); });
      await page.goto(fixture.path);
      const card = page.getByRole('article', { name: 'Tài khoản nhanvien', exact: true });
      await card.getByRole('button', { name: 'Chỉnh sửa trạng thái' }).click();
      await card.getByLabel('Trạng thái hoạt động').selectOption('INACTIVE');
      await card.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
      await card.getByRole('button', { name: 'Xác nhận lưu' }).click();
      await expect(card.getByRole('alert')).toContainText(status === 500 ? 'Chưa xác định được kết quả' : `Không thể cập nhật: ${status}`);
      await expect(card.getByLabel('Trạng thái hoạt động')).toHaveValue('INACTIVE');
      await expect(card.locator('.status-badge')).toHaveText('Đang hoạt động');
      await expect(page.locator('.feedback.success')).toHaveCount(0);
      expect(writes).toBe(1);
    });
  }

  test(`${actor} prevents duplicate submissions while a status update is pending`, async ({ page }) => {
    const fixture = await setup(page, actor);
    let release: () => void = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    let writes = 0;
    await page.route('**/api/users/**/status', async route => { writes++; await gate; await route.fulfill({ contentType: 'text/plain', body: 'Đã cập nhật' }); });
    try {
      await page.goto(fixture.path);
      const card = page.getByRole('article', { name: 'Tài khoản nhanvien', exact: true });
      await card.getByRole('button', { name: 'Chỉnh sửa trạng thái' }).click();
      await card.getByLabel('Trạng thái hoạt động').selectOption('INACTIVE');
      await card.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
      await card.getByRole('button', { name: 'Xác nhận lưu' }).click();
      const pending = card.getByRole('button', { name: 'Đang lưu…', exact: true });
      await expect(pending).toBeDisabled();
      await expect(card.getByRole('button', { name: 'Hủy chỉnh sửa' })).toBeDisabled();
      await expect(card.getByLabel('Trạng thái hoạt động')).toBeDisabled();
      await pending.evaluate(button => { if (button instanceof HTMLButtonElement) button.click(); });
      expect(writes).toBe(1);
      release();
      await expect(page.locator('.feedback.success')).toContainText('Đã cập nhật');
    } finally { release(); }
  });

  test(`${actor} removes private management content on a status API 401`, async ({ page }) => {
    const fixture = await setup(page, actor);
    await page.route('**/api/users/**/status', route => route.fulfill({ status: 401, json: { message: 'Tài khoản không hoạt động' } }));
    await page.goto(fixture.path);
    const card = page.getByRole('article', { name: 'Tài khoản nhanvien', exact: true });
    await card.getByRole('button', { name: 'Chỉnh sửa trạng thái' }).click();
    await card.getByLabel('Trạng thái hoạt động').selectOption('INACTIVE');
    await card.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await card.getByRole('button', { name: 'Xác nhận lưu' }).click();
    await expect(page.getByRole('article')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Đăng nhập để tiếp tục' })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
  });

  for (const width of [320, 768, 1440]) {
    test(`${actor} status editor and confirmation fit ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 1000 });
      const fixture = await setup(page, actor);
      fixture.target.fullName = 'Nhân viên với họ và tên dài để kiểm tra giao diện';
      fixture.target.email = `${'long'.repeat(15)}@example.com`;
      await page.goto(fixture.path);
      const card = page.getByRole('article', { name: 'Tài khoản nhanvien', exact: true });
      await card.getByRole('button', { name: 'Chỉnh sửa trạng thái' }).click();
      await card.getByLabel('Trạng thái hoạt động').selectOption('INACTIVE');
      await card.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
      await expect(card.getByRole('group', { name: 'Xác nhận đổi trạng thái tài khoản' })).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const bounds = await card.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds?.x).toBeGreaterThanOrEqual(0);
      expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: testInfo.outputPath('user-status-page.png'), fullPage: true });
      await card.getByRole('button', { name: 'Hủy chỉnh sửa' }).click();
      await expect(card.getByRole('button', { name: 'Chỉnh sửa trạng thái' })).toBeFocused();
      expect(fixture.writes).toHaveLength(0);
    });
  }
}

test('ADMIN sees all roles and the active administration sidebar entry', async ({ page }) => {
  await setup(page, 'ADMIN');
  await page.goto(adminPath);
  await expect(page.getByRole('article')).toHaveCount(4);
  await expect(page.getByRole('article', { name: 'Tài khoản khachhang', exact: true })).toContainText('Khách hàng');
  await expect(page.getByRole('article', { name: 'Tài khoản quanly', exact: true })).toContainText('Quản lý khách sạn');
  await expect(page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Quản lý người dùng', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveTitle('Quản lý người dùng · Lá Stay');
});

test('ADMIN explicitly confirms self-deactivation and its session ends after success', async ({ page }) => {
  const fixture = await setup(page, 'ADMIN');
  await page.goto(adminPath);
  const card = page.getByRole('article', { name: 'Tài khoản admin', exact: true });
  await card.getByRole('button', { name: 'Chỉnh sửa trạng thái' }).click();
  await card.getByLabel('Trạng thái hoạt động').selectOption('INACTIVE');
  await card.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(card.getByRole('group', { name: 'Xác nhận đổi trạng thái tài khoản' })).toContainText('tài khoản của chính mình');
  expect(fixture.writes).toHaveLength(0);
  await card.getByRole('button', { name: 'Xác nhận lưu' }).click();
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Đăng nhập để tiếp tục' })).toBeVisible();
  expect(fixture.writes).toEqual([{ path: '/api/users/admin-user/status', body: { status: 'INACTIVE' }, authorization: 'Bearer user-management-test-token' }]);
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

test('ADMIN pagination, reload and Back preserve the user page without hotel scope', async ({ page }) => {
  const fixture = await setup(page, 'ADMIN');
  const reads: string[] = [];
  await page.route('**/api/users?*', route => { const url = new URL(route.request().url()); reads.push(url.search); return route.fulfill({ json: { users: fixture.users, total: 14 } }); });
  await page.goto(adminPath);
  await page.getByRole('link', { name: 'Trang sau', exact: true }).click();
  await expect(page).toHaveURL(`${adminPath}?page=2`);
  await expect(page.locator('.history-toolbar')).toContainText('14 tài khoản · Trang 2');
  await expect(page.getByRole('link', { name: 'Trang sau', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.history-toolbar')).toContainText('Trang 2');
  await page.goBack();
  await expect(page.locator('.history-toolbar')).toContainText('Trang 1');
  expect(reads.filter((query, index) => index === 0 || query !== reads[index - 1])).toEqual(['?page=1', '?page=2', '?page=1']);
  expect(reads.filter(query => query === '?page=2').length).toBeGreaterThanOrEqual(2);
});

test('ADMIN loading, failure, retry and empty pages have distinct states', async ({ page }) => {
  await setup(page, 'ADMIN');
  await page.route('**/api/users?*', route => route.fulfill({ status: 500, json: { message: 'Lỗi danh sách người dùng' } }));
  await page.goto(adminPath);
  await expect(page.getByRole('alert')).toContainText('Lỗi danh sách người dùng');
  await page.route('**/api/users?*', route => route.fulfill({ json: { users: [], total: 0 } }));
  await page.getByRole('button', { name: 'Thử lại người dùng' }).click();
  await expect(page.getByRole('heading', { name: 'Không có tài khoản ở trang này' })).toBeVisible();
  await expect(page.locator('.history-toolbar')).toContainText('0 tài khoản');
  await expect(page.getByRole('article')).toHaveCount(0);
});

for (const role of ['CUSTOMER', 'STAFF', 'MANAGER']) {
  test(`${role} cannot open ADMIN users or request its data`, async ({ page }) => {
    const fixture = await setup(page, 'ADMIN');
    await page.route('**/api/users/me', route => route.fulfill({ json: { ...manager, role } }));
    await page.goto(adminPath);
    await expect(page.getByRole('alert')).toContainText('dành cho ADMIN');
    await expect(page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Quản lý người dùng', exact: true })).toHaveCount(0);
    expect(fixture.reads).toHaveLength(0);
    expect(fixture.writes).toHaveLength(0);
  });
}

test('guests fetch no ADMIN users and return to the requested page after login', async ({ page }) => {
  const fixture = await setup(page, 'ADMIN', 'ACTIVE', false);
  await page.route('**/api/users?*', route => route.fulfill({ json: { users: [], total: 0 } }));
  await page.goto(`${adminPath}?page=2`);
  await expect(page.getByRole('heading', { name: 'Đăng nhập bằng tài khoản quản trị' })).toBeVisible();
  expect(fixture.reads).toHaveLength(0);
  await page.getByRole('link', { name: 'Đăng nhập để tiếp tục' }).click();
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill('admin');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(`${adminPath}?page=2`);
  await expect(page.getByRole('heading', { name: 'Không có tài khoản ở trang này' })).toBeVisible();
});

for (const [index, invalid] of [{ users: [employee, employee], total: 2 }, { users: [{ ...employee, role: 'OWNER' }], total: 1 }, { users: [{ ...employee, status: 'DISABLED' }], total: 1 }, { users: [employee], total: -1 }].entries()) {
  test(`ADMIN rejects invalid account data, case ${index + 1}`, async ({ page }) => {
    await setup(page, 'ADMIN');
    await page.route('**/api/users?*', route => route.fulfill({ json: invalid }));
    await page.goto(adminPath);
    await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
    await expect(page.getByRole('article')).toHaveCount(0);
  });
}
