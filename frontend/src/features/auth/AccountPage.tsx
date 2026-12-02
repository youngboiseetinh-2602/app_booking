import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { Link, navigate } from '../../lib/router';
import { useAuth } from './auth-context';
import { ProfileEditor } from './ProfileEditor';

export function AccountPage() {
  const { state } = useAuth();
  const [editing, setEditing] = useState(false);
  const [success, setSuccess] = useState('');
  const editButton = useRef<HTMLButtonElement>(null);
  const restoreEditFocus = useRef(false);
  useEffect(() => {
    if (!editing && restoreEditFocus.current) {
      restoreEditFocus.current = false;
      editButton.current?.focus({ preventScroll: true });
    }
  }, [editing]);
  useEffect(() => { if (state.status === 'guest') navigate('/dang-nhap', true); }, [state.status]);
  if (state.status !== 'authenticated') return <main id="main-content" className="account-page container"><p role="status">Đang kiểm tra phiên đăng nhập…</p></main>;
  const { user } = state;
  function finish(saved: boolean): void {
    restoreEditFocus.current = true;
    setEditing(false);
    if (saved) setSuccess('Cập nhật thông tin cá nhân thành công.');
  }
  return <main id="main-content" className="account-page container">
    <span className="eyebrow">TÀI KHOẢN CỦA BẠN</span>
    <h1 id="page-title" tabIndex={-1}>Thông tin tài khoản</h1>
    <p className="account-description">Thông tin bạn đang sử dụng trên hệ thống Lá Stay.</p>
    {success && <div className="feedback success profile-success" role="status"><Icon name="check" size={19} />{success}</div>}
    <section className="account-card" aria-labelledby="account-details-title">
      <div className="account-card-heading"><h2 id="account-details-title">Hồ sơ cá nhân</h2>{!editing && <button ref={editButton} className="button button-outline button-small" onClick={() => { setSuccess(''); setEditing(true); }}><Icon name="edit" size={16} />Chỉnh sửa thông tin</button>}</div>
      {editing ? <ProfileEditor user={user} saved={() => finish(true)} cancel={() => finish(false)} /> : <dl className="account-facts">
        <div><dt>Họ và tên</dt><dd>{user.fullName}</dd></div>
        <div><dt>Tên đăng nhập</dt><dd>{user.username}</dd></div>
        <div><dt>Email</dt><dd>{user.email}</dd></div>
        <div><dt>Số điện thoại</dt><dd>{user.phone || 'Chưa cung cấp'}</dd></div>
        <div><dt>Trạng thái</dt><dd><span className="status-badge"><Icon name="check" size={15} />Đang hoạt động</span></dd></div>
      </dl>}
      <p className="account-shared-note"><Icon name="leaf" size={19} />Tài khoản của bạn được dùng chung để khám phá các khách sạn trên toàn hệ thống.</p>
    </section>
    <Link to="/dat-phong" className="button button-primary">Đặt phòng <Icon name="arrow" size={18} /></Link>
  </main>;
}
