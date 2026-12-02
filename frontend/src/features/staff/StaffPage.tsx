import { useEffect, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { useAuth } from '../auth/auth-context';
import { getHotel } from '../hotels/api';
import type { Hotel } from '../hotels/api';
import { StaffBookings } from './StaffBookings';
import { StaffRooms } from './StaffRooms';

type HotelState = { status: 'loading' } | { status: 'ready'; hotel: Hotel } | { status: 'error'; message: string };
type StaffView = 'bookings' | 'rooms';

export function StaffPage({ view, search }: { view: StaffView; search: string }) {
  const { state: auth } = useAuth();
  const title = view === 'bookings' ? 'Booking khách sạn' : 'Quản lý phòng';
  const path = `${view === 'bookings' ? '/nhan-vien/booking' : '/nhan-vien/phong'}${search}`;
  const allowed = auth.status === 'authenticated' && auth.user.role === 'STAFF' && auth.user.hotelId !== null && auth.user.status === 'ACTIVE';
  return <main id="main-content" className="staff-page container">
    <span className="eyebrow">KHÔNG GIAN NHÂN VIÊN</span><h1 id="page-title" tabIndex={-1}>{title}</h1>
    {auth.status === 'loading' && <p role="status">Đang kiểm tra phiên đăng nhập…</p>}
    {auth.status === 'guest' && <div className="empty-state"><h2>Đăng nhập bằng tài khoản nhân viên</h2><Link to={`/dang-nhap?${new URLSearchParams({ next: path })}`} className="button button-primary">Đăng nhập để tiếp tục</Link></div>}
    {auth.status === 'authenticated' && !allowed && <div className="feedback error" role="alert">{auth.user.role === 'STAFF' ? 'Tài khoản chưa được phân công khách sạn hoặc không hoạt động. Vui lòng liên hệ quản lý.' : 'Khu vực này dành cho nhân viên STAFF được phân công khách sạn.'}</div>}
    {auth.status === 'authenticated' && allowed && auth.user.hotelId && <StaffWorkspace key={`${auth.user.id}:${auth.user.hotelId}:${auth.session.token}`} hotelId={auth.user.hotelId} token={auth.session.token} view={view} search={search} />}
  </main>;
}

function StaffWorkspace({ hotelId, token, view, search }: { hotelId: string; token: string; view: StaffView; search: string }) {
  const [state, setState] = useState<HotelState>({ status: 'loading' });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getHotel(hotelId, controller.signal).then(hotel => {
      if (!controller.signal.aborted) setState({ status: 'ready', hotel });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [hotelId, retry]);

  return <>
    {state.status === 'loading' && <p role="status">Đang tải khách sạn phụ trách…</p>}
    {state.status === 'error' && <div className="empty-state" role="alert"><p>{state.message}</p><button className="button button-outline" onClick={() => { setState({ status: 'loading' }); setRetry(value => value + 1); }}>Thử lại khách sạn</button></div>}
    {state.status === 'ready' && <>
      <div className="staff-hotel-context"><div><span className="eyebrow">KHÁCH SẠN PHỤ TRÁCH</span><h2>{state.hotel.name}</h2><p>{state.hotel.address}, {state.hotel.city}</p></div><span className={`status-badge ${state.hotel.status === 'INACTIVE' ? 'inactive' : ''}`}>{state.hotel.status === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm ngưng hoạt động'}</span></div>
      <nav className="staff-tabs" aria-label="Công việc nhân viên"><Link to="/nhan-vien/booking" aria-current={view === 'bookings' ? 'page' : undefined}>Booking khách sạn</Link><Link to="/nhan-vien/phong" aria-current={view === 'rooms' ? 'page' : undefined}>Quản lý phòng</Link></nav>
      {view === 'bookings' ? <StaffBookings key={`bookings:${search}`} hotelId={hotelId} token={token} search={search} /> : <StaffRooms key={`rooms:${search}`} hotelId={hotelId} token={token} search={search} />}
    </>}
  </>;
}
