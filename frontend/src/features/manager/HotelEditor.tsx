import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../components/Field';
import type { Hotel } from '../hotels/api';
import { updateHotel } from './api';
import type { HotelUpdate } from './api';
import { ConfirmChange } from './ConfirmChange';
import { useManagerMutation } from './useManagerMutation';

interface Fields { name: string; address: string; city: string; phone: string; description: string; status: 'ACTIVE' | 'INACTIVE'; freeCancellationHours: string; cancellationFeePercent: string }
type Errors = Partial<Record<keyof Fields, string>>;

export function HotelEditor({ hotel, token, saved, cancel }: { hotel: Hotel; token: string; saved: (message: string) => void; cancel: () => void }) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [fields, setFields] = useState<Fields>({ name: hotel.name, address: hotel.address, city: hotel.city, phone: hotel.phone, description: hotel.description || '', status: hotel.status, freeCancellationHours: String(hotel.freeCancellationHours), cancellationFeePercent: String(hotel.cancellationFeePercent) });
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState<HotelUpdate | null>(null);
  const mutation = useManagerMutation();
  useEffect(() => { form.current?.querySelector('input')?.focus(); }, []);

  const input: HotelUpdate = {};
  if (fields.name.trim() !== hotel.name) input.name = fields.name.trim();
  if (fields.address.trim() !== hotel.address) input.address = fields.address.trim();
  if (fields.city.trim() !== hotel.city) input.city = fields.city.trim();
  if (fields.phone.trim() !== hotel.phone) input.phone = fields.phone.trim();
  const description = fields.description.trim() || null;
  if (description !== hotel.description) input.description = description;
  if (fields.status !== hotel.status) input.status = fields.status;
  if (Number(fields.freeCancellationHours) !== hotel.freeCancellationHours || !fields.freeCancellationHours.trim()) input.freeCancellationHours = Number(fields.freeCancellationHours);
  if (Number(fields.cancellationFeePercent) !== hotel.cancellationFeePercent || !fields.cancellationFeePercent.trim()) input.cancellationFeePercent = Number(fields.cancellationFeePercent);
  const changed = Object.keys(input).length > 0;

  function update(name: keyof Fields, value: string): void {
    if (name === 'status') setFields(previous => ({ ...previous, status: value === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE' }));
    else setFields(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: undefined })); mutation.clearError();
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!changed || mutation.busy || pending) return;
    const validation: Errors = {};
    if (!fields.name.trim()) validation.name = 'Vui lòng nhập tên khách sạn.';
    else if (fields.name.trim().length > 150) validation.name = 'Tên khách sạn tối đa 150 ký tự.';
    if (!fields.address.trim()) validation.address = 'Vui lòng nhập địa chỉ.';
    else if (fields.address.trim().length > 255) validation.address = 'Địa chỉ tối đa 255 ký tự.';
    if (!fields.city.trim()) validation.city = 'Vui lòng nhập thành phố.';
    else if (fields.city.trim().length > 100) validation.city = 'Thành phố tối đa 100 ký tự.';
    if (!fields.phone.trim()) validation.phone = 'Vui lòng nhập số điện thoại.';
    else if (fields.phone.trim().length > 15) validation.phone = 'Số điện thoại tối đa 15 ký tự.';
    if (!fields.freeCancellationHours.trim() || !Number.isSafeInteger(Number(fields.freeCancellationHours)) || Number(fields.freeCancellationHours) < 0 || Number(fields.freeCancellationHours) > 2_147_483_647) validation.freeCancellationHours = 'Số giờ phải là số nguyên từ 0 đến 2147483647.';
    if (!fields.cancellationFeePercent.trim() || !Number.isSafeInteger(Number(fields.cancellationFeePercent)) || Number(fields.cancellationFeePercent) < 0 || Number(fields.cancellationFeePercent) > 100) validation.cancellationFeePercent = 'Phần trăm phí hủy phải là số nguyên từ 0 đến 100.';
    setErrors(validation);
    const first = Object.keys(validation)[0];
    if (first) { form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(); return; }
    if (input.status) setPending(input);
    else void mutation.run(signal => updateHotel(hotel.id, input, token, signal), saved);
  }

  return <form ref={form} className="manager-form review-form" aria-label="Chỉnh sửa khách sạn" onSubmit={submit} noValidate aria-busy={mutation.busy}>
    {mutation.error && <div className="feedback error" role="alert">{mutation.error}</div>}
    <fieldset className="review-form-fields" disabled={mutation.busy || pending !== null}><div className="manager-field-grid">
      <Field name="name" label="Tên khách sạn" value={fields.name} maxLength={150} required error={errors.name} onChange={event => update('name', event.target.value)} />
      <Field name="city" label="Thành phố" value={fields.city} maxLength={100} required error={errors.city} onChange={event => update('city', event.target.value)} />
      <Field name="address" label="Địa chỉ" value={fields.address} maxLength={255} required error={errors.address} onChange={event => update('address', event.target.value)} />
      <Field name="phone" label="Điện thoại khách sạn" type="tel" value={fields.phone} maxLength={15} required error={errors.phone} onChange={event => update('phone', event.target.value)} />
      <Field name="freeCancellationHours" label="Giờ hủy miễn phí trong cấu hình" type="number" min={0} max={2_147_483_647} step={1} value={fields.freeCancellationHours} required error={errors.freeCancellationHours} onChange={event => update('freeCancellationHours', event.target.value)} />
      <Field name="cancellationFeePercent" label="Phí hủy trong cấu hình (%)" type="number" min={0} max={100} step={1} value={fields.cancellationFeePercent} required error={errors.cancellationFeePercent} onChange={event => update('cancellationFeePercent', event.target.value)} />
    </div><div className="field"><label htmlFor={`${id}-description`}>Mô tả khách sạn</label><textarea id={`${id}-description`} name="description" rows={4} value={fields.description} onChange={event => update('description', event.target.value)} /></div>
      <div className="field"><label htmlFor={`${id}-status`}>Trạng thái khách sạn</label><select id={`${id}-status`} name="status" value={fields.status} onChange={event => update('status', event.target.value)}><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Tạm ngưng hoạt động</option></select></div>
      <button type="submit" className="button button-primary" disabled={!changed || mutation.busy}>Lưu thông tin khách sạn</button>
    </fieldset>
    {pending && <ConfirmChange title="Xác nhận đổi trạng thái khách sạn" busy={mutation.busy} confirm={() => { void mutation.run(signal => updateHotel(hotel.id, pending, token, signal), saved); }} cancel={() => { setPending(null); requestAnimationFrame(() => form.current?.querySelector('input')?.focus()); }}><p>{pending.status === 'INACTIVE' ? 'Khách sạn sẽ tạm ngưng nhận đặt phòng mới. Các booking đã có vẫn được giữ nguyên.' : 'Khách sạn sẽ hoạt động trở lại. Khách chỉ đặt được phòng và loại phòng đang mở.'}</p></ConfirmChange>}
    <button type="button" className="button button-outline manager-cancel" disabled={mutation.busy} onClick={cancel}>Hủy chỉnh sửa</button>
  </form>;
}
