import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { Link, navigate } from '../../lib/router';
import { getRoomTypes } from '../bookings/api';
import type { RoomType } from '../hotels/room-types';
import { getRoomTypeRooms } from './api';
import type { StaffRoom } from './api';
import { parsePage } from './filters';
import { RoomEditor } from './RoomEditor';

type TypesState = { status: 'loading' } | { status: 'ready'; types: RoomType[] } | { status: 'error'; message: string };
type RoomsState = { status: 'loading'; key: number } | { status: 'ready'; key: number; rooms: StaffRoom[] } | { status: 'error'; key: number; message: string };

export function StaffRooms({ hotelId, token, search }: { hotelId: string; token: string; search: string }) {
  const [state, setState] = useState<TypesState>({ status: 'loading' });
  const [retry, setRetry] = useState(0);
  const roomTypeId = new URLSearchParams(search).get('roomTypeId') || '';
  const page = parsePage(search);
  useEffect(() => {
    const controller = new AbortController();
    getRoomTypes(hotelId, controller.signal).then(types => {
      if (!controller.signal.aborted) setState({ status: 'ready', types });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [hotelId, retry]);
  const type = state.status === 'ready' ? state.types.find(item => item.id === roomTypeId) : undefined;

  return <>
    <p className="staff-description">Chọn loại phòng để xem và cập nhật phòng của khách sạn phụ trách. Trạng thái hoạt động không phải kết quả kiểm tra phòng trống.</p>
    {state.status === 'loading' && <p role="status">Đang tải loại phòng…</p>}
    {state.status === 'error' && <div className="feedback error" role="alert"><p>{state.message}</p><button className="button button-outline" onClick={() => { setState({ status: 'loading' }); setRetry(value => value + 1); }}>Thử lại loại phòng</button></div>}
    {state.status === 'ready' && <>
      <div className="field staff-type-picker"><label htmlFor="staff-room-type">Loại phòng của khách sạn</label><select id="staff-room-type" value={type?.id || ''} onChange={event => navigate(event.target.value ? `/nhan-vien/phong?${new URLSearchParams({ roomTypeId: event.target.value })}` : '/nhan-vien/phong')}><option value="">Chọn loại phòng</option>{state.types.map(item => <option key={item.id} value={item.id}>{item.name}{item.isActive ? '' : ' · Tạm ngưng'}</option>)}</select></div>
      {roomTypeId && !type && <div className="feedback error" role="alert">Loại phòng không thuộc danh sách của khách sạn phụ trách. Hãy chọn lại loại phòng.</div>}
      {!state.types.length && <div className="empty-state"><h2>Khách sạn chưa có loại phòng</h2><p>Quản lý cần tạo loại phòng trước khi cập nhật phòng.</p></div>}
      {state.types.length > 0 && !roomTypeId && <div className="empty-state"><h2>Chọn một loại phòng để tiếp tục</h2></div>}
      {type && <RoomInventory key={`${type.id}:${page}`} hotelId={hotelId} type={type} page={page} token={token} />}
    </>}
  </>;
}

function RoomInventory({ hotelId, type, page, token }: { hotelId: string; type: RoomType; page: number; token: string }) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<RoomsState>({ status: 'loading', key: revision });
  const [success, setSuccess] = useState('');
  const successRef = useRef<HTMLParagraphElement>(null);
  const current: RoomsState = state.key === revision ? state : { status: 'loading', key: revision };
  useEffect(() => {
    const controller = new AbortController();
    getRoomTypeRooms(hotelId, type.id, page, controller.signal).then(rooms => {
      if (!controller.signal.aborted) setState({ status: 'ready', key: revision, rooms });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', key: revision, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [hotelId, type.id, page, revision]);
  useEffect(() => { if (success) successRef.current?.focus({ preventScroll: true }); }, [success, revision]);
  const pageUrl = (value: number) => `/nhan-vien/phong?${new URLSearchParams({ roomTypeId: type.id, page: String(value) })}`;
  return <section aria-label={`Danh sách phòng ${type.name}`}>
    {!type.isActive && <p className="feedback" role="status">Loại phòng đang tạm ngưng. Việc mở một phòng không tự kích hoạt lại loại phòng này.</p>}
    {success && <p ref={successRef} tabIndex={-1} className="feedback success" role="status">{success}</p>}
    <div className="history-toolbar"><p>{type.name} · Trang {page}</p><button className="button button-outline button-small" disabled={current.status === 'loading'} onClick={() => { setSuccess(''); setRevision(value => value + 1); }}>Làm mới phòng</button></div>
    {current.status === 'loading' && <div className="empty-state" role="status" aria-busy="true">Đang tải danh sách phòng…</div>}
    {current.status === 'error' && <div className="empty-state" role="alert"><h2>Chưa thể tải phòng</h2><p>{current.message}</p><button className="button button-outline" onClick={() => setRevision(value => value + 1)}>Thử lại phòng</button></div>}
    {current.status === 'ready' && <>
      {current.rooms.length > 0 ? <div className="staff-room-grid">{current.rooms.map(room => <RoomCard key={room.id} room={room} token={token} saved={message => { setSuccess(message); setRevision(value => value + 1); }} />)}</div> : <div className="empty-state"><h2>Không có phòng ở trang này</h2></div>}
      <nav className="history-pagination" aria-label="Phân trang phòng">{page > 1 && <Link to={pageUrl(page - 1)} className="button button-outline">Trang trước</Link>}<span aria-current="page">Trang {page}</span>{current.rooms.length === 10 && page < 100_000 && <Link to={pageUrl(page + 1)} className="button button-outline">Trang sau</Link>}</nav>
    </>}
  </section>;
}

function RoomCard({ room, token, saved }: { room: StaffRoom; token: string; saved: (message: string) => void }) {
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (!editing && restoreFocus.current) { restoreFocus.current = false; editButton.current?.focus({ preventScroll: true }); }
  }, [editing]);
  return <article className="staff-room-card"><div className="review-card-heading"><h3>{room.name}</h3><span className={`status-badge ${room.status === 'INACTIVE' ? 'inactive' : ''}`}>{room.status === 'ACTIVE' ? 'Đang mở' : 'Tạm ngưng'}</span></div>
    <p className="staff-room-code">Mã phòng: {room.id}</p>
    {editing ? <RoomEditor room={room} token={token} saved={saved} cancel={() => { restoreFocus.current = true; setEditing(false); }} /> : <button ref={editButton} className="button button-outline button-small" onClick={() => setEditing(true)}>Cập nhật phòng</button>}
  </article>;
}
