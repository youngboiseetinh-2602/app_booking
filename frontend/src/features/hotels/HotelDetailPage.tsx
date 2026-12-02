import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon';
import { ApiError, errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { formatPrice } from '../bookings/api';
import { getHotelDetail } from './api';
import type { HotelDetail } from './api';
import { HotelReviews } from '../reviews/HotelReviews';

type DetailState =
  | { status: 'loading'; key: string }
  | { status: 'error'; key: string; message: string; notFound: boolean }
  | { status: 'ready'; key: string; hotel: HotelDetail };

export function HotelDetailPage({ hotelId, search }: { hotelId: string; search: string }) {
  const requestedPage = Number(new URLSearchParams(search).get('page') || 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100_000 ? requestedPage : 1;
  const key = JSON.stringify([hotelId, page]);
  const [state, setState] = useState<DetailState>({ status: 'loading', key });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getHotelDetail(hotelId, page, controller.signal).then(hotel => {
      if (!controller.signal.aborted) setState({ status: 'ready', key, hotel });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', key, message: errorMessage(error), notFound: error instanceof ApiError && error.status === 404 });
    });
    return () => controller.abort();
  }, [hotelId, page, key, retry]);

  const current: DetailState = state.key === key ? state : { status: 'loading', key };
  const hotel = current.status === 'ready' ? current.hotel : null;
  const bookingUrl = `/dat-phong?${new URLSearchParams({ hotelId })}`;
  function roomPageUrl(value: number): string {
    const params = new URLSearchParams(search);
    params.set('page', String(value));
    return `/khach-san/${encodeURIComponent(hotelId)}?${params}#loai-phong`;
  }

  useEffect(() => {
    document.title = `${hotel ? hotel.name : 'Chi tiết khách sạn'} · Lá Stay`;
    if (hotel && window.location.hash === '#loai-phong') {
      const section = document.getElementById('loai-phong');
      section?.scrollIntoView({ behavior: 'instant' });
      section?.focus({ preventScroll: true });
    }
  }, [hotel]);

  return <main id="main-content" className="hotel-detail-page container">
    <Link to="/dat-phong" className="back-link"><Icon name="arrow" className="rotate-arrow" size={16} />Tất cả khách sạn</Link>
    <div className="hotel-detail-heading">
      <div><span className="eyebrow">KHÁM PHÁ ĐIỂM DỪNG CHÂN</span><h1 id="page-title" tabIndex={-1}>{hotel?.name || 'Chi tiết khách sạn'}</h1>
        {hotel && <p className="hotel-detail-address"><Icon name="pin" size={18} /><span>{hotel.address}, {hotel.city}</span></p>}
      </div>
      {hotel?.status === 'ACTIVE' && <Link to={bookingUrl} className="button button-primary">Đặt phòng tại đây<Icon name="arrow" size={18} /></Link>}
    </div>

    {current.status === 'loading' && <div className="empty-state" role="status" aria-busy="true">Đang tải chi tiết khách sạn…</div>}
    {current.status === 'error' && <div className="empty-state" role="alert"><span className="state-icon"><Icon name="hotel" size={28} /></span><h2>{current.notFound ? 'Không tìm thấy khách sạn.' : 'Chưa thể tải chi tiết khách sạn.'}</h2><p>{current.message}</p>{!current.notFound && <button className="button button-primary" onClick={() => { setState({ status: 'loading', key }); setRetry(value => value + 1); }}>Thử lại<Icon name="arrow" size={16} /></button>}<Link to="/dat-phong" className="back-link">Chọn khách sạn khác<Icon name="arrow" size={16} /></Link></div>}

    {hotel && <>
      <div className="hotel-detail-overview">
        <section className="hotel-introduction" aria-labelledby="introduction-title">
          <div className="hotel-introduction-meta"><span className="eyebrow">{hotel.city}</span><span className={`status-badge ${hotel.status === 'INACTIVE' ? 'inactive' : ''}`}><span className="status-dot" />{hotel.status === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm ngưng hoạt động'}</span></div>
          <h2 id="introduction-title">Một chút về nơi này.</h2><p>{hotel.description || 'Khách sạn chưa cung cấp mô tả.'}</p>
          <a href="#loai-phong" className="hero-link">Khám phá các loại phòng<Icon name="arrow" size={18} /></a>
        </section>
        <section className="hotel-contact" aria-labelledby="contact-title"><span className="eyebrow">TRƯỚC KHI BẠN ĐẾN</span><h2 id="contact-title">Thông tin liên hệ</h2><dl>
          <div><dt><Icon name="pin" size={18} />Địa chỉ</dt><dd>{hotel.address}, {hotel.city}</dd></div>
          <div><dt><Icon name="phone" size={18} />Điện thoại</dt><dd>{hotel.phone || 'Chưa cung cấp'}</dd></div>
        </dl><p>Chọn loại phòng, thời gian lưu trú và kiểm tra phòng trống ở bước đặt phòng.</p></section>
      </div>

      <section id="loai-phong" className="hotel-room-section" aria-labelledby="room-types-title" tabIndex={-1}>
        <div className="section-heading"><div><span className="eyebrow">KHOẢNG NGHỈ CỦA RIÊNG BẠN</span><h2 id="room-types-title">Các loại phòng</h2></div><p>{hotel.roomTypes.length} loại phòng trên trang {page}</p></div>
        {hotel.status === 'INACTIVE' && <p className="hotel-closed-note" role="status">Khách sạn đang tạm ngưng hoạt động và chưa nhận yêu cầu đặt phòng.</p>}
        {hotel.roomTypes.length ? <div className="hotel-room-grid">{hotel.roomTypes.map(roomType => <article className="hotel-room-card" key={roomType.id}>
          <div className="hotel-room-card-top"><span className="room-type-symbol" aria-hidden="true"><Icon name="hotel" size={25} /></span><span className={`status-badge ${!roomType.isActive ? 'inactive' : ''}`}>{roomType.isActive ? 'Đang mở' : 'Tạm ngưng'}</span></div>
          <h3>{roomType.name}</h3><p>{roomType.description || 'Loại phòng chưa có mô tả.'}</p>
          <div className="hotel-room-facts"><span><Icon name="user" size={17} />Tối đa {roomType.capacity} khách</span><span><Icon name="clock" size={17} />Giá theo giờ</span></div>
          <div className="hotel-room-price"><span>Giá phòng</span><strong>{formatPrice(roomType.pricePerHour)}<small> / giờ</small></strong></div>
        </article>)}</div> : <div className="empty-state"><Icon name="hotel" size={28} /><h3>{page > 1 ? 'Không còn loại phòng ở trang này.' : 'Chưa có loại phòng.'}</h3><p>{page > 1 ? 'Quay về trang trước để xem các loại phòng khác.' : 'Khách sạn chưa cung cấp thông tin loại phòng.'}</p></div>}
        {(page > 1 || hotel.roomTypes.length === 10) && <nav className="pagination" aria-label="Phân trang loại phòng">
          {page > 1 ? <Link to={roomPageUrl(page - 1)} className="button button-outline"><Icon name="chevron" className="rotate-arrow" size={16} />Trang trước</Link> : <span />}
          <span aria-current="page">Trang {page}</span>
          {hotel.roomTypes.length === 10 ? <Link to={roomPageUrl(page + 1)} className="button button-outline">Trang tiếp<Icon name="chevron" size={16} /></Link> : <span />}
        </nav>}
        {hotel.status === 'ACTIVE' && <div className="hotel-detail-booking-note"><p>Đã tìm được nơi phù hợp?<span>Tiếp tục chọn thời gian và kiểm tra phòng trống.</span></p><Link to={bookingUrl} className="button button-primary">Chọn phòng & thời gian<Icon name="arrow" size={18} /></Link></div>}
      </section>
      <HotelReviews key={hotelId} hotelId={hotelId} hotelName={hotel.name} search={search} />
    </>}
  </main>;
}
