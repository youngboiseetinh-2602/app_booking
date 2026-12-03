import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotel = {
  id: '00000000-0000-4000-8000-000000000001', name: 'Khách sạn kiểm thử',
  description: 'Dữ liệu chỉ dùng trong kiểm thử giao diện.', address: '12 Phố Thử Nghiệm',
  city: 'Hà Nội', phone: '0901234567', status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30,
};
const user = { id: 'test-user', username: 'minhanh', fullName: 'Nguyễn Minh Anh', email: 'minhanh@example.com', phone: null, role: 'CUSTOMER', status: 'ACTIVE', hotelId: null };
const tokens = { accessToken: 'test-access-token', tokenType: 'Bearer', expiresIn: 1800 };
const multipleHotels = [
  hotel,
  { ...hotel, id: 'hotel-da-nang', city: 'Đà Nẵng', address: '24 Đường Biển', phone: '0909876543' },
  { ...hotel, id: 'hotel-da-lat', name: 'Khách sạn nghỉ dưỡng giữa những đồi thông xanh của thành phố Đà Lạt', city: 'Đà Lạt', address: 'Địa chỉ kiểm thử không có khoảng trắng: ' + 'A'.repeat(180) },
  { ...hotel, id: 'hotel-hcm', name: 'Khách sạn thành phố', city: 'TP. Hồ Chí Minh', status: 'INACTIVE' },
  { ...hotel, id: 'hotel-hue', name: 'Khách sạn bên sông', city: 'Huế', description: null },
  { ...hotel, id: 'hotel-hoi-an', name: 'Khách sạn phố cổ', city: 'Hội An' },
];

async function mockApi(page: Page): Promise<void> {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/login') return route.fulfill({ json: tokens });
    if (path === '/api/users/me') return route.fulfill({ json: user });
    if (path.startsWith('/api/reviews/hotel/')) return route.fulfill({ status: 404, json: { message: 'Không có đánh giá nào ở trang này' } });
    if (path === '/api/users/register') return route.fulfill({ status: 201, contentType: 'text/plain', body: 'đăng kí thành công' });
    if (path === '/api/hotels' || path === '/api/hotels/filter') return route.fulfill({ json: [hotel] });
    const detail = multipleHotels.find(item => path === `/api/hotels/${item.id}`);
    if (detail) return route.fulfill({ json: { ...detail, roomTypes: [] } });
    return route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } });
  });
}

async function fillLogin(page: Page): Promise<void> {
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill('minhanh');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
}

async function fillRegister(page: Page): Promise<void> {
  await fillLogin(page);
  await page.getByLabel('Họ và tên', { exact: true }).fill('Nguyễn Minh Anh');
  await page.getByLabel('Email', { exact: true }).fill('minhanh@example.com');
  await page.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('matkhau123');
}

test.beforeEach(async ({ page }) => { await mockApi(page); });

test('register validates fields, omits optional phone and confirmation, then goes to login', async ({ page }) => {
  await page.goto('/dang-ky');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page.getByText('Vui lòng nhập họ và tên.')).toBeVisible();
  await expect(page.getByLabel('Tên đăng nhập', { exact: true })).toBeFocused();
  await fillRegister(page);
  await page.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('khongkhop');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page.getByText('Mật khẩu nhập lại chưa khớp.')).toBeVisible();
  await page.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('matkhau123');
  const sent = page.waitForRequest('**/api/users/register');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  expect((await sent).postDataJSON()).toEqual({ username: 'minhanh', password: 'matkhau123', fullName: 'Nguyễn Minh Anh', email: 'minhanh@example.com' });
  await expect(page).toHaveURL(/\/dang-nhap\?registered=1/);
  await expect(page.getByRole('status').filter({ hasText: 'Đăng ký thành công' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

test('duplicate registration keeps user input and displays the backend error', async ({ page }) => {
  await page.route('**/api/users/register', route => route.fulfill({ status: 409, json: { message: 'Username hoặc email đã tồn tại' } }));
  await page.goto('/dang-ky');
  await fillRegister(page);
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Username hoặc email đã tồn tại');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('minhanh@example.com');
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveValue('matkhau123');
  await expect(page.getByRole('button', { name: 'Tạo tài khoản', exact: true })).toBeEnabled();
});

test('login loads the real profile contract, restores after reload, and logout clears storage', async ({ page }) => {
  await page.goto('/dang-nhap');
  await fillLogin(page);
  const profile = page.waitForRequest('**/api/users/me');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  expect((await profile).headers().authorization).toBe('Bearer test-access-token');
  await expect(page).toHaveURL('/');
  await expect(page.getByText('Chào,')).toBeVisible();
  await expect(page.getByText(user.fullName)).toBeVisible();
  const stored: unknown = await page.evaluate(() => JSON.parse(sessionStorage.getItem('la-stay:session') || 'null'));
  expect(stored).toMatchObject({ token: tokens.accessToken });
  expect(JSON.stringify(stored)).not.toContain('matkhau123');
  await page.reload();
  await expect(page.getByText(user.fullName)).toBeVisible();
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page.getByRole('link', { name: 'Đăng nhập', exact: true })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

test('login handles 401 without claiming a session and can retry', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/auth/login', route => ++attempts === 1
    ? route.fulfill({ status: 401, json: { message: 'Tên đăng nhập hoặc mật khẩu không đúng' } })
    : route.fulfill({ json: tokens }));
  await page.goto('/dang-nhap');
  await fillLogin(page);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Tên đăng nhập hoặc mật khẩu không đúng');
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText(user.fullName)).toBeVisible();
});

test('login displays the locked-account error without a session and can retry after reactivation', async ({ page }) => {
  let locked = true;
  let attempts = 0;
  let profileReads = 0;
  await page.route('**/api/auth/login', route => {
    attempts++;
    return locked
      ? route.fulfill({ status: 403, json: { message: 'Tài khoản đã bị khóa' } })
      : route.fulfill({ json: tokens });
  });
  await page.route('**/api/users/me', route => { profileReads++; return route.fulfill({ json: user }); });
  await page.goto('/dang-nhap');
  await fillLogin(page);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Tài khoản đã bị khóa');
  await expect(page).toHaveURL(/\/dang-nhap$/);
  await expect(page.getByLabel('Tên đăng nhập', { exact: true })).toHaveValue('minhanh');
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
  expect(profileReads).toBe(0);
  expect(attempts).toBe(1);
  locked = false;
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText(user.fullName)).toBeVisible();
  expect(profileReads).toBe(1);
  expect(attempts).toBe(2);
});

test('expired or revoked sessions return to guest with an actionable message', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'revoked-token', expiresAt: Date.now() + 60_000 })));
  await page.route('**/api/users/me', route => route.fulfill({ status: 401, json: { message: 'Token hết hạn' } }));
  await page.goto('/');
  await expect(page.getByText('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Đăng nhập', exact: true })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

test('session expires while the page is open', async ({ page }) => {
  await page.route('**/api/auth/login', route => route.fulfill({ json: { ...tokens, expiresIn: 2 } }));
  await page.goto('/dang-nhap');
  await fillLogin(page);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText(user.fullName)).toBeVisible();
  await expect(page.getByText('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

test('search uses actual filter parameters, handles empty results, and can clear', async ({ page }) => {
  await page.route('**/api/hotels/filter?*', route => route.fulfill({ status: 404, json: { message: 'Không tìm thấy khách sạn phù hợp' } }));
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true }).fill('Huế');
  const searchRequest = page.waitForRequest('**/api/hotels/filter?*');
  await page.getByRole('button', { name: 'Tìm khách sạn', exact: true }).click();
  const params = new URL((await searchRequest).url()).searchParams;
  expect(params.get('city')).toBe('Huế');
  expect(params.get('name')).toBe('Huế');
  expect(params.get('address')).toBe('Huế');
  await expect(page.getByRole('heading', { name: 'Chưa tìm thấy nơi phù hợp.' })).toBeVisible();
  await page.getByRole('link', { name: 'Xóa tìm kiếm' }).click();
  await expect(page.getByRole('heading', { name: hotel.name, exact: true })).toBeVisible();
});

test('home can recover from server failure without displaying fake hotels', async ({ page }) => {
  let failing = true;
  await page.route('**/api/hotels?*', route => failing
    ? route.fulfill({ status: 503, json: { message: 'Máy chủ tạm dừng' } })
    : route.fulfill({ json: [hotel] }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Máy chủ tạm dừng');
  await expect(page.getByRole('article')).toHaveCount(0);
  failing = false;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByRole('heading', { name: hotel.name, exact: true })).toBeVisible();
});

test('malformed hotel responses show a recoverable error', async ({ page }) => {
  await page.route('**/api/hotels?*', route => route.fulfill({ json: [{ id: 'missing-fields' }] }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('pagination uses pages without inventing a total count', async ({ page }) => {
  await page.route('**/api/hotels?*', route => {
    const pageNumber = new URL(route.request().url()).searchParams.get('page');
    return pageNumber === '2'
      ? route.fulfill({ status: 404, json: { message: 'Không có khách sạn nào ở trang này' } })
      : route.fulfill({ json: Array.from({ length: 10 }, (_, i) => ({ ...hotel, id: `hotel-${i}`, name: `Khách sạn ${i + 1}` })) });
  });
  await page.goto('/');
  await expect(page.getByRole('article')).toHaveCount(10);
  await page.getByRole('link', { name: 'Trang tiếp' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByRole('heading', { name: 'Bạn đã xem hết trang này.' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Phân trang khách sạn' }).getByRole('link', { name: 'Trang trước' }).click();
  await expect(page.getByRole('article')).toHaveCount(10);
});

test('hotel card opens a dedicated detail URL that supports reload and browser back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: `Xem chi tiết ${hotel.name}`, exact: true }).click();
  await expect(page).toHaveURL(`/khach-san/${hotel.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(hotel.name);
  await expect(page.getByRole('region', { name: 'Thông tin liên hệ' })).toContainText(hotel.address);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(hotel.name);
  await page.goBack();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('link', { name: `Xem chi tiết ${hotel.name}`, exact: true })).toBeVisible();
});

test('password visibility and browser back navigation work', async ({ page }) => {
  await page.goto('/dang-nhap');
  await fillLogin(page);
  await page.getByRole('button', { name: 'Hiện mật khẩu', exact: true }).click();
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ẩn mật khẩu', exact: true }).click();
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveAttribute('type', 'password');
  await page.getByRole('link', { name: 'Đăng ký ngay' }).click();
  await expect(page).toHaveURL('/dang-ky');
  await page.goBack();
  await expect(page).toHaveURL('/dang-nhap');
  await expect(page.getByRole('heading', { name: 'Mừng bạn trở lại.' })).toBeVisible();
});

test('late search responses cannot overwrite a newer search', async ({ page }) => {
  let release: (() => void) | undefined;
  const firstSearch = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/hotels/filter?*', async route => {
    const keyword = new URL(route.request().url()).searchParams.get('name');
    if (keyword === 'Hà Nội') {
      await firstSearch;
      await route.fulfill({ json: [{ ...hotel, name: 'Kết quả cũ' }] }).catch(() => {});
    } else await route.fulfill({ json: [{ ...hotel, name: 'Kết quả mới' }] });
  });
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true }).fill('Hà Nội');
  await page.getByRole('button', { name: 'Tìm khách sạn', exact: true }).click();
  await page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true }).fill('Đà Lạt');
  await page.getByRole('button', { name: 'Tìm khách sạn', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kết quả mới', exact: true })).toBeVisible();
  release?.();
  await expect(page.getByRole('heading', { name: 'Kết quả cũ', exact: true })).toHaveCount(0);
});

test('hotels with the same name retain their own city, address and contact details', async ({ page }) => {
  await page.route('**/api/hotels?*', route => route.fulfill({ json: multipleHotels.slice(0, 2) }));
  await page.goto('/');
  await expect(page.getByRole('article')).toHaveCount(2);
  await page.getByRole('article').filter({ hasText: 'Đà Nẵng' }).getByRole('link', { name: `Xem chi tiết ${hotel.name}`, exact: true }).click();
  await expect(page).toHaveURL('/khach-san/hotel-da-nang');
  const contact = page.getByRole('region', { name: 'Thông tin liên hệ' });
  await expect(contact).toContainText('24 Đường Biển, Đà Nẵng');
  await expect(contact).toContainText('0909876543');
  await expect(contact).not.toContainText(hotel.address);
  await page.goBack();
  await page.getByRole('article').filter({ hasText: 'Hà Nội' }).getByRole('link', { name: `Xem chi tiết ${hotel.name}`, exact: true }).click();
  await expect(contact).toContainText(hotel.address);
  await expect(contact).toContainText(hotel.phone);
  await expect(contact).not.toContainText('24 Đường Biển');
});

for (const width of [320, 375, 768, 1440]) {
  test(`all three pages fit a ${width}px viewport`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.route('**/api/hotels?*', route => route.fulfill({ json: multipleHotels }));
    for (const path of ['/', '/dang-nhap', '/dang-ky']) {
      await page.goto(path);
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('h1')).not.toHaveText('');
      if (path === '/') {
        await expect(page.getByRole('article')).toHaveCount(6);
        const columns = await page.locator('.hotel-grid').evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length);
        expect(columns).toBe(width <= 600 ? 1 : width <= 850 ? 2 : 3);
        await expect(page.getByRole('link', { name: `Xem chi tiết ${multipleHotels[2].name}`, exact: true })).toHaveAttribute('href', '/khach-san/hotel-da-lat');
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const name = path === '/' ? 'home' : path.slice(1);
      await page.screenshot({ path: testInfo.outputPath(`${name}-${width}.png`), fullPage: true });
    }
  });
}

test('account page requires authentication and guests have no sidebar', async ({ page }) => {
  await page.goto('/tai-khoan');
  await expect(page).toHaveURL('/dang-nhap');
  await expect(page.getByRole('heading', { name: 'Mừng bạn trở lại.' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Thanh điều hướng bên trái' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mở menu điều hướng' })).toHaveCount(0);
});

for (const width of [320, 375, 768, 1440]) {
  test(`signed-in sidebar and account navigation work at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'test-access-token', expiresAt: Date.now() + 60_000 })));
    await page.route('**/api/hotels?*', route => route.fulfill({ json: multipleHotels }));
    await page.goto('/');
    await expect(page.getByText(user.fullName, { exact: true })).toBeVisible();
    const desktop = page.getByRole('complementary', { name: 'Thanh điều hướng bên trái' });
    const menu = page.getByRole('button', { name: 'Mở menu điều hướng' });
    const drawer = page.getByRole('dialog', { name: 'Menu tài khoản' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`signed-in-home-${width}.png`) });

    if (width < 1100) {
      await expect(desktop).not.toBeVisible();
      await menu.click();
      await expect(drawer).toBeVisible();
      await expect(page.locator('.sidebar-menu-button')).toHaveAttribute('aria-expanded', 'true');
      await page.screenshot({ path: testInfo.outputPath(`sidebar-menu-${width}.png`) });
      // Native dialogs keep the page inert; Edge also permits browser chrome.
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press('Tab');
        expect(await drawer.evaluate(element => element.contains(document.activeElement) || document.activeElement === document.body)).toBe(true);
      }
      if (await page.evaluate(() => document.activeElement === document.body)) await page.keyboard.press('Shift+Tab');
      expect(await drawer.evaluate(element => element.contains(document.activeElement))).toBe(true);
      await page.keyboard.press('Escape');
      await expect(drawer).not.toBeVisible();
      await expect(menu).toBeFocused();
      expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
      await menu.click();
    } else {
      await expect(desktop).toBeVisible();
      await expect(menu).not.toBeVisible();
      const sidebarBox = await desktop.boundingBox();
      expect(sidebarBox?.x).toBe(0);
      expect(sidebarBox?.width).toBe(248);
    }

    const navigation = page.getByRole('navigation', { name: 'Điều hướng tài khoản' });
    await navigation.getByRole('link', { name: 'Đặt phòng', exact: true }).click();
    await expect(page).toHaveURL('/dat-phong');
    if (width < 1100) { await expect(drawer).not.toBeVisible(); await menu.click(); }
    await expect(navigation.getByRole('link', { name: 'Đặt phòng', exact: true })).toHaveAttribute('aria-current', 'page');
    await navigation.getByRole('link', { name: 'Thông tin tài khoản', exact: true }).click();
    await expect(page).toHaveURL('/tai-khoan');
    await expect(page.getByRole('heading', { name: 'Thông tin tài khoản', exact: true })).toBeVisible();
    await expect(page.locator('.account-facts')).toContainText(user.email);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`account-${width}.png`), fullPage: true });
    await page.getByRole('button', { name: 'Chỉnh sửa thông tin', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Họ và tên', exact: true })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`profile-edit-${width}.png`), fullPage: true });
    await page.getByRole('button', { name: 'Hủy chỉnh sửa', exact: true }).click();
    if (width < 1100) { await expect(drawer).not.toBeVisible(); await menu.click(); }
    await expect(navigation.getByRole('link', { name: 'Thông tin tài khoản', exact: true })).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Đăng nhập', exact: true })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Thanh điều hướng bên trái' })).toHaveCount(0);
    await expect(drawer).toHaveCount(0);
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
  });
}

test('resizing an open mobile menu to desktop restores the page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'test-access-token', expiresAt: Date.now() + 60_000 })));
  await page.goto('/');
  await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
  await expect(page.getByRole('dialog', { name: 'Menu tài khoản' })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.getByRole('dialog', { name: 'Menu tài khoản' })).not.toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Thanh điều hướng bên trái' })).toBeVisible();
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
});

async function openAccountEditor(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'test-access-token', expiresAt: Date.now() + 60_000 })));
  await page.goto('/tai-khoan');
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin', exact: true }).click();
}

test('profile edit sends PATCH with only allowed fields and updates header from the saved response', async ({ page }) => {
  const updated = { ...user, fullName: 'Nguyễn Minh Anh Mới', email: 'anhmoi@example.com', phone: '0901234567' };
  let saved = false;
  await page.route('**/api/users/me', route => {
    if (route.request().method() === 'PATCH') { saved = true; return route.fulfill({ json: updated }); }
    return route.fulfill({ json: saved ? updated : user });
  });
  await openAccountEditor(page);
  await expect(page.getByRole('button', { name: 'Lưu thay đổi', exact: true })).toBeDisabled();
  await page.getByLabel('Họ và tên', { exact: true }).fill('  Nguyễn Minh Anh Mới  ');
  await page.getByLabel('Email', { exact: true }).fill('anhmoi@example.com');
  await page.getByLabel('Số điện thoại', { exact: false }).fill('0901234567');
  const patch = page.waitForRequest(request => request.url().endsWith('/api/users/me') && request.method() === 'PATCH');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  const sent = await patch;
  expect(sent.headers().authorization).toBe('Bearer test-access-token');
  expect(sent.postDataJSON()).toEqual({ fullName: 'Nguyễn Minh Anh Mới', email: 'anhmoi@example.com', phone: '0901234567' });
  await expect(page.getByRole('status')).toContainText('Cập nhật thông tin cá nhân thành công.');
  await expect(page.locator('.account-facts')).toContainText(updated.email);
  await expect(page.locator('.user-greeting')).toContainText(updated.fullName);
  await expect(page.getByRole('button', { name: 'Chỉnh sửa thông tin', exact: true })).toBeFocused();
  await page.reload();
  await expect(page.locator('.account-facts')).toContainText(updated.email);
  await expect(page.locator('.user-greeting')).toContainText(updated.fullName);
});

test('clearing a saved phone sends null and does not send unchanged profile fields', async ({ page }) => {
  const withPhone = { ...user, phone: '0901234567' };
  await page.route('**/api/users/me', route => route.fulfill({ json: route.request().method() === 'PATCH' ? user : withPhone }));
  await openAccountEditor(page);
  await expect(page.getByRole('textbox', { name: 'Tên đăng nhập', exact: true })).toHaveCount(0);
  await page.getByLabel('Số điện thoại', { exact: false }).fill('');
  const patch = page.waitForRequest(request => request.method() === 'PATCH');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  expect((await patch).postDataJSON()).toEqual({ phone: null });
  await expect(page.locator('.account-facts')).toContainText('Chưa cung cấp');
});

test('profile validation blocks invalid requests and focuses the first invalid field', async ({ page }) => {
  let patchCount = 0;
  page.on('request', request => { if (request.method() === 'PATCH') patchCount++; });
  await openAccountEditor(page);
  await page.getByLabel('Họ và tên', { exact: true }).fill('   ');
  await page.getByLabel('Email', { exact: true }).fill('khong-phai-email');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page.getByText('Vui lòng nhập họ và tên.')).toBeVisible();
  await expect(page.getByText('Vui lòng nhập email đúng định dạng.')).toBeVisible();
  await expect(page.getByLabel('Họ và tên', { exact: true })).toBeFocused();
  expect(patchCount).toBe(0);
});

test('cancelling profile edits restores the saved values without an API mutation', async ({ page }) => {
  let patchCount = 0;
  page.on('request', request => { if (request.method() === 'PATCH') patchCount++; });
  await openAccountEditor(page);
  await page.getByLabel('Họ và tên', { exact: true }).fill('Tên chưa lưu');
  await page.getByRole('button', { name: 'Hủy chỉnh sửa', exact: true }).click();
  await expect(page.locator('.account-facts')).toContainText(user.fullName);
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin', exact: true }).click();
  await expect(page.getByLabel('Họ và tên', { exact: true })).toHaveValue(user.fullName);
  await expect(page.getByRole('button', { name: 'Lưu thay đổi', exact: true })).toBeDisabled();
  expect(patchCount).toBe(0);
});

test('duplicate email preserves edited fields and allows retry after correction', async ({ page }) => {
  const updated = { ...user, email: 'corrected@example.com' };
  await page.route('**/api/users/me', route => {
    if (route.request().method() !== 'PATCH') return route.fulfill({ json: user });
    const body: unknown = route.request().postDataJSON();
    const valid = typeof body === 'object' && body !== null && 'email' in body && body.email === updated.email;
    return valid ? route.fulfill({ json: updated }) : route.fulfill({ status: 409, json: { message: 'Email đã tồn tại' } });
  });
  await openAccountEditor(page);
  await page.getByLabel('Email', { exact: true }).fill('duplicate@example.com');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Email đã tồn tại');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('duplicate@example.com');
  await expect(page.getByRole('button', { name: 'Lưu thay đổi', exact: true })).toBeEnabled();
  await page.getByLabel('Email', { exact: true }).fill(updated.email);
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page.locator('.account-facts')).toContainText(updated.email);
});

test('profile saves are not submitted twice while a request is pending', async ({ page }) => {
  let release: (() => void) | undefined;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let patchCount = 0;
  await page.route('**/api/users/me', async route => {
    if (route.request().method() !== 'PATCH') return route.fulfill({ json: user });
    patchCount++;
    await pending;
    await route.fulfill({ json: { ...user, fullName: 'Tên đã lưu' } });
  });
  await openAccountEditor(page);
  await page.getByLabel('Họ và tên', { exact: true }).fill('Tên đã lưu');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đang lưu…', exact: true })).toBeDisabled();
  await page.getByRole('form', { name: 'Chỉnh sửa hồ sơ cá nhân' }).evaluate(form => { if (form instanceof HTMLFormElement) form.requestSubmit(); });
  expect(patchCount).toBe(1);
  release?.();
  await expect(page.locator('.user-greeting')).toContainText('Tên đã lưu');
});

test('401 while saving a profile clears the session and returns to login', async ({ page }) => {
  await page.route('**/api/users/me', route => route.request().method() === 'PATCH'
    ? route.fulfill({ status: 401, json: { message: 'Phiên hết hạn' } }) : route.fulfill({ json: user }));
  await openAccountEditor(page);
  await page.getByLabel('Họ và tên', { exact: true }).fill('Tên mới');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page).toHaveURL('/dang-nhap');
  await expect(page.getByText('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});
