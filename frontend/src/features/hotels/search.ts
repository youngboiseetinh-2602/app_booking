export interface HotelFilterFields { name: string; city: string; address: string }

export function isFormSearch(params: URLSearchParams): boolean {
  return params.get('search') === 'form' || params.has('name') || params.has('address');
}

export function readHotelFilters(params: URLSearchParams): HotelFilterFields {
  if (params.get('q') && !isFormSearch(params)) return { name: '', city: '', address: '' };
  return { name: (params.get('name') || '').slice(0, 150), city: (params.get('city') || '').slice(0, 100), address: (params.get('address') || '').slice(0, 255) };
}

export function hotelFilterUrl(fields: HotelFilterFields): string {
  const params = new URLSearchParams();
  if (fields.name.trim()) params.set('name', fields.name.trim());
  if (fields.city.trim()) params.set('city', fields.city.trim());
  if (fields.address.trim()) params.set('address', fields.address.trim());
  if (!params.size) return '/dat-phong';
  params.set('search', 'form');
  return `/dat-phong?${params}`;
}
