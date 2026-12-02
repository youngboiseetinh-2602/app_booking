import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hotel = { id: '00000000-0000-4000-8000-000000000001', name: 'Ocean Pearl Hotel', city: 'Đà Nẵng', address: '303 Đường Biển',
  phone: '0901234567', description: 'Khách sạn dùng trong kiểm thử.', status: 'ACTIVE', freeCancellationHours: 24, cancellationFeePercent: 30 };
const other = { ...hotel, id: '00000000-0000-4000-8000-000000000002', name: 'Pine Valley Retreat', city: 'Đà Lạt' };
function filterForm(page: Page) { return page.getByRole('form', { name: 'Form tìm kiếm khách sạn', exact: true }); }

test.beforeEach(async ({ page }) => {
  await page.route('**/api/hotels?*', route => route.fulfill({ json: [hotel, other] }));
  await page.route('**/api/hotels/filter?*', route => route.fulfill({ json: [hotel] }));
});

test('booking page shows a separate form with the HotelFilterDto fields', async ({ page }) => {
  await page.goto('/dat-phong');
  await expect(page.getByRole('search')).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true })).toBeVisible();
  await expect(filterForm(page)).toBeVisible();
  await expect(filterForm(page).getByLabel('Tên khách sạn', { exact: true })).toHaveAttribute('maxlength', '150');
  await expect(filterForm(page).getByLabel('Thành phố', { exact: true })).toHaveAttribute('maxlength', '100');
  await expect(filterForm(page).getByLabel('Địa chỉ', { exact: true })).toHaveAttribute('maxlength', '255');
});

test('form sends each field independently to the existing filter API and resets pagination', async ({ page }) => {
  await page.goto('/dat-phong?page=4');
  await filterForm(page).getByLabel('Tên khách sạn', { exact: true }).fill('Ocean');
  await filterForm(page).getByLabel('Thành phố', { exact: true }).fill('Đà Nẵng');
  await filterForm(page).getByLabel('Địa chỉ', { exact: true }).fill('Biển');
  const sent = page.waitForRequest(request => {
    const params = new URL(request.url()).searchParams;
    return request.url().includes('/api/hotels/filter?') && params.get('name') === 'Ocean' && params.get('city') === 'Đà Nẵng' && params.get('address') === 'Biển';
  });
  await filterForm(page).getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  const params = new URL((await sent).url()).searchParams;
  expect([...params.keys()].sort()).toEqual(['address', 'city', 'name', 'page']);
  expect(params.get('page')).toBe('1');
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true })).toHaveValue('');
  await expect(filterForm(page).getByLabel('Tên khách sạn', { exact: true })).toHaveValue('Ocean');
});

test('typing into the form applies filters automatically without stealing focus', async ({ page }) => {
  await page.clock.install();
  await page.goto('/dat-phong');
  await filterForm(page).getByLabel('Thành phố', { exact: true }).fill('Đà Nẵng');
  await page.clock.runFor(350);
  await expect(page).toHaveURL(/city=.*search=form/);
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(filterForm(page).getByLabel('Thành phố', { exact: true })).toBeFocused();
  await filterForm(page).getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  await expect(page).toHaveURL('/dat-phong');
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(filterForm(page).getByLabel('Thành phố', { exact: true })).toHaveValue('');
  await expect(filterForm(page).getByLabel('Tên khách sạn', { exact: true })).toBeFocused();
});

test('pagination preserves form values and header search remains an independent search', async ({ page }) => {
  await page.route('**/api/hotels/filter?*', route => route.fulfill({ json: Array.from({ length: 10 }, (_, i) => ({ ...hotel, id: `hotel-${i}`, name: `Ocean ${i}` })) }));
  await page.goto('/dat-phong?search=form&name=Ocean&city=DaNang&address=303');
  await page.getByRole('link', { name: 'Trang tiếp', exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(filterForm(page).getByLabel('Tên khách sạn', { exact: true })).toHaveValue('Ocean');
  await expect(filterForm(page).getByLabel('Thành phố', { exact: true })).toHaveValue('DaNang');
  await expect(filterForm(page).getByLabel('Địa chỉ', { exact: true })).toHaveValue('303');
  await page.getByRole('combobox', { name: 'Tìm khách sạn', exact: true }).fill('Pine');
  await page.getByRole('button', { name: 'Tìm khách sạn', exact: true }).click();
  await expect(page).toHaveURL('/dat-phong?q=Pine');
  await expect(filterForm(page).getByLabel('Tên khách sạn', { exact: true })).toHaveValue('');
  await expect(filterForm(page).getByLabel('Thành phố', { exact: true })).toHaveValue('');
  await expect(filterForm(page).getByLabel('Địa chỉ', { exact: true })).toHaveValue('');
});

test('an empty form search keeps the filters visible and editable', async ({ page }) => {
  await page.route('**/api/hotels/filter?*', route => route.fulfill({ status: 404, json: { message: 'Không tìm thấy khách sạn phù hợp' } }));
  await page.goto('/dat-phong');
  await filterForm(page).getByLabel('Địa chỉ', { exact: true }).fill('Không có');
  await filterForm(page).getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Chưa tìm thấy nơi phù hợp.', exact: true })).toBeVisible();
  await expect(filterForm(page).getByLabel('Địa chỉ', { exact: true })).toHaveValue('Không có');
  await expect(filterForm(page)).toBeVisible();
});

test('older form responses cannot overwrite newer criteria', async ({ page }) => {
  let release: (() => void) | undefined;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/hotels/filter?*', async route => {
    if (new URL(route.request().url()).searchParams.get('name') === 'Ocean') { await delayed; await route.fulfill({ json: [hotel] }).catch(() => {}); }
    else await route.fulfill({ json: [other] });
  });
  await page.goto('/dat-phong');
  const pending = page.waitForRequest(request => new URL(request.url()).searchParams.get('name') === 'Ocean');
  await filterForm(page).getByLabel('Tên khách sạn', { exact: true }).fill('Ocean');
  await pending;
  await filterForm(page).getByLabel('Tên khách sạn', { exact: true }).fill('Pine');
  await expect(page.getByRole('article')).toContainText('Pine Valley Retreat');
  release?.();
  await expect(page.getByRole('heading', { name: 'Ocean Pearl Hotel', exact: true })).toHaveCount(0);
});
