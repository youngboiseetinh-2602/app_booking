import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Role, User } from '../auth/api';
import type { UserStatus } from './api';
import { UserStatusEditor } from './UserStatusEditor';
import type { SaveUserStatus } from './UserStatusEditor';

const roleLabels: Record<Role, string> = { CUSTOMER: 'Khách hàng', STAFF: 'Nhân viên STAFF', MANAGER: 'Quản lý khách sạn', ADMIN: 'Quản trị hệ thống' };

export function UserManagementCard({ user, ownAccount = false, disabled = false, save, saved, actions }: {
  user: User; ownAccount?: boolean; disabled?: boolean; save: SaveUserStatus; saved: (message: string, status: UserStatus) => void; actions?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (!editing && restoreFocus.current) { restoreFocus.current = false; trigger.current?.focus({ preventScroll: true }); }
  }, [editing]);
  return <article className="manager-staff-card user-management-card" aria-label={`Tài khoản ${user.username}`}>
    <div className="review-card-heading"><div><span className="eyebrow">{roleLabels[user.role]}</span><h3>{user.fullName}</h3></div><span className={`status-badge ${user.status === 'INACTIVE' ? 'inactive' : ''}`}>{user.status === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm khóa'}</span></div>
    <dl className="manager-facts"><div><dt>Tên đăng nhập</dt><dd>{user.username}{ownAccount ? ' · Bạn' : ''}</dd></div><div><dt>Email</dt><dd>{user.email}</dd></div><div><dt>Điện thoại</dt><dd>{user.phone || 'Chưa cung cấp'}</dd></div></dl>
    {editing ? <UserStatusEditor user={user} ownAccount={ownAccount} save={save} saved={saved} cancel={() => { restoreFocus.current = true; setEditing(false); }} />
      : <div className="user-card-actions"><button ref={trigger} type="button" className="button button-outline user-edit-button" disabled={disabled} onClick={() => setEditing(true)}>Chỉnh sửa trạng thái</button>{actions}</div>}
  </article>;
}
