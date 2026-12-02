import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { navigate } from '../../lib/router';
import { formatPrice, getRoomTypes } from '../bookings/api';
import type { RoomType } from '../hotels/room-types';
import { RoomInventory } from '../staff/StaffRooms';
import { parsePage } from '../staff/filters';
import { CreateRoomsForm } from './CreateRoomsForm';
import { RoomTypeForm } from './RoomTypeForm';

type TypesState = { status: 'loading'; key: number } | { status: 'ready'; key: number; types: RoomType[] } | { status: 'error'; key: number; message: string };
type Mode = 'idle' | 'createType' | 'editType' | 'createRooms';

export function ManagerRooms({ hotelId, token, search }: { hotelId: string; token: string; search: string }) {
  const [revision, setRevision] = useState(0);
  const [roomRevision, setRoomRevision] = useState(0);
  const [state, setState] = useState<TypesState>({ status: 'loading', key: revision });
  const [mode, setMode] = useState<Mode>('idle');
  const [success, setSuccess] = useState('');
  const successRef = useRef<HTMLParagraphElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const roomTypeId = new URLSearchParams(search).get('roomTypeId') || '';
  const page = parsePage(search);
  const current: TypesState = state.key === revision ? state : { status: 'loading', key: revision };
  const type = current.status === 'ready' ? current.types.find(item => item.id === roomTypeId) : undefined;
  useEffect(() => {
    const controller = new AbortController();
    getRoomTypes(hotelId, controller.signal).then(types => {
      if (!controller.signal.aborted) setState({ status: 'ready', key: revision, types });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', key: revision, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [hotelId, revision]);
  useEffect(() => { if (success) successRef.current?.focus({ preventScroll: true }); }, [success, revision, roomRevision]);
  function cancel(): void { setMode('idle'); requestAnimationFrame(() => trigger.current?.focus()); }
  function savedType(message: string): void { setSuccess(message); setMode('idle'); setRevision(value => value + 1); }
  function open(next: Mode, button: HTMLButtonElement): void { trigger.current = button; setSuccess(''); setMode(next); }
  return <>
    {success && <p ref={successRef} tabIndex={-1} className="feedback success" role="status">{success}</p>}
    <div className="manager-panel-heading"><div><h2>Loại phòng của khách sạn</h2><p className="staff-description">Giá và sức chứa mới áp dụng cho yêu cầu đặt phòng mới. Các booking đã tạo giữ nguyên tổng tiền đã ghi nhận.</p></div><div className="review-form-actions"><button className="button button-outline button-small" disabled={current.status === 'loading' || mode !== 'idle'} onClick={() => { setSuccess(''); setRevision(value => value + 1); }}>Làm mới loại phòng</button><button className="button button-primary button-small" disabled={mode !== 'idle'} onClick={event => open('createType', event.currentTarget)}>Tạo loại phòng mới</button></div></div>
    {mode === 'createType' && <section className="manager-panel"><h2>Tạo loại phòng</h2><RoomTypeForm hotelId={hotelId} token={token} saved={savedType} cancel={cancel} /></section>}
    {current.status === 'loading' && <p role="status">Đang tải loại phòng…</p>}
    {current.status === 'error' && <div className="empty-state" role="alert"><p>{current.message}</p><button className="button button-outline" onClick={() => setRevision(value => value + 1)}>Thử lại loại phòng</button></div>}
    {current.status === 'ready' && <>
      <div className="field staff-type-picker"><label htmlFor="manager-room-type">Loại phòng đang quản lý</label><select id="manager-room-type" disabled={mode !== 'idle'} value={type?.id || ''} onChange={event => navigate(event.target.value ? `/quan-ly/phong?${new URLSearchParams({ roomTypeId: event.target.value })}` : '/quan-ly/phong')}><option value="">Chọn loại phòng</option>{current.types.map(item => <option key={item.id} value={item.id}>{item.name}{item.isActive ? '' : ' · Tạm ngưng'}</option>)}</select></div>
      {roomTypeId && !type && <div className="feedback error" role="alert">Loại phòng không thuộc khách sạn bạn quản lý. Hãy chọn lại loại phòng.</div>}
      {!current.types.length && mode !== 'createType' && <div className="empty-state"><h2>Chưa có loại phòng</h2><p>Tạo loại phòng trước khi thêm các phòng cụ thể.</p></div>}
      {current.types.length > 0 && !roomTypeId && mode === 'idle' && <div className="empty-state"><h2>Chọn một loại phòng để quản lý</h2></div>}
      {type && <>
        <section className="manager-panel" aria-labelledby="managed-room-type-title"><div className="manager-panel-heading"><div><span className="eyebrow">LOẠI PHÒNG ĐÃ CHỌN</span><h2 id="managed-room-type-title">{type.name}</h2></div><span className={`status-badge ${!type.isActive ? 'inactive' : ''}`}>{type.isActive ? 'Đang mở' : 'Tạm ngưng'}</span></div>
          {mode === 'editType' ? <RoomTypeForm hotelId={hotelId} token={token} type={type} saved={savedType} cancel={cancel} /> : <><p className="manager-description">{type.description || 'Chưa có mô tả'}</p><dl className="manager-facts"><div><dt>Sức chứa</dt><dd>{type.capacity} khách</dd></div><div><dt>Giá theo giờ</dt><dd>{formatPrice(type.pricePerHour)}</dd></div></dl><div className="review-form-actions"><button className="button button-outline" disabled={mode !== 'idle'} onClick={event => open('editType', event.currentTarget)}>Chỉnh sửa loại phòng</button><button className="button button-primary" disabled={mode !== 'idle'} onClick={event => open('createRooms', event.currentTarget)}>Thêm phòng</button></div></>}
          {mode === 'createRooms' && <CreateRoomsForm roomTypeId={type.id} typeName={type.name} token={token} saved={message => { setSuccess(message); setMode('idle'); setRoomRevision(value => value + 1); }} cancel={cancel} />}
        </section>
        <RoomInventory key={`${type.id}:${page}:${revision}:${roomRevision}`} hotelId={hotelId} type={type} page={page} token={token} basePath="/quan-ly/phong" />
      </>}
    </>}
  </>;
}
