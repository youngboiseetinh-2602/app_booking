import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { parsePage } from '../staff/filters';
import { getHotelStaff } from './api';
import type { StaffPageData } from './api';
import { CreateStaffForm } from './CreateStaffForm';
import { updateStaffStatus } from '../users/api';
import { UserManagementCard } from '../users/UserManagementCard';
import type { User } from '../auth/api';
import { StaffNotificationDialog } from './StaffNotificationDialog';
import { Icon } from '../../components/Icon';

type StaffState = { status: 'loading'; key: number } | { status: 'ready'; key: number; data: StaffPageData } | { status: 'error'; key: number; message: string };

export function ManagerStaff({ hotelId, token, search }: { hotelId: string; token: string; search: string }) {
  const page = parsePage(search);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<StaffState>({ status: 'loading', key: revision });
  const [creating, setCreating] = useState(false);
  const [success, setSuccess] = useState('');
  const [recipient, setRecipient] = useState<User | null>(null);
  const successRef = useRef<HTMLParagraphElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const current: StaffState = state.key === revision ? state : { status: 'loading', key: revision };
  useEffect(() => {
    const controller = new AbortController();
    getHotelStaff(hotelId, page, token, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ status: 'ready', key: revision, data });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', key: revision, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [hotelId, page, token, revision]);
  useEffect(() => { if (success) successRef.current?.focus({ preventScroll: true }); }, [success, revision]);
  return <>
    {success && <p ref={successRef} tabIndex={-1} className="feedback success" role="status">{success}</p>}
    <div className="manager-panel-heading"><div><h2>Nhân viên thuộc khách sạn</h2><p className="staff-description">Bao gồm STAFF đang hoạt động và tạm khóa. Danh sách sắp theo tên đăng nhập, 10 nhân viên mỗi trang.</p></div><button ref={createButton} className="button button-primary" disabled={creating} onClick={() => { setSuccess(''); setCreating(true); }}>Tạo nhân viên mới</button></div>
    {creating && <section className="manager-panel"><h2>Tạo nhân viên</h2><CreateStaffForm token={token} saved={message => { setSuccess(message); setCreating(false); setRevision(value => value + 1); }} cancel={() => { setCreating(false); requestAnimationFrame(() => createButton.current?.focus()); }} /></section>}
    <div className="history-toolbar"><p>{current.status === 'ready' ? `${current.data.total} nhân viên · Trang ${page}` : 'Danh sách nhân viên khách sạn'}</p><button className="button button-outline button-small" disabled={current.status === 'loading' || creating} onClick={() => { setSuccess(''); setRevision(value => value + 1); }}>Làm mới nhân viên</button></div>
    {current.status === 'loading' && <div className="empty-state" role="status" aria-busy="true">Đang tải nhân viên…</div>}
    {current.status === 'error' && <div className="empty-state" role="alert"><h2>Chưa thể tải nhân viên</h2><p>{current.message}</p><button className="button button-outline" onClick={() => setRevision(value => value + 1)}>Thử lại nhân viên</button></div>}
    {current.status === 'ready' && <>
      {current.data.users.length > 0 ? <div className="manager-staff-grid">{current.data.users.map(user => <UserManagementCard key={user.id} user={user} disabled={creating}
        actions={<button type="button" className="button button-outline" disabled={creating} onClick={() => { setSuccess(''); setRecipient(user); }}><Icon name="bell" size={16} />Gửi thông báo</button>}
        save={(status, signal) => updateStaffStatus(user.id, status, token, signal)}
        saved={message => { setSuccess(message); setRevision(value => value + 1); }} />)}</div> : <div className="empty-state"><h2>Không có nhân viên ở trang này</h2><p>Tạo nhân viên mới hoặc quay về trang trước.</p></div>}
      <nav className="history-pagination" aria-label="Phân trang nhân viên">{page > 1 && <Link className="button button-outline" to={`/quan-ly/nhan-vien?page=${page - 1}`}>Trang trước</Link>}<span aria-current="page">Trang {page}</span>{page < 100_000 && page * 10 < current.data.total && <Link className="button button-outline" to={`/quan-ly/nhan-vien?page=${page + 1}`}>Trang sau</Link>}</nav>
    </>}
    {recipient && <StaffNotificationDialog staff={recipient} token={token} close={() => setRecipient(null)} sent={message => { setSuccess(message); setRecipient(null); }} />}
  </>;
}
