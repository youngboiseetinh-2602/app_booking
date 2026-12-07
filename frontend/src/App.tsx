import { useEffect } from 'react';
import { Header, Brand } from './components/Header';
import { Icon } from './components/Icon';
import { SignedInLayout } from './components/SignedInLayout';
import { AccountPage } from './features/auth/AccountPage';
import { AuthPage } from './features/auth/AuthPage';
import { useAuth } from './features/auth/auth-context';
import { HomePage } from './features/hotels/HomePage';
import { HotelDetailPage } from './features/hotels/HotelDetailPage';
import { BookingPage } from './features/bookings/BookingPage';
import { BookingHistoryPage } from './features/bookings/BookingHistoryPage';
import { MyReviewsPage } from './features/reviews/MyReviewsPage';
import { NotificationsPage } from './features/notifications/NotificationsPage';
import { StaffPage } from './features/staff/StaffPage';
import { ManagerPage } from './features/manager/ManagerPage';
import { AdminUsersPage } from './features/admin/AdminUsersPage';
import { AdminHotelsPage } from './features/admin/AdminHotelsPage';
import { AdminHotelPage } from './features/admin/AdminHotelPage';
import { Link, useLocation } from './lib/router';

export default function App() {
  const location = useLocation();
  const url = new URL(location, window.location.origin);
  const { state, notice, dismissNotice } = useAuth();
  const login = url.pathname === '/dang-nhap';
  const register = url.pathname === '/dang-ky';
  const home = url.pathname === '/';
  const account = url.pathname === '/tai-khoan';
  const booking = url.pathname === '/dat-phong';
  const history = url.pathname === '/lich-su-dat-phong';
  const myReviews = url.pathname === '/danh-gia-cua-toi';
  const notifications = url.pathname === '/thong-bao';
  const staffBookings = url.pathname === '/nhan-vien/booking';
  const staffRooms = url.pathname === '/nhan-vien/phong';
  const managerHotel = url.pathname === '/quan-ly/khach-san' || url.pathname === '/quan-ly';
  const managerRooms = url.pathname === '/quan-ly/phong';
  const managerStatistics = url.pathname === '/quan-ly/thong-ke';
  const managerStaff = url.pathname === '/quan-ly/nhan-vien';
  const adminUsers = url.pathname === '/quan-tri/nguoi-dung';
  const adminHotels = url.pathname === '/quan-tri/khach-san' || url.pathname === '/quan-tri';
  const adminDetailMatch = /^\/quan-tri\/khach-san\/([^/]+)(\/thong-ke)?\/?$/.exec(url.pathname);
  const adminStatistics = Boolean(adminDetailMatch?.[2]);
  let adminHotelId: string | null = null;
  if (adminDetailMatch?.[1]) {
    try { adminHotelId = decodeURIComponent(adminDetailMatch[1]); } catch { /* Invalid IDs use the 404 page. */ }
  }
  const detailMatch = /^\/khach-san\/([^/]+)\/?$/.exec(url.pathname);
  let hotelId: string | null = null;
  if (detailMatch?.[1]) {
    try { hotelId = decodeURIComponent(detailMatch[1]); } catch { /* Malformed URLs use the 404 page. */ }
  }

  useEffect(() => {
    document.title = `${managerStatistics || (adminHotelId && adminStatistics) ? 'Thống kê booking' : login ? 'Đăng nhập' : register ? 'Đăng ký' : home ? 'Tìm một nơi để nghỉ' : account ? 'Thông tin tài khoản' : notifications ? 'Thông báo' : adminUsers ? 'Quản lý người dùng' : adminHotels ? 'Quản lý khách sạn' : adminHotelId ? 'Quản trị khách sạn' : managerHotel ? 'Khách sạn của tôi' : managerRooms ? 'Loại phòng & phòng' : managerStaff ? 'Nhân viên khách sạn' : staffBookings ? 'Booking khách sạn' : staffRooms ? 'Quản lý phòng' : myReviews ? 'Đánh giá của tôi' : history ? 'Lịch sử đặt phòng' : booking ? 'Đặt phòng' : hotelId ? 'Chi tiết khách sạn' : 'Không tìm thấy trang'} · Lá Stay`;
  }, [login, register, home, account, booking, history, myReviews, notifications, hotelId, staffBookings, staffRooms, managerHotel, managerRooms, managerStaff, adminUsers, adminHotels, adminHotelId, managerStatistics, adminStatistics]);

  const content = <>
    {notice && <div className="session-notice" role="status"><span>{notice}</span><button className="icon-button" aria-label="Đóng thông báo" onClick={dismissNotice}><Icon name="close" size={18} /></button></div>}
    {home ? <HomePage search={url.search} /> : hotelId ? <HotelDetailPage key={hotelId} hotelId={hotelId} search={url.search} /> : adminHotels ? <AdminHotelsPage search={url.search} /> : adminHotelId ? <AdminHotelPage hotelId={adminHotelId} search={url.search} statistics={Boolean(adminStatistics)} /> : adminUsers ? <AdminUsersPage search={url.search} /> : managerHotel || managerRooms || managerStaff || managerStatistics ? <ManagerPage view={managerHotel ? 'hotel' : managerRooms ? 'rooms' : managerStatistics ? 'statistics' : 'staff'} search={url.search} /> : staffBookings || staffRooms ? <StaffPage view={staffBookings ? 'bookings' : 'rooms'} search={url.search} /> : booking ? <BookingPage search={url.search} /> : history ? <BookingHistoryPage search={url.search} /> : myReviews ? <MyReviewsPage search={url.search} /> : notifications ? <NotificationsPage /> : account ? <AccountPage /> : login || register ? <AuthPage key={url.pathname} mode={register ? 'register' : 'login'} registered={url.searchParams.get('registered') === '1'} /> : <main id="main-content" className="not-found container"><span className="eyebrow">404 · ĐI LẠC MỘT CHÚT</span><h1 id="page-title" tabIndex={-1}>Trang này chưa có ở Lá.</h1><p>Quay lại để tìm một điểm dừng chân khác nhé.</p><Link to="/" className="button button-primary">Về trang chính<Icon name="arrow" size={18} /></Link></main>}
    {home && <footer className="site-footer container"><div><Brand /><p>Một nơi dừng chân. Một khởi đầu mới.</p></div><span>Hotel Booking · {new Date().getFullYear()}</span><Link to={state.status === 'authenticated' ? '/dat-phong' : '/dang-nhap'}>{state.status === 'authenticated' ? 'Đặt phòng' : 'Tài khoản của bạn'} <Icon name="arrow" size={15} /></Link></footer>}
  </>;

  return <>
    <a className="skip-link" href="#main-content">Đến nội dung chính</a>
    {state.status === 'authenticated' && !login && !register
      ? <SignedInLayout key={state.user.id} user={state.user}>{content}</SignedInLayout>
      : <><Header authPage={login || register} />{content}</>}
  </>;
}
