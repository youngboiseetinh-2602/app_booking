export interface AuthFields {
  username: string;
  password: string;
  confirmPassword: string;
  fullName: string;
  email: string;
  phone: string;
}
export type FieldErrors = Partial<Record<keyof AuthFields, string>>;
export const emptyFields: AuthFields = { username: '', password: '', confirmPassword: '', fullName: '', email: '', phone: '' };

export function validateAuth(fields: AuthFields, mode: 'login' | 'register'): FieldErrors {
  const errors: FieldErrors = {};
  const username = fields.username.trim();
  if (!username) errors.username = 'Vui lòng nhập tên đăng nhập.';
  else if (mode === 'register' && username.length < 3) errors.username = 'Tên đăng nhập cần ít nhất 3 ký tự.';
  else if (username.length > 50) errors.username = 'Tên đăng nhập tối đa 50 ký tự.';
  if (!fields.password.trim()) errors.password = 'Vui lòng nhập mật khẩu.';
  else if (mode === 'register' && fields.password.length < 8) errors.password = 'Mật khẩu cần ít nhất 8 ký tự.';
  else if (fields.password.length > 128) errors.password = 'Mật khẩu tối đa 128 ký tự.';
  if (mode === 'register') {
    if (!fields.fullName.trim()) errors.fullName = 'Vui lòng nhập họ và tên.';
    else if (fields.fullName.trim().length > 100) errors.fullName = 'Họ và tên tối đa 100 ký tự.';
    if (!fields.email.trim()) errors.email = 'Vui lòng nhập email.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) errors.email = 'Vui lòng nhập email đúng định dạng.';
    else if (fields.email.trim().length > 255) errors.email = 'Email tối đa 255 ký tự.';
    if (fields.phone.trim().length > 15) errors.phone = 'Số điện thoại tối đa 15 ký tự.';
    if (!fields.confirmPassword) errors.confirmPassword = 'Vui lòng nhập lại mật khẩu.';
    else if (fields.confirmPassword !== fields.password) errors.confirmPassword = 'Mật khẩu nhập lại chưa khớp.';
  }
  return errors;
}
