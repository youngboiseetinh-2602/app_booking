import { expect, test } from '@playwright/test';

const hotel = { id: '00000000-0000-4000-8000-000000000001', name: 'Ocean Pearl Hotel', city: 'Đà Nẵng',
  address: '303 Đường Biển', phone: '02360000303', description: 'Nơi nghỉ bên biển với không gian xanh.', status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30 };
const roomType = { id: '10000000-0000-4000-8000-000000000001', hotelId: hotel.id, name: 'Phòng hướng biển',
  description: 'Phòng dành cho hai người.', capacity: 2, pricePerHour: 75000, isActive: true };
const detailPath = `/khach-san/${hotel.id}`;
const user = { id: 'test-user', username: 'minhanh', fullName: 'Nguyễn Minh Anh', email: 'minhanh@example.com', phone: null, role: 'CUSTOMER', status: 'ACTIVE', hotelId: null };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/users/me') return route.fulfill({ json: user });
    if (path.startsWith('/api/reviews/hotel/')) return route.fulfill({ status: 404, json: { message: 'Không có đánh giá nào ở trang này' } });
    if (path === '/api/hotels' || path === '/api/hotels/filter') return route.fulfill({ json: [hotel] });
    if (path === `/api/hotels/${hotel.id}`) return route.fulfill({ json: { ...hotel, roomTypes: [roomType] } });
    return route.fulfill({ status: 404, json: { message: 'Không tìm thấy khách sạn' } });
  });
});

test('detail loads hotel and room types through getHotelDetail alongside public reviews', async ({ page }) => {
  const requests: string[] = [];
  const reviewRequests: string[] = [];
  page.on('request', request => { if (request.url().includes('/api/hotels/')) requests.push(request.url()); });
  page.on('request', request => { if (request.url().includes('/api/reviews/hotel/')) reviewRequests.push(request.url()); });
  await page.goto(detailPath);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(hotel.name);
  await expect(page).toHaveTitle(`${hotel.name} · Lá Stay`);
  await expect(page.getByRole('region', { name: 'Một chút về nơi này.' })).toContainText(hotel.description);
  await expect(page.getByRole('region', { name: 'Thông tin liên hệ' })).toContainText(hotel.phone);
  const card = page.getByRole('article');
  await expect(card).toContainText(roomType.name);
  await expect(card).toContainText('75.000');
  await expect(card).toContainText('Tối đa 2 khách');
  await expect(page.getByRole('link', { name: 'Đặt phòng tại đây', exact: true })).toHaveAttribute('href', `/dat-phong?hotelId=${hotel.id}`);
  await expect(page.getByRole('heading', { name: 'Chưa có đánh giá nào', exact: true })).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(reviewRequests).toHaveLength(1);
  expect(new URL(requests[0] || '').pathname).toBe(`/api/hotels/${hotel.id}`);
  expect(new URL(requests[0] || '').searchParams.get('page')).toBe('1');
});

test('room type pagination uses detail endpoint, handles empty pages and supports browser back', async ({ page }) => {
  await page.route(`**/api/hotels/${hotel.id}?*`, route => {
    const pageNumber = new URL(route.request().url()).searchParams.get('page');
    return route.fulfill({ json: { ...hotel, roomTypes: pageNumber === '2' ? [] : Array.from({ length: 10 }, (_, index) => ({ ...roomType, id: `type-${index}`, name: `Loại phòng ${index + 1}` })) } });
  });
  await page.goto(detailPath);
  await expect(page.getByRole('article')).toHaveCount(10);
  await page.getByRole('link', { name: 'Trang tiếp' }).click();
  await expect(page).toHaveURL(`${detailPath}?page=2#loai-phong`);
  await expect(page.getByRole('heading', { name: 'Không còn loại phòng ở trang này.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Trang tiếp' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('article')).toHaveCount(0);
  await page.getByRole('link', { name: 'Trang trước' }).click();
  await expect(page.getByRole('article')).toHaveCount(10);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Không còn loại phòng ở trang này.' })).toBeVisible();
});

test('server failure allows retry while 404 links back to the hotel catalog', async ({ page }) => {
  let fail = true;
  await page.route(`**/api/hotels/${hotel.id}?*`, route => fail
    ? route.fulfill({ status: 503, json: { message: 'Máy chủ tạm dừng' } })
    : route.fulfill({ json: { ...hotel, roomTypes: [] } }));
  await page.goto(detailPath);
  await expect(page.getByRole('alert')).toContainText('Máy chủ tạm dừng');
  fail = false;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByRole('heading', { name: 'Chưa có loại phòng.' })).toBeVisible();
  await page.goto('/khach-san/00000000-0000-4000-8000-000000000099');
  await expect(page.getByRole('alert')).toContainText('Không tìm thấy khách sạn');
  await page.getByRole('link', { name: 'Chọn khách sạn khác', exact: true }).click();
  await expect(page).toHaveURL('/dat-phong');
});

test('inactive hotels and room types show their own status without a hotel booking action', async ({ page }) => {
  await page.route(`**/api/hotels/${hotel.id}?*`, route => route.fulfill({ json: { ...hotel, status: 'INACTIVE', roomTypes: [{ ...roomType, isActive: false }] } }));
  await page.goto(detailPath);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(hotel.name);
  await expect(page.getByRole('status')).toContainText('chưa nhận yêu cầu đặt phòng');
  await expect(page.getByRole('article')).toContainText('Tạm ngưng');
  await expect(page.getByRole('link', { name: 'Đặt phòng tại đây', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Chọn phòng & thời gian', exact: true })).toHaveCount(0);
});

test('mismatched hotel or room type data is rejected rather than showing another hotel', async ({ page }) => {
  await page.route(`**/api/hotels/${hotel.id}?*`, route => route.fulfill({ json: { ...hotel, roomTypes: [{ ...roomType, hotelId: 'another-hotel' }] } }));
  await page.goto(detailPath);
  await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
  await expect(page.getByRole('article')).toHaveCount(0);
  await page.route(`**/api/hotels/${hotel.id}?*`, route => route.fulfill({ json: { ...hotel, id: 'another-hotel', roomTypes: [] } }));
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByRole('alert')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
  await expect(page.getByRole('link', { name: 'Đặt phòng tại đây', exact: true })).toHaveCount(0);
});

for (const width of [320, 375, 768, 1440]) {
  test(`signed-in hotel detail fits ${width}px with persistent search and long hotel data`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'detail-test-token', expiresAt: Date.now() + 3_600_000 })));
    await page.route(`**/api/hotels/${hotel.id}?*`, route => route.fulfill({ json: {
      ...hotel, name: 'Khách sạn nghỉ dưỡng giữa những đồi thông xanh của thành phố Đà Lạt',
      address: 'Địa chỉ dài: ' + 'A'.repeat(180), roomTypes: [roomType, { ...roomType, id: 'second-type', name: 'Phòng gia đình với không gian rộng rãi dành cho chuyến đi cùng người thân', capacity: 6 }],
    } }));
    await page.goto(detailPath);
    await expect(page.getByRole('article')).toHaveCount(2);
    await expect(page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true })).toBeVisible();
    await expect(page.getByText(user.fullName, { exact: true })).toBeVisible();
    if (width >= 1100) await expect(page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Đặt phòng', exact: true })).toHaveAttribute('aria-current', 'page');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`hotel-detail-${width}.png`), fullPage: true });
  });
}
