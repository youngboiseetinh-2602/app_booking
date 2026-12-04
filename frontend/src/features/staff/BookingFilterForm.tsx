import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, navigate } from '../../lib/router';
import { bookingStatusNames } from '../bookings/history-api';
import type { BookingFilters } from './api';
import { isBookingStatus } from './api';
import { toLocalInput } from './filters';

export function BookingFilterForm({ filters, path = '/nhan-vien/booking' }: { filters: BookingFilters; path?: string }) {
  const form = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState(filters.status);
  const [start, setStart] = useState(() => toLocalInput(filters.start));
  const [end, setEnd] = useState(() => toLocalInput(filters.end));
  const [errors, setErrors] = useState<{ start?: string; end?: string }>({});
  function applyFilters(startValue: string, endValue: string): void {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (startValue) { params.set('start', new Date(startValue).toISOString()); params.set('end', new Date(endValue).toISOString()); }
    navigate(`${path}${params.size ? `?${params}` : ''}`);
  }

  function filterToday(): void {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const startValue = toLocalInput(today.toISOString());
    const endValue = toLocalInput(tomorrow.toISOString());
    setStart(startValue);
    setEnd(endValue);
    setErrors({});
    applyFilters(startValue, endValue);
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const validation: { start?: string; end?: string } = {};
    const validDateTime = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (start && (!validDateTime.test(start) || !Number.isFinite(Date.parse(start)))) validation.start = 'Vui lòng chọn ngày và nhập giờ bắt đầu hợp lệ (HH:mm, 00:00–23:59).';
    else if (end && (!validDateTime.test(end) || !Number.isFinite(Date.parse(end)))) validation.end = 'Vui lòng chọn ngày và nhập giờ kết thúc hợp lệ (HH:mm, 00:00–23:59).';
    else if (start && !end) validation.end = 'Vui lòng chọn mốc kết thúc.';
    else if (!start && end) validation.start = 'Vui lòng chọn mốc bắt đầu.';
    else if (start && (!Number.isFinite(Date.parse(start)) || !Number.isFinite(Date.parse(end)) || Date.parse(end) <= Date.parse(start))) validation.end = 'Mốc kết thúc phải sau mốc bắt đầu.';
    setErrors(validation);
    if (validation.start || validation.end) { form.current?.querySelector<HTMLElement>(`[name="${validation.start ? 'start' : 'end'}"]`)?.focus(); return; }
    applyFilters(start, end);
  }

  return <form ref={form} className="staff-filter-form" aria-label="Lọc booking khách sạn" onSubmit={submit} noValidate>
    <h2>Lọc yêu cầu đặt phòng</h2><p>Lọc theo ngày tạo đơn; gồm mốc bắt đầu và không gồm mốc kết thúc. Giờ theo thiết bị của bạn, định dạng 24 giờ (HH:mm).</p>
    <div className="staff-filter-fields"><div className="field"><label htmlFor="booking-status-filter">Trạng thái booking</label><select id="booking-status-filter" value={status} onChange={event => { const value = event.target.value; if (value === '' || isBookingStatus(value)) setStatus(value); }}><option value="">Tất cả trạng thái</option>{Object.entries(bookingStatusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      <BookingDateTimeField label="Ngày tạo từ" timeLabel="Giờ tạo từ (24 giờ)" name="start" value={start} error={errors.start} onChange={value => { setStart(value); setErrors({}); }} />
      <BookingDateTimeField label="Ngày tạo đến" timeLabel="Giờ tạo đến (24 giờ)" name="end" value={end} error={errors.end} onChange={value => { setEnd(value); setErrors({}); }} />
    </div><div className="staff-filter-actions"><button className="button button-primary" type="submit">Áp dụng bộ lọc</button><button className="button button-outline" type="button" onClick={filterToday}>Hôm nay</button><Link to={path} className="button button-outline" onClick={() => { setStatus(''); setStart(''); setEnd(''); setErrors({}); }}>Xóa bộ lọc</Link></div>
  </form>;
}

function BookingDateTimeField({ label, timeLabel, name, value, error, onChange }: {
  label: string;
  timeLabel: string;
  name: 'start' | 'end';
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [date = '', time = ''] = value.split('T');
  const errorId = error ? `${id}-error` : undefined;
  return <div className={`field${error ? ' field-error' : ''}`}>
    <label htmlFor={id}>{label}</label>
    <div className="booking-filter-datetime">
      <input id={id} name={name} type="date" value={date} aria-invalid={error ? true : undefined} aria-describedby={errorId}
        onChange={event => onChange(event.target.value ? `${event.target.value}T${time || '00:00'}` : '')} />
      <label htmlFor={`${id}-time`} className="sr-only">{timeLabel}</label>
      <input id={`${id}-time`} name={`${name}Time`} type="text" value={time} placeholder="HH:mm" maxLength={5} autoComplete="off" spellCheck={false}
        aria-invalid={error ? true : undefined} aria-describedby={errorId}
        onChange={event => onChange(date || event.target.value ? `${date}T${event.target.value}` : '')} />
    </div>
    {error && <span className="field-message" id={errorId}>{error}</span>}
  </div>;
}
