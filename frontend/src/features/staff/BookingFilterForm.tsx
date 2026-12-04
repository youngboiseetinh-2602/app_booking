import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../components/Field';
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
    if (start && !end) validation.end = 'Vui lòng chọn mốc kết thúc.';
    else if (!start && end) validation.start = 'Vui lòng chọn mốc bắt đầu.';
    else if (start && (!Number.isFinite(Date.parse(start)) || !Number.isFinite(Date.parse(end)) || Date.parse(end) <= Date.parse(start))) validation.end = 'Mốc kết thúc phải sau mốc bắt đầu.';
    setErrors(validation);
    if (validation.start || validation.end) { form.current?.querySelector<HTMLElement>(`[name="${validation.start ? 'start' : 'end'}"]`)?.focus(); return; }
    applyFilters(start, end);
  }

  return <form ref={form} className="staff-filter-form" aria-label="Lọc booking khách sạn" onSubmit={submit} noValidate>
    <h2>Lọc yêu cầu đặt phòng</h2><p>Lọc theo ngày tạo đơn; gồm mốc bắt đầu và không gồm mốc kết thúc. Giờ theo thiết bị của bạn.</p>
    <div className="staff-filter-fields"><div className="field"><label htmlFor="booking-status-filter">Trạng thái booking</label><select id="booking-status-filter" value={status} onChange={event => { const value = event.target.value; if (value === '' || isBookingStatus(value)) setStatus(value); }}><option value="">Tất cả trạng thái</option>{Object.entries(bookingStatusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      <Field label="Ngày tạo từ" name="start" type="datetime-local" value={start} error={errors.start} onChange={event => { setStart(event.target.value); setErrors({}); }} />
      <Field label="Ngày tạo đến" name="end" type="datetime-local" value={end} error={errors.end} onChange={event => { setEnd(event.target.value); setErrors({}); }} />
    </div><div className="staff-filter-actions"><button className="button button-primary" type="submit">Áp dụng bộ lọc</button><button className="button button-outline" type="button" onClick={filterToday}>Hôm nay</button><Link to={path} className="button button-outline" onClick={() => { setStatus(''); setStart(''); setEnd(''); setErrors({}); }}>Xóa bộ lọc</Link></div>
  </form>;
}
