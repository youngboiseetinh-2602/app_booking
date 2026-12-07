import type { User } from '../auth/api';
import { NotificationComposerDialog } from '../notifications/NotificationComposerDialog';

export function StaffNotificationDialog({ staff, token, close, sent }: {
  staff: User; token: string; close: () => void; sent: (message: string) => void;
}) {
  return <NotificationComposerDialog heading="Gửi thông báo" eyebrow="GỬI RIÊNG CHO NHÂN VIÊN" receiverId={staff.id} token={token} close={close} sent={sent}>
    <p className="cancel-hotel">{staff.fullName}</p><p>Tài khoản: {staff.username}</p>
  </NotificationComposerDialog>;
}
