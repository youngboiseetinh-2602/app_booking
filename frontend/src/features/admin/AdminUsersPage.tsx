import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { useAuth } from '../auth/auth-context';
import { parsePage } from '../staff/filters';
import { getAllUsers, updateUserStatusByAdmin } from '../users/api';
import type { UserPageData } from '../users/api';
import { UserManagementCard } from '../users/UserManagementCard';

type UsersState = { status: 'loading'; key: number } | { status: 'ready'; key: number; data: UserPageData } | { status: 'error'; key: number; message: string };
const path = '/quan-tri/nguoi-dung';

export function AdminUsersPage({ search }: { search: string }) {
  const { state: auth } = useAuth();
  const allowed = auth.status === 'authenticated' && auth.user.role === 'ADMIN' && auth.user.status === 'ACTIVE';
  return <main id="main-content" className="staff-page container">
    <span className="eyebrow">QUẢN TRỊ HỆ THỐNG</span><h1 id="page-title" tabIndex={-1}>Quản lý người dùng</h1>
    {auth.status === 'loading' && <p role="status">Đang kiểm tra phiên đăng nhập…</p>}
    {auth.status === 'guest' && <div className="empty-state"><h2>Đăng nhập bằng tài khoản quản trị</h2><Link className="button button-primary" to={`/dang-nhap?${new URLSearchParams({ next: path + search })}`}>Đăng nhập để tiếp tục</Link></div>}
    {auth.status === 'authenticated' && !allowed && <div className="feedback error" role="alert">Khu vực này dành cho ADMIN đang hoạt động.</div>}
    {auth.status === 'authenticated' && allowed && <AdminUsers key={`${auth.user.id}:${auth.session.token}:${search}`} currentUserId={auth.user.id} token={auth.session.token} page={parsePage(search)} />}
  </main>;
}

function AdminUsers({ currentUserId, token, page }: { currentUserId: string; token: string; page: number }) {
  const { signOut } = useAuth();
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<UsersState>({ status: 'loading', key: revision });
  const [success, setSuccess] = useState('');
  const successRef = useRef<HTMLParagraphElement>(null);
  const current: UsersState = state.key === revision ? state : { status: 'loading', key: revision };
  useEffect(() => {
    const controller = new AbortController();
    getAllUsers(page, token, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ status: 'ready', key: revision, data });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', key: revision, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [page, token, revision]);
  useEffect(() => { if (success) successRef.current?.focus({ preventScroll: true }); }, [success, revision]);
  return <>
    <div className="manager-panel-heading"><div><h2>Tài khoản trên toàn hệ thống</h2><p className="staff-description">Quản lý trạng thái tài khoản khách hàng, nhân viên, quản lý và quản trị viên. Danh sách sắp theo tên đăng nhập, 10 tài khoản mỗi trang.</p></div></div>
    {success && <p ref={successRef} tabIndex={-1} className="feedback success" role="status">{success}</p>}
    <div className="history-toolbar"><p>{current.status === 'ready' ? `${current.data.total} tài khoản · Trang ${page}` : 'Danh sách người dùng'}</p><button className="button button-outline button-small" disabled={current.status === 'loading'} onClick={() => { setSuccess(''); setRevision(value => value + 1); }}>Làm mới người dùng</button></div>
    {current.status === 'loading' && <div className="empty-state" role="status" aria-busy="true">Đang tải người dùng…</div>}
    {current.status === 'error' && <div className="empty-state" role="alert"><h2>Chưa thể tải người dùng</h2><p>{current.message}</p><button className="button button-outline" onClick={() => setRevision(value => value + 1)}>Thử lại người dùng</button></div>}
    {current.status === 'ready' && <>
      {current.data.users.length > 0 ? <div className="manager-staff-grid">{current.data.users.map(user => <UserManagementCard key={user.id} user={user} ownAccount={user.id === currentUserId}
        save={(status, signal) => updateUserStatusByAdmin(user.id, status, token, signal)}
        saved={(message, status) => { if (user.id === currentUserId && status === 'INACTIVE') { signOut(); return; } setSuccess(message); setRevision(value => value + 1); }} />)}</div>
        : <div className="empty-state"><h2>Không có tài khoản ở trang này</h2><p>Làm mới danh sách hoặc quay về trang trước.</p></div>}
      <nav className="history-pagination" aria-label="Phân trang người dùng">{page > 1 && <Link className="button button-outline" to={`${path}?page=${page - 1}`}>Trang trước</Link>}<span aria-current="page">Trang {page}</span>{page < 100_000 && page * 10 < current.data.total && <Link className="button button-outline" to={`${path}?page=${page + 1}`}>Trang sau</Link>}</nav>
    </>}
  </>;
}
