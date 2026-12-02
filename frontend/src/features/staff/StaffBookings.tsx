import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { formatPrice } from '../bookings/api';
import { bookingStatusNames, formatBookingTime } from '../bookings/history-api';
import type { PersonalBooking } from '../bookings/history-api';
import { getHotelBookings } from './api';
import type { HotelBookings } from './api';
import { BookingDecisionDialog } from './BookingDecisionDialog';
import { BookingFilterForm } from './BookingFilterForm';
import { readBookingFilters } from './filters';

type BookingsState = { status: 'loading'; key: string } | { status: 'ready'; key: string; data: HotelBookings } | { status: 'error'; key: string; message: string };
interface Decision { booking: PersonalBooking; status: 'ACCEPT' | 'CANCEL' }

export function StaffBookings({ hotelId, token, search }: { hotelId: string; token: string; search: string }) {
  const { filters, problem } = readBookingFilters(search);
  const { page, status, start, end } = filters;
  const [revision, setRevision] = useState(0);
  const key = JSON.stringify([page, status, start, end, revision]);
  const [state, setState] = useState<BookingsState>({ status: 'loading', key });
  const [decision, setDecision] = useState<Decision | null>(null);
  const [feedback, setFeedback] = useState<{ success: boolean; message: string } | null>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const current: BookingsState = state.key === key ? state : { status: 'loading', key };
  useEffect(() => {
    if (problem) return;
    const controller = new AbortController();
    getHotelBookings(hotelId, { page, status, start, end }, token, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ status: 'ready', key, data });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', key, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [hotelId, token, page, status, start, end, problem, key]);
  useEffect(() => { if (feedback) feedbackRef.current?.focus({ preventScroll: true }); }, [feedback]);

  function pageUrl(value: number): string {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (start) params.set('start', start);
    if (end) params.set('end', end);
    params.set('page', String(value));
    return `/nhan-vien/booking?${params}`;
  }
  function reload(): void { setDecision(null); setRevision(value => value + 1); }
  return <>
    <BookingFilterForm filters={filters} />
    {problem && <div className="feedback error" role="alert">{problem}</div>}
    {feedback && <div ref={feedbackRef} tabIndex={-1} className={`feedback ${feedback.success ? 'success' : 'error'}`} role={feedback.success ? 'status' : 'alert'}>{feedback.message}</div>}
    {!problem && <>
      <div className="history-toolbar"><p>{current.status === 'ready' ? `${current.data.total} booking phù hợp bộ lọc · Trang ${page}` : 'Danh sách booking của khách sạn phụ trách'}</p><button className="button button-outline button-small" disabled={current.status === 'loading'} onClick={() => { setFeedback(null); reload(); }}>Làm mới booking</button></div>
      {current.status === 'loading' && <div className="empty-state" role="status" aria-busy="true">Đang tải booking khách sạn…</div>}
      {current.status === 'error' && <div className="empty-state" role="alert"><h2>Chưa thể tải booking</h2><p>{current.message}</p><button className="button button-primary" onClick={reload}>Thử lại booking</button></div>}
      {current.status === 'ready' && <>
        {current.data.bookings.length > 0 ? <div className="history-list">{current.data.bookings.map(booking => <StaffBookingCard key={booking.id} booking={booking} choose={value => { setFeedback(null); setDecision({ booking, status: value }); }} />)}</div> : <div className="empty-state"><h2>Không có booking ở trang này</h2><p>Thử thay đổi bộ lọc hoặc quay về trang trước.</p></div>}
        <nav className="history-pagination" aria-label="Phân trang booking khách sạn">{page > 1 && <Link to={pageUrl(page - 1)} className="button button-outline">Trang trước</Link>}<span aria-current="page">Trang {page}</span>{page < 100_000 && page * 10 < current.data.total && <Link to={pageUrl(page + 1)} className="button button-outline">Trang sau</Link>}</nav>
      </>}
    </>}
    {decision && !problem && current.status === 'ready' && <BookingDecisionDialog booking={decision.booking} decision={decision.status} token={token} close={() => setDecision(null)} finished={(success, message) => { setFeedback({ success, message }); reload(); }} />}
  </>;
}

function StaffBookingCard({ booking, choose }: { booking: PersonalBooking; choose: (status: 'ACCEPT' | 'CANCEL') => void }) {
  return <article className="history-card staff-booking-card" aria-labelledby={`staff-booking-${booking.id}`}>
    <div className="history-card-heading"><div><span className="eyebrow">KHÁCH ĐẶT PHÒNG</span><h2 id={`staff-booking-${booking.id}`}>{booking.userName}</h2><p>{booking.roomTypeName} · {booking.roomName}</p></div><span className={`history-status status-${booking.status.toLowerCase()}`}>{bookingStatusNames[booking.status]}</span></div>
    <dl className="history-summary"><div><dt>Nhận phòng</dt><dd>{formatBookingTime(booking.startTime)}</dd></div><div><dt>Trả phòng</dt><dd>{formatBookingTime(booking.endTime)}</dd></div><div><dt>Số khách</dt><dd>{booking.guestCount} khách</dd></div><div><dt>Tổng tiền</dt><dd className="history-price">{formatPrice(booking.totalPrice)}</dd></div></dl>
    <details className="history-details"><summary>Xem chi tiết booking</summary><dl className="history-detail-facts"><div><dt>Mã booking</dt><dd>{booking.id}</dd></div><div><dt>Khách sạn</dt><dd>{booking.hotelName}</dd></div><div><dt>Ngày tạo đơn</dt><dd>{formatBookingTime(booking.createdAt)}</dd></div><div><dt>Phí hủy đã ghi nhận</dt><dd>{formatPrice(booking.cancellationFee)}</dd></div>{booking.cancelledAt && <div><dt>Thời điểm hủy / từ chối</dt><dd>{formatBookingTime(booking.cancelledAt)}</dd></div>}</dl></details>
    {booking.status === 'PENDING' ? <div className="staff-booking-actions"><button className="button button-primary button-small" onClick={() => choose('ACCEPT')}>Duyệt yêu cầu</button><button className="button button-outline button-small history-cancel" onClick={() => choose('CANCEL')}>Từ chối yêu cầu</button></div> : <p className="staff-processed-note">Yêu cầu đã được xử lý hoặc hết hạn.</p>}
  </article>;
}
