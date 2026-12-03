export interface HotelFields {
  name: string; address: string; city: string; phone: string; description: string;
  status: 'ACTIVE' | 'INACTIVE'; freeCancellationHours: string; cancellationFeePercent: string;
}
export type HotelFieldErrors = Partial<Record<keyof HotelFields, string>>;

export function validateHotelFields(fields: HotelFields): HotelFieldErrors {
  const errors: HotelFieldErrors = {};
  if (!fields.name.trim()) errors.name = 'Vui lòng nhập tên khách sạn.';
  else if (fields.name.trim().length > 150) errors.name = 'Tên khách sạn tối đa 150 ký tự.';
  if (!fields.address.trim()) errors.address = 'Vui lòng nhập địa chỉ.';
  else if (fields.address.trim().length > 255) errors.address = 'Địa chỉ tối đa 255 ký tự.';
  if (!fields.city.trim()) errors.city = 'Vui lòng nhập thành phố.';
  else if (fields.city.trim().length > 100) errors.city = 'Thành phố tối đa 100 ký tự.';
  if (!fields.phone.trim()) errors.phone = 'Vui lòng nhập số điện thoại.';
  else if (fields.phone.trim().length > 15) errors.phone = 'Số điện thoại tối đa 15 ký tự.';
  if (!fields.freeCancellationHours.trim() || !Number.isSafeInteger(Number(fields.freeCancellationHours)) || Number(fields.freeCancellationHours) < 0 || Number(fields.freeCancellationHours) > 2_147_483_647) errors.freeCancellationHours = 'Số giờ phải là số nguyên từ 0 đến 2147483647.';
  if (!fields.cancellationFeePercent.trim() || !Number.isSafeInteger(Number(fields.cancellationFeePercent)) || Number(fields.cancellationFeePercent) < 0 || Number(fields.cancellationFeePercent) > 100) errors.cancellationFeePercent = 'Phần trăm phí hủy phải là số nguyên từ 0 đến 100.';
  return errors;
}
