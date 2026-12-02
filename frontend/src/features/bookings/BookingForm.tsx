import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { ApiError, errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { useAuth } from '../auth/auth-context';
import type { Hotel } from '../hotels/api';
import { createBooking, formatPrice, getAvailableRooms } from './api';
import type { AvailableRoom, BookingInput, RoomType } from './api';

interface Fields { roomTypeId: string; start: string; end: string; guests: string }
type Errors = Partial<Record<keyof Fields, string>>;
type Availability = { status: 'idle' } | { status: 'loading' } | { status: 'error'; message: string }
  | { status: 'ready'; key: string; rooms: AvailableRoom[] };
interface Receipt { message: string; room: string; type: string; start: string; end: string; guests: number; estimate: number }

export function BookingForm({ hotel, roomTypes }: { hotel: Hotel; roomTypes: RoomType[] }) {
  const { state: auth } = useAuth();
  const [fields, setFields] = useState<Fields>({ roomTypeId: '', start: '', end: '', guests: '1' });
  const [errors, setErrors] = useState<Errors>({});
  const [availability, setAvailability] = useState<Availability>({ status: 'idle' });
  const [roomId, setRoomId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const checkRequest = useRef<AbortController | null>(null);
  const bookingRequest = useRef<AbortController | null>(null);
  const successTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => { checkRequest.current?.abort(); bookingRequest.current?.abort(); }, []);
  useEffect(() => { if (receipt) successTitle.current?.focus(); }, [receipt]);

  const types = roomTypes.filter(type => type.isActive);
  const type = types.find(item => item.id === fields.roomTypeId);
  const queryKey = JSON.stringify(fields);
  const rooms = availability.status === 'ready' && availability.key === queryKey ? availability.rooms : [];
  const room = rooms.find(item => item.id === roomId);
  const duration = new Date(fields.end).getTime() - new Date(fields.start).getTime();
  const hours = Number.isFinite(duration) && duration > 0 ? Math.ceil(duration / 3_600_000) : 0;
  const estimate = type && hours ? type.pricePerHour * hours : 0;

  function update(name: keyof Fields, value: string): void {
    checkRequest.current?.abort();
    setFields(previous => ({ ...previous, [name]: value }));
    setAvailability({ status: 'idle' });
    setRoomId('');
    setErrors({});
    setError('');
  }

  function validate(now: number): Omit<BookingInput, 'roomId'> | null {
    const validation: Errors = {};
    const start = new Date(fields.start).getTime();
    const end = new Date(fields.end).getTime();
    const guests = Number(fields.guests);
    if (!type) validation.roomTypeId = 'Vui lòng chọn một loại phòng.';
    if (!Number.isFinite(start)) validation.start = 'Vui lòng chọn giờ nhận phòng.';
    else if (start <= now) validation.start = 'Giờ nhận phòng phải ở tương lai.';
    if (!Number.isFinite(end)) validation.end = 'Vui lòng chọn giờ trả phòng.';
    else if (Number.isFinite(start) && end <= start) validation.end = 'Giờ trả phải sau giờ nhận phòng.';
    if (!Number.isSafeInteger(guests) || guests < 1) validation.guests = 'Số khách phải là số nguyên lớn hơn 0.';
    else if (type && guests > type.capacity) validation.guests = `Loại phòng này tối đa ${type.capacity} khách.`;
    setErrors(validation);
    const first = Object.keys(validation)[0];
    if (first) { form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(); return null; }
    if (!Number.isSafeInteger(estimate) || estimate > 2_147_483_647) {
      setError('Tổng tiền vượt giới hạn cho phép. Vui lòng chọn khoảng thời gian ngắn hơn.');
      return null;
    }
    return { startTime: new Date(start).toISOString(), endTime: new Date(end).toISOString(), guestCount: guests };
  }

  async function checkRooms(now: number): Promise<void> {
    if (bookingRequest.current || availability.status === 'loading') return;
    setError('');
    const input = validate(now);
    if (!input || !type) return;
    checkRequest.current?.abort();
    const controller = new AbortController();
    checkRequest.current = controller;
    setAvailability({ status: 'loading' });
    setRoomId('');
    try {
      const available = await getAvailableRooms(type.id, input.startTime, input.endTime, controller.signal);
      if (!controller.signal.aborted) setAvailability({ status: 'ready', key: queryKey, rooms: available });
    } catch (failure) {
      if (!controller.signal.aborted) setAvailability({ status: 'error', message: errorMessage(failure) });
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>, now: number): Promise<void> {
    event.preventDefault();
    if (bookingRequest.current) return;
    setError('');
    const input = validate(now);
    if (!input) return;
    if (!room || !type) { setError('Vui lòng kiểm tra phòng trống và chọn một phòng.'); return; }
    if (auth.status !== 'authenticated' || auth.user.role !== 'CUSTOMER') { setError('Vui lòng đăng nhập bằng tài khoản khách hàng để đặt phòng.'); return; }
    const controller = new AbortController();
    bookingRequest.current = controller;
    setBusy(true);
    try {
      const message = await createBooking({ ...input, roomId: room.id }, auth.session.token, controller.signal);
      if (!controller.signal.aborted) {
        setReceipt({ message, room: room.name, type: type.name, start: fields.start, end: fields.end, guests: input.guestCount, estimate });
        setAvailability({ status: 'idle' });
        setRoomId('');
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(errorMessage(failure));
        if (failure instanceof ApiError && failure.status === 409) { setAvailability({ status: 'idle' }); setRoomId(''); }
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      bookingRequest.current = null;
    }
  }

  if (hotel.status !== 'ACTIVE') return <div className="feedback" role="status">Khách sạn đang tạm ngưng hoạt động. Vui lòng chọn khách sạn khác.</div>;
  if (auth.status === 'loading') return <p role="status">Đang kiểm tra phiên đăng nhập…</p>;
  if (auth.status === 'guest') return <div className="booking-login-prompt"><Icon name="user" size={28} /><h2>Đăng nhập để đặt phòng</h2><p>Dùng tài khoản khách hàng để chọn phòng và gửi yêu cầu đến {hotel.name}.</p><Link to={`/dang-nhap?${new URLSearchParams({ next: `/dat-phong?${new URLSearchParams({ hotelId: hotel.id })}` })}`} className="button button-primary">Đăng nhập để tiếp tục <Icon name="arrow" size={18} /></Link></div>;
  if (auth.user.role !== 'CUSTOMER') return <div className="feedback" role="status">Chức năng đặt phòng dành cho tài khoản khách hàng. Tài khoản hiện tại đang dùng cho quản trị khách sạn.</div>;
  if (receipt) return <section className="booking-receipt" aria-labelledby="booking-success-title"><span className="receipt-icon"><Icon name="check" size={30} /></span><span className="eyebrow">YÊU CẦU ĐÃ ĐƯỢC GỬI</span><h2 ref={successTitle} id="booking-success-title" tabIndex={-1}>Chờ một chút, chuyến đi sắp bắt đầu.</h2><p role="status">{receipt.message}</p><span className="pending-badge">Chờ khách sạn duyệt</span><dl className="booking-receipt-facts"><div><dt>Khách sạn</dt><dd>{hotel.name}</dd></div><div><dt>Phòng</dt><dd>{receipt.room} · {receipt.type}</dd></div><div><dt>Nhận phòng</dt><dd>{new Date(receipt.start).toLocaleString('vi-VN')}</dd></div><div><dt>Trả phòng</dt><dd>{new Date(receipt.end).toLocaleString('vi-VN')}</dd></div><div><dt>Số khách</dt><dd>{receipt.guests}</dd></div><div><dt>Tạm tính</dt><dd>{formatPrice(receipt.estimate)}</dd></div></dl><div className="booking-receipt-actions"><Link to="/lich-su-dat-phong" className="button button-primary">Xem lịch sử đặt phòng<Icon name="clock" size={17} /></Link><button className="button button-outline" onClick={() => setReceipt(null)}>Tạo yêu cầu khác <Icon name="arrow" size={17} /></button></div></section>;
  if (!types.length) return <div className="feedback" role="status">Khách sạn chưa có loại phòng đang hoạt động. Vui lòng chọn khách sạn khác.</div>;

  return <form ref={form} className="booking-form" aria-label="Thông tin đặt phòng" onSubmit={event => { void submit(event, new Date().getTime()); }} noValidate aria-busy={busy}>
    <div className="booking-form-title"><span className="eyebrow">02 / CHỌN PHÒNG & THỜI GIAN</span><h2>Một khoảng nghỉ dành cho bạn.</h2><p>Chọn thời gian theo giờ trên thiết bị của bạn.</p></div>
    {error && <div className="feedback error" role="alert">{error}{availability.status === 'idle' && <span> Bạn có thể kiểm tra lại phòng trống bên dưới.</span>}</div>}
    <fieldset disabled={busy} className="booking-fields">
      <div className="field booking-room-type"><label htmlFor="room-type">Loại phòng</label><select id="room-type" name="roomTypeId" value={fields.roomTypeId} onChange={event => update('roomTypeId', event.target.value)} aria-invalid={errors.roomTypeId ? true : undefined} aria-describedby={errors.roomTypeId ? 'room-type-error' : undefined}><option value="">Chọn loại phòng</option>{types.map(item => <option key={item.id} value={item.id}>{item.name} · tối đa {item.capacity} khách · {formatPrice(item.pricePerHour)}/giờ</option>)}</select>{errors.roomTypeId && <span className="field-message" id="room-type-error">{errors.roomTypeId}</span>}</div>
      {type && <p className="room-type-note">{type.description || type.name} · Tối đa {type.capacity} khách · {formatPrice(type.pricePerHour)}/giờ</p>}
      <div className="booking-date-grid"><Field name="start" type="datetime-local" label="Giờ nhận phòng" value={fields.start} onChange={event => update('start', event.target.value)} required error={errors.start} /><Field name="end" type="datetime-local" label="Giờ trả phòng" value={fields.end} onChange={event => update('end', event.target.value)} required error={errors.end} /><Field name="guests" type="number" label="Số khách" min={1} max={type?.capacity} step={1} value={fields.guests} onChange={event => update('guests', event.target.value)} required error={errors.guests} /></div>
      <div className="availability-toolbar"><button type="button" className="button button-outline" disabled={availability.status === 'loading' || busy} onClick={() => checkRooms(Date.now())}>{availability.status === 'loading' ? 'Đang kiểm tra…' : 'Kiểm tra phòng trống'}<Icon name="search" size={18} /></button><span>Phòng được kiểm tra lại khi bạn gửi yêu cầu.</span></div>
      {availability.status === 'loading' && <p className="booking-inline-status" role="status">Đang tìm phòng phù hợp với thời gian đã chọn…</p>}
      {availability.status === 'error' && <div className="feedback error" role="alert">{availability.message}</div>}
      {availability.status === 'ready' && availability.key === queryKey && <div className="available-rooms"><p role="status">{rooms.length ? `${rooms.length} phòng trống. Chọn một phòng để tiếp tục.` : 'Không còn phòng trống trong khoảng thời gian này. Hãy đổi thời gian hoặc loại phòng.'}</p>{rooms.length > 0 && <fieldset className="room-choice-list"><legend className="sr-only">Chọn phòng trống</legend>{rooms.map(item => <label key={item.id} className={roomId === item.id ? 'room-choice selected' : 'room-choice'}><input type="radio" name="roomId" value={item.id} checked={roomId === item.id} onChange={() => { setRoomId(item.id); setError(''); }} /><Icon name="hotel" size={20} /><span>{item.name}</span><span className="room-choice-state">Phòng trống</span></label>)}</fieldset>}</div>}
      <div className="booking-total"><div><span>Tạm tính</span><strong>{type && hours ? formatPrice(estimate) : 'Chọn loại phòng và thời gian'}</strong>{type && hours > 0 && <small>{hours} giờ tính phí × {formatPrice(type.pricePerHour)}/giờ, làm tròn lên theo giờ.</small>}</div><button className="button button-primary" type="submit" disabled={!room || busy}>{busy ? <><span className="spinner" />Đang gửi yêu cầu…</> : <>Gửi yêu cầu đặt phòng <Icon name="arrow" size={18} /></>}</button></div>
      <p className="booking-pending-note"><Icon name="clock" size={16} />Yêu cầu mới sẽ chờ khách sạn duyệt.</p>
    </fieldset>
  </form>;
}
