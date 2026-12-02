import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../components/Field';
import { ApiError, errorMessage } from '../../lib/api';
import { updateRoom } from './api';
import type { RoomUpdate, StaffRoom } from './api';

export function RoomEditor({ room, token, saved, cancel }: { room: StaffRoom; token: string; saved: (message: string) => void; cancel: () => void }) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  const inFlight = useRef<AbortController | null>(null);
  const restoreAfterConfirmation = useRef(false);
  const [name, setName] = useState(room.name);
  const [status, setStatus] = useState(room.status);
  const [validation, setValidation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<RoomUpdate | null>(null);
  const changed = name.trim() !== room.name || status !== room.status;
  useEffect(() => {
    form.current?.querySelector('input')?.focus();
    return () => inFlight.current?.abort();
  }, []);
  useEffect(() => {
    if (pending) confirmation.current?.focus();
    else if (restoreAfterConfirmation.current) { restoreAfterConfirmation.current = false; form.current?.querySelector('input')?.focus(); }
  }, [pending]);

  async function save(input: RoomUpdate): Promise<void> {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller; setBusy(true); setError('');
    try {
      const message = await updateRoom(room.id, input, token, controller.signal);
      if (!controller.signal.aborted) saved(message);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof ApiError && (failure.status === 0 || failure.status >= 500)
          ? 'Chưa xác định được kết quả cập nhật. Hãy làm mới danh sách để kiểm tra trước khi gửi lại.' : errorMessage(failure));
        setPending(null);
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      if (inFlight.current === controller) inFlight.current = null;
    }
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!changed || inFlight.current || pending) return;
    const trimmed = name.trim();
    const message = !trimmed ? 'Vui lòng nhập tên phòng.' : trimmed.length > 50 ? 'Tên phòng tối đa 50 ký tự.' : '';
    setValidation(message); setError('');
    if (message) { form.current?.querySelector('input')?.focus(); return; }
    const input: RoomUpdate = {};
    if (trimmed !== room.name) input.name = trimmed;
    if (status !== room.status) input.status = status;
    if (input.status) setPending(input);
    else void save(input);
  }

  return <form ref={form} className="staff-room-editor" aria-label={`Cập nhật ${room.name}`} onSubmit={submit} noValidate aria-busy={busy}>
    {error && <div className="feedback error" role="alert">{error}</div>}
    <fieldset className="review-form-fields" disabled={busy || pending !== null}>
      <Field label="Tên phòng" name="roomName" value={name} error={validation} maxLength={50} required onChange={event => { setName(event.target.value); setValidation(''); setError(''); }} />
      <div className="field"><label htmlFor={`${id}-status`}>Trạng thái phòng</label><select id={`${id}-status`} value={status} onChange={event => { setStatus(event.target.value === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE'); setError(''); }}><option value="ACTIVE">Đang mở</option><option value="INACTIVE">Tạm ngưng</option></select></div>
      <button className="button button-primary" type="submit" disabled={!changed || busy || pending !== null}>{busy ? 'Đang lưu…' : 'Lưu thay đổi phòng'}</button>
    </fieldset>
    {pending && <div ref={confirmation} tabIndex={-1} className="staff-room-confirmation" role="group" aria-labelledby={`${id}-confirmation-title`}><h4 id={`${id}-confirmation-title`}>Xác nhận đổi trạng thái phòng</h4><p>{pending.name || room.name}: {status === 'ACTIVE' ? 'Đang mở' : 'Tạm ngưng'}. Tạm ngưng chỉ ngăn đặt phòng mới, không tự hủy các booking đã có.</p><div className="review-form-actions"><button type="button" className="button button-primary" disabled={busy} onClick={() => { void save(pending); }}>{busy ? 'Đang lưu…' : 'Xác nhận cập nhật'}</button><button type="button" className="button button-outline" disabled={busy} onClick={() => { restoreAfterConfirmation.current = true; setPending(null); }}>Quay lại chỉnh sửa</button></div></div>}
    <button className="button button-outline staff-cancel-edit" type="button" disabled={busy} onClick={cancel}>Hủy chỉnh sửa</button>
  </form>;
}
