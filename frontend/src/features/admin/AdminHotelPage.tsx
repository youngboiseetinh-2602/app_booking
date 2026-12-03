import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import type { Hotel } from '../hotels/api';
import { HotelEditor } from '../manager/HotelEditor';
import { CreateHotelUserForm } from '../users/CreateHotelUserForm';
import { AdminSection } from './AdminSection';
import { createManager, getAdminHotel, hotelIdPattern } from './api';
import { BookingStatistics } from '../reports/BookingStatistics';

type HotelState = { status: 'loading'; key: number } | { status: 'ready'; key: number; hotel: Hotel } | { status: 'error'; key: number; message: string };
type Mode = 'idle' | 'edit' | 'manager';

export function AdminHotelPage({ hotelId, search, statistics = false }: { hotelId: string; search: string; statistics?: boolean }) {
  return <AdminSection title={statistics ? 'Thống kê booking' : 'Quản trị khách sạn'} next={`/quan-tri/khach-san/${encodeURIComponent(hotelId)}${statistics ? '/thong-ke' : ''}${search}`}>
    {token => hotelIdPattern.test(hotelId) ? <HotelWorkspace key={`${token}:${hotelId}:${statistics}`} token={token} hotelId={hotelId} statistics={statistics} search={search} /> : <div className="feedback error" role="alert">Mã khách sạn không hợp lệ. <Link to="/quan-tri/khach-san">Về danh sách khách sạn</Link></div>}
  </AdminSection>;
}

function HotelWorkspace({ token, hotelId, statistics, search }: { token: string; hotelId: string; statistics: boolean; search: string }) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<HotelState>({ status: 'loading', key: revision });
  const [mode, setMode] = useState<Mode>('idle');
  const [success, setSuccess] = useState('');
  const successRef = useRef<HTMLParagraphElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const current: HotelState = state.key === revision ? state : { status: 'loading', key: revision };
  useEffect(() => {
    const controller = new AbortController();
    getAdminHotel(hotelId, controller.signal).then(hotel => {
      if (!controller.signal.aborted) setState({ status: 'ready', key: revision, hotel });
    }).catch(error => { if (!controller.signal.aborted) setState({ status: 'error', key: revision, message: errorMessage(error) }); });
    return () => controller.abort();
  }, [hotelId, revision]);
  useEffect(() => { if (success) successRef.current?.focus({ preventScroll: true }); }, [success, revision]);
  function open(next: Mode, button: HTMLButtonElement): void { trigger.current = button; setSuccess(''); setMode(next); }
  function cancel(): void { setMode('idle'); requestAnimationFrame(() => trigger.current?.focus()); }
  function saved(message: string): void { setMode('idle'); setSuccess(message); setRevision(value => value + 1); }
  return <>
    <p><Link to="/quan-tri/khach-san">← Danh sách khách sạn</Link></p>
    {success && <p ref={successRef} className="feedback success" role="status" tabIndex={-1}>{success}</p>}
    {current.status === 'loading' && <p role="status">Đang tải khách sạn quản trị…</p>}
    {current.status === 'error' && <div className="empty-state" role="alert"><p>{current.message}</p><button className="button button-outline" onClick={() => setRevision(value => value + 1)}>Thử lại khách sạn</button></div>}
    {current.status === 'ready' && <>
      <nav className="staff-tabs" aria-label="Thông tin khách sạn quản trị"><Link to={`/quan-tri/khach-san/${hotelId}`} aria-current={!statistics ? 'page' : undefined}>Thông tin khách sạn</Link><Link to={`/quan-tri/khach-san/${hotelId}/thong-ke`} aria-current={statistics ? 'page' : undefined}>Thống kê booking</Link></nav>
      {statistics ? <><div className="staff-hotel-context"><div><span className="eyebrow">KHÁCH SẠN ĐANG XEM</span><h2>{current.hotel.name}</h2><p>{current.hotel.address}, {current.hotel.city}</p></div></div><BookingStatistics hotelId={hotelId} token={token} search={search} path={`/quan-tri/khach-san/${hotelId}/thong-ke`} /></> : <>
      <section className="manager-panel">
        <div className="manager-panel-heading"><div><span className="eyebrow">{current.hotel.city}</span><h2>{current.hotel.name}</h2><p>{current.hotel.address}</p></div><span className={`status-badge ${current.hotel.status === 'INACTIVE' ? 'inactive' : ''}`}>{current.hotel.status === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm ngưng hoạt động'}</span></div>
        {mode === 'edit' ? <HotelEditor hotel={current.hotel} token={token} saved={saved} cancel={cancel} /> : <>
          <dl className="manager-facts"><div><dt>Điện thoại</dt><dd>{current.hotel.phone}</dd></div><div><dt>Mã khách sạn</dt><dd>{current.hotel.id}</dd></div><div><dt>Hủy miễn phí trước giờ nhận phòng</dt><dd>Ít nhất {current.hotel.freeCancellationHours} giờ</dd></div><div><dt>Phí hủy sau hạn miễn phí</dt><dd>{current.hotel.cancellationFeePercent}% tổng tiền booking</dd></div><div><dt>Mô tả</dt><dd className="manager-description">{current.hotel.description || 'Chưa có mô tả'}</dd></div></dl>
          <div className="review-form-actions"><button className="button button-outline" disabled={mode !== 'idle'} onClick={event => open('edit', event.currentTarget)}>Chỉnh sửa khách sạn</button><button className="button button-outline" disabled={mode !== 'idle'} onClick={() => { setSuccess(''); setRevision(value => value + 1); }}>Làm mới khách sạn</button></div>
        </>}
        <p className="manager-policy-note">Booking chờ duyệt được hủy miễn phí. Booking đã duyệt áp dụng hạn miễn phí và tỷ lệ trên đây. Chính sách mới áp dụng cho yêu cầu hủy được xử lý sau khi lưu, kể cả booking đã đặt trước đó.</p>
      </section>
      <section className="manager-panel" aria-labelledby="hotel-managers-title"><div className="manager-panel-heading"><div><h2 id="hotel-managers-title">Quản lý của khách sạn</h2><p className="staff-description">Tài khoản tạo tại đây sẽ là MANAGER, hoạt động và được phân công cho <strong>{current.hotel.name}</strong>.</p></div><button className="button button-primary" disabled={mode !== 'idle'} onClick={event => open('manager', event.currentTarget)}>Thêm quản lý khách sạn</button></div>
        {mode === 'manager' && <CreateHotelUserForm role="MANAGER" description={`Tạo tài khoản quản lý cho ${current.hotel.name} · ${current.hotel.city} · ${current.hotel.address}.`} create={(input, signal) => createManager(hotelId, input, token, signal)} saved={saved} cancel={cancel} />}
        <div className="review-form-actions"><Link to={`/quan-tri/nguoi-dung?role=MANAGER&hotelId=${hotelId}`}>Xem các tài khoản MANAGER của khách sạn</Link><Link to={`/quan-tri/nguoi-dung?hotelId=${hotelId}`}>Xem tất cả tài khoản khách sạn</Link></div>
      </section>
      </>}
    </>}
  </>;
}
