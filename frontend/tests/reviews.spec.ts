import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotelId = '00000000-0000-4000-8000-000000000001';
const otherHotelId = '00000000-0000-4000-8000-000000000002';
const reviewId = '30000000-0000-4000-8000-000000000001';
const hotel = { id: hotelId, name: 'Khách sạn kiểm thử', city: 'Hà Nội', address: '12 Phố Thử Nghiệm', phone: '0901234567', description: 'Dữ liệu kiểm thử.', status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30, roomTypes: [] };
const user = { id: 'review-user', username: 'minhanh', fullName: 'Nguyễn Minh Anh', email: 'minhanh@example.com', phone: null, role: 'CUSTOMER', status: 'ACTIVE', hotelId: null };
const review = { id: reviewId, hotelId, hotelName: hotel.name, reviewerName: user.fullName, comment: 'Phòng sạch, nhân viên thân thiện.', starRate: 4 };
const detailPath = `/khach-san/${hotelId}`;
const myPath = '/danh-gia-cua-toi';

async function authenticate(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('la-stay:session', JSON.stringify({ token: 'reviews-test-token', expiresAt: Date.now() + 3_600_000 })));
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/users/me') return route.fulfill({ json: user });
    if (path === '/api/auth/login') return route.fulfill({ json: { accessToken: 'reviews-test-token', tokenType: 'Bearer', expiresIn: 1800 } });
    if (path === `/api/hotels/${hotelId}`) return route.fulfill({ json: hotel });
    if (path === `/api/hotels/${otherHotelId}`) return route.fulfill({ json: { ...hotel, id: otherHotelId, city: 'Đà Nẵng' } });
    if (path === '/api/hotels' || path === '/api/hotels/filter') return route.fulfill({ json: [hotel] });
    if (path === `/api/reviews/hotel/${hotelId}` && route.request().method() === 'GET') return route.fulfill({ json: [review] });
    if (path === `/api/reviews/hotel/${otherHotelId}`) return route.fulfill({ json: [{ ...review, id: 'other-review', hotelId: otherHotelId, comment: 'Đánh giá khách sạn thứ hai' }] });
    if (path === '/api/reviews/me') return route.fulfill({ json: [review] });
    if (path === `/api/reviews/hotel/${hotelId}` && route.request().method() === 'POST') return route.fulfill({ status: 201, contentType: 'text/plain', body: 'Tạo đánh giá thành công' });
    if (path === `/api/reviews/${reviewId}`) return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật đánh giá thành công' });
    return route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } });
  });
});

test('guests read hotel reviews with real star values and no editing controls or invented average', async ({ page }) => {
  await page.goto(detailPath);
  const region = page.getByRole('region', { name: 'Đánh giá khách sạn', exact: true });
  await expect(region.getByRole('article')).toContainText(review.comment);
  await expect(region.getByRole('img', { name: '4 trên 5 sao' })).toBeVisible();
  await expect(region.getByRole('button', { name: 'Chỉnh sửa đánh giá' })).toHaveCount(0);
  await expect(region.getByRole('form')).toHaveCount(0);
  await expect(region.getByRole('link', { name: 'Đăng nhập để đánh giá' })).toBeVisible();
  await expect(region).not.toContainText('đã xác minh');
});

test('review login returns to the same hotel and anchor, without allowing an external return URL', async ({ page }) => {
  await page.goto(detailPath);
  await page.getByRole('link', { name: 'Đăng nhập để đánh giá' }).click();
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill('minhanh');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(`${detailPath}#danh-gia`);
  await expect(page.getByRole('form', { name: 'Viết đánh giá', exact: true })).toBeVisible();
  await page.goto('/dang-nhap?next=https%3A%2F%2Fevil.example%2Fkhach-san%2F1');
  await expect(page).toHaveURL('/');
});

test('personal reviews require login and keep the requested page after login', async ({ page }) => {
  let reads = 0;
  page.on('request', request => { if (request.url().includes('/reviews/me')) reads++; });
  await page.goto(`${myPath}?page=2`);
  await expect(page.getByRole('heading', { name: 'Đăng nhập để xem đánh giá của bạn' })).toBeVisible();
  expect(reads).toBe(0);
  await page.getByRole('link', { name: 'Đăng nhập để tiếp tục' }).click();
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill('minhanh');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(`${myPath}?page=2`);
  await expect(page.getByRole('article')).toContainText(review.comment);
});

for (const role of ['CUSTOMER', 'STAFF', 'MANAGER', 'ADMIN']) {
  test(`${role} can create a review and access personal editing through the sidebar`, async ({ page }) => {
    await authenticate(page);
    await page.route('**/api/users/me', route => route.fulfill({ json: { ...user, role } }));
    let current = { ...review };
    await page.route(`**/api/reviews/hotel/${hotelId}*`, route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: [current] });
      current = { ...current, ...route.request().postDataJSON() };
      return route.fulfill({ status: 201, contentType: 'text/plain', body: 'Tạo đánh giá thành công' });
    });
    await page.goto(detailPath);
    const form = page.getByRole('form', { name: 'Viết đánh giá', exact: true });
    await form.getByRole('radio', { name: '5 sao', exact: true }).check();
    await form.getByLabel('Nội dung đánh giá').fill('  Trải nghiệm tốt\nMuốn quay lại.  ');
    const request = page.waitForRequest(request => request.method() === 'POST' && request.url().includes('/api/reviews/hotel/'));
    await form.getByRole('button', { name: 'Gửi đánh giá' }).click();
    const sent = await request;
    expect(sent.headers().authorization).toBe('Bearer reviews-test-token');
    expect(sent.postDataJSON()).toEqual({ comment: 'Trải nghiệm tốt\nMuốn quay lại.', starRate: 5 });
    await expect(page.locator('.review-composer [role="status"]')).toContainText('Tạo đánh giá thành công');
    await expect(page.locator('#danh-gia article')).toContainText('Muốn quay lại.');
    await expect(form.getByLabel('Nội dung đánh giá')).toHaveValue('');
    await page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Đánh giá của tôi', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Đánh giá của tôi', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: 'Chỉnh sửa đánh giá' })).toBeVisible();
  });
}

test('required content and stars are validated, with keyboard-operated 1 to 5 star choices', async ({ page }) => {
  await authenticate(page);
  let writes = 0;
  page.on('request', request => { if (request.method() === 'POST') writes++; });
  await page.goto(detailPath);
  const form = page.getByRole('form', { name: 'Viết đánh giá', exact: true });
  await form.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(form.getByText('Vui lòng chọn từ 1 đến 5 sao.')).toBeVisible();
  await expect(form.getByRole('radio', { name: '1 sao', exact: true })).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await expect(form.getByRole('radio', { name: '2 sao', exact: true })).toBeChecked();
  await form.getByLabel('Nội dung đánh giá').fill('   ');
  await form.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(form.getByLabel('Nội dung đánh giá')).toBeFocused();
  await expect(form.getByText('Vui lòng nhập nội dung đánh giá.')).toBeVisible();
  expect(writes).toBe(0);
});

test('personal editing pre-fills data, disables unchanged save, sends only comment and stars and refreshes', async ({ page }) => {
  await authenticate(page);
  let current = { ...review };
  let reads = 0;
  await page.route('**/api/reviews/me?*', route => { reads++; return route.fulfill({ json: [current] }); });
  await page.route(`**/api/reviews/${reviewId}`, route => {
    expect(route.request().headers().authorization).toBe('Bearer reviews-test-token');
    expect(route.request().postDataJSON()).toEqual({ comment: 'Nội dung mới', starRate: 3 });
    current = { ...current, comment: 'Nội dung mới', starRate: 3 };
    return route.fulfill({ contentType: 'text/plain', body: 'Cập nhật đánh giá thành công' });
  });
  await page.goto(myPath);
  await page.getByRole('button', { name: 'Chỉnh sửa đánh giá' }).click();
  const form = page.getByRole('form', { name: 'Chỉnh sửa đánh giá', exact: true });
  await expect(form.getByLabel('Nội dung đánh giá')).toHaveValue(review.comment);
  await expect(form.getByLabel('Nội dung đánh giá')).toBeFocused();
  await expect(form.getByRole('button', { name: 'Lưu đánh giá' })).toBeDisabled();
  await form.getByLabel('Nội dung đánh giá').fill('Nội dung mới');
  await form.getByRole('radio', { name: '3 sao', exact: true }).check();
  await form.getByRole('button', { name: 'Lưu đánh giá' }).click();
  await expect(page.locator('main > .feedback[role="status"]')).toContainText('Cập nhật đánh giá thành công');
  await expect(page.getByRole('article')).toContainText('Nội dung mới');
  await expect(page.getByRole('img', { name: '3 trên 5 sao' })).toBeVisible();
  expect(reads).toBeGreaterThanOrEqual(2);
});

test('cancelling edits discards the draft, restores focus and makes no PATCH', async ({ page }) => {
  await authenticate(page);
  let writes = 0;
  page.on('request', request => { if (request.method() === 'PATCH') writes++; });
  await page.goto(myPath);
  const edit = page.getByRole('button', { name: 'Chỉnh sửa đánh giá' });
  await edit.click();
  await page.getByLabel('Nội dung đánh giá').fill('Bản nháp');
  await page.getByRole('button', { name: 'Hủy chỉnh sửa' }).click();
  await expect(edit).toBeFocused();
  await expect(page.getByRole('article')).toContainText(review.comment);
  expect(writes).toBe(0);
});

for (const status of [400, 403, 404]) {
  test(`edit error ${status} preserves the draft and lets the user recover`, async ({ page }) => {
    await authenticate(page);
    await page.route(`**/api/reviews/${reviewId}`, route => route.fulfill({ status, json: { message: `Không thể cập nhật: ${status}` } }));
    await page.goto(myPath);
    await page.getByRole('button', { name: 'Chỉnh sửa đánh giá' }).click();
    await page.getByLabel('Nội dung đánh giá').fill('Giữ bản nháp này');
    await page.getByRole('button', { name: 'Lưu đánh giá' }).click();
    await expect(page.getByRole('alert')).toContainText(`Không thể cập nhật: ${status}`);
    await expect(page.getByLabel('Nội dung đánh giá')).toHaveValue('Giữ bản nháp này');
    await expect(page.getByRole('button', { name: 'Lưu đánh giá' })).toBeEnabled();
  });
}

for (const mode of ['create', 'edit']) {
  test(`${mode} does not send duplicate requests while pending`, async ({ page }) => {
    await authenticate(page);
    let writes = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    const endpoint = mode === 'create' ? `**/api/reviews/hotel/${hotelId}` : `**/api/reviews/${reviewId}`;
    await page.route(endpoint, async route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: [review] });
      writes++;
      await gate;
      return route.fulfill({ contentType: 'text/plain', body: 'Thao tác thành công' });
    });
    await page.goto(mode === 'create' ? detailPath : myPath);
    if (mode === 'edit') await page.getByRole('button', { name: 'Chỉnh sửa đánh giá' }).click();
    const form = page.getByRole('form', { name: mode === 'create' ? 'Viết đánh giá' : 'Chỉnh sửa đánh giá', exact: true });
    await form.getByRole('radio', { name: '5 sao', exact: true }).check();
    await form.getByLabel('Nội dung đánh giá').fill('Nội dung kiểm tra gửi lặp');
    await form.getByRole('button', { name: mode === 'create' ? 'Gửi đánh giá' : 'Lưu đánh giá' }).click();
    await expect(form.getByRole('button', { name: 'Đang gửi…' })).toBeDisabled();
    await form.evaluate(element => element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(writes).toBe(1);
    release();
    await expect(page.getByText('Thao tác thành công', { exact: false })).toBeVisible();
  });
}

test('an uncertain POST result warns about duplicates without automatically retrying', async ({ page }) => {
  await authenticate(page);
  let writes = 0;
  await page.route(`**/api/reviews/hotel/${hotelId}`, route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [review] });
    writes++;
    return route.abort('failed');
  });
  await page.goto(detailPath);
  await page.getByRole('radio', { name: '4 sao', exact: true }).check();
  await page.getByLabel('Nội dung đánh giá').fill('Bản nháp cần kiểm tra');
  await page.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(page.getByRole('alert')).toContainText('tránh tạo trùng');
  await expect(page.getByLabel('Nội dung đánh giá')).toHaveValue('Bản nháp cần kiểm tra');
  expect(writes).toBe(1);
});

test('hotel review pagination preserves room pagination and supports reload and browser back', async ({ page }) => {
  await page.route(`**/api/reviews/hotel/${hotelId}?*`, route => route.fulfill({ json: new URL(route.request().url()).searchParams.get('page') === '2' ? [] : Array.from({ length: 10 }, (_, index) => ({ ...review, id: `review-${index}` })) }));
  await page.goto(`${detailPath}?page=2`);
  const nav = page.getByRole('navigation', { name: 'Phân trang đánh giá khách sạn', exact: true });
  await nav.getByRole('link', { name: 'Trang đánh giá sau' }).click();
  await expect(page).toHaveURL(`${detailPath}?page=2&reviewPage=2#danh-gia`);
  await expect(page.getByRole('heading', { name: 'Không có đánh giá ở trang này' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Không có đánh giá ở trang này' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Phân trang loại phòng' }).getByRole('link', { name: 'Trang trước' }).click();
  await expect(page).toHaveURL(`${detailPath}?page=1&reviewPage=2#loai-phong`);
  await page.goBack();
  await expect(page).toHaveURL(`${detailPath}?page=2&reviewPage=2#danh-gia`);
});

test('personal pagination preserves page on reload and returns to an empty previous page', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/reviews/me?*', route => {
    const pageNumber = new URL(route.request().url()).searchParams.get('page');
    return pageNumber === '1' ? route.fulfill({ json: Array.from({ length: 10 }, (_, index) => ({ ...review, id: `review-${index}` })) })
      : route.fulfill({ status: 404, json: { message: 'Không có đánh giá nào của bạn ở trang này' } });
  });
  await page.goto(myPath);
  await expect(page.getByRole('article')).toHaveCount(10);
  await page.getByRole('link', { name: 'Trang sau', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Không có đánh giá ở trang này' })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(`${myPath}?page=2`);
  await expect(page.getByRole('link', { name: 'Trang trước', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('article')).toHaveCount(10);
});

test('same-name hotels retain their own review context and new-review payload destination', async ({ page }) => {
  await authenticate(page);
  await page.goto(detailPath);
  await page.getByLabel('Nội dung đánh giá').fill('Bản nháp khách sạn đầu');
  await page.goto(`/khach-san/${otherHotelId}`);
  await expect(page.getByLabel('Nội dung đánh giá')).toHaveValue('');
  await expect(page.locator('#danh-gia article')).toContainText('Đánh giá khách sạn thứ hai');
  await page.goto(myPath);
  await expect(page.getByRole('article').getByRole('link', { name: hotel.name, exact: true })).toHaveAttribute('href', `${detailPath}#danh-gia`);
});

for (const [index, invalid] of [
  { ...review, hotelId: otherHotelId }, { ...review, starRate: 6 },
  { ...review, starRate: 1.5 }, { ...review, hotelId: undefined }, { ...review, comment: '' },
].entries()) {
  test(`invalid public review data is rejected, case ${index + 1}`, async ({ page }) => {
    await page.route(`**/api/reviews/hotel/${hotelId}?*`, route => route.fulfill({ json: [invalid] }));
    await page.goto(detailPath);
    await expect(page.locator('#danh-gia [role="alert"]')).toContainText('Dữ liệu từ máy chủ chưa hợp lệ');
    await expect(page.locator('#danh-gia article')).toHaveCount(0);
  });
}

test('known empty errors, missing hotels, loading and retry remain distinct', async ({ page }) => {
  await page.route(`**/api/reviews/hotel/${hotelId}?*`, route => route.fulfill({ status: 404, json: { message: 'Không có đánh giá nào ở trang này' } }));
  await page.goto(detailPath);
  await expect(page.getByRole('heading', { name: 'Chưa có đánh giá nào', exact: true })).toBeVisible();
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/api/reviews/hotel/${hotelId}?*`, async route => { await gate; return route.fulfill({ status: 404, json: { message: 'Không tìm thấy khách sạn' } }); });
  await page.getByRole('button', { name: 'Làm mới đánh giá' }).click();
  await expect(page.getByRole('status')).toContainText('Đang tải đánh giá');
  release();
  await expect(page.locator('#danh-gia [role="alert"]')).toContainText('Không tìm thấy khách sạn');
  await page.route(`**/api/reviews/hotel/${hotelId}?*`, route => route.fulfill({ json: [review] }));
  await page.getByRole('button', { name: 'Thử lại đánh giá' }).click();
  await expect(page.locator('#danh-gia article')).toHaveCount(1);
});

test('expired sessions during editing remove private data and the form', async ({ page }) => {
  await authenticate(page);
  await page.route(`**/api/reviews/${reviewId}`, route => route.fulfill({ status: 401, json: { message: 'Phiên hết hạn' } }));
  await page.goto(myPath);
  await page.getByRole('button', { name: 'Chỉnh sửa đánh giá' }).click();
  await page.getByLabel('Nội dung đánh giá').fill('Thay đổi');
  await page.getByRole('button', { name: 'Lưu đánh giá' }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập để xem đánh giá của bạn' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('la-stay:session'))).toBeNull();
});

for (const width of [320, 375, 768, 1440]) {
  test(`review form, long content and personal navigation fit ${width}px`, async ({ page }, testInfo) => {
    await authenticate(page);
    await page.setViewportSize({ width, height: 1000 });
    const longReview = { ...review, reviewerName: 'Tên người đánh giá ' + 'A'.repeat(100), comment: '<script>alert("xss")</script>\n' + 'B'.repeat(240) };
    await page.route(`**/api/reviews/hotel/${hotelId}?*`, route => route.fulfill({ json: [longReview] }));
    await page.goto(`${detailPath}#danh-gia`);
    await expect(page.locator('#danh-gia article')).toContainText('<script>');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('radio', { name: '5 sao', exact: true }).check();
    await page.getByLabel('Nội dung đánh giá').fill('Đánh giá trên màn hình nhỏ');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`hotel-reviews-${width}.png`), fullPage: true });
    if (width < 1100) await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
    await page.getByRole('navigation', { name: 'Điều hướng tài khoản' }).getByRole('link', { name: 'Đánh giá của tôi', exact: true }).click();
    await page.getByRole('button', { name: 'Chỉnh sửa đánh giá' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`my-reviews-${width}.png`), fullPage: true });
  });
}
