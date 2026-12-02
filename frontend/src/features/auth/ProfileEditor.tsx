import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { errorMessage } from '../../lib/api';
import type { ProfileUpdate, User } from './api';
import { useAuth } from './auth-context';

interface ProfileFields { fullName: string; email: string; phone: string }
type ProfileErrors = Partial<Record<keyof ProfileFields, string>>;

export function ProfileEditor({ user, saved, cancel }: { user: User; saved: () => void; cancel: () => void }) {
  const { saveProfile } = useAuth();
  const [fields, setFields] = useState<ProfileFields>({ fullName: user.fullName, email: user.email, phone: user.phone || '' });
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => {
    formRef.current?.querySelector('input')?.focus();
    return () => inFlight.current?.abort();
  }, []);

  const input: ProfileUpdate = {};
  const fullName = fields.fullName.trim();
  const email = fields.email.trim();
  const phone = fields.phone.trim() || null;
  if (fullName !== user.fullName) input.fullName = fullName;
  if (email !== user.email) input.email = email;
  if (phone !== user.phone) input.phone = phone;
  const changed = Object.keys(input).length > 0;

  function update(name: keyof ProfileFields, value: string): void {
    setFields(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: undefined }));
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (inFlight.current || !changed) return;
    const validation: ProfileErrors = {};
    if (!fullName) validation.fullName = 'Vui lòng nhập họ và tên.';
    else if (fullName.length > 100) validation.fullName = 'Họ và tên tối đa 100 ký tự.';
    if (!email) validation.email = 'Vui lòng nhập email.';
    else if (email.length > 255) validation.email = 'Email tối đa 255 ký tự.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) validation.email = 'Vui lòng nhập email đúng định dạng.';
    if (phone && phone.length > 15) validation.phone = 'Số điện thoại tối đa 15 ký tự.';
    setErrors(validation);
    setError('');
    const first = Object.keys(validation)[0];
    if (first) { formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus(); return; }
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    try {
      await saveProfile(input, controller.signal);
      if (!controller.signal.aborted) saved();
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorMessage(failure));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      inFlight.current = null;
    }
  }

  return <form ref={formRef} className="profile-edit-form" aria-label="Chỉnh sửa hồ sơ cá nhân" onSubmit={submit} noValidate aria-busy={busy}>
    <p className="profile-edit-description">Cập nhật thông tin để các khách sạn có thể liên hệ với bạn khi cần.</p>
    {error && <div className="feedback error" role="alert">{error}</div>}
    <fieldset disabled={busy} className="profile-edit-fields">
      <Field name="fullName" label="Họ và tên" value={fields.fullName} onChange={event => update('fullName', event.target.value)} error={errors.fullName} autoComplete="name" required maxLength={100} />
      <Field name="email" type="email" label="Email" value={fields.email} onChange={event => update('email', event.target.value)} error={errors.email} autoComplete="email" required maxLength={255} />
      <Field name="phone" type="tel" label="Số điện thoại" value={fields.phone} onChange={event => update('phone', event.target.value)} error={errors.phone} autoComplete="tel" optional maxLength={15} hint="Để trống nếu bạn muốn xóa số điện thoại đã lưu." />
      <div className="profile-edit-actions">
        <button className="button button-primary" type="submit" disabled={!changed || busy}>{busy ? <><span className="spinner" />Đang lưu…</> : <><Icon name="check" size={18} />Lưu thay đổi</>}</button>
        <button className="button button-outline" type="button" onClick={cancel} disabled={busy}>Hủy chỉnh sửa</button>
      </div>
    </fieldset>
  </form>;
}
