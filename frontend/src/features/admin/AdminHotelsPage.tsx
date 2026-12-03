import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../components/Field';
import { errorMessage } from '../../lib/api';
import { Link, navigate } from '../../lib/router';
import type { Hotel } from '../hotels/api';
import { parsePage } from '../staff/filters';
import { AdminSection } from './AdminSection';
import { CreateHotelForm } from './CreateHotelForm';
import { getAdminHotels } from './api';

const path = '/quan-tri/khach-san';
type HotelsState = { status: 'loading'; key: number } | { status: 'ready'; key: number; hotels: Hotel[] } | { status: 'error'; key: number; message: string };

function adminHotelsUrl(page: number, keyword: string): string {
  const params = new URLSearchParams({ page: String(page) });
  if (keyword) params.set('q', keyword);
  return `${path}?${params}`;
}

export function AdminHotelsPage({ search }: { search: string }) {
  return <AdminSection title="Quản lý khách sạn" next={path + search}>{token => <HotelCatalog key={`${token}:${search}`} token={token} search={search} />}</AdminSection>;
}

function HotelCatalog({ token, search }: { token: string; search: string }) {
  const page = parsePage(search);
  const keyword = new URLSearchParams(search).get('q')?.trim() || '';
  const [draft, setDraft] = useState(keyword);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<HotelsState>({ status: 'loading', key: revision });
  const [creating, setCreating] = useState(false);
  const [success, setSuccess] = useState<{ message: string; hotel: Hotel } | null>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const current: HotelsState = state.key === revision ? state : { status: 'loading', key: revision };
  useEffect(() => {
    if (keyword.length > 100) return;
    const controller = new AbortController();
    getAdminHotels(page, keyword, controller.signal).then(hotels => {
      if (!controller.signal.aborted) setState({ status: 'ready', key: revision, hotels });
    }).catch(error => { if (!controller.signal.aborted) setState({ status: 'error', key: revision, message: errorMessage(error) }); });
    return () => controller.abort();
  }, [page, keyword, revision]);
  useEffect(() => { if (success) successRef.current?.focus({ preventScroll: true }); }, [success]);
  function searchHotels(event: FormEvent<HTMLFormElement>): void { event.preventDefault(); navigate(adminHotelsUrl(1, draft.trim())); }
  return <>
    <div className="manager-panel-heading"><div><h2>Khách sạn trên hệ thống</h2><p className="staff-description">Chọn khách sạn để cập nhật thông tin, chính sách hủy và tạo tài khoản quản lý.</p></div><button ref={createButton} className="button button-primary" disabled={creating} onClick={() => { setSuccess(null); setCreating(true); }}>Tạo khách sạn mới</button></div>
    {success && <div ref={successRef} tabIndex={-1} className="feedback success" role="status"><p>{success.message}</p><Link to={`${path}/${success.hotel.id}`}>Mở khách sạn vừa tạo và thêm quản lý</Link></div>}
    {creating && <section className="manager-panel"><h2>Tạo khách sạn</h2><CreateHotelForm token={token} saved={(hotel, message) => { setSuccess({ hotel, message }); setCreating(false); setRevision(value => value + 1); }} cancel={() => { setCreating(false); requestAnimationFrame(() => createButton.current?.focus()); }} /></section>}
    <form className="manager-panel review-form admin-filter-form" aria-label="Tìm khách sạn quản trị" onSubmit={searchHotels}><fieldset disabled={creating}><Field label="Tìm theo tên, thành phố hoặc địa chỉ" value={draft} maxLength={100} onChange={event => setDraft(event.target.value)} /><div className="review-form-actions"><button className="button button-outline" type="submit">Tìm khách sạn</button><button className="button button-outline" type="button" onClick={() => { setDraft(''); if (search) navigate(path); }}>Xóa tìm kiếm</button></div></fieldset></form>
    {keyword.length > 100 ? <div className="feedback error" role="alert">Từ khóa tối đa 100 ký tự. Hãy sửa hoặc xóa tìm kiếm.</div> : <>
      <div className="history-toolbar"><p>Trang {page} · Tối đa 10 khách sạn mỗi trang</p><button className="button button-outline button-small" disabled={current.status === 'loading'} onClick={() => { setSuccess(null); setRevision(value => value + 1); }}>Làm mới khách sạn</button></div>
      {current.status === 'loading' && <p role="status">Đang tải danh sách khách sạn…</p>}
      {current.status === 'error' && <div className="empty-state" role="alert"><p>{current.message}</p><button className="button button-outline" onClick={() => setRevision(value => value + 1)}>Thử lại khách sạn</button></div>}
      {current.status === 'ready' && <>
        {current.hotels.length > 0 ? <div className="admin-hotel-grid">{current.hotels.map(hotel => <article key={hotel.id} className="manager-panel admin-hotel-card" aria-label={`Khách sạn ${hotel.name} – ${hotel.city}`}>
          <div className="admin-card-heading"><span className="eyebrow">{hotel.city}</span><span className={`status-badge ${hotel.status === 'INACTIVE' ? 'inactive' : ''}`}>{hotel.status === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm ngưng'}</span></div><h2>{hotel.name}</h2><p>{hotel.address}</p><p>Điện thoại: {hotel.phone}</p>
          <div className="review-form-actions"><Link className="button button-outline" to={`${path}/${hotel.id}`}>Quản trị khách sạn</Link><Link to={`${path}/${hotel.id}/thong-ke`}>Thống kê booking</Link><Link to={`/quan-tri/nguoi-dung?hotelId=${hotel.id}`}>Xem tài khoản khách sạn</Link></div>
        </article>)}</div> : <div className="empty-state"><h2>Không có khách sạn ở trang này</h2><p>Thử từ khóa khác, quay lại trang trước hoặc tạo khách sạn mới.</p></div>}
        <nav className="history-pagination" aria-label="Phân trang khách sạn quản trị">{page > 1 && <Link className="button button-outline" to={adminHotelsUrl(page - 1, keyword)}>Trang trước</Link>}<span aria-current="page">Trang {page}</span>{current.hotels.length === 10 && page < 100_000 && <Link className="button button-outline" to={adminHotelsUrl(page + 1, keyword)}>Trang sau</Link>}</nav>
      </>}
    </>}
  </>;
}
