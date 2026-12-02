import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Role, User } from '../features/auth/api';
import { useAuth } from '../features/auth/auth-context';
import { Link, navigate, useLocation } from '../lib/router';
import { Brand, Header } from './Header';
import { Icon } from './Icon';

const roleNames: Record<Role, string> = {
  CUSTOMER: 'Khách hàng', STAFF: 'Nhân viên khách sạn', MANAGER: 'Quản lý khách sạn', ADMIN: 'Quản trị hệ thống',
};

function SidebarContent({ user, close }: { user: User; close?: () => void }) {
  const { signOut } = useAuth();
  const location = useLocation();
  const url = new URL(location, window.location.origin);
  const hotels = url.pathname === '/dat-phong' || url.pathname.startsWith('/khach-san/');
  const home = url.pathname === '/';
  const account = url.pathname === '/tai-khoan';
  const history = url.pathname === '/lich-su-dat-phong';
  const reviews = url.pathname === '/danh-gia-cua-toi';
  const staffBookings = url.pathname === '/nhan-vien/booking';
  const staffRooms = url.pathname === '/nhan-vien/phong';
  const managerHotel = url.pathname === '/quan-ly/khach-san' || url.pathname === '/quan-ly';
  const managerRooms = url.pathname === '/quan-ly/phong';
  const managerStaff = url.pathname === '/quan-ly/nhan-vien';
  const adminUsers = url.pathname === '/quan-tri/nguoi-dung';

  return <div className="sidebar-content">
    <div className="sidebar-brand-row"><Brand />{close && <button className="icon-button" aria-label="Đóng menu điều hướng" onClick={close}><Icon name="close" size={22} /></button>}</div>
    <div className="sidebar-intro"><span className="eyebrow">KHÔNG GIAN CỦA BẠN</span><p>Mỗi hành trình,<br />một nơi để trở về.</p></div>
    <nav className="sidebar-nav" aria-label="Điều hướng tài khoản">
      <span className="sidebar-section-label">KHÁM PHÁ CÙNG LÁ</span>
      <Link to="/" onClick={close} className={home ? 'sidebar-link active' : 'sidebar-link'} aria-current={home ? 'page' : undefined}><Icon name="home" /><span>Khám phá</span><Icon name="chevron" size={14} /></Link>
      <Link to="/dat-phong" onClick={close} className={hotels ? 'sidebar-link active' : 'sidebar-link'} aria-current={hotels ? 'page' : undefined}><Icon name="hotel" /><span>Đặt phòng</span><Icon name="chevron" size={14} /></Link>
      {user.role === 'STAFF' && user.hotelId && <><span className="sidebar-section-label account-section-label">CÔNG VIỆC KHÁCH SẠN</span><Link to="/nhan-vien/booking" onClick={close} className={staffBookings ? 'sidebar-link active' : 'sidebar-link'} aria-current={staffBookings ? 'page' : undefined}><Icon name="clock" /><span>Booking khách sạn</span><Icon name="chevron" size={14} /></Link><Link to="/nhan-vien/phong" onClick={close} className={staffRooms ? 'sidebar-link active' : 'sidebar-link'} aria-current={staffRooms ? 'page' : undefined}><Icon name="hotel" /><span>Quản lý phòng</span><Icon name="chevron" size={14} /></Link></>}
      {user.role === 'MANAGER' && user.hotelId && <><span className="sidebar-section-label account-section-label">QUẢN LÝ KHÁCH SẠN</span><Link to="/quan-ly/khach-san" onClick={close} className={managerHotel ? 'sidebar-link active' : 'sidebar-link'} aria-current={managerHotel ? 'page' : undefined}><Icon name="hotel" /><span>Khách sạn của tôi</span><Icon name="chevron" size={14} /></Link><Link to="/quan-ly/phong" onClick={close} className={managerRooms ? 'sidebar-link active' : 'sidebar-link'} aria-current={managerRooms ? 'page' : undefined}><Icon name="menu" /><span>Loại phòng & phòng</span><Icon name="chevron" size={14} /></Link><Link to="/quan-ly/nhan-vien" onClick={close} className={managerStaff ? 'sidebar-link active' : 'sidebar-link'} aria-current={managerStaff ? 'page' : undefined}><Icon name="user" /><span>Nhân viên khách sạn</span><Icon name="chevron" size={14} /></Link></>}
      {user.role === 'ADMIN' && <><span className="sidebar-section-label account-section-label">QUẢN TRỊ HỆ THỐNG</span><Link to="/quan-tri/nguoi-dung" onClick={close} className={adminUsers ? 'sidebar-link active' : 'sidebar-link'} aria-current={adminUsers ? 'page' : undefined}><Icon name="user" /><span>Quản lý người dùng</span><Icon name="chevron" size={14} /></Link></>}
      <span className="sidebar-section-label account-section-label">TÀI KHOẢN</span>
      <Link to="/lich-su-dat-phong" onClick={close} className={history ? 'sidebar-link active' : 'sidebar-link'} aria-current={history ? 'page' : undefined}><Icon name="clock" /><span>Lịch sử đặt phòng</span><Icon name="chevron" size={14} /></Link>
      <Link to="/danh-gia-cua-toi" onClick={close} className={reviews ? 'sidebar-link active' : 'sidebar-link'} aria-current={reviews ? 'page' : undefined}><Icon name="star" /><span>Đánh giá của tôi</span><Icon name="chevron" size={14} /></Link>
      <Link to="/tai-khoan" onClick={close} className={account ? 'sidebar-link active' : 'sidebar-link'} aria-current={account ? 'page' : undefined}><Icon name="user" /><span>Thông tin tài khoản</span><Icon name="chevron" size={14} /></Link>
    </nav>
    <div className="sidebar-bottom">
      <div className="sidebar-identity"><span className="sidebar-avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</span><div><span className="sidebar-username" title={user.username}>{user.username}</span><span className="sidebar-role">{roleNames[user.role]}</span></div></div>
      <button className="sidebar-link sidebar-logout" onClick={() => { close?.(); signOut(); navigate('/'); }}><Icon name="logout" /><span>Đăng xuất</span></button>
      <p className="sidebar-footnote"><Icon name="leaf" size={14} />Một tài khoản. Nhiều điểm đến.</p>
    </div>
  </div>;
}

function SidebarDrawer({ user, open, close }: { user: User; open: boolean; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    const previous = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const media = window.matchMedia('(min-width: 1100px)');
    function resize() { if (media.matches) close(); }
    dialog?.showModal();
    document.body.style.overflow = 'hidden';
    media.addEventListener('change', resize);
    window.addEventListener('popstate', close);
    window.addEventListener('hashchange', close);
    return () => {
      media.removeEventListener('change', resize);
      window.removeEventListener('popstate', close);
      window.removeEventListener('hashchange', close);
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, close]);

  return <dialog ref={ref} id="mobile-sidebar" className="sidebar-drawer" aria-label="Menu tài khoản" onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === ref.current) close(); }}><SidebarContent user={user} close={close} /></dialog>;
}

export function SignedInLayout({ user, children }: { user: User; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return <div className="signed-in-shell">
    <aside className="desktop-sidebar" aria-label="Thanh điều hướng bên trái"><SidebarContent user={user} /></aside>
    <SidebarDrawer user={user} open={open} close={close} />
    <div className="app-content"><Header authPage={false} onOpenSidebar={() => setOpen(true)} sidebarOpen={open} />{children}</div>
  </div>;
}
