import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { getHotel } from '../hotels/api';
import type { Hotel } from '../hotels/api';
import { HotelCatalogPage } from '../hotels/HomePage';
import { getRoomTypes } from './api';
import type { RoomType } from './api';
import { BookingForm } from './BookingForm';

type HotelState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; hotel: Hotel; roomTypes: RoomType[] };

function SelectedHotel({ hotelId }: { hotelId: string }) {
  const [data, setData] = useState<HotelState>({ status: 'loading' });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getHotel(hotelId, controller.signal), getRoomTypes(hotelId, controller.signal)]).then(([hotel, roomTypes]) => {
      if (!controller.signal.aborted) setData({ status: 'ready', hotel, roomTypes });
    }).catch(error => { if (!controller.signal.aborted) setData({ status: 'error', message: errorMessage(error) }); });
    return () => controller.abort();
  }, [hotelId, retry]);

  return <main id="main-content" className="booking-page container">
    <Link to="/dat-phong" className="back-link"><Icon name="arrow" className="rotate-arrow" size={16} />Chọn khách sạn khác</Link>
    <span className="eyebrow">KHOẢNG NGHỈ TIẾP THEO CỦA BẠN</span><h1 id="page-title" tabIndex={-1}>Đặt phòng</h1>
    <div className="booking-steps"><Link to="/dat-phong">01 · Chọn khách sạn</Link><span className="current">02 · Chọn phòng & thời gian</span><span>03 · Gửi yêu cầu</span></div>
    {data.status === 'loading' && <div className="empty-state" role="status">Đang tải khách sạn và loại phòng…</div>}
    {data.status === 'error' && <div className="empty-state" role="alert"><h2>Chưa thể tải khách sạn.</h2><p>{data.message}</p><button className="button button-primary" onClick={() => { setData({ status: 'loading' }); setRetry(value => value + 1); }}>Thử lại <Icon name="arrow" size={17} /></button></div>}
    {data.status === 'ready' && <div className="booking-layout"><aside className="booking-hotel-summary" aria-label="Khách sạn đã chọn"><span className="eyebrow">01 / KHÁCH SẠN ĐÃ CHỌN</span><h2>{data.hotel.name}</h2><p className="booking-address"><Icon name="pin" size={18} />{data.hotel.address}, {data.hotel.city}</p><span className={`status-badge ${data.hotel.status === 'INACTIVE' ? 'inactive' : ''}`}>{data.hotel.status === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm ngưng hoạt động'}</span><p className="booking-hotel-description">{data.hotel.description || 'Khách sạn chưa cung cấp mô tả.'}</p><p className="booking-address"><Icon name="phone" size={18} />{data.hotel.phone}</p><Link to="/dat-phong" className="button button-outline">Đổi khách sạn<Icon name="arrow" size={17} /></Link></aside><section className="booking-form-panel" aria-label="Chọn phòng và gửi yêu cầu"><BookingForm hotel={data.hotel} roomTypes={data.roomTypes} /></section></div>}
  </main>;
}

export function BookingPage({ search }: { search: string }) {
  const hotelId = new URLSearchParams(search).get('hotelId');
  return hotelId ? <SelectedHotel key={hotelId} hotelId={hotelId} /> : <HotelCatalogPage search={search} variant="booking" />;
}
