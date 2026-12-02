import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../components/Field';
import type { RoomType } from '../hotels/room-types';
import { createRoomType, updateRoomType } from './api';
import type { RoomTypeInput, RoomTypeUpdate } from './api';
import { ConfirmChange } from './ConfirmChange';
import { useManagerMutation } from './useManagerMutation';

interface Fields { name: string; description: string; capacity: string; pricePerHour: string; isActive: boolean }
type Errors = Partial<Record<keyof Fields, string>>;

export function RoomTypeForm({ hotelId, token, type, saved, cancel }: { hotelId: string; token: string; type?: RoomType; saved: (message: string) => void; cancel: () => void }) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [fields, setFields] = useState<Fields>({ name: type?.name || '', description: type?.description || '', capacity: type ? String(type.capacity) : '', pricePerHour: type ? String(type.pricePerHour) : '', isActive: type?.isActive ?? true });
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState<RoomTypeUpdate | null>(null);
  const mutation = useManagerMutation();
  useEffect(() => { form.current?.querySelector('input')?.focus(); }, []);
  const input: RoomTypeInput = { name: fields.name.trim(), description: fields.description.trim() || null, capacity: Number(fields.capacity), pricePerHour: Number(fields.pricePerHour) };
  const patch: RoomTypeUpdate = {};
  if (type) {
    if (input.name !== type.name) patch.name = input.name;
    if (input.description !== type.description) patch.description = input.description;
    if (input.capacity !== type.capacity || !fields.capacity.trim()) patch.capacity = input.capacity;
    if (input.pricePerHour !== type.pricePerHour || !fields.pricePerHour.trim()) patch.pricePerHour = input.pricePerHour;
    if (fields.isActive !== type.isActive) patch.isActive = fields.isActive;
  }
  const changed = !type || Object.keys(patch).length > 0;
  function update(name: 'name' | 'description' | 'capacity' | 'pricePerHour', value: string): void {
    setFields(previous => ({ ...previous, [name]: value })); setErrors(previous => ({ ...previous, [name]: undefined })); mutation.clearError();
  }
  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!changed || mutation.busy || pending) return;
    const validation: Errors = {};
    if (!input.name) validation.name = 'Vui lòng nhập tên loại phòng.';
    else if (input.name.length > 100) validation.name = 'Tên loại phòng tối đa 100 ký tự.';
    if (!fields.capacity.trim() || !Number.isSafeInteger(input.capacity) || input.capacity < 1 || input.capacity > 2_147_483_647) validation.capacity = 'Sức chứa phải là số nguyên từ 1 đến 2147483647.';
    if (!fields.pricePerHour.trim() || !Number.isSafeInteger(input.pricePerHour) || input.pricePerHour < 0 || input.pricePerHour > 2_147_483_647) validation.pricePerHour = 'Giá theo giờ phải là số nguyên từ 0 đến 2147483647.';
    setErrors(validation);
    const first = Object.keys(validation)[0];
    if (first) { form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(); return; }
    if (type && patch.isActive !== undefined) setPending(patch);
    else void mutation.run(signal => type ? updateRoomType(type.id, patch, token, signal) : createRoomType(hotelId, input, token, signal), saved);
  }
  return <form ref={form} className="manager-form review-form" aria-label={type ? 'Chỉnh sửa loại phòng' : 'Tạo loại phòng'} onSubmit={submit} noValidate aria-busy={mutation.busy}>
    {mutation.error && <div className="feedback error" role="alert">{mutation.error}</div>}
    <fieldset className="review-form-fields" disabled={mutation.busy || pending !== null}>
      <Field name="name" label="Tên loại phòng" value={fields.name} error={errors.name} maxLength={100} required onChange={event => update('name', event.target.value)} />
      <div className="manager-field-grid"><Field name="capacity" label="Sức chứa tối đa" type="number" min={1} max={2_147_483_647} step={1} value={fields.capacity} required error={errors.capacity} onChange={event => update('capacity', event.target.value)} /><Field name="pricePerHour" label="Giá theo giờ (VND)" type="number" min={0} max={2_147_483_647} step={1} value={fields.pricePerHour} required error={errors.pricePerHour} onChange={event => update('pricePerHour', event.target.value)} /></div>
      <div className="field"><label htmlFor={`${id}-description`}>Mô tả loại phòng</label><textarea id={`${id}-description`} name="description" rows={3} value={fields.description} onChange={event => update('description', event.target.value)} /></div>
      {type && <div className="field"><label htmlFor={`${id}-active`}>Trạng thái loại phòng</label><select id={`${id}-active`} value={fields.isActive ? 'ACTIVE' : 'INACTIVE'} onChange={event => { setFields(previous => ({ ...previous, isActive: event.target.value === 'ACTIVE' })); mutation.clearError(); }}><option value="ACTIVE">Đang mở</option><option value="INACTIVE">Tạm ngưng</option></select></div>}
      <button type="submit" className="button button-primary" disabled={!changed || mutation.busy}>{mutation.busy ? 'Đang gửi…' : type ? 'Lưu loại phòng' : 'Tạo loại phòng'}</button>
    </fieldset>
    {pending && type && <ConfirmChange title="Xác nhận đổi trạng thái loại phòng" busy={mutation.busy} confirm={() => { void mutation.run(signal => updateRoomType(type.id, pending, token, signal), saved); }} cancel={() => { setPending(null); requestAnimationFrame(() => form.current?.querySelector('input')?.focus()); }}><p>{fields.isActive ? 'Loại phòng sẽ mở lại cho các phòng đang hoạt động.' : 'Loại phòng sẽ ngừng nhận đặt mới; các booking đã có không tự bị hủy.'}</p></ConfirmChange>}
    <button type="button" className="button button-outline manager-cancel" disabled={mutation.busy} onClick={cancel}>{type ? 'Hủy chỉnh sửa loại phòng' : 'Hủy tạo loại phòng'}</button>
  </form>;
}
