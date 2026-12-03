import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../components/Field';
import type { Hotel } from '../hotels/api';
import { validateHotelFields } from '../manager/hotel-fields';
import type { HotelFields, HotelFieldErrors } from '../manager/hotel-fields';
import { useManagerMutation } from '../manager/useManagerMutation';
import { createHotel } from './api';
import type { CreateHotelInput } from './api';

export function CreateHotelForm({ token, saved, cancel }: { token: string; saved: (hotel: Hotel, message: string) => void; cancel: () => void }) {
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const [fields, setFields] = useState<HotelFields>({ name: '', city: '', address: '', phone: '', description: '', status: 'ACTIVE', freeCancellationHours: '', cancellationFeePercent: '' });
  const [errors, setErrors] = useState<HotelFieldErrors>({});
  const mutation = useManagerMutation();
  useEffect(() => { form.current?.querySelector('input')?.focus(); }, []);
  function update(name: keyof HotelFields, value: string): void {
    setFields(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: undefined })); mutation.clearError();
  }
  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const validation = validateHotelFields(fields);
    setErrors(validation);
    const first = Object.keys(validation)[0];
    if (first) { form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(); return; }
    const input: CreateHotelInput = { name: fields.name.trim(), city: fields.city.trim(), address: fields.address.trim(), phone: fields.phone.trim(),
      description: fields.description.trim() || null, freeCancellationHours: Number(fields.freeCancellationHours), cancellationFeePercent: Number(fields.cancellationFeePercent) };
    let created: Hotel | null = null;
    void mutation.run(async signal => { created = await createHotel(input, token, signal); return `Đã tạo khách sạn ${created.name}.`; }, message => { if (created) saved(created, message); });
  }
  return <form ref={form} className="manager-form review-form" aria-label="Tạo khách sạn" onSubmit={submit} noValidate aria-busy={mutation.busy}>
    <p className="staff-description">Khách sạn mới được mở hoạt động. Sau khi tạo, bạn có thể thêm tài khoản quản lý cho khách sạn.</p>
    {mutation.error && <div className="feedback error" role="alert">{mutation.error}</div>}
    <fieldset className="review-form-fields" disabled={mutation.busy}><div className="manager-field-grid">
      <Field name="name" label="Tên khách sạn" value={fields.name} maxLength={150} required error={errors.name} onChange={event => update('name', event.target.value)} />
      <Field name="city" label="Thành phố" value={fields.city} maxLength={100} required error={errors.city} onChange={event => update('city', event.target.value)} />
      <Field name="address" label="Địa chỉ" value={fields.address} maxLength={255} required error={errors.address} onChange={event => update('address', event.target.value)} />
      <Field name="phone" label="Điện thoại khách sạn" type="tel" value={fields.phone} maxLength={15} required error={errors.phone} onChange={event => update('phone', event.target.value)} />
      <Field name="freeCancellationHours" label="Hủy miễn phí trước giờ nhận phòng (giờ)" type="number" min={0} max={2_147_483_647} step={1} value={fields.freeCancellationHours} required error={errors.freeCancellationHours} onChange={event => update('freeCancellationHours', event.target.value)} />
      <Field name="cancellationFeePercent" label="Phí hủy sau hạn miễn phí (%)" type="number" min={0} max={100} step={1} value={fields.cancellationFeePercent} required error={errors.cancellationFeePercent} onChange={event => update('cancellationFeePercent', event.target.value)} />
    </div><div className="field"><label htmlFor={id}>Mô tả khách sạn (không bắt buộc)</label><textarea id={id} name="description" rows={4} value={fields.description} onChange={event => update('description', event.target.value)} /></div>
      <button className="button button-primary" type="submit">{mutation.busy ? 'Đang tạo…' : 'Tạo khách sạn'}</button>
    </fieldset>
    <button className="button button-outline manager-cancel" type="button" disabled={mutation.busy} onClick={cancel}>Hủy tạo khách sạn</button>
  </form>;
}
