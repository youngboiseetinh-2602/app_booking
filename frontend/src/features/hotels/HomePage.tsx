import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { getHotels } from './api';
import type { Hotel, HotelQuery } from './api';
import { useAuth } from '../auth/auth-context';
import { HotelSearchForm } from './HotelSearchForm';
import { isFormSearch } from './search';

type Result =
  | { status: 'loading'; queryKey: string }
  | { status: 'success'; queryKey: string; hotels: Hotel[] }
  | { status: 'error'; queryKey: string; message: string };

const cities = ['Hà Nội', 'Đà Nẵng', 'Đà Lạt', 'TP. Hồ Chí Minh'];

function queryUrl(query: HotelQuery, base = '/'): string {
  const params = new URLSearchParams();
  if (query.form) {
    params.set('search', 'form');
    if (query.name) params.set('name', query.name);
    if (query.city) params.set('city', query.city);
    if (query.address) params.set('address', query.address);
  } else if (query.keyword) params.set('q', query.keyword);
  else if (query.city) params.set('city', query.city);
  if (query.page > 1) params.set('page', String(query.page));
  return `${base}${params.size ? `?${params}` : ''}#khach-san`;
}

function HotelCard({ hotel, index }: { hotel: Hotel; index: number }) {
  return <article className="hotel-card">
    <Link to={`/khach-san/${encodeURIComponent(hotel.id)}`} className="hotel-card-link" aria-label={`Xem chi tiết ${hotel.name}`}>
    <div className={`hotel-card-art hotel-art-${index % 3}`} aria-hidden="true">
      <div className="architectural-arch"><div className="arch-door" /><div className="arch-line" /></div>
      <span className="card-city">{hotel.city}</span>
      <span className="art-note">LÁ STAY · KHÁM PHÁ</span>
    </div>
    <div className="hotel-card-body">
      <span className={`status-badge ${hotel.status === 'INACTIVE' ? 'inactive' : ''}`}><span className="status-dot" />{hotel.status === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm ngưng hoạt động'}</span>
      <h3>{hotel.name}</h3>
      <p className="hotel-address"><Icon name="pin" size={16} /><span>{hotel.address}, {hotel.city}</span></p>
      <p className="hotel-description">{hotel.description || 'Khám phá thông tin và địa chỉ khách sạn.'}</p>
      <span className="hotel-details-button">Xem chi tiết <Icon name="arrow" size={19} /></span>
    </div>
    </Link>
  </article>;
}

export function HotelCatalogPage({ search, variant }: { search: string; variant: 'explore' | 'booking' }) {
  const booking = variant === 'booking';
  const base = booking ? '/dat-phong' : '/';
  const { state: auth } = useAuth();
  const params = new URLSearchParams(search);
  const formSearch = isFormSearch(params);
  const keyword = formSearch ? '' : (params.get('q') || '').slice(0, 100).trim();
  const name = formSearch ? (params.get('name') || '').slice(0, 150).trim() : '';
  const address = formSearch ? (params.get('address') || '').slice(0, 255).trim() : '';
  const city = keyword ? '' : (params.get('city') || '').slice(0, 100).trim();
  const requestedPage = Number(params.get('page') || 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100_000 ? requestedPage : 1;
  const queryKey = JSON.stringify([keyword, name, city, address, formSearch, page]);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Result>({ status: 'loading', queryKey });

  useEffect(() => {
    const controller = new AbortController();
    getHotels({ keyword, name, city, address, form: formSearch, page }, controller.signal).then(hotels => {
      if (!controller.signal.aborted) setResult({ status: 'success', queryKey, hotels });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ status: 'error', queryKey, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [keyword, name, city, address, formSearch, page, queryKey, retry]);

  const current: Result = result.queryKey === queryKey ? result : { status: 'loading', queryKey };
  const query = { keyword, name, city, address, form: formSearch, page };
  const filterLabel = formSearch ? [name, city, address].filter(Boolean).join(' · ') : keyword || city;
  const filtered = Boolean(filterLabel);

  return <main id="main-content">
    {booking ? <section className="booking-page-heading container"><span className="eyebrow">CHỌN NƠI DỪNG CHÂN CỦA BẠN</span><h1 id="page-title" tabIndex={-1}>Đặt phòng</h1><p>Tìm khách sạn, chọn loại phòng và gửi yêu cầu cho chuyến đi tiếp theo.</p><div className="booking-steps"><span className="current">01 · Chọn khách sạn</span><span>02 · Chọn phòng & thời gian</span><span>03 · Gửi yêu cầu</span></div></section> : <section className="hero" aria-labelledby="page-title">
      <div className="hero-copy">
        <span className="eyebrow"><span className="tiny-line" /> NHỮNG KHOẢNG NGHỈ ĐÁNG NHỚ</span>
        <h1 id="page-title" tabIndex={-1}>Đi đâu cũng được.<br />Miễn là <em>thảnh thơi.</em></h1>
        <p>Khám phá các khách sạn tại nhiều thành phố.<br />Chọn nơi dừng chân cho hành trình của riêng bạn.</p>
        <Link className="hero-link" to="/dat-phong">Đặt khoảng nghỉ của bạn <Icon name="arrow" size={19} /></Link>
        <div className="hero-caption"><span className="caption-line" /><span>CHẬM LẠI MỘT NHỊP.<br />ĐỂ THẤY THÊM NHIỀU ĐIỀU.</span></div>
      </div>
      <div className="hero-visual">
        <img src="/images/stay.jpg" alt="Phòng nghỉ với nội thất gỗ, ánh đèn ấm và cửa nhìn ra cây xanh" fetchPriority="high" />
        <div className="image-caption"><Icon name="leaf" size={18} /><span>Một nơi để thấy mình thư thái.</span></div>
        <span className="hero-side-note" aria-hidden="true">YOUR NEXT LITTLE ESCAPE</span>
      </div>
    </section>}

    {booking && <HotelSearchForm />}

    <div className="search-section container">
      <div className="popular-searches"><span>Gợi ý cho bạn</span>{cities.map(item => <Link key={item} to={queryUrl({ keyword: '', city: item, page: 1 }, '/dat-phong')} className={city === item ? 'city-link active' : 'city-link'}>{item}<Icon name="arrow" size={13} /></Link>)}</div>
    </div>

    <section id="khach-san" className={`hotel-section container${booking ? ' booking-catalog' : ''}`} aria-labelledby="hotels-title" tabIndex={-1}>
      <div className="section-heading"><div><span className="eyebrow">NHIỀU KHÁCH SẠN, NHIỀU LỰA CHỌN</span><h2 id="hotels-title">{filtered ? 'Nơi bạn đang tìm.' : 'Khách sạn cho mọi hành trình.'}</h2></div><p>{filtered ? <>Kết quả cho <strong>“{filterLabel}”</strong></> : 'Tìm và lựa chọn khách sạn phù hợp tại điểm đến của bạn.'}</p></div>
      <div className="results-meta"><span role="status" aria-live="polite">{current.status === 'loading' ? 'Đang tìm khách sạn…' : current.status === 'success' ? `${current.hotels.length} khách sạn trên trang ${page}` : 'Chưa thể tải danh sách khách sạn'}</span>{filtered && <Link to={`${base}#khach-san`} className="clear-search">Xóa tìm kiếm <Icon name="close" size={14} /></Link>}</div>
      {current.status === 'loading' && <div className="hotel-grid" aria-busy="true" aria-label="Đang tải khách sạn">{[0, 1, 2].map(item => <div className="skeleton-card" key={item}><div /><span /><span /><span /></div>)}</div>}
      {current.status === 'error' && <div className="empty-state" role="alert"><span className="state-icon"><Icon name="leaf" size={28} /></span><h3>Chờ Lá một chút nhé.</h3><p>{current.message}</p><button className="button button-primary" onClick={() => { setResult({ status: 'loading', queryKey }); setRetry(value => value + 1); }}>Thử lại <Icon name="arrow" size={16} /></button></div>}
      {current.status === 'success' && (current.hotels.length ? <div className="hotel-grid">{current.hotels.map((hotel, index) => <HotelCard key={hotel.id} hotel={hotel} index={index} />)}</div> : <div className="empty-state"><span className="state-icon"><Icon name="search" size={28} /></span><h3>{page > 1 ? 'Bạn đã xem hết trang này.' : 'Chưa tìm thấy nơi phù hợp.'}</h3><p>{page > 1 ? 'Quay lại trang trước để tiếp tục khám phá.' : 'Thử một tên khách sạn hoặc thành phố khác nhé.'}</p><Link to={page > 1 ? queryUrl({ ...query, page: page - 1 }, base) : `${base}#khach-san`} className="button button-outline">{page > 1 ? 'Trang trước' : 'Xem tất cả khách sạn'}<Icon name="arrow" size={16} /></Link></div>)}
      {(page > 1 || (current.status === 'success' && current.hotels.length === 10)) && <nav className="pagination" aria-label="Phân trang khách sạn">
        {page > 1 ? <Link to={queryUrl({ ...query, page: page - 1 }, base)} className="button button-outline"><Icon name="chevron" className="rotate-arrow" size={16} />Trang trước</Link> : <span />}
        <span aria-current="page">Trang {page}</span>
        {current.status === 'success' && current.hotels.length === 10 ? <Link to={queryUrl({ ...query, page: page + 1 }, base)} className="button button-outline">Trang tiếp<Icon name="chevron" size={16} /></Link> : <span />}
      </nav>}
    </section>

    {!booking && <><section className="stay-values container" aria-label="Trải nghiệm cùng Lá Stay">
      <div><span className="value-number">01 /</span><Icon name="search" size={23} /><h3>Tìm nơi bạn muốn đến</h3><p>Tìm khách sạn theo tên, địa chỉ hoặc thành phố bạn yêu thích.</p></div>
      <div><span className="value-number">02 /</span><Icon name="leaf" size={23} /><h3>Khám phá theo cách riêng</h3><p>Xem thông tin và địa chỉ để lựa chọn điểm dừng chân phù hợp.</p></div>
      <div><span className="value-number">03 /</span><Icon name="user" size={23} /><h3>Sẵn sàng cho hành trình</h3><p>Tạo một tài khoản để bắt đầu cùng Lá, bất cứ khi nào bạn muốn.</p></div>
    </section>
    <section className="join-banner container"><div><span className="eyebrow">CHUYẾN ĐI TIẾP THEO ĐANG CHỜ</span><h2>Dành một khoảng nghỉ<br />cho chính mình.</h2></div><Link to={auth.status === 'authenticated' ? '/dat-phong' : '/dang-ky'} className="button button-cream">{auth.status === 'authenticated' ? 'Đặt phòng ngay' : 'Bắt đầu cùng Lá'} <Icon name="arrow" size={18} /></Link><Icon name="leaf" className="join-leaf" size={230} /></section></>}
  </main>;
}

export function HomePage({ search }: { search: string }) {
  return <HotelCatalogPage search={search} variant="explore" />;
}
