import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const firstId = '00000000-0000-4000-8000-000000000001';
const secondId = '00000000-0000-4000-8000-000000000002';
const createdId = '00000000-0000-4000-8000-000000000003';
const hotel = { id: firstId, name: 'Khách sạn Hoa', city: 'Hà Nội', address: '12 Phố Thử Nghiệm', phone: '0901234567', description: 'Mô tả khách sạn', status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30 };
const secondHotel = { ...hotel, id: secondId, city: 'Đà Nẵng', address: '24 Đường Biển', status: 'INACTIVE' };
const admin = { id: 'admin-user', username: 'admin', fullName: 'Quản Trị Viên', email: 'admin@example.com', phone: null, role: 'ADMIN', status: 'ACTIVE', hotelId: null };
const listPath = '/quan-tri/khach-san';
const detailPath = `${listPath}/${firstId}`;
const usersPath = '/quan-tri/nguoi-dung';
const manager = { ...admin, id: 'manager-user', username: 'manager', role: 'MANAGER', hotelId: firstId };

async function setup(page: Page, role = 'ADMIN', authenticated = true) {
  const hotels = [{ ...hotel }, { ...secondHotel }];
  const users = [{ ...manager }, { ...manager, id: 'staff-user', username: 'staff', role: 'STAFF' }, { ...manager, id: 'other-manager', username: 'other', hotelId: secondId }];
  const reads: string[] = [];
  const writes: { path: string; body: unknown; token: string }[] = [];
  if (authenticated) await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'admin-test-token', expiresAt: Date.now() + 3_600_000 })));
  await page.route('**/api/**', route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === '/api/users/me') return route.fulfill({ json: { ...admin, role, hotelId: role === 'MANAGER' || role === 'STAFF' ? firstId : null } });
    if (path === '/api/auth/login') return route.fulfill({ json: { accessToken: 'admin-test-token', tokenType: 'Bearer', expiresIn: 1800 } });
    if (request.method() === 'GET') {
      reads.push(path + url.search);
      if (path === '/api/hotels' || path === '/api/hotels/filter') {
        const pageNumber = Number(url.searchParams.get('page') || 1);
        return route.fulfill({ json: hotels.slice((pageNumber - 1) * 10, pageNumber * 10) });
      }
      const target = hotels.find(item => path === `/api/hotels/${item.id}`);
      if (target) return route.fulfill({ json: { ...target, roomTypes: [] } });
      if (path === '/api/users') {
        const matching = users.filter(user => (!url.searchParams.has('role') || user.role === url.searchParams.get('role')) && (!url.searchParams.has('status') || user.status === url.searchParams.get('status')) && (!url.searchParams.has('hotelId') || user.hotelId === url.searchParams.get('hotelId')));
        return route.fulfill({ json: { users: matching, total: matching.length } });
      }
    } else {
      writes.push({ path, body: request.postDataJSON(), token: request.headers().authorization });
      if (path === '/api/hotels') {
        const input: typeof hotel = request.postDataJSON();
        const created = { ...input, id: createdId, status: 'ACTIVE' };
        hotels.push(created);
        return route.fulfill({ status: 201, json: created });
      }
      const target = hotels.find(item => path === `/api/hotels/${item.id}/status`);
      if (target) {
        const input: Partial<typeof hotel> = request.postDataJSON();
        Object.assign(target, input);
        return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật khách sạn thành công' });
      }
      if (path.endsWith('/managers')) return route.fulfill({ status: 201, contentType: 'text/plain', body: 'Tạo tài khoản quản lý thành công' });
    }
    return route.fulfill({ status: 404, json: { message: 'Endpoint không tồn tại' } });
  });
  return { hotels, users, reads, writes };
}

async function fillHotel(page: Page) {
  const form = page.getByRole('form', { name: 'Tạo khách sạn', exact: true });
  await form.getByLabel('Tên khách sạn', { exact: true }).fill(' Khách sạn mới ');
  await form.getByLabel('Thành phố', { exact: true }).fill(' Huế ');
  await form.getByLabel('Địa chỉ', { exact: true }).fill(' 10 Đường Mới ');
  await form.getByLabel('Điện thoại khách sạn').fill('0909876543');
  await form.getByLabel('Hủy miễn phí trước giờ nhận phòng (giờ)').fill('0');
  await form.getByLabel('Phí hủy sau hạn miễn phí (%)').fill('0');
  return form;
}

async function fillManager(page: Page) {
  const form = page.getByRole('form', { name: 'Tạo quản lý', exact: true });
  await form.getByLabel('Tên đăng nhập quản lý').fill(' newmanager ');
  await form.getByLabel('Họ và tên quản lý').fill(' Quản Lý Mới ');
  await form.getByLabel('Email quản lý').fill('newmanager@example.com');
  await form.getByLabel('Mật khẩu quản lý', { exact: true }).fill('manager-password-123');
  await form.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('manager-password-123');
  return form;
}

for (const path of [listPath, detailPath]) {
  test(`guests resume the requested admin route after login: ${path}`, async ({ page }) => {
    const fixture = await setup(page, 'ADMIN', false);
    await page.goto(path);
    await expect(page.getByRole('link', { name: 'Đăng nhập để tiếp tục' })).toBeVisible();
    expect(fixture.reads).toEqual([]);
    await page.getByRole('link', { name: 'Đăng nhập để tiếp tục' }).click();
    await page.getByLabel('Tên đăng nhập', { exact: true }).fill('admin');
    await page.getByLabel('Mật khẩu', { exact: true }).fill('password123');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('button', { name: path === listPath ? 'Tạo khách sạn mới' : 'Thêm quản lý khách sạn' })).toBeVisible();
  });
  for (const role of ['CUSTOMER', 'STAFF', 'MANAGER']) {
    test(`${role} cannot fetch or mutate the admin hotel route ${path}`, async ({ page }) => {
      const fixture = await setup(page, role);
      await page.goto(path);
      await expect(page.getByRole('alert')).toContainText('dành cho ADMIN');
      await expect(page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Quản lý khách sạn', exact: true })).toHaveCount(0);
      expect(fixture.reads).toEqual([]);
      expect(fixture.writes).toEqual([]);
    });
  }
}

test('admin catalog distinguishes same-name hotels and opens the selected hotel by ID', async ({ page }) => {
  await setup(page);
  await page.goto(listPath);
  await expect(page.getByRole('article')).toHaveCount(2);
  const card = page.getByRole('article', { name: 'Khách sạn Khách sạn Hoa – Đà Nẵng', exact: true });
  await expect(card).toContainText('24 Đường Biển');
  await expect(card).toContainText('Tạm ngưng');
  await card.getByRole('link', { name: 'Quản trị khách sạn' }).click();
  await expect(page).toHaveURL(`${listPath}/${secondId}`);
  await expect(page.getByRole('main')).toContainText('24 Đường Biển');
  await expect(page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Quản lý khách sạn', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('hotel search preserves pagination and supports reload and Back without inventing a total', async ({ page }) => {
  const fixture = await setup(page);
  await page.route('**/api/hotels/filter?*', route => {
    const url = new URL(route.request().url()); fixture.reads.push(url.pathname + url.search);
    return route.fulfill({ json: Number(url.searchParams.get('page')) === 1 ? Array.from({ length: 10 }, (_, index) => ({ ...hotel, id: `00000000-0000-4000-8000-${String(index + 10).padStart(12, '0')}` })) : [] });
  });
  await page.goto(listPath);
  await page.getByLabel('Tìm theo tên, thành phố hoặc địa chỉ').fill('Hà Nội');
  await page.getByRole('form', { name: 'Tìm khách sạn quản trị' }).getByRole('button', { name: 'Tìm khách sạn', exact: true }).click();
  await page.getByRole('link', { name: 'Trang sau', exact: true }).click();
  await expect(page).toHaveURL(/page=2&q=/);
  await expect(page.getByRole('heading', { name: 'Không có khách sạn ở trang này' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Tìm theo tên, thành phố hoặc địa chỉ')).toHaveValue('Hà Nội');
  await page.goBack();
  await expect(page.getByRole('article')).toHaveCount(10);
  expect(fixture.reads.some(value => value.includes('page=2&name=H%C3%A0+N%E1%BB%99i&city=H%C3%A0+N%E1%BB%99i&address=H%C3%A0+N%E1%BB%99i'))).toBe(true);
});

test('creating a hotel submits only allowed fields, preserves zero and null and exposes its real ID', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto(listPath);
  await page.getByRole('button', { name: 'Tạo khách sạn mới' }).click();
  const form = await fillHotel(page);
  await form.getByRole('button', { name: 'Tạo khách sạn', exact: true }).click();
  await expect(page.locator('.feedback.success')).toContainText('Đã tạo khách sạn Khách sạn mới');
  expect(fixture.writes).toEqual([{ path: '/api/hotels', body: { name: 'Khách sạn mới', city: 'Huế', address: '10 Đường Mới', phone: '0909876543', description: null, freeCancellationHours: 0, cancellationFeePercent: 0 }, token: 'Bearer admin-test-token' }]);
  await expect(form).toHaveCount(0);
  await expect(page.locator('.feedback.success')).toBeFocused();
  await page.getByRole('link', { name: 'Mở khách sạn vừa tạo và thêm quản lý' }).click();
  await expect(page).toHaveURL(`${listPath}/${createdId}`);
  await expect(page.getByRole('main')).toContainText('Khách sạn mới');
});

test('hotel creation validates required fields and policy values; cancel restores focus', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto(listPath);
  const trigger = page.getByRole('button', { name: 'Tạo khách sạn mới' });
  await trigger.click();
  await page.getByRole('button', { name: 'Tạo khách sạn', exact: true }).click();
  await expect(page.getByLabel('Tên khách sạn', { exact: true })).toBeFocused();
  const form = await fillHotel(page);
  await form.getByLabel('Hủy miễn phí trước giờ nhận phòng (giờ)').fill('-1');
  await form.getByLabel('Phí hủy sau hạn miễn phí (%)').fill('100.5');
  await form.getByRole('button', { name: 'Tạo khách sạn', exact: true }).click();
  await expect(form.getByText('Số giờ phải là số nguyên từ 0 đến 2147483647.')).toBeVisible();
  await expect(form.getByText('Phần trăm phí hủy phải là số nguyên từ 0 đến 100.')).toBeVisible();
  await form.getByRole('button', { name: 'Hủy tạo khách sạn' }).click();
  await expect(trigger).toBeFocused();
  expect(fixture.writes).toEqual([]);
});

for (const status of [403, 409, 500]) {
  test(`hotel create error ${status} retains draft and sends no automatic retry`, async ({ page }) => {
    await setup(page);
    let writes = 0;
    await page.route('**/api/hotels', route => { if (route.request().method() === 'GET') return route.fallback(); writes++; return route.fulfill({ status, json: { message: 'Không tạo được khách sạn' } }); });
    await page.goto(listPath);
    await page.getByRole('button', { name: 'Tạo khách sạn mới' }).click();
    const form = await fillHotel(page);
    await form.getByRole('button', { name: 'Tạo khách sạn', exact: true }).click();
    await expect(form.getByRole('alert')).toContainText(status === 500 ? 'Chưa xác định được kết quả' : 'Không tạo được khách sạn');
    await expect(form.getByLabel('Tên khách sạn', { exact: true })).toHaveValue(' Khách sạn mới ');
    expect(writes).toBe(1);
    await expect(page.getByRole('link', { name: 'Mở khách sạn vừa tạo và thêm quản lý' })).toHaveCount(0);
  });
}

test('hotel status update requires confirmation, sends only changes to the selected hotel and refreshes', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto(`${listPath}/${secondId}?hotelId=${firstId}`);
  await page.getByRole('button', { name: 'Chỉnh sửa khách sạn', exact: true }).click();
  const form = page.getByRole('form', { name: 'Chỉnh sửa khách sạn' });
  await form.getByLabel('Trạng thái khách sạn').selectOption('ACTIVE');
  await form.getByLabel('Mô tả khách sạn').fill('');
  await form.getByLabel('Phí hủy trong cấu hình (%)').fill('0');
  await form.getByRole('button', { name: 'Lưu thông tin khách sạn' }).click();
  await expect(page.getByRole('group', { name: 'Xác nhận đổi trạng thái khách sạn' })).toBeVisible();
  expect(fixture.writes).toEqual([]);
  await form.getByRole('button', { name: 'Xác nhận lưu' }).click();
  await expect(page.locator('.feedback.success')).toContainText('Cập nhật khách sạn thành công');
  expect(fixture.writes).toEqual([{ path: `/api/hotels/${secondId}/status`, body: { description: null, status: 'ACTIVE', cancellationFeePercent: 0 }, token: 'Bearer admin-test-token' }]);
  await expect(page.getByRole('main')).toContainText('24 Đường Biển');
});

test('manager creation uses the hotel from the route and never submits confirmation, hotelId or role', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto(`${listPath}/${secondId}?hotelId=${firstId}`);
  await page.getByRole('button', { name: 'Thêm quản lý khách sạn' }).click();
  const form = await fillManager(page);
  await expect(form).toContainText('Đà Nẵng · 24 Đường Biển');
  await form.getByRole('button', { name: 'Tạo tài khoản MANAGER' }).click();
  await expect(page.locator('.feedback.success')).toContainText('Tạo tài khoản quản lý thành công');
  expect(fixture.writes).toEqual([{ path: `/api/hotels/${secondId}/managers`, body: { username: 'newmanager', fullName: 'Quản Lý Mới', email: 'newmanager@example.com', password: 'manager-password-123' }, token: 'Bearer admin-test-token' }]);
  await page.getByRole('button', { name: 'Thêm quản lý khách sạn' }).click();
  await expect(page.getByLabel('Mật khẩu quản lý', { exact: true })).toHaveValue('');
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }))).not.toContain('manager-password-123');
});

test('manager validation and duplicate credentials retain the draft for a corrected retry', async ({ page }) => {
  await setup(page);
  let writes = 0;
  await page.route('**/api/hotels/*/managers', route => ++writes === 1 ? route.fulfill({ status: 409, json: { message: 'Username đã tồn tại' } }) : route.fulfill({ contentType: 'text/plain', body: 'Tạo quản lý thành công' }));
  await page.goto(detailPath);
  await page.getByRole('button', { name: 'Thêm quản lý khách sạn' }).click();
  const form = await fillManager(page);
  await form.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('khongkhop');
  await form.getByRole('button', { name: 'Tạo tài khoản MANAGER' }).click();
  await expect(form.getByText('Mật khẩu nhập lại chưa khớp.')).toBeVisible();
  expect(writes).toBe(0);
  await form.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('manager-password-123');
  await form.getByRole('button', { name: 'Tạo tài khoản MANAGER' }).click();
  await expect(form.getByRole('alert')).toContainText('Username đã tồn tại');
  await expect(form.getByLabel('Mật khẩu quản lý', { exact: true })).toHaveValue('manager-password-123');
  await form.getByLabel('Tên đăng nhập quản lý').fill('correctedmanager');
  await form.getByRole('button', { name: 'Tạo tài khoản MANAGER' }).click();
  await expect(page.locator('.feedback.success')).toContainText('Tạo quản lý thành công');
  expect(writes).toBe(2);
});

test('changing hotel ID discards the previous manager draft and never creates in the old hotel', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto(detailPath);
  await page.getByRole('button', { name: 'Thêm quản lý khách sạn' }).click();
  await fillManager(page);
  await page.getByRole('link', { name: '← Danh sách khách sạn', exact: true }).click();
  await page.getByRole('article', { name: 'Khách sạn Khách sạn Hoa – Đà Nẵng', exact: true }).getByRole('link', { name: 'Quản trị khách sạn' }).click();
  await page.getByRole('button', { name: 'Thêm quản lý khách sạn' }).click();
  await expect(page.getByLabel('Tên đăng nhập quản lý')).toHaveValue('');
  await expect(page.getByRole('form', { name: 'Tạo quản lý' })).toContainText('Đà Nẵng');
  expect(fixture.writes).toEqual([]);
});

test('account links scope to the selected hotel and filters combine with role and status', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto(detailPath);
  await page.getByRole('link', { name: 'Xem các tài khoản MANAGER của khách sạn' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('article')).toContainText('manager');
  await expect(page.getByRole('form', { name: 'Lọc tài khoản' })).toContainText('Khách sạn Hoa · Hà Nội');
  await page.getByLabel('Trạng thái tài khoản', { exact: true }).selectOption('INACTIVE');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await expect(page.getByRole('heading', { name: 'Không có tài khoản ở trang này' })).toBeVisible();
  expect(fixture.reads).toContain(`/api/users?page=1&role=MANAGER&status=INACTIVE&hotelId=${firstId}`);
  await page.getByRole('button', { name: 'Bỏ lọc khách sạn' }).click();
  await expect(page).toHaveURL(`${usersPath}?page=1&role=MANAGER&status=INACTIVE`);
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
  await expect(page.getByRole('article')).toHaveCount(3);
});

for (const invalid of ['role=OWNER', 'status=DISABLED', 'hotelId=invalid']) {
  test(`invalid account filters request no user data and can be cleared: ${invalid}`, async ({ page }) => {
    const fixture = await setup(page);
    await page.goto(`${usersPath}?${invalid}`);
    await expect(page.getByRole('alert')).toContainText('không hợp lệ');
    expect(fixture.reads).toEqual([]);
    await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
    await expect(page.getByRole('article')).toHaveCount(3);
  });
}

test('user pagination, reload and Back retain all applied filters', async ({ page }) => {
  const fixture = await setup(page);
  await page.route('**/api/users?*', route => { const url = new URL(route.request().url()); fixture.reads.push(url.pathname + url.search); return route.fulfill({ json: { users: [manager], total: 11 } }); });
  await page.goto(`${usersPath}?role=MANAGER&status=ACTIVE&hotelId=${firstId}`);
  await page.getByRole('link', { name: 'Trang sau', exact: true }).click();
  await expect(page).toHaveURL(`${usersPath}?page=2&role=MANAGER&status=ACTIVE&hotelId=${firstId}`);
  await page.reload();
  await expect(page.locator('.history-toolbar')).toContainText('Trang 2');
  await page.goBack();
  await expect(page.getByLabel('Vai trò tài khoản')).toHaveValue('MANAGER');
  expect(fixture.reads).toContain(`/api/users?page=2&role=MANAGER&status=ACTIVE&hotelId=${firstId}`);
});

test('foreign user data is rejected when a hotel filter is applied', async ({ page }) => {
  await setup(page);
  await page.route('**/api/users?*', route => route.fulfill({ json: { users: [{ ...manager, hotelId: secondId }], total: 1 } }));
  await page.goto(`${usersPath}?hotelId=${firstId}`);
  await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
  await expect(page.getByRole('article')).toHaveCount(0);
});

for (const kind of ['missing', 'foreign', 'invalid']) {
  test(`hotel detail ${kind} blocks edit and creation with a recoverable message`, async ({ page }) => {
    const fixture = await setup(page);
    if (kind !== 'invalid') await page.route(`**/api/hotels/${firstId}`, route => kind === 'missing' ? route.fulfill({ status: 404, json: { message: 'Không tìm thấy khách sạn' } }) : route.fulfill({ json: secondHotel }));
    await page.goto(kind === 'invalid' ? `${listPath}/invalid` : detailPath);
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thêm quản lý khách sạn' })).toHaveCount(0);
    expect(fixture.writes).toEqual([]);
  });
}

test('expired session during manager creation removes the private form', async ({ page }) => {
  await setup(page);
  await page.route('**/api/hotels/*/managers', route => route.fulfill({ status: 401, json: { message: 'Phiên hết hạn' } }));
  await page.goto(detailPath);
  await page.getByRole('button', { name: 'Thêm quản lý khách sạn' }).click();
  const form = await fillManager(page);
  await form.getByRole('button', { name: 'Tạo tài khoản MANAGER' }).click();
  await expect(page.getByRole('link', { name: 'Đăng nhập để tiếp tục' })).toBeVisible();
  await expect(form).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

for (const operation of ['hotel', 'manager']) {
  test(`pending ${operation} creation prevents duplicate POST requests`, async ({ page }) => {
    await setup(page);
    let writes = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(operation === 'hotel' ? '**/api/hotels' : '**/api/hotels/*/managers', async route => {
      if (route.request().method() !== 'POST') return route.fallback();
      writes++;
      const input: typeof hotel = route.request().postDataJSON();
      await gate;
      return operation === 'hotel' ? route.fulfill({ status: 201, json: { ...input, id: createdId, status: 'ACTIVE' } }) : route.fulfill({ contentType: 'text/plain', body: 'Tạo quản lý thành công' });
    });
    await page.goto(operation === 'hotel' ? listPath : detailPath);
    await page.getByRole('button', { name: operation === 'hotel' ? 'Tạo khách sạn mới' : 'Thêm quản lý khách sạn' }).click();
    const form = operation === 'hotel' ? await fillHotel(page) : await fillManager(page);
    await form.getByRole('button', { name: operation === 'hotel' ? 'Tạo khách sạn' : 'Tạo tài khoản MANAGER', exact: true }).click();
    await expect(form).toHaveAttribute('aria-busy', 'true');
    await form.evaluate(element => { if (element instanceof HTMLFormElement) { element.requestSubmit(); element.requestSubmit(); } });
    release();
    await expect(page.locator('.feedback.success')).toBeVisible();
    expect(writes).toBe(1);
  });
}

test('catalog loading, server failure and known empty response remain distinct with retry', async ({ page }) => {
  await setup(page);
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/hotels?*', async route => { await gate; return route.fulfill({ status: 500, json: { message: 'Không tải được danh sách' } }); });
  await page.goto(listPath);
  await expect(page.getByRole('status')).toContainText('Đang tải danh sách khách sạn');
  release();
  await expect(page.getByRole('alert')).toContainText('Không tải được danh sách');
  await page.route('**/api/hotels?*', route => route.fulfill({ status: 404, json: { message: 'Không có khách sạn nào ở trang này' } }));
  await page.getByRole('button', { name: 'Thử lại khách sạn' }).click();
  await expect(page.getByRole('heading', { name: 'Không có khách sạn ở trang này' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const [index, invalid] of [[hotel, hotel], [{ ...hotel, cancellationFeePercent: 101 }]].entries()) {
  test(`malformed hotel lists are rejected rather than shown as empty: ${index + 1}`, async ({ page }) => {
    await setup(page);
    await page.route('**/api/hotels?*', route => route.fulfill({ json: invalid }));
    await page.goto(listPath);
    await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
    await expect(page.getByRole('article')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Không có khách sạn ở trang này' })).toHaveCount(0);
  });
}

test('cancelling manager creation restores focus and discards the password without a POST', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto(detailPath);
  const trigger = page.getByRole('button', { name: 'Thêm quản lý khách sạn' });
  await trigger.click();
  const form = await fillManager(page);
  await form.getByRole('button', { name: 'Hủy tạo quản lý' }).click();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(page.getByLabel('Mật khẩu quản lý', { exact: true })).toHaveValue('');
  expect(fixture.writes).toEqual([]);
});

for (const width of [320, 375, 768, 1440]) {
  test(`admin catalog, creation and manager forms fit ${width}px and sidebar navigation works`, async ({ page }) => {
    const fixture = await setup(page);
    fixture.hotels[0].name = 'Khách sạn ' + 'A'.repeat(100);
    fixture.hotels[0].address = 'Địa chỉ ' + 'B'.repeat(180);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(listPath);
    await expect(page.getByRole('article')).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Tạo khách sạn mới' }).click();
    await fillHotel(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/admin-create-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Hủy tạo khách sạn' }).click();
    await page.getByRole('article').first().getByRole('link', { name: 'Quản trị khách sạn' }).click();
    await page.getByRole('button', { name: 'Thêm quản lý khách sạn' }).click();
    await fillManager(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/admin-manager-${width}.png`, fullPage: true });
    if (width < 1100) await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
    await page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Quản lý người dùng', exact: true }).click();
    await expect(page.getByRole('form', { name: 'Lọc tài khoản' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/admin-users-${width}.png`, fullPage: true });
  });
}
