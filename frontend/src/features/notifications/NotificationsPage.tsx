import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { useAuth } from '../auth/auth-context';
import type { Role } from '../auth/api';
import { formatBookingTime } from '../bookings/history-api';
import { getMyNotifications } from './api';
import type { UserNotification } from './api';
import { NotificationComposerDialog } from './NotificationComposerDialog';

type NotificationsState = { status: 'loading'; key: number }
  | { status: 'ready'; key: number; notifications: UserNotification[] }
  | { status: 'error'; key: number; message: string };

export function NotificationsPage() {
  const { state: auth } = useAuth();
  return <main id="main-content" className="notifications-page container">
    <div className="history-heading"><div><span className="eyebrow">HỘP THƯ CỦA BẠN</span><h1 id="page-title" tabIndex={-1}>Thông báo</h1><p>Cập nhật về đặt phòng và thông báo từ hệ thống.</p></div></div>
    {auth.status === 'loading' && <p role="status">Đang kiểm tra phiên đăng nhập…</p>}
    {auth.status === 'guest' && <div className="empty-state"><h2>Đăng nhập để xem thông báo</h2><p>Thông báo cá nhân và thông báo chung sẽ xuất hiện tại đây.</p><Link to={`/dang-nhap?${new URLSearchParams({ next: '/thong-bao' })}`} className="button button-primary">Đăng nhập để tiếp tục</Link></div>}
    {auth.status === 'authenticated' && <NotificationInbox key={`${auth.user.id}:${auth.session.token}`} userId={auth.user.id} role={auth.user.role} token={auth.session.token} />}
  </main>;
}

function NotificationInbox({ userId, role, token }: { userId: string; role: Role; token: string }) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<NotificationsState>({ status: 'loading', key: revision });
  const [creating, setCreating] = useState(false);
  const [success, setSuccess] = useState('');
  const successRef = useRef<HTMLParagraphElement>(null);
  const current: NotificationsState = state.key === revision ? state : { status: 'loading', key: revision };

  useEffect(() => {
    const controller = new AbortController();
    getMyNotifications(userId, token, controller.signal).then(notifications => {
      if (!controller.signal.aborted) setState({ status: 'ready', key: revision, notifications });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', key: revision, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [userId, token, revision]);
  useEffect(() => { if (success) successRef.current?.focus({ preventScroll: true }); }, [success]);

  return <>
    {success && <p ref={successRef} tabIndex={-1} className="feedback success" role="status">{success}</p>}
    <div className="history-toolbar"><p>{current.status === 'ready' ? `${current.notifications.length} thông báo` : 'Thông báo gửi đến bạn và toàn hệ thống'}</p><div className="review-form-actions">
      {role === 'ADMIN' && <button className="button button-primary button-small" disabled={creating} onClick={() => { setSuccess(''); setCreating(true); }}><Icon name="bell" size={16} />Tạo thông báo</button>}
      <button className="button button-outline button-small" disabled={current.status === 'loading' || creating} onClick={() => { setSuccess(''); setRevision(value => value + 1); }}>Làm mới thông báo</button>
    </div></div>
    {current.status === 'loading' && <div className="empty-state" role="status" aria-busy="true">Đang tải thông báo…</div>}
    {current.status === 'error' && <div className="empty-state" role="alert"><h2>Chưa thể tải thông báo</h2><p>{current.message}</p><button className="button button-primary" onClick={() => setRevision(value => value + 1)}>Thử lại</button></div>}
    {current.status === 'ready' && (current.notifications.length === 0
      ? <div className="empty-state notifications-empty"><Icon name="bell" size={32} /><h2>Bạn chưa có thông báo nào</h2><p>Khi có cập nhật về đơn đặt phòng hoặc thông báo chung, bạn sẽ thấy tại đây.</p></div>
      : <ol className="notifications-list" aria-label="Thông báo đã nhận">{current.notifications.map(notification => <li key={notification.id}><NotificationCard notification={notification} /></li>)}</ol>)}
    {role === 'ADMIN' && creating && <NotificationComposerDialog heading="Tạo thông báo toàn cục" eyebrow="THÔNG BÁO TOÀN HỆ THỐNG" receiverId={null} token={token} close={() => setCreating(false)} sent={result => { setSuccess(result); setCreating(false); setRevision(value => value + 1); }}>
      <p>Thông báo sẽ được gửi đến tất cả người dùng trong hệ thống.</p>
    </NotificationComposerDialog>}
  </>;
}

function NotificationCard({ notification }: { notification: UserNotification }) {
  const [expanded, setExpanded] = useState(false);
  const global = notification.receiverId === null;
  const messageId = `notification-message-${notification.id}`;
  return <article className="notification-card" aria-labelledby={`notification-${notification.id}`}>
    <span className="notification-symbol" aria-hidden="true"><Icon name="bell" size={20} /></span>
    <div className="notification-content">
      <div className="notification-topline"><span className={`notification-scope${global ? ' global' : ''}`}>{global ? 'Toàn hệ thống' : 'Gửi riêng'}</span><time dateTime={notification.createdAt}>{formatBookingTime(notification.createdAt)}</time></div>
      <h2 id={`notification-${notification.id}`}>{notification.title}</h2>
      <button type="button" className="notification-toggle" aria-expanded={expanded} aria-controls={messageId} onClick={() => setExpanded(value => !value)}>{expanded ? 'Thu gọn' : 'Xem thêm'}</button>
      <p id={messageId} className="notification-message" hidden={!expanded}>{notification.message}</p>
      <div className="notification-people"><span>Từ: <strong>{notification.senderName}</strong></span><span>Gửi đến: <strong>{global ? 'Tất cả người dùng' : notification.receiverName}</strong></span></div>
    </div>
  </article>;
}
