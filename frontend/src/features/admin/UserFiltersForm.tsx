import { useEffect, useId, useState } from 'react';
import { Link, navigate } from '../../lib/router';
import type { UserFilters } from '../users/api';
import { getAdminHotel, hotelIdPattern } from './api';
import { isUserRole, userPageUrl, userRoles } from './user-filters';

export function UserFiltersForm({ filters }: { filters: UserFilters }) {
  const id = useId();
  const [role, setRole] = useState(filters.role || '');
  const [status, setStatus] = useState(filters.status || '');
  const [hotelId, setHotelId] = useState(filters.hotelId || '');
  function draft(): UserFilters {
    const result: UserFilters = {};
    if (isUserRole(role)) result.role = role;
    if (status === 'ACTIVE' || status === 'INACTIVE') result.status = status;
    if (hotelId) result.hotelId = hotelId;
    return result;
  }
  return <form className="manager-panel review-form admin-filter-form" aria-label="Lọc tài khoản" onSubmit={event => { event.preventDefault(); navigate(userPageUrl(1, draft())); }}>
    <h2>Bộ lọc tài khoản</h2><div className="manager-field-grid">
      <div className="field"><label htmlFor={`${id}-role`}>Vai trò tài khoản</label><select id={`${id}-role`} value={role} onChange={event => setRole(event.target.value)}><option value="">Tất cả vai trò</option>{userRoles.map(value => <option key={value} value={value}>{value}</option>)}</select></div>
      <div className="field"><label htmlFor={`${id}-status`}>Trạng thái tài khoản</label><select id={`${id}-status`} value={status} onChange={event => setStatus(event.target.value)}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Tạm khóa</option></select></div>
    </div>
    <div className="admin-hotel-scope">{hotelId ? <>{hotelIdPattern.test(hotelId) ? <SelectedHotel key={hotelId} hotelId={hotelId} /> : <p>Mã khách sạn không hợp lệ.</p>}<button type="button" className="button button-outline button-small" onClick={() => { setHotelId(''); const next = draft(); delete next.hotelId; navigate(userPageUrl(1, next)); }}>Bỏ lọc khách sạn</button></> : <p>Phạm vi: tất cả khách sạn.</p>}<Link to="/quan-tri/khach-san">Chọn khách sạn từ danh sách</Link></div>
    <div className="review-form-actions"><button type="submit" className="button button-primary">Áp dụng bộ lọc</button><button type="button" className="button button-outline" onClick={() => { setRole(''); setStatus(''); setHotelId(''); navigate('/quan-tri/nguoi-dung'); }}>Xóa bộ lọc</button></div>
  </form>;
}

function SelectedHotel({ hotelId }: { hotelId: string }) {
  const [name, setName] = useState('');
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getAdminHotel(hotelId, controller.signal).then(hotel => { if (!controller.signal.aborted) setName(`${hotel.name} · ${hotel.city} · ${hotel.address}`); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [hotelId, revision]);
  return <div><p>Phạm vi khách sạn: <Link to={`/quan-tri/khach-san/${hotelId}`}>{name || 'Khách sạn đã chọn'}</Link></p>{error && <p role="alert">Chưa tải được tên khách sạn. <button type="button" className="button button-outline button-small" onClick={() => { setError(false); setRevision(value => value + 1); }}>Tải lại tên khách sạn</button></p>}</div>;
}
