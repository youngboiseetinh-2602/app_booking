import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../components/Field';
import type { Registration } from '../auth/api';
import { emptyFields, validateAuth } from '../auth/validation';
import type { AuthFields, FieldErrors } from '../auth/validation';
import { useManagerMutation } from '../manager/useManagerMutation';

export function CreateHotelUserForm({ role, description, create, saved, cancel }: {
  role: 'STAFF' | 'MANAGER'; description: string;
  create: (input: Registration, signal: AbortSignal) => Promise<string>;
  saved: (message: string) => void; cancel: () => void;
}) {
  const person = role === 'STAFF' ? 'nhân viên' : 'quản lý';
  const form = useRef<HTMLFormElement>(null);
  const [fields, setFields] = useState<AuthFields>(emptyFields);
  const [errors, setErrors] = useState<FieldErrors>({});
  const mutation = useManagerMutation();
  useEffect(() => { form.current?.querySelector('input')?.focus(); }, []);
  function update(name: keyof AuthFields, value: string): void {
    setFields(previous => ({ ...previous, [name]: value })); setErrors(previous => ({ ...previous, [name]: undefined })); mutation.clearError();
  }
  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const validation = validateAuth(fields, 'register');
    setErrors(validation);
    const first = Object.keys(validation)[0];
    if (first) { form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(); return; }
    const input: Registration = { username: fields.username.trim(), fullName: fields.fullName.trim(), email: fields.email.trim(), password: fields.password };
    if (fields.phone.trim()) input.phone = fields.phone.trim();
    void mutation.run(signal => create(input, signal), message => { setFields(emptyFields); saved(message); });
  }
  return <form ref={form} className="manager-form review-form" aria-label={`Tạo ${person}`} onSubmit={submit} noValidate aria-busy={mutation.busy}>
    <p className="staff-description">{description}</p>
    {mutation.error && <div className="feedback error" role="alert">{mutation.error}</div>}
    <fieldset className="review-form-fields" disabled={mutation.busy}><div className="manager-field-grid">
      <Field name="username" label={`Tên đăng nhập ${person}`} value={fields.username} maxLength={50} autoComplete="off" required error={errors.username} onChange={event => update('username', event.target.value)} />
      <Field name="fullName" label={`Họ và tên ${person}`} value={fields.fullName} maxLength={100} autoComplete="off" required error={errors.fullName} onChange={event => update('fullName', event.target.value)} />
      <Field name="email" label={`Email ${person}`} type="email" value={fields.email} maxLength={255} autoComplete="off" required error={errors.email} onChange={event => update('email', event.target.value)} />
      <Field name="phone" label={`Điện thoại ${person}`} type="tel" value={fields.phone} maxLength={15} autoComplete="off" optional error={errors.phone} onChange={event => update('phone', event.target.value)} />
      <Field name="password" label={`Mật khẩu ${person}`} type="password" value={fields.password} maxLength={128} autoComplete="new-password" required error={errors.password} onChange={event => update('password', event.target.value)} />
      <Field name="confirmPassword" label="Nhập lại mật khẩu" type="password" value={fields.confirmPassword} maxLength={128} autoComplete="new-password" required error={errors.confirmPassword} onChange={event => update('confirmPassword', event.target.value)} />
    </div><button className="button button-primary" type="submit">{mutation.busy ? 'Đang tạo…' : `Tạo tài khoản ${role}`}</button></fieldset>
    <button className="button button-outline manager-cancel" type="button" disabled={mutation.busy} onClick={cancel}>Hủy tạo {person}</button>
  </form>;
}
