import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { useAuth } from '../auth/auth-context';
import { getHotelReviews, reviewPage } from './api';
import type { HotelReview } from './api';
import { ReviewForm } from './ReviewForm';
import { ReviewRating } from './ReviewRating';

type ReviewsState = { status: 'loading'; key: string }
  | { status: 'ready'; key: string; reviews: HotelReview[] }
  | { status: 'error'; key: string; message: string };

export function HotelReviews({ hotelId, hotelName, search }: { hotelId: string; hotelName: string; search: string }) {
  const { state: auth } = useAuth();
  const page = reviewPage(search, 'reviewPage');
  const [revision, setRevision] = useState(0);
  const key = `${hotelId}:${page}:${revision}`;
  const [state, setState] = useState<ReviewsState>({ status: 'loading', key });
  const [success, setSuccess] = useState('');
  const successRef = useRef<HTMLParagraphElement>(null);
  const current: ReviewsState = state.key === key ? state : { status: 'loading', key };

  useEffect(() => {
    const controller = new AbortController();
    getHotelReviews(hotelId, page, controller.signal).then(reviews => {
      if (!controller.signal.aborted) setState({ status: 'ready', key, reviews });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', key, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [hotelId, page, key]);

  useEffect(() => { if (success) successRef.current?.focus({ preventScroll: true }); }, [success, revision]);
  useEffect(() => {
    if (window.location.hash === '#danh-gia') document.getElementById('danh-gia')?.scrollIntoView({ behavior: 'instant' });
  }, []);

  function pageUrl(value: number): string {
    const params = new URLSearchParams(search);
    params.set('reviewPage', String(value));
    return `/khach-san/${encodeURIComponent(hotelId)}?${params}#danh-gia`;
  }

  return <section id="danh-gia" className="hotel-reviews-section" aria-labelledby="hotel-reviews-title" tabIndex={-1}>
    <div className="section-heading"><div><span className="eyebrow">CẢM NHẬN ĐƯỢC CHIA SẺ</span><h2 id="hotel-reviews-title">Đánh giá khách sạn</h2></div><button className="button button-outline button-small" disabled={current.status === 'loading'} onClick={() => setRevision(value => value + 1)}>Làm mới đánh giá</button></div>
    {current.status === 'loading' && <p className="reviews-loading" role="status" aria-busy="true">Đang tải đánh giá…</p>}
    {current.status === 'error' && <div className="feedback error" role="alert"><p>{current.message}</p><button className="button button-outline button-small" onClick={() => setRevision(value => value + 1)}>Thử lại đánh giá</button></div>}
    {current.status === 'ready' && <>
      {current.reviews.length > 0 ? <div className="reviews-list">{current.reviews.map(review => <article className="review-card" key={review.id}><div className="review-card-heading"><h3>{review.reviewerName}</h3><ReviewRating value={review.starRate} /></div><p className="review-comment">{review.comment}</p></article>)}</div>
        : <div className="reviews-empty"><h3>{page === 1 ? 'Chưa có đánh giá nào' : 'Không có đánh giá ở trang này'}</h3><p>{page === 1 ? 'Hãy chia sẻ cảm nhận của bạn về khách sạn này.' : 'Quay về trang trước để xem các đánh giá khác.'}</p></div>}
      <nav className="history-pagination" aria-label="Phân trang đánh giá khách sạn">
        {page > 1 && <Link to={pageUrl(page - 1)} className="button button-outline">Trang đánh giá trước</Link>}
        <span aria-current="page">Trang đánh giá {page}</span>
        {current.reviews.length === 10 && page < 100_000 && <Link to={pageUrl(page + 1)} className="button button-outline">Trang đánh giá sau</Link>}
      </nav>
    </>}
    <div className="review-composer" aria-labelledby="write-review-title"><h3 id="write-review-title">Viết đánh giá cho {hotelName}</h3>
      {success && <p ref={successRef} tabIndex={-1} className="feedback success" role="status">{success} <Link to="/danh-gia-cua-toi" className="review-inline-link">Xem đánh giá của tôi</Link></p>}
      {auth.status === 'loading' && <p role="status">Đang kiểm tra phiên đăng nhập…</p>}
      {auth.status === 'guest' && <p>Đăng nhập để chia sẻ cảm nhận của bạn. <Link className="review-inline-link" to={`/dang-nhap?${new URLSearchParams({ next: `/khach-san/${encodeURIComponent(hotelId)}${search}#danh-gia` })}`}>Đăng nhập để đánh giá</Link></p>}
      {auth.status === 'authenticated' && <ReviewForm key={`${auth.user.id}:${auth.session.token}`} hotelId={hotelId} token={auth.session.token} saved={message => { setSuccess(message); setRevision(value => value + 1); }} />}
    </div>
  </section>;
}
