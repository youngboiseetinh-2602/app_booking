import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotelId = '00000000-0000-4000-8000-000000000001';
const otherHotelId = '00000000-0000-4000-8000-000000000002';
const typeId = '10000000-0000-4000-8000-000000000001';
const newTypeId = '10000000-0000-4000-8000-000000000002';
const roomId = '20000000-0000-4000-8000-000000000001';
const hotelPath = '/quan-ly/khach-san';
const roomsPath = '/quan-ly/phong';
const selectedRoomsPath = `${roomsPath}?roomTypeId=${typeId}`;
const staffPath = '/quan-ly/nhan-vien';
const hotel = { id: hotelId, name: 'Khách sạn quản lý', city: 'Hà Nội', address: '12 Phố Kiểm Thử', phone: '0901234567', description: 'Mô tả đang có.', status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30 };
const manager = { id: 'manager-user', username: 'quanly', fullName: 'Nguyễn Quản Lý', email: 'manager@example.com', phone: null, role: 'MANAGER', status: 'ACTIVE', hotelId };
const employee = { ...manager, id: 'staff-user', username: 'nhanvien', fullName: 'Trần Nhân Viên', email: 'staff@example.com', role: 'STAFF' };
const type = { id: typeId, hotelId, name: 'Phòng đôi', description: 'Mô tả loại phòng', capacity: 2, pricePerHour: 50_000, isActive: true };
const room = { id: roomId, roomTypeId: typeId, name: 'Phòng 101', status: 'ACTIVE' };
const password = 'Staff-test-password123';

async function authenticate(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'manager-test-token', expiresAt: Date.now() + 3_600_000 })));
}

async function fillStaff(page: Page): Promise<void> {
  const form = page.getByRole('form', { name: 'Tạo nhân viên', exact: true });
  await form.getByLabel('Tên đăng nhập nhân viên', { exact: true }).fill('newstaff');
  await form.getByLabel('Họ và tên nhân viên', { exact: true }).fill('Nhân viên mới');
  await form.getByLabel('Email nhân viên', { exact: true }).fill('newstaff@example.com');
  await form.getByLabel('Mật khẩu nhân viên', { exact: true }).fill(password);
  await form.getByLabel('Nhập lại mật khẩu', { exact: true }).fill(password);
}

async function fillType(page: Page): Promise<void> {
  const form = page.getByRole('form', { name: 'Tạo loại phòng', exact: true });
  await form.getByLabel('Tên loại phòng', { exact: true }).fill('Phòng mới');
  await form.getByLabel('Sức chứa tối đa', { exact: true }).fill('3');
  await form.getByLabel('Giá theo giờ (VND)', { exact: true }).fill('0');
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === '/api/users/me') return route.fulfill({ json: manager });
    if (path === '/api/auth/login') return route.fulfill({ json: { accessToken: 'manager-test-token', tokenType: 'Bearer', expiresIn: 1800 } });
    if (path === `/api/hotels/${hotelId}`) return route.fulfill({ json: { ...hotel, roomTypes: [type] } });
    if (path === `/api/hotels/${hotelId}/status`) return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật thông tin khách sạn thành công' });
    if (path === `/api/hotels/${hotelId}/room-types`) return route.fulfill({ json: [type] });
    if (path === '/api/room-types' && method === 'POST') return route.fulfill({ status: 201, json: { ...type, id: newTypeId, ...route.request().postDataJSON() } });
    if (path === `/api/room-types/${typeId}` && method === 'PATCH') return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật thông tin loại phòng thành công' });
    if (path === `/api/room-types/${typeId}`) return route.fulfill({ json: { ...type, rooms: [room] } });
    if (path === `/api/room-types/${newTypeId}`) return route.fulfill({ json: { ...type, id: newTypeId, name: 'Phòng mới', capacity: 3, pricePerHour: 0, rooms: [] } });
    if (path === `/api/room-types/${typeId}/rooms`) {
      const names: { name: string }[] = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: names.map((entry, index) => ({ ...room, id: `new-room-${index}`, name: entry.name })) });
    }
    if (path === `/api/rooms/${roomId}/status`) return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật thông tin phòng thành công' });
    if (path === '/api/users/staff' && method === 'GET') return route.fulfill({ json: { users: [employee], total: new URL(route.request().url()).searchParams.get('page') === '2' ? 11 : 1 } });
    if (path === '/api/users/staff' && method === 'POST') return route.fulfill({ status: 201, contentType: 'text/plain', body: 'Thêm staff thành công' });
    return route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } });
  });
});

test('guests do not fetch manager data and return to the same page after login', async ({ page }) => {
  let calls = 0;
  page.on('request', request => { if (request.url().includes('/api/') && !request.url().includes('/auth/login') && !request.url().includes('/users/me')) calls++; });
  await page.goto(`${staffPath}?page=2`);
  await expect(page.getByRole('heading', { name: 'Đăng nhập bằng tài khoản quản lý' })).toBeVisible();
  expect(calls).toBe(0);
  await page.getByRole('link', { name: 'Đăng nhập để tiếp tục' }).click();
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill('quanly');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(`${staffPath}?page=2`);
  await expect(page.getByRole('article')).toContainText(employee.fullName);
});

for (const role of ['CUSTOMER', 'STAFF', 'ADMIN']) {
  test(`${role} has no manager menu and cannot open manager routes directly`, async ({ page }) => {
    await authenticate(page);
    await page.route('**/api/users/me', route => route.fulfill({ json: { ...manager, role } }));
    let calls = 0;
    page.on('request', request => { if (request.url().includes('/api/') && !request.url().includes('/users/me')) calls++; });
    for (const path of [hotelPath, roomsPath, staffPath]) {
      await page.goto(path);
      await expect(page.getByRole('alert')).toContainText('dành cho MANAGER');
      await expect(page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Khách sạn của tôi', exact: true })).toHaveCount(0);
    }
    expect(calls).toBe(0);
  });
}

test('a manager without an assigned hotel cannot load any manager data', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/users/me', route => route.fulfill({ json: { ...manager, hotelId: null } }));
  let calls = 0;
  page.on('request', request => { if (request.url().includes('/api/') && !request.url().includes('/users/me')) calls++; });
  await page.goto(hotelPath);
  await expect(page.getByRole('alert')).toContainText('chưa được phân công khách sạn');
  expect(calls).toBe(0);
});

test('hotel context is assigned by the profile and current fee rules are clearly described', async ({ page }) => {
  await authenticate(page);
  await page.goto(`${hotelPath}?hotelId=${otherHotelId}`);
  await expect(page.locator('.staff-hotel-context')).toContainText(hotel.name);
  await expect(page.getByText('Chính sách hủy hiện áp dụng:', { exact: false })).toContainText('trước giờ nhận phòng ít nhất 24 giờ');
  await expect(page.getByText('Chính sách hủy hiện áp dụng:', { exact: false })).toContainText('phí hủy là 30%');
  await expect(page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Khách sạn của tôi', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('navigation', { name: 'Công việc quản lý' }).getByRole('link', { name: 'Nhân viên khách sạn', exact: true }).click();
  await expect(page).toHaveURL(staffPath);
  await expect(page.getByRole('article')).toContainText(employee.fullName);
});

test('mismatched hotel context fails before staff data is requested', async ({ page }) => {
  await authenticate(page);
  await page.route(`**/api/hotels/${hotelId}`, route => route.fulfill({ json: { ...hotel, id: otherHotelId } }));
  let calls = 0;
  page.on('request', request => { if (request.url().includes('/users/staff')) calls++; });
  await page.goto(staffPath);
  await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
  expect(calls).toBe(0);
});

test('hotel edits send only changed fields, preserve null and zero, and refresh the context', async ({ page }) => {
  await authenticate(page);
  let current = { ...hotel, description: hotel.description as string | null };
  await page.route(`**/api/hotels/${hotelId}`, route => route.fulfill({ json: { ...current, roomTypes: [type] } }));
  await page.route(`**/api/hotels/${hotelId}/status`, route => {
    expect(route.request().headers().authorization).toBe('Bearer manager-test-token');
    expect(route.request().postDataJSON()).toEqual({ name: 'Tên khách sạn mới', description: null, freeCancellationHours: 0, cancellationFeePercent: 0 });
    current = { ...current, name: 'Tên khách sạn mới', description: null, freeCancellationHours: 0, cancellationFeePercent: 0 };
    return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật thông tin khách sạn thành công' });
  });
  await page.goto(hotelPath);
  await page.getByRole('button', { name: 'Chỉnh sửa khách sạn', exact: true }).click();
  const form = page.getByRole('form', { name: 'Chỉnh sửa khách sạn', exact: true });
  await expect(form.getByRole('button', { name: 'Lưu thông tin khách sạn' })).toBeDisabled();
  await form.getByLabel('Tên khách sạn', { exact: true }).fill('  Tên khách sạn mới  ');
  await form.getByLabel('Mô tả khách sạn', { exact: true }).fill('');
  await form.getByLabel('Giờ hủy miễn phí trong cấu hình', { exact: true }).fill('0');
  await form.getByLabel('Phí hủy trong cấu hình (%)', { exact: true }).fill('0');
  await form.getByRole('button', { name: 'Lưu thông tin khách sạn' }).click();
  await expect(page.locator('.feedback[role="status"]')).toContainText('thành công');
  await expect(page.locator('.staff-hotel-context')).toContainText('Tên khách sạn mới');
  await expect(form).toHaveCount(0);
});

test('hotel validation blocks bad fields and cancelling edits restores focus without a PATCH', async ({ page }) => {
  await authenticate(page);
  let writes = 0;
  page.on('request', request => { if (request.method() === 'PATCH') writes++; });
  await page.goto(hotelPath);
  const edit = page.getByRole('button', { name: 'Chỉnh sửa khách sạn', exact: true });
  await edit.click();
  await page.getByLabel('Tên khách sạn', { exact: true }).fill('  ');
  await page.getByLabel('Phí hủy trong cấu hình (%)', { exact: true }).fill('101');
  await page.getByRole('button', { name: 'Lưu thông tin khách sạn' }).click();
  await expect(page.getByText('Vui lòng nhập tên khách sạn.')).toBeVisible();
  await expect(page.getByLabel('Tên khách sạn', { exact: true })).toBeFocused();
  await expect(page.getByText('Phần trăm phí hủy phải là số nguyên từ 0 đến 100.')).toBeVisible();
  await page.getByRole('button', { name: 'Hủy chỉnh sửa', exact: true }).click();
  await expect(edit).toBeFocused();
  expect(writes).toBe(0);
});

test('hotel status changes require confirmation before saving', async ({ page }) => {
  await authenticate(page);
  let status = 'ACTIVE';
  let writes = 0;
  await page.route(`**/api/hotels/${hotelId}`, route => route.fulfill({ json: { ...hotel, status } }));
  await page.route(`**/api/hotels/${hotelId}/status`, route => { writes++; expect(route.request().postDataJSON()).toEqual({ status: 'INACTIVE' }); status = 'INACTIVE'; return route.fulfill({ contentType: 'text/plain', body: 'Đã cập nhật' }); });
  await page.goto(hotelPath);
  await page.getByRole('button', { name: 'Chỉnh sửa khách sạn', exact: true }).click();
  await page.getByLabel('Trạng thái khách sạn', { exact: true }).selectOption('INACTIVE');
  await page.getByRole('button', { name: 'Lưu thông tin khách sạn' }).click();
  const group = page.getByRole('group', { name: 'Xác nhận đổi trạng thái khách sạn' });
  await expect(group).toBeFocused();
  await expect(group).toContainText('Các booking đã có vẫn được giữ nguyên');
  expect(writes).toBe(0);
  await group.getByRole('button', { name: 'Quay lại chỉnh sửa' }).click();
  await expect(page.getByLabel('Tên khách sạn', { exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Lưu thông tin khách sạn' }).click();
  await page.getByRole('button', { name: 'Xác nhận lưu' }).click();
  await expect(page.locator('.staff-hotel-context')).toContainText('Tạm ngưng hoạt động');
  expect(writes).toBe(1);
});

for (const status of [403, 404, 409]) {
  test(`hotel update error ${status} keeps the form draft`, async ({ page }) => {
    await authenticate(page);
    await page.route(`**/api/hotels/${hotelId}/status`, route => route.fulfill({ status, json: { message: `Không thể cập nhật: ${status}` } }));
    await page.goto(hotelPath);
    await page.getByRole('button', { name: 'Chỉnh sửa khách sạn', exact: true }).click();
    await page.getByLabel('Tên khách sạn', { exact: true }).fill('Bản nháp khách sạn');
    await page.getByRole('button', { name: 'Lưu thông tin khách sạn' }).click();
    await expect(page.getByRole('alert')).toContainText(`Không thể cập nhật: ${status}`);
    await expect(page.getByLabel('Tên khách sạn', { exact: true })).toHaveValue('Bản nháp khách sạn');
  });
}

test('room type creation sends context-free input with a zero hourly price and refreshes types', async ({ page }) => {
  await authenticate(page);
  let created = false;
  await page.route(`**/api/hotels/${hotelId}/room-types`, route => route.fulfill({ json: created ? [type, { ...type, id: newTypeId, name: 'Phòng mới', capacity: 3, pricePerHour: 0 }] : [type] }));
  await page.route('**/api/room-types', route => {
    expect(route.request().postDataJSON()).toEqual({ name: 'Phòng mới', description: null, capacity: 3, pricePerHour: 0 });
    expect(route.request().headers().authorization).toBe('Bearer manager-test-token');
    created = true;
    return route.fulfill({ status: 201, json: { ...type, id: newTypeId, name: 'Phòng mới', description: null, capacity: 3, pricePerHour: 0 } });
  });
  await page.goto(roomsPath);
  await page.getByRole('button', { name: 'Tạo loại phòng mới' }).click();
  await fillType(page);
  await page.getByRole('button', { name: 'Tạo loại phòng', exact: true }).click();
  await expect(page.locator('.feedback[role="status"]')).toContainText('Đã tạo loại phòng Phòng mới');
  await page.getByLabel('Loại phòng đang quản lý').selectOption(newTypeId);
  await expect(page.getByRole('heading', { name: 'Phòng mới', exact: true })).toBeVisible();
});

test('room type edits submit only changed values and require confirmation for false activity', async ({ page }) => {
  await authenticate(page);
  let current = { ...type, description: type.description as string | null };
  let writes = 0;
  await page.route(`**/api/hotels/${hotelId}/room-types`, route => route.fulfill({ json: [current] }));
  await page.route(`**/api/room-types/${typeId}`, route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { ...current, rooms: [room] } });
    writes++;
    expect(route.request().postDataJSON()).toEqual({ description: null, capacity: 4, pricePerHour: 0, isActive: false });
    current = { ...current, description: null, capacity: 4, pricePerHour: 0, isActive: false };
    return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật thông tin loại phòng thành công' });
  });
  await page.goto(selectedRoomsPath);
  await page.getByRole('button', { name: 'Chỉnh sửa loại phòng', exact: true }).click();
  const form = page.getByRole('form', { name: 'Chỉnh sửa loại phòng', exact: true });
  await expect(form.getByRole('button', { name: 'Lưu loại phòng' })).toBeDisabled();
  await form.getByLabel('Sức chứa tối đa', { exact: true }).fill('4');
  await form.getByLabel('Giá theo giờ (VND)', { exact: true }).fill('0');
  await form.getByLabel('Mô tả loại phòng', { exact: true }).fill('');
  await form.getByLabel('Trạng thái loại phòng', { exact: true }).selectOption('INACTIVE');
  await form.getByRole('button', { name: 'Lưu loại phòng' }).click();
  expect(writes).toBe(0);
  await page.getByRole('button', { name: 'Xác nhận lưu', exact: true }).click();
  await expect(page.locator('.feedback.success')).toContainText('Cập nhật thông tin loại phòng thành công');
  await expect(page.getByText('4 khách', { exact: true })).toBeVisible();
  expect(writes).toBe(1);
});

for (const [capacity, price] of [['0', '1'], ['1.5', '10'], ['2', '-1'], ['2', '2.5']]) {
  test(`room type validation blocks capacity ${capacity}, price ${price}`, async ({ page }) => {
    await authenticate(page);
    let writes = 0;
    page.on('request', request => { if (request.method() === 'POST') writes++; });
    await page.goto(roomsPath);
    await page.getByRole('button', { name: 'Tạo loại phòng mới' }).click();
    await fillType(page);
    await page.getByLabel('Sức chứa tối đa', { exact: true }).fill(capacity);
    await page.getByLabel('Giá theo giờ (VND)', { exact: true }).fill(price);
    await page.getByRole('button', { name: 'Tạo loại phòng', exact: true }).click();
    await expect(page.locator('.field-message')).toBeVisible();
    expect(writes).toBe(0);
  });
}

test('foreign roomTypeIds never load inventory or provide update controls', async ({ page }) => {
  await authenticate(page);
  let reads = 0;
  page.on('request', request => { if (request.url().includes('/api/room-types/')) reads++; });
  await page.goto(`${roomsPath}?roomTypeId=foreign-type`);
  await expect(page.getByRole('alert')).toContainText('không thuộc khách sạn');
  await expect(page.getByRole('button', { name: 'Thêm phòng', exact: true })).toHaveCount(0);
  expect(reads).toBe(0);
});

test('room type creation rejects a server response belonging to another hotel', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/room-types', route => route.fulfill({ status: 201, json: { ...type, hotelId: otherHotelId } }));
  await page.goto(roomsPath);
  await page.getByRole('button', { name: 'Tạo loại phòng mới' }).click();
  await fillType(page);
  await page.getByRole('button', { name: 'Tạo loại phòng', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Chưa xác định được kết quả');
  await expect(page.getByLabel('Tên loại phòng', { exact: true })).toHaveValue('Phòng mới');
});

test('room creation adds separate name fields and saves the list only on confirmation', async ({ page }) => {
  await authenticate(page);
  let created = false;
  await page.route(`**/api/room-types/${typeId}?*`, route => route.fulfill({ json: { ...type, rooms: created ? [room, { ...room, id: 'room-102', name: '102' }, { ...room, id: 'room-103', name: '103' }] : [room] } }));
  await page.route(`**/api/room-types/${typeId}/rooms`, route => {
    expect(route.request().postDataJSON()).toEqual([{ name: '102' }, { name: '103' }]);
    expect(route.request().headers().authorization).toBe('Bearer manager-test-token');
    created = true;
    return route.fulfill({ status: 201, json: [{ ...room, id: 'room-102', name: '102' }, { ...room, id: 'room-103', name: '103' }] });
  });
  await page.goto(selectedRoomsPath);
  await page.getByRole('button', { name: 'Thêm phòng', exact: true }).click();
  await expect(page.getByLabel('Tên phòng 1', { exact: true })).toBeFocused();
  await page.getByLabel('Tên phòng 1', { exact: true }).fill(' 102 ');
  await page.getByRole('button', { name: 'Tạo phòng', exact: true }).click();
  await expect(page.getByLabel('Tên phòng 2', { exact: true })).toBeFocused();
  await page.getByLabel('Tên phòng 2', { exact: true }).fill('103 ');
  await expect(page.getByLabel('Tên phòng 1', { exact: true })).toHaveValue(' 102 ');
  expect(created).toBe(false);
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(page.locator('.feedback.success')).toContainText('Đã tạo 2 phòng');
  await expect(page.locator('.staff-room-card')).toHaveCount(3);
});

for (const [index, names] of [[''], ['101', ' 101 '], ['A'.repeat(51)], ['101', '']].entries()) {
  test(`invalid batch room names make no request, case ${index + 1}`, async ({ page }) => {
    await authenticate(page);
    let writes = 0;
    page.on('request', request => { if (request.method() === 'POST') writes++; });
    await page.goto(selectedRoomsPath);
    await page.getByRole('button', { name: 'Thêm phòng', exact: true }).click();
    for (const [roomIndex, name] of names.entries()) {
      if (roomIndex > 0) await page.getByRole('button', { name: 'Tạo phòng', exact: true }).click();
      await page.getByLabel(`Tên phòng ${roomIndex + 1}`, { exact: true }).fill(name);
    }
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await expect(page.locator('.field-message').first()).toBeVisible();
    expect(writes).toBe(0);
  });
}

test('duplicate room conflicts retain the names for correction', async ({ page }) => {
  await authenticate(page);
  await page.route(`**/api/room-types/${typeId}/rooms`, route => route.fulfill({ status: 409, json: { message: 'Tên phòng đã tồn tại trong khách sạn' } }));
  await page.goto(selectedRoomsPath);
  await page.getByRole('button', { name: 'Thêm phòng', exact: true }).click();
  await page.getByLabel('Tên phòng 1', { exact: true }).fill('101');
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Tên phòng đã tồn tại');
  await expect(page.getByLabel('Tên phòng 1', { exact: true })).toHaveValue('101');
});

test('removing a room keeps other draft names and cancellation sends no request', async ({ page }) => {
  await authenticate(page);
  let writes = 0;
  page.on('request', request => { if (request.method() === 'POST') writes++; });
  await page.goto(selectedRoomsPath);
  const trigger = page.getByRole('button', { name: 'Thêm phòng', exact: true });
  await trigger.click();
  await expect(page.getByRole('button', { name: 'Xóa phòng 1 khỏi danh sách', exact: true })).toBeDisabled();
  await page.getByLabel('Tên phòng 1', { exact: true }).fill('201');
  await page.getByRole('button', { name: 'Tạo phòng', exact: true }).click();
  await page.getByLabel('Tên phòng 2', { exact: true }).fill('202');
  await page.getByRole('button', { name: 'Tạo phòng', exact: true }).click();
  await page.getByLabel('Tên phòng 3', { exact: true }).fill('203');
  await page.getByRole('button', { name: 'Xóa phòng 2 khỏi danh sách', exact: true }).click();
  await expect(page.getByLabel('Tên phòng 1', { exact: true })).toHaveValue('201');
  await expect(page.getByLabel('Tên phòng 2', { exact: true })).toHaveValue('203');
  await expect(page.getByLabel('Tên phòng 2', { exact: true })).toBeFocused();
  await expect(page.getByRole('list', { name: 'Danh sách phòng cần tạo' }).getByRole('listitem')).toHaveCount(2);
  await page.getByRole('button', { name: 'Hủy tạo phòng', exact: true }).click();
  await expect(page.getByRole('form', { name: 'Tạo phòng', exact: true })).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(writes).toBe(0);
});

test('shared room editing and pagination stay inside manager routes', async ({ page }) => {
  await authenticate(page);
  await page.route(`**/api/room-types/${typeId}?*`, route => route.fulfill({ json: { ...type, rooms: new URL(route.request().url()).searchParams.get('page') === '2' ? [] : Array.from({ length: 10 }, (_, index) => ({ ...room, id: `room-${index}`, name: `Phòng ${index}` })) } }));
  await page.goto(selectedRoomsPath);
  await page.getByRole('link', { name: 'Trang sau', exact: true }).click();
  await expect(page).toHaveURL(`${selectedRoomsPath}&page=2`);
  await expect(page.getByRole('heading', { name: 'Không có phòng ở trang này' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Loại phòng đang quản lý')).toHaveValue(typeId);
  await page.goBack();
  await expect(page.locator('.staff-room-card')).toHaveCount(10);
});

test('managers can update an existing room using the allowed partial API', async ({ page }) => {
  await authenticate(page);
  let name = room.name;
  await page.route(`**/api/room-types/${typeId}?*`, route => route.fulfill({ json: { ...type, rooms: [{ ...room, name }] } }));
  await page.route(`**/api/rooms/${roomId}/status`, route => { expect(route.request().postDataJSON()).toEqual({ name: 'Phòng đổi tên' }); name = 'Phòng đổi tên'; return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật thông tin phòng thành công' }); });
  await page.goto(selectedRoomsPath);
  await page.getByRole('button', { name: 'Cập nhật phòng', exact: true }).click();
  await page.getByLabel('Tên phòng', { exact: true }).fill('Phòng đổi tên');
  await page.getByRole('button', { name: 'Lưu thay đổi phòng' }).click();
  await expect(page.getByRole('heading', { name: 'Phòng đổi tên', exact: true })).toBeVisible();
});

test('staff list sends only page with token and keeps total, hotel scope, inactive staff and pagination', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/users/staff?*', route => {
    expect(route.request().headers().authorization).toBe('Bearer manager-test-token');
    const params = new URL(route.request().url()).searchParams;
    expect([...params.keys()]).toEqual(['page']);
    return route.fulfill({ json: { users: params.get('page') === '2' ? [{ ...employee, id: 'second', status: 'INACTIVE' }] : [employee], total: 11 } });
  });
  await page.goto(`${staffPath}?hotelId=${otherHotelId}`);
  await expect(page.locator('.history-toolbar')).toContainText('11 nhân viên');
  await expect(page.getByRole('article')).toContainText(employee.fullName);
  await page.getByRole('link', { name: 'Trang sau', exact: true }).click();
  await expect(page).toHaveURL(`${staffPath}?page=2`);
  await expect(page.getByRole('article')).toContainText('Tạm khóa');
  await expect(page.getByRole('link', { name: 'Trang sau', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('article')).toContainText('Tạm khóa');
  await page.goBack();
  await expect(page.getByRole('article')).toContainText('Đang hoạt động');
});

for (const [index, invalid] of [{ ...employee, hotelId: otherHotelId }, { ...employee, role: 'MANAGER' }].entries()) {
  test(`invalid employee scope is never displayed, case ${index + 1}`, async ({ page }) => {
    await authenticate(page);
    await page.route('**/api/users/staff?*', route => route.fulfill({ json: { users: [invalid], total: 1 } }));
    await page.goto(staffPath);
    await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
    await expect(page.getByRole('article')).toHaveCount(0);
  });
}

test('staff creation sends registration fields only, refreshes the list and clears the password form', async ({ page }) => {
  await authenticate(page);
  let created = false;
  await page.route('**/api/users/staff?*', route => route.fulfill({ json: { users: created ? [employee, { ...employee, id: 'newstaff-id', username: 'newstaff', fullName: 'Nhân viên mới', email: 'newstaff@example.com' }] : [employee], total: created ? 2 : 1 } }));
  await page.route('**/api/users/staff', route => {
    expect(route.request().postDataJSON()).toEqual({ username: 'newstaff', fullName: 'Nhân viên mới', email: 'newstaff@example.com', password });
    expect(route.request().headers().authorization).toBe('Bearer manager-test-token');
    created = true;
    return route.fulfill({ status: 201, contentType: 'text/plain', body: 'Thêm staff thành công' });
  });
  await page.goto(staffPath);
  await page.getByRole('button', { name: 'Tạo nhân viên mới' }).click();
  await fillStaff(page);
  await page.getByRole('button', { name: 'Tạo tài khoản STAFF' }).click();
  await expect(page.locator('.feedback.success')).toContainText('Thêm staff thành công');
  await expect(page.locator('.history-toolbar')).toContainText('2 nhân viên');
  await expect(page.getByRole('heading', { name: 'Nhân viên mới', exact: true })).toBeVisible();
  await expect(page.getByRole('form', { name: 'Tạo nhân viên', exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(password);
});

test('staff validation catches missing details and mismatched passwords; cancellation restores focus', async ({ page }) => {
  await authenticate(page);
  let writes = 0;
  page.on('request', request => { if (request.method() === 'POST') writes++; });
  await page.goto(staffPath);
  const button = page.getByRole('button', { name: 'Tạo nhân viên mới' });
  await button.click();
  await page.getByRole('button', { name: 'Tạo tài khoản STAFF' }).click();
  await expect(page.getByLabel('Tên đăng nhập nhân viên', { exact: true })).toBeFocused();
  await fillStaff(page);
  await page.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('khong-khop');
  await page.getByRole('button', { name: 'Tạo tài khoản STAFF' }).click();
  await expect(page.getByText('Mật khẩu nhập lại chưa khớp.')).toBeVisible();
  expect(writes).toBe(0);
  await page.getByRole('button', { name: 'Hủy tạo nhân viên' }).click();
  await expect(button).toBeFocused();
});

test('duplicate staff credentials keep the draft and allow a corrected retry', async ({ page }) => {
  await authenticate(page);
  let count = 0;
  await page.route('**/api/users/staff', route => { count++; return count === 1 ? route.fulfill({ status: 409, json: { message: 'Tên đăng nhập hoặc email đã tồn tại' } }) : route.fulfill({ status: 201, contentType: 'text/plain', body: 'Thêm staff thành công' }); });
  await page.goto(staffPath);
  await page.getByRole('button', { name: 'Tạo nhân viên mới' }).click();
  await fillStaff(page);
  await page.getByRole('button', { name: 'Tạo tài khoản STAFF' }).click();
  await expect(page.getByRole('alert')).toContainText('đã tồn tại');
  await expect(page.getByLabel('Email nhân viên', { exact: true })).toHaveValue('newstaff@example.com');
  await page.getByLabel('Email nhân viên', { exact: true }).fill('fixed@example.com');
  await page.getByRole('button', { name: 'Tạo tài khoản STAFF' }).click();
  await expect(page.locator('.feedback.success')).toContainText('thành công');
  expect(count).toBe(2);
});

test('pending manager mutations are not sent twice', async ({ page }) => {
  await authenticate(page);
  let writes = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/users/staff', async route => { writes++; await gate; return route.fulfill({ status: 201, contentType: 'text/plain', body: 'Thêm staff thành công' }); });
  await page.goto(staffPath);
  await page.getByRole('button', { name: 'Tạo nhân viên mới' }).click();
  await fillStaff(page);
  const form = page.getByRole('form', { name: 'Tạo nhân viên', exact: true });
  await form.getByRole('button', { name: 'Tạo tài khoản STAFF' }).click();
  await expect(form.getByRole('button', { name: 'Đang tạo…' })).toBeDisabled();
  await form.evaluate(element => element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(writes).toBe(1);
  release();
  await expect(page.locator('.feedback.success')).toContainText('thành công');
});

test('an uncertain manager POST retains the draft and does not automatically resubmit', async ({ page }) => {
  await authenticate(page);
  let writes = 0;
  await page.route('**/api/users/staff', route => { writes++; return route.abort('failed'); });
  await page.goto(staffPath);
  await page.getByRole('button', { name: 'Tạo nhân viên mới' }).click();
  await fillStaff(page);
  await page.getByRole('button', { name: 'Tạo tài khoản STAFF' }).click();
  await expect(page.getByRole('alert')).toContainText('Chưa xác định được kết quả');
  await expect(page.getByLabel('Tên đăng nhập nhân viên', { exact: true })).toHaveValue('newstaff');
  expect(writes).toBe(1);
});

test('empty staff data and API errors have distinct states with retry', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/users/staff?*', route => route.fulfill({ json: { users: [], total: 0 } }));
  await page.goto(staffPath);
  await expect(page.getByRole('heading', { name: 'Không có nhân viên ở trang này' })).toBeVisible();
  await page.route('**/api/users/staff?*', route => route.fulfill({ status: 503, json: { message: 'Máy chủ bận' } }));
  await page.getByRole('button', { name: 'Làm mới nhân viên' }).click();
  await expect(page.getByRole('alert')).toContainText('Máy chủ bận');
  await page.route('**/api/users/staff?*', route => route.fulfill({ json: { users: [employee], total: 1 } }));
  await page.getByRole('button', { name: 'Thử lại nhân viên' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
});

test('401 during staff creation removes private content and requires login again', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/users/staff', route => route.fulfill({ status: 401, json: { message: 'Phiên hết hạn' } }));
  await page.goto(staffPath);
  await page.getByRole('button', { name: 'Tạo nhân viên mới' }).click();
  await fillStaff(page);
  await page.getByRole('button', { name: 'Tạo tài khoản STAFF' }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập bằng tài khoản quản lý' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

for (const width of [320, 375, 768, 1440]) {
  test(`manager hotel, rooms and staff screens fit ${width}px and navigate via sidebar`, async ({ page }, testInfo) => {
    await authenticate(page);
    await page.setViewportSize({ width, height: 1000 });
    await page.route(`**/api/hotels/${hotelId}`, route => route.fulfill({ json: { ...hotel, name: 'Khách sạn nghỉ dưỡng ' + 'A'.repeat(100), address: 'Địa chỉ ' + 'B'.repeat(180) } }));
    await page.goto(hotelPath);
    await page.getByRole('button', { name: 'Chỉnh sửa khách sạn', exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`manager-hotel-${width}.png`), fullPage: true });
    if (width < 1100) await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
    await page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Loại phòng & phòng', exact: true }).click();
    await page.getByLabel('Loại phòng đang quản lý').selectOption(typeId);
    await page.getByRole('button', { name: 'Chỉnh sửa loại phòng', exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`manager-rooms-${width}.png`), fullPage: true });
    if (width < 1100) await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
    await page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Nhân viên khách sạn', exact: true }).click();
    await page.getByRole('button', { name: 'Tạo nhân viên mới' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`manager-staff-${width}.png`), fullPage: true });
  });
}
