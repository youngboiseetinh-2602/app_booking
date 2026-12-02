import { useEffect, useRef, useState } from 'react';
import type { Hotel } from '../hotels/api';
import { HotelEditor } from './HotelEditor';

export function ManagerHotel({ hotel, token, saved, refresh }: { hotel: Hotel; token: string; saved: (message: string) => void; refresh: () => void }) {
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (!editing && restoreFocus.current) { restoreFocus.current = false; button.current?.focus(); }
  }, [editing]);
  return <section className="manager-panel" aria-labelledby="manager-hotel-details">
    <div className="manager-panel-heading"><h2 id="manager-hotel-details">Thông tin khách sạn</h2>{!editing && <div className="review-form-actions"><button className="button button-outline button-small" onClick={refresh}>Làm mới khách sạn</button><button ref={button} className="button button-primary button-small" onClick={() => setEditing(true)}>Chỉnh sửa khách sạn</button></div>}</div>
    {editing ? <HotelEditor hotel={hotel} token={token} saved={saved} cancel={() => { restoreFocus.current = true; setEditing(false); }} /> : <dl className="manager-facts"><div><dt>Tên khách sạn</dt><dd>{hotel.name}</dd></div><div><dt>Địa chỉ</dt><dd>{hotel.address}</dd></div><div><dt>Thành phố</dt><dd>{hotel.city}</dd></div><div><dt>Điện thoại</dt><dd>{hotel.phone}</dd></div><div><dt>Mô tả</dt><dd className="manager-description">{hotel.description || 'Chưa có mô tả'}</dd></div><div><dt>Giờ hủy miễn phí trong cấu hình</dt><dd>{hotel.freeCancellationHours} giờ</dd></div><div><dt>Phí hủy trong cấu hình</dt><dd>{hotel.cancellationFeePercent}%</dd></div></dl>}
    <p className="manager-policy-note">Chính sách hủy hiện áp dụng: đơn chờ duyệt miễn phí. Đơn đã duyệt được hủy miễn phí trước giờ nhận phòng ít nhất {hotel.freeCancellationHours} giờ; sau mốc này, phí hủy là {hotel.cancellationFeePercent}% tổng tiền đã đặt. Thay đổi chính sách áp dụng cho các yêu cầu hủy được xử lý sau khi lưu.</p>
  </section>;
}
