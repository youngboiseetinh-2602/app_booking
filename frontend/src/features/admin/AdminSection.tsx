import type { ReactNode } from 'react';
import { Link } from '../../lib/router';
import { useAuth } from '../auth/auth-context';

export function AdminNav({ current }: { current: 'hotels' | 'users' }) {
  return <nav className="staff-tabs" aria-label="Công việc quản trị"><Link to="/quan-tri/khach-san" aria-current={current === 'hotels' ? 'page' : undefined}>Khách sạn</Link><Link to="/quan-tri/nguoi-dung" aria-current={current === 'users' ? 'page' : undefined}>Người dùng</Link></nav>;
}

export function AdminSection({ title, next, children }: { title: string; next: string; children: (token: string) => ReactNode }) {
  const { state: auth } = useAuth();
  const allowed = auth.status === 'authenticated' && auth.user.role === 'ADMIN' && auth.user.status === 'ACTIVE';
  return <main id="main-content" className="staff-page admin-page container">
    <span className="eyebrow">QUẢN TRỊ HỆ THỐNG</span><h1 id="page-title" tabIndex={-1}>{title}</h1>
    {auth.status === 'loading' && <p role="status">Đang kiểm tra phiên đăng nhập…</p>}
    {auth.status === 'guest' && <div className="empty-state"><h2>Đăng nhập bằng tài khoản quản trị</h2><Link className="button button-primary" to={`/dang-nhap?${new URLSearchParams({ next })}`}>Đăng nhập để tiếp tục</Link></div>}
    {auth.status === 'authenticated' && !allowed && <div className="feedback error" role="alert">Khu vực này dành cho ADMIN đang hoạt động.</div>}
    {auth.status === 'authenticated' && allowed && <><AdminNav current="hotels" />{children(auth.session.token)}</>}
  </main>;
}
