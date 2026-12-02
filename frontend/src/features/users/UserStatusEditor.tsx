import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { User } from '../auth/api';
import { ConfirmChange } from '../manager/ConfirmChange';
import { useManagerMutation } from '../manager/useManagerMutation';
import type { UserStatus } from './api';

export type SaveUserStatus = (status: UserStatus, signal: AbortSignal) => Promise<string>;

export function UserStatusEditor({ user, ownAccount, save, saved, cancel }: {
  user: User; ownAccount: boolean; save: SaveUserStatus; saved: (message: string, status: UserStatus) => void; cancel: () => void;
}) {
  const id = useId();
  const select = useRef<HTMLSelectElement>(null);
  const [status, setStatus] = useState<UserStatus>(user.status);
  const [confirming, setConfirming] = useState(false);
  const mutation = useManagerMutation();
  useEffect(() => { select.current?.focus(); }, []);
  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (status === user.status || mutation.busy || confirming) return;
    mutation.clearError();
    setConfirming(true);
  }
  async function confirm(): Promise<void> {
    await mutation.run(signal => save(status, signal), message => saved(message, status));
    setConfirming(false);
    requestAnimationFrame(() => select.current?.focus());
  }
  return <form className="staff-room-editor user-status-editor" aria-label={`Chỉnh sửa trạng thái ${user.username}`} onSubmit={submit} aria-busy={mutation.busy}>
    {mutation.error && <div className="feedback error" role="alert">{mutation.error}</div>}
    <fieldset className="review-form-fields" disabled={mutation.busy || confirming}>
      <div className="field"><label htmlFor={id}>Trạng thái hoạt động</label><select ref={select} id={id} value={status} onChange={event => { setStatus(event.target.value === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE'); mutation.clearError(); }}><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Tạm khóa</option></select></div>
      <button type="submit" className="button button-primary" disabled={status === user.status}>Lưu thay đổi</button>
    </fieldset>
    {confirming && <ConfirmChange title="Xác nhận đổi trạng thái tài khoản" busy={mutation.busy} confirm={() => { void confirm(); }} cancel={() => { setConfirming(false); requestAnimationFrame(() => select.current?.focus()); }}>
      <p><strong>{user.fullName}</strong> ({user.username}) sẽ {status === 'INACTIVE' ? 'bị tạm khóa. Tài khoản không thể đăng nhập hoặc tiếp tục sử dụng phiên đăng nhập hiện tại.' : 'được mở lại và có thể đăng nhập.'}</p>
      {ownAccount && status === 'INACTIVE' && <p>Bạn đang tắt tài khoản của chính mình. Phiên đăng nhập của bạn sẽ kết thúc sau khi lưu.</p>}
    </ConfirmChange>}
    <button type="button" className="button button-outline staff-cancel-edit" disabled={mutation.busy} onClick={cancel}>Hủy chỉnh sửa</button>
  </form>;
}
