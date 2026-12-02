import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { useAuth } from '../auth/auth-context';
import { formatPrice } from './api';
import { CancelBookingDialog } from './CancelBookingDialog';
import { bookingStatusNames, formatBookingTime, getMyBookings } from './history-api';
import type { PersonalBooking } from './history-api';

type HistoryState = { status: 'loading'; key: string }
  | { status: 'ready'; key: string; bookings: PersonalBooking[] }
  | { status: 'error'; key: string; message: string };
interface Feedback { success: boolean; message: string }

export function BookingHistoryPage({ search }: { search: string }) {
  const { state } = useAuth();
  const requestedPage = Number(new URLSearchParams(search).get('page') || 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100_000 ? requestedPage : 1;
  const path = `/lich-su-dat-phong${page > 1 ? `?page=${page}` : ''}`;

  return <main id="main-content" className="booking-history-page container">
    <div className="history-heading"><div><span className="eyebrow">NHỮNG ĐIỂM DỪNG CHÂN CỦA BẠN</span>
      <h1 id="page-title" tabIndex={-1}>Lịch sử đặt phòng</h1>
      <p>Theo dõi yêu cầu và quản lý những khoảng nghỉ của bạn.</p></div>
      {state.status === 'authenticated' && state.user.role === 'CUSTOMER' && <Link to="/dat-phong" className="button button-primary">Đặt phòng mới<Icon name="arrow" size={17} /></Link>}
    </div>
    {state.status === 'loading' && <p role="status">Đang kiểm tra phiên đăng nhập…</p>}
    {state.status === 'guest' && <div className="empty-state"><Icon name="user" size={28} /><h2>Đăng nhập để xem đặt phòng</h2><p>Lịch sử chỉ hiển thị các đơn thuộc tài khoản của bạn.</p><Link to={`/dang-nhap?${new URLSearchParams({ next: path })}`} className="button button-primary">Đăng nhập để tiếp tục</Link></div>}
    {state.status === 'authenticated' && <BookingHistory key={`${state.user.id}:${state.session.token}:${page}`} page={page} userId={state.user.id} token={state.session.token} />}
  </main>;
}

function BookingHistory({ page, userId, token }: { page: number; userId: string; token: string }) {
  const [revision, setRevision] = useState(0);
  const key = `${page}:${revision}`;
  const [state, setState] = useState<HistoryState>({ status: 'loading', key });
  const [selected, setSelected] = useState<PersonalBooking | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const current: HistoryState = state.key === key ? state : { status: 'loading', key };

  useEffect(() => {
    const controller = new AbortController();
    getMyBookings(page, userId, token, controller.signal).then(bookings => {
      if (!controller.signal.aborted) setState({ status: 'ready', key, bookings });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', key, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [page, userId, token, key]);

  useEffect(() => { if (feedback) feedbackRef.current?.focus({ preventScroll: true }); }, [feedback]);

  function refresh(): void {
    setSelected(null);
    setRevision(value => value + 1);
  }

  function completed(booking: PersonalBooking): void {
    setFeedback({ success: true, message: `Đã hủy đặt phòng tại ${booking.hotelName}. Phí hủy: ${formatPrice(booking.cancellationFee)}.` });
    refresh();
  }

  function failed(message: string): void {
    setFeedback({ success: false, message });
    refresh();
  }

  return <>
    {feedback && <div ref={feedbackRef} tabIndex={-1} className={`feedback ${feedback.success ? 'success' : 'error'}`} role={feedback.success ? 'status' : 'alert'}>{feedback.message}</div>}
    <div className="history-toolbar"><p>Đơn mới nhất hiển thị trước · Giờ theo thiết bị của bạn.</p><button className="button button-outline button-small" disabled={current.status === 'loading'} onClick={() => { setFeedback(null); refresh(); }}>Làm mới</button></div>
    {current.status === 'loading' && <div className="empty-state" role="status" aria-busy="true">Đang tải lịch sử đặt phòng…</div>}
    {current.status === 'error' && <div className="empty-state" role="alert"><h2>Chưa thể tải lịch sử đặt phòng</h2><p>{current.message}</p><button className="button button-primary" onClick={refresh}>Thử lại</button></div>}
    {current.status === 'ready' && <>
      {current.bookings.length > 0 ? <div className="history-list">{current.bookings.map(booking => <BookingCard key={booking.id} booking={booking} cancel={() => { setFeedback(null); setSelected(booking); }} />)}</div>
        : <div className="empty-state"><Icon name="clock" size={30} /><h2>{page === 1 ? 'Bạn chưa có đặt phòng nào' : 'Không có đặt phòng ở trang này'}</h2><p>{page === 1 ? 'Các yêu cầu đặt phòng của bạn sẽ xuất hiện tại đây.' : 'Quay lại trang trước để xem các yêu cầu đã có.'}</p></div>}
      <nav className="history-pagination" aria-label="Phân trang lịch sử đặt phòng">
        {page > 1 && <Link to={`/lich-su-dat-phong?page=${page - 1}`} className="button button-outline">Trang trước</Link>}
        <span aria-current="page">Trang {page}</span>
        {current.bookings.length === 10 && page < 100_000 && <Link to={`/lich-su-dat-phong?page=${page + 1}`} className="button button-outline">Trang sau</Link>}
      </nav>
    </>}
    {selected && current.status === 'ready' && <CancelBookingDialog booking={selected} token={token} close={() => setSelected(null)} completed={completed} failed={failed} />}
  </>;
}

function BookingCard({ booking, cancel }: { booking: PersonalBooking; cancel: () => void }) {
  const canCancel = booking.status === 'PENDING' || booking.status === 'ACCEPT';
  return <article className="history-card" aria-labelledby={`booking-${booking.id}`}>
    <div className="history-card-heading"><div><span className="eyebrow">KHÁCH SẠN</span><h2 id={`booking-${booking.id}`}><Link to={`/khach-san/${encodeURIComponent(booking.hotelId)}`}>{booking.hotelName}</Link></h2><p>{booking.roomTypeName} · {booking.roomName}</p></div><span className={`history-status status-${booking.status.toLowerCase()}`}>{bookingStatusNames[booking.status]}</span></div>
    <dl className="history-summary"><div><dt>Nhận phòng</dt><dd><time dateTime={booking.startTime}>{formatBookingTime(booking.startTime)}</time></dd></div><div><dt>Trả phòng</dt><dd><time dateTime={booking.endTime}>{formatBookingTime(booking.endTime)}</time></dd></div><div><dt>Số khách</dt><dd>{booking.guestCount} khách</dd></div><div><dt>Tổng tiền</dt><dd className="history-price">{formatPrice(booking.totalPrice)}</dd></div></dl>
    <details className="history-details"><summary>Xem chi tiết đơn</summary><dl className="history-detail-facts"><div><dt>Mã đặt phòng</dt><dd>{booking.id}</dd></div><div><dt>Người đặt</dt><dd>{booking.userName}</dd></div><div><dt>Ngày tạo</dt><dd>{formatBookingTime(booking.createdAt)}</dd></div><div><dt>Phí hủy đã ghi nhận</dt><dd>{formatPrice(booking.cancellationFee)}</dd></div>{booking.cancelledAt && <div><dt>Thời điểm hủy / từ chối</dt><dd>{formatBookingTime(booking.cancelledAt)}</dd></div>}</dl></details>
    <div className="history-card-footer"><p>{canCancel ? 'Xem chính sách và phí hủy của khách sạn trước khi xác nhận.' : 'Đơn này không thể hủy thêm.'}</p>{canCancel && <button className="button button-outline button-small history-cancel" onClick={cancel}>Hủy đặt phòng</button>}</div>
  </article>;
}
