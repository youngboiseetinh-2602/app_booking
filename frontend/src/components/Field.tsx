import { useId, useState } from 'react';
import type { InputHTMLAttributes } from 'react';
import { Icon } from './Icon';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
}

export function Field({ label, error, hint, optional, type, id: givenId, ...props }: FieldProps) {
  const generatedId = useId();
  const id = givenId || generatedId;
  const [visible, setVisible] = useState(false);
  const password = type === 'password';
  return <div className={`field${error ? ' field-error' : ''}`}>
    <label htmlFor={id}>{label}{optional && <span className="optional"> (không bắt buộc)</span>}</label>
    <div className="input-wrap">
      <input {...props} id={id} type={password && visible ? 'text' : type}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined} />
      {password && <button type="button" className="password-toggle" aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={visible}
        onClick={() => setVisible(!visible)}><Icon name={visible ? 'eyeOff' : 'eye'} /></button>}
    </div>
    {error && <span className="field-message" id={`${id}-error`}>{error}</span>}
    {!error && hint && <span className="field-hint" id={`${id}-hint`}>{hint}</span>}
  </div>;
}
