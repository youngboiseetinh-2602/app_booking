import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

export function ConfirmChange({ title, children, busy, confirm, cancel }: {
  title: string; children: ReactNode; busy: boolean; confirm: () => void; cancel: () => void;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { panel.current?.focus(); }, []);
  return <div ref={panel} className="staff-room-confirmation manager-confirmation" role="group" aria-labelledby={id} tabIndex={-1}>
    <h3 id={id}>{title}</h3>{children}<div className="review-form-actions"><button type="button" className="button button-primary" disabled={busy} onClick={confirm}>{busy ? 'Đang lưu…' : 'Xác nhận lưu'}</button><button type="button" className="button button-outline" disabled={busy} onClick={cancel}>Quay lại chỉnh sửa</button></div>
  </div>;
}
