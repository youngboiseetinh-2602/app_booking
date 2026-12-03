import { useEffect, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { formatPrice } from '../bookings/api';
import { bookingStatusNames, formatBookingTime } from '../bookings/history-api';
import { BookingFilterForm } from '../staff/BookingFilterForm';
import { readBookingFilters } from '../staff/filters';
import { getBookingReport } from './api';
import type { BookingReport } from './api';

type ReportState = { status: 'loading' } | { status: 'ready'; data: BookingReport } | { status: 'error'; message: string };

export function BookingStatistics({ hotelId, token, search, path }: { hotelId: string; token: string; search: string; path: string }) {
  return <StatisticsContent key={`${hotelId}:${token}:${search}`} hotelId={hotelId} token={token} search={search} path={path} />;
}

function StatisticsContent({ hotelId, token, search, path }: { hotelId: string; token: string; search: string; path: string }) {
  const { filters, problem } = readBookingFilters(search);
  const { page, status, start, end } = filters;
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<ReportState>({ status: 'loading' });
  useEffect(() => {
    if (problem) return;
    const controller = new AbortController();
    getBookingReport(hotelId, { page, status, start, end }, token, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ status: 'ready', data });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [hotelId, token, page, status, start, end, problem, revision]);
  function refresh(): void { setState({ status: 'loading' }); setRevision(value => value + 1); }
  function pageUrl(value: number): string {
    const params = new URLSearchParams(search);
    params.set('page', String(value));
    return `${path}?${params}`;
  }
  return <section aria-label="Thống kê booking">
    <p className="staff-description">Theo dõi booking của khách sạn. Các số liệu tổng hợp theo ngày tạo đơn; chọn trạng thái để lọc danh sách chi tiết.</p>
    <BookingFilterForm filters={filters} path={path} />
    {problem ? <p className="feedback error" role="alert">{problem}</p> : <>
      <div className="history-toolbar"><p>Thống kê toàn bộ khoảng thời gian đã chọn</p><button className="button button-outline button-small" disabled={state.status === 'loading'} onClick={refresh}>Làm mới thống kê</button></div>
      {state.status === 'loading' && <div className="empty-state" role="status" aria-busy="true">Đang tải thống kê booking…</div>}
      {state.status === 'error' && <div className="empty-state" role="alert"><p>{state.message}</p><button className="button button-outline" onClick={refresh}>Thử lại thống kê</button></div>}
      {state.status === 'ready' && <>
        <dl className="booking-statistics-summary" aria-label="Số lượng booking theo trạng thái">
          <div><dt>Tổng booking</dt><dd>{state.data.summary.total}</dd></div>
          <div><dt>Chờ duyệt</dt><dd>{state.data.summary.pending}</dd></div>
          <div><dt>Đã duyệt</dt><dd>{state.data.summary.accepted}</dd></div>
          <div><dt>Đã hủy / từ chối</dt><dd>{state.data.summary.cancelled}</dd></div>
          <div><dt>Hết hạn</dt><dd>{state.data.summary.expired}</dd></div>
        </dl>
        <h2 className="booking-statistics-title">Chi tiết booking</h2><p className="staff-description">{state.data.total} booking phù hợp bộ lọc · Trang {page}</p>
        {state.data.bookings.length === 0 ? <div className="empty-state"><h3>Không có booking ở trang này</h3><p>Thử thay đổi bộ lọc hoặc quay lại trang trước.</p></div> : <div className="history-list">{state.data.bookings.map(booking => <article key={booking.id} className="history-card">
          <div className="history-card-heading"><div><span className="eyebrow">KHÁCH ĐẶT PHÒNG</span><h3>{booking.userName}</h3><p>{booking.roomTypeName} · {booking.roomName}</p></div><span className={`history-status status-${booking.status.toLowerCase()}`}>{bookingStatusNames[booking.status]}</span></div>
          <dl className="history-summary"><div><dt>Nhận phòng</dt><dd>{formatBookingTime(booking.startTime)}</dd></div><div><dt>Trả phòng</dt><dd>{formatBookingTime(booking.endTime)}</dd></div><div><dt>Số khách</dt><dd>{booking.guestCount}</dd></div><div><dt>Tổng tiền booking</dt><dd>{formatPrice(booking.totalPrice)}</dd></div></dl>
          <details className="history-details"><summary>Xem chi tiết booking</summary><dl className="history-detail-facts"><div><dt>Mã booking</dt><dd>{booking.id}</dd></div><div><dt>Ngày tạo đơn</dt><dd>{formatBookingTime(booking.createdAt)}</dd></div><div><dt>Phí hủy đã ghi nhận</dt><dd>{formatPrice(booking.cancellationFee)}</dd></div>{booking.cancelledAt && <div><dt>Thời điểm hủy / từ chối</dt><dd>{formatBookingTime(booking.cancelledAt)}</dd></div>}</dl></details>
        </article>)}</div>}
        <nav className="history-pagination" aria-label="Phân trang thống kê booking">{page > 1 && <Link className="button button-outline" to={pageUrl(page - 1)}>Trang trước</Link>}<span aria-current="page">Trang {page}</span>{page < 100_000 && page * 10 < state.data.total && <Link className="button button-outline" to={pageUrl(page + 1)}>Trang sau</Link>}</nav>
      </>}
    </>}
  </section>;
}
