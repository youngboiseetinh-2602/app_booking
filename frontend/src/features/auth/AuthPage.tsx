import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { errorMessage } from '../../lib/api';
import { Link, navigate } from '../../lib/router';
import { register } from './api';
import { useAuth } from './auth-context';
import { emptyFields, validateAuth } from './validation';
import type { AuthFields, FieldErrors } from './validation';

export function AuthPage({ mode, registered }: { mode: 'login' | 'register'; registered: boolean }) {
  const isRegister = mode === 'register';
  const next = new URLSearchParams(window.location.search).get('next');
  let returnTo = '/';
  if (next) {
    try {
      const destination = new URL(next, window.location.origin);
      const allowed = ['/dat-phong', '/lich-su-dat-phong', '/danh-gia-cua-toi', '/thong-bao', '/nhan-vien/booking', '/nhan-vien/phong', '/quan-ly', '/quan-ly/khach-san', '/quan-ly/phong', '/quan-ly/nhan-vien', '/quan-tri/nguoi-dung', '/quan-tri', '/quan-tri/khach-san'].includes(destination.pathname) || /^\/(?:khach-san|quan-tri\/khach-san)\/[^/]+\/?$/.test(destination.pathname);
      if (next.startsWith('/') && destination.origin === window.location.origin && allowed) {
        returnTo = destination.pathname + destination.search + destination.hash;
      }
    } catch { /* Invalid return URLs use the home page. */ }
  }
  const nextQuery = returnTo === '/' ? '' : `?${new URLSearchParams({ next: returnTo })}`;
  const { state, signIn } = useAuth();
  const [fields, setFields] = useState<AuthFields>(emptyFields);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => () => inFlight.current?.abort(), []);

  useEffect(() => {
    if (state.status === 'authenticated') navigate(returnTo, true);
  }, [state.status, returnTo]);

  function update(name: keyof AuthFields, value: string): void {
    setFields(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: undefined }));
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const validation = validateAuth(fields, mode);
    setErrors(validation);
    setError('');
    if (Object.keys(validation).length) {
      const first = Object.keys(validation)[0];
      if (first) formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    try {
      if (isRegister) {
        await register({ username: fields.username.trim(), password: fields.password,
          fullName: fields.fullName.trim(), email: fields.email.trim(),
          ...(fields.phone.trim() ? { phone: fields.phone.trim() } : {}) }, controller.signal);
        const params = new URLSearchParams({ registered: '1' });
        if (returnTo !== '/') params.set('next', returnTo);
        if (!controller.signal.aborted) navigate(`/dang-nhap?${params}`, true);
      } else {
        await signIn({ username: fields.username.trim(), password: fields.password }, controller.signal);
        if (!controller.signal.aborted) navigate(returnTo, true);
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorMessage(failure));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      inFlight.current = null;
    }
  }

  const checking = state.status === 'loading';

  return <main id="main-content" className="auth-main">
    <aside className="auth-story" aria-label="Lá Stay">
      <img className="auth-image" src="/images/stay.jpg" alt="" />
      <div className="auth-story-overlay" />
      <div className="auth-story-content">
        <span className="eyebrow light">ĐI MỘT CHÚT. NGHỈ MỘT CHÚT.</span>
        <h2>Những chuyến đi hay<br />bắt đầu từ một<br /><em>chỗ nghỉ an yên.</em></h2>
        <p>Dành một khoảng riêng cho bạn.<br />Phần còn lại, bắt đầu cùng Lá.</p>
        <span className="story-mark"><Icon name="leaf" size={24} /> LÁ STAY</span>
      </div>
    </aside>
    <section className="auth-panel" aria-labelledby="page-title">
      <Link to="/" className="back-link"><Icon name="arrow" size={16} className="rotate-arrow" /> Về trang chính</Link>
      <div className="auth-form-content">
        <span className="eyebrow">{isRegister ? 'CHÀO MỪNG BẠN ĐẾN VỚI LÁ' : 'MỘT KHOẢNG NGHỈ ĐANG CHỜ'}</span>
        <h1 id="page-title" tabIndex={-1}>{isRegister ? 'Bắt đầu cùng Lá.' : 'Mừng bạn trở lại.'}</h1>
        <p className="auth-description">{isRegister ? 'Một tài khoản để khám phá các khách sạn trên toàn hệ thống.' : 'Đăng nhập để tiếp tục khám phá các khách sạn cùng Lá.'}</p>
        {registered && !isRegister && <div className="feedback success" role="status"><Icon name="check" /> Đăng ký thành công! Bạn có thể đăng nhập ngay.</div>}
        {checking && <div className="feedback" role="status">Đang kiểm tra phiên đăng nhập…</div>}
        {error && <div className="feedback error" role="alert">{error}</div>}
        <form ref={formRef} onSubmit={submit} noValidate aria-busy={busy}>
          <fieldset disabled={busy || checking} className="auth-fields">
            {isRegister && <Field name="fullName" label="Họ và tên" placeholder="Nguyễn Minh Anh" autoComplete="name" required maxLength={100}
              value={fields.fullName} onChange={event => update('fullName', event.target.value)} error={errors.fullName} />}
            <Field name="username" label="Tên đăng nhập" placeholder="Nhập tên đăng nhập" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={50}
              value={fields.username} onChange={event => update('username', event.target.value)} error={errors.username} />
            {isRegister && <div className="form-grid">
              <Field name="email" type="email" label="Email" placeholder="ban@email.com" autoComplete="email" required maxLength={255}
                value={fields.email} onChange={event => update('email', event.target.value)} error={errors.email} />
              <Field name="phone" type="tel" label="Số điện thoại" placeholder="09xx xxx xxx" autoComplete="tel" optional maxLength={15}
                value={fields.phone} onChange={event => update('phone', event.target.value)} error={errors.phone} />
            </div>}
            <Field name="password" type="password" label="Mật khẩu" placeholder={isRegister ? 'Ít nhất 8 ký tự' : 'Nhập mật khẩu'}
              autoComplete={isRegister ? 'new-password' : 'current-password'} required maxLength={128}
              hint={isRegister ? 'Sử dụng từ 8 đến 128 ký tự.' : undefined}
              value={fields.password} onChange={event => update('password', event.target.value)} error={errors.password} />
            {isRegister && <Field name="confirmPassword" type="password" label="Nhập lại mật khẩu" placeholder="Nhập lại mật khẩu của bạn" autoComplete="new-password" required maxLength={128}
              value={fields.confirmPassword} onChange={event => update('confirmPassword', event.target.value)} error={errors.confirmPassword} />}
            <button className="button button-primary submit-button" type="submit" disabled={busy || checking}>
              {busy ? <><span className="spinner" />{isRegister ? 'Đang tạo tài khoản…' : 'Đang đăng nhập…'}</> : <>{isRegister ? 'Tạo tài khoản' : 'Đăng nhập'}<Icon name="arrow" size={18} /></>}
            </button>
          </fieldset>
        </form>
        <p className="auth-switch">{isRegister ? 'Bạn đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
          <Link to={`${isRegister ? '/dang-nhap' : '/dang-ky'}${nextQuery}`}>{isRegister ? 'Đăng nhập' : 'Đăng ký ngay'} <span aria-hidden="true">↗</span></Link>
        </p>
        <div className="auth-note"><Icon name="shield" size={16} /><span>Thông tin của bạn chỉ được dùng cho tài khoản và đặt phòng.</span></div>
      </div>
      <p className="auth-bottom">Một nơi dừng chân. Một khởi đầu mới.</p>
    </section>
  </main>;
}
