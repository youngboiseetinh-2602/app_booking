import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { navigate, useLocation } from '../../lib/router';
import { hotelFilterUrl, readHotelFilters } from './search';
import type { HotelFilterFields } from './search';

export function HotelSearchForm() {
  const location = useLocation();
  const url = new URL(location, window.location.origin);
  const initial = readHotelFilters(url.searchParams);
  const [draft, setDraft] = useState<HotelFilterFields>(initial);
  const [previousLocation, setPreviousLocation] = useState(location);
  const [composing, setComposing] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const dirty = draft.name.trim() !== initial.name.trim() || draft.city.trim() !== initial.city.trim() || draft.address.trim() !== initial.address.trim();
  const target = hotelFilterUrl(draft);

  if (location !== previousLocation) {
    setPreviousLocation(location);
    if (dirty) setDraft(initial);
  }

  useEffect(() => {
    if (!dirty || composing) return;
    const timeout = window.setTimeout(() => navigate(target, true, { preserveView: true }), 300);
    return () => window.clearTimeout(timeout);
  }, [dirty, composing, target]);

  function update(name: keyof HotelFilterFields, value: string): void {
    setDraft(previous => ({ ...previous, [name]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!composing) navigate(target, true, { preserveView: true });
  }

  function clear(): void {
    setDraft({ name: '', city: '', address: '' });
    setComposing(false);
    navigate('/dat-phong', true, { preserveView: true });
    form.current?.querySelector('input')?.focus();
  }

  const populated = Boolean(draft.name || draft.city || draft.address);
  return <section className="hotel-search-panel container" aria-labelledby="hotel-search-title">
    <div className="hotel-search-heading"><div><span className="eyebrow">TÌM ĐIỂM DỪNG CHÂN PHÙ HỢP</span><h2 id="hotel-search-title">Tìm kiếm khách sạn</h2></div><span className="auto-filter-badge"><Icon name="search" size={15} />Tự động cập nhật</span></div>
    <p className="hotel-search-description" id="hotel-search-description">Tìm khách sạn khớp với tên, thành phố hoặc địa chỉ bạn nhập.</p>
    <form ref={form} aria-label="Form tìm kiếm khách sạn" aria-describedby="hotel-search-description" onSubmit={submit} onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}>
      <div className="hotel-search-fields">
        <Field name="name" label="Tên khách sạn" placeholder="Ví dụ: Ocean Pearl Hotel" maxLength={150} value={draft.name} onChange={event => update('name', event.target.value)} autoComplete="off" />
        <Field name="city" label="Thành phố" placeholder="Ví dụ: Đà Nẵng" maxLength={100} value={draft.city} onChange={event => update('city', event.target.value)} autoComplete="off" />
        <Field name="address" label="Địa chỉ" placeholder="Nhập đường, phường hoặc khu vực" maxLength={255} value={draft.address} onChange={event => update('address', event.target.value)} autoComplete="off" />
      </div>
      <div className="hotel-search-actions"><span>Nhập thông tin để lọc danh sách bên dưới.</span><div><button className="button button-outline" type="button" onClick={clear} disabled={!populated}><Icon name="close" size={16} />Xóa bộ lọc</button><button className="button button-primary" type="submit"><Icon name="search" size={17} />Tìm kiếm</button></div></div>
    </form>
  </section>;
}
