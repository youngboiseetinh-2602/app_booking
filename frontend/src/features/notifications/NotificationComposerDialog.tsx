import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Field } from '../../components/Field';
import { ApiError, errorMessage } from '../../lib/api';
import { useDialogDismiss } from '../../lib/useDialogDismiss';
import { createNotification } from './api';

export function NotificationComposerDialog({ heading, eyebrow, receiverId, token, close, sent, children }: {
  heading: string; eyebrow: string; receiverId: string | null; token: string;
  close: () => void; sent: (message: string) => void; children: ReactNode;
}) {
  const id = useId();
  const { dialogRef: dialog, dismiss, closing } = useDialogDismiss(close);
  const inFlight = useRef<AbortController | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState({ title: '', message: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const previous = document.activeElement;
    const element = dialog.current;
    const overflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      inFlight.current?.abort(); element?.close(); document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [dialog]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (inFlight.current || closing.current) return;
    const validation = {
      title: !title.trim() ? 'Vui lòng nhập tiêu đề thông báo.' : title.length > 255 ? 'Tiêu đề thông báo tối đa 255 ký tự.' : '',
      message: !message.trim() ? 'Vui lòng nhập nội dung thông báo.' : '',
    };
    setErrors(validation); setError('');
    if (validation.title || validation.message) {
      dialog.current?.querySelector<HTMLElement>(validation.title ? 'input[name="title"]' : 'textarea[name="message"]')?.focus();
      return;
    }
    const controller = new AbortController();
    inFlight.current = controller; setBusy(true);
    try {
      const result = await createNotification(receiverId, { title, message }, token, controller.signal);
      if (!controller.signal.aborted) sent(result);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof ApiError && (failure.status === 0 || failure.status >= 500)
        ? receiverId === null
          ? 'Chưa xác định được thông báo đã gửi hay chưa. Hãy làm mới danh sách thông báo để kiểm tra trước khi gửi lại.'
          : 'Chưa xác định được thông báo đã gửi hay chưa. Vui lòng kiểm tra với người nhận trước khi gửi lại.'
        : errorMessage(failure));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      if (inFlight.current === controller) inFlight.current = null;
    }
  }

  return <dialog ref={dialog} className="cancel-booking-dialog" aria-labelledby={`${id}-heading`} onCancel={event => { event.preventDefault(); if (!inFlight.current) dismiss(); }}>
    <span className="eyebrow">{eyebrow}</span><h2 id={`${id}-heading`}>{heading}</h2>
    {children}
    <form className="review-form" onSubmit={event => { void submit(event); }} noValidate aria-busy={busy}>
      {error && <div ref={errorRef} tabIndex={-1} className="feedback error" role="alert">{error}</div>}
      <fieldset className="review-form-fields" disabled={busy}>
        <Field autoFocus label="Tiêu đề thông báo" name="title" value={title} required maxLength={255} error={errors.title} onChange={event => { setTitle(event.target.value); setErrors(previous => ({ ...previous, title: '' })); setError(''); }} />
        <div className="field"><label htmlFor={`${id}-message`}>Nội dung thông báo</label>
          <textarea id={`${id}-message`} name="message" value={message} required rows={4} aria-invalid={errors.message ? true : undefined} aria-describedby={errors.message ? `${id}-message-error` : undefined} onChange={event => { setMessage(event.target.value); setErrors(previous => ({ ...previous, message: '' })); setError(''); }} />
          {errors.message && <span className="field-message" id={`${id}-message-error`}>{errors.message}</span>}
        </div>
      </fieldset>
      <div className="cancel-dialog-actions"><button type="button" className="button button-outline" disabled={busy} onClick={dismiss}>Hủy</button><button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi thông báo'}</button></div>
    </form>
  </dialog>;
}
