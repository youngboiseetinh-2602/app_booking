import { Link, navigate, useLocation } from '../lib/router';
import { useAuth } from '../features/auth/auth-context';
import { Icon } from './Icon';
import { HeaderSearch } from './HeaderSearch';

export function Brand() {
  return <Link to="/" className="brand" aria-label="Lá Stay — Trang chính"><span className="brand-symbol"><Icon name="leaf" size={25} /></span><span>Lá<span className="brand-stay">stay</span><span className="brand-dot">.</span></span></Link>;
}

interface HeaderProps {
  authPage: boolean;
  onOpenSidebar?: () => void;
  sidebarOpen?: boolean;
}

export function Header({ authPage, onOpenSidebar, sidebarOpen = false }: HeaderProps) {
  const { state, signOut } = useAuth();
  const location = useLocation();
  const url = new URL(location, window.location.origin);
  return <header className="site-header">
    <div className="header-inner">
      <div className="header-brand-group">
        {onOpenSidebar && <button className="icon-button sidebar-menu-button" aria-label="Mở menu điều hướng" aria-expanded={sidebarOpen} aria-controls="mobile-sidebar" onClick={onOpenSidebar}><Icon name="menu" size={23} /></button>}
        <Brand />
      </div>
      <HeaderSearch />
      {!onOpenSidebar && <nav aria-label="Điều hướng chính" className="desktop-nav"><Link to="/" aria-current={!authPage && url.pathname === '/' ? 'page' : undefined}>Khám phá</Link><Link to="/dat-phong" aria-current={url.pathname === '/dat-phong' ? 'page' : undefined}>Đặt phòng <Icon name="arrow" size={15} /></Link></nav>}
      <div className="header-actions">
        {state.status === 'loading' ? <span className="session-loading" role="status">Đang kiểm tra phiên…</span> : state.status === 'authenticated' ? <>
          <span className="user-greeting"><Icon name="user" size={17} /><span>Chào, <strong>{state.user.fullName}</strong></span></span>
          {!onOpenSidebar && <button className="button button-outline button-small" onClick={() => { signOut(); navigate('/'); }}>Đăng xuất</button>}
        </> : <><Link to="/dang-nhap" className="login-link" aria-current={window.location.pathname === '/dang-nhap' ? 'page' : undefined}>Đăng nhập</Link><Link to="/dang-ky" className="button button-primary button-small">Đăng ký <Icon name="arrow" size={16} /></Link></>}
      </div>
    </div>
  </header>;
}
