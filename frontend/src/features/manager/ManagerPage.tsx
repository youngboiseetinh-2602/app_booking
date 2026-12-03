import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { useAuth } from '../auth/auth-context';
import { getHotel } from '../hotels/api';
import type { Hotel } from '../hotels/api';
import { ManagerHotel } from './ManagerHotel';
import { ManagerRooms } from './ManagerRooms';
import { ManagerStaff } from './ManagerStaff';
import { BookingStatistics } from '../reports/BookingStatistics';

type ManagerView = 'hotel' | 'rooms' | 'staff' | 'statistics';
type HotelState = { status: 'loading'; key: number } | { status: 'ready'; key: number; hotel: Hotel } | { status: 'error'; key: number; message: string };
const paths = { hotel: '/quan-ly/khach-san', rooms: '/quan-ly/phong', staff: '/quan-ly/nhan-vien', statistics: '/quan-ly/thong-ke' };
const titles = { hotel: 'Khách sạn của tôi', rooms: 'Loại phòng & phòng', staff: 'Nhân viên khách sạn', statistics: 'Thống kê booking' };

export function ManagerPage({ view, search }: { view: ManagerView; search: string }) {
  const { state: auth } = useAuth();
  const allowed = auth.status === 'authenticated' && auth.user.role === 'MANAGER' && auth.user.hotelId !== null && auth.user.status === 'ACTIVE';
  return <main id="main-content" className="manager-page staff-page container">
    <span className="eyebrow">KHÔNG GIAN QUẢN LÝ</span><h1 id="page-title" tabIndex={-1}>{titles[view]}</h1>
    {auth.status === 'loading' && <p role="status">Đang kiểm tra phiên đăng nhập…</p>}
    {auth.status === 'guest' && <div className="empty-state"><h2>Đăng nhập bằng tài khoản quản lý</h2><Link className="button button-primary" to={`/dang-nhap?${new URLSearchParams({ next: paths[view] + search })}`}>Đăng nhập để tiếp tục</Link></div>}
    {auth.status === 'authenticated' && !allowed && <div className="feedback error" role="alert">{auth.user.role === 'MANAGER' ? 'Tài khoản quản lý chưa được phân công khách sạn hoặc không hoạt động.' : 'Khu vực này dành cho MANAGER được phân công khách sạn.'}</div>}
    {auth.status === 'authenticated' && allowed && auth.user.hotelId && <ManagerWorkspace key={`${auth.user.id}:${auth.user.hotelId}:${auth.session.token}`} hotelId={auth.user.hotelId} token={auth.session.token} view={view} search={search} />}
  </main>;
}

function ManagerWorkspace({ hotelId, token, view, search }: { hotelId: string; token: string; view: ManagerView; search: string }) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<HotelState>({ status: 'loading', key: revision });
  const current: HotelState = state.key === revision ? state : { status: 'loading', key: revision };
  const [success, setSuccess] = useState('');
  const successRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (success) successRef.current?.focus({ preventScroll: true }); }, [success, revision]);
  useEffect(() => {
    const controller = new AbortController();
    getHotel(hotelId, controller.signal).then(hotel => {
      if (!controller.signal.aborted) setState({ status: 'ready', key: revision, hotel });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', key: revision, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [hotelId, revision]);
  return <>
    {current.status === 'loading' && <p role="status">Đang tải khách sạn quản lý…</p>}
    {current.status === 'error' && <div className="empty-state" role="alert"><p>{current.message}</p><button className="button button-outline" onClick={() => setRevision(value => value + 1)}>Thử lại khách sạn</button></div>}
    {success && view === 'hotel' && <p ref={successRef} tabIndex={-1} className="feedback success" role="status">{success}</p>}
    {current.status === 'ready' && <>
      <div className="staff-hotel-context"><div><span className="eyebrow">KHÁCH SẠN BẠN QUẢN LÝ</span><h2>{current.hotel.name}</h2><p>{current.hotel.address}, {current.hotel.city}</p></div><span className={`status-badge ${current.hotel.status === 'INACTIVE' ? 'inactive' : ''}`}>{current.hotel.status === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm ngưng hoạt động'}</span></div>
      <nav className="staff-tabs" aria-label="Công việc quản lý">{(['hotel', 'rooms', 'staff', 'statistics'] as const).map(item => <Link key={item} to={paths[item]} aria-current={view === item ? 'page' : undefined}>{titles[item]}</Link>)}</nav>
      {view === 'hotel' ? <ManagerHotel hotel={current.hotel} token={token} saved={message => { setSuccess(message); setRevision(value => value + 1); }} refresh={() => { setSuccess(''); setRevision(value => value + 1); }} />
        : view === 'rooms' ? <ManagerRooms key={`rooms:${search}`} hotelId={hotelId} token={token} search={search} />
          : view === 'statistics' ? <BookingStatistics hotelId={hotelId} token={token} search={search} path={paths.statistics} />
            : <ManagerStaff key={`staff:${search}`} hotelId={hotelId} token={token} search={search} />}
    </>}
  </>;
}
