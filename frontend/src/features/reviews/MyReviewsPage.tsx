import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { useAuth } from '../auth/auth-context';
import { getMyReviews, reviewPage } from './api';
import type { HotelReview } from './api';
import { ReviewForm } from './ReviewForm';
import { ReviewRating } from './ReviewRating';

type ReviewsState = { status: 'loading'; key: string }
  | { status: 'ready'; key: string; reviews: HotelReview[] }
  | { status: 'error'; key: string; message: string };

export function MyReviewsPage({ search }: { search: string }) {
  const { state: auth } = useAuth();
  const page = reviewPage(search);
  const path = `/danh-gia-cua-toi${page > 1 ? `?page=${page}` : ''}`;
  return <main id="main-content" className="my-reviews-page container">
    <div className="history-heading"><div><span className="eyebrow">NHỮNG CẢM NHẬN CỦA BẠN</span><h1 id="page-title" tabIndex={-1}>Đánh giá của tôi</h1><p>Xem và chỉnh sửa những điều bạn đã chia sẻ về các khách sạn.</p></div><Link to="/dat-phong" className="button button-outline">Khám phá khách sạn<Icon name="arrow" size={17} /></Link></div>
    {auth.status === 'loading' && <p role="status">Đang kiểm tra phiên đăng nhập…</p>}
    {auth.status === 'guest' && <div className="empty-state"><h2>Đăng nhập để xem đánh giá của bạn</h2><Link to={`/dang-nhap?${new URLSearchParams({ next: path })}`} className="button button-primary">Đăng nhập để tiếp tục</Link></div>}
    {auth.status === 'authenticated' && <MyReviews key={`${auth.user.id}:${auth.session.token}:${page}`} page={page} token={auth.session.token} />}
  </main>;
}

function MyReviews({ page, token }: { page: number; token: string }) {
  const [revision, setRevision] = useState(0);
  const key = `${page}:${revision}`;
  const [state, setState] = useState<ReviewsState>({ status: 'loading', key });
  const [success, setSuccess] = useState('');
  const successRef = useRef<HTMLParagraphElement>(null);
  const current: ReviewsState = state.key === key ? state : { status: 'loading', key };
  useEffect(() => {
    const controller = new AbortController();
    getMyReviews(page, token, controller.signal).then(reviews => {
      if (!controller.signal.aborted) setState({ status: 'ready', key, reviews });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', key, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [page, token, key]);
  useEffect(() => { if (success) successRef.current?.focus({ preventScroll: true }); }, [success, revision]);

  return <>
    {success && <p ref={successRef} tabIndex={-1} className="feedback success" role="status">{success}</p>}
    <div className="history-toolbar"><p>Mỗi trang tối đa 10 đánh giá của tài khoản bạn.</p><button className="button button-outline button-small" disabled={current.status === 'loading'} onClick={() => { setSuccess(''); setRevision(value => value + 1); }}>Làm mới</button></div>
    {current.status === 'loading' && <div className="empty-state" role="status" aria-busy="true">Đang tải đánh giá của bạn…</div>}
    {current.status === 'error' && <div className="empty-state" role="alert"><h2>Chưa thể tải đánh giá</h2><p>{current.message}</p><button className="button button-primary" onClick={() => setRevision(value => value + 1)}>Thử lại</button></div>}
    {current.status === 'ready' && <>
      {current.reviews.length > 0 ? <div className="reviews-list">{current.reviews.map(review => <PersonalReviewCard key={review.id} review={review} token={token} saved={message => { setSuccess(message); setRevision(value => value + 1); }} />)}</div>
        : <div className="empty-state"><h2>{page === 1 ? 'Bạn chưa có đánh giá nào' : 'Không có đánh giá ở trang này'}</h2><p>{page === 1 ? 'Chọn một khách sạn để chia sẻ cảm nhận của bạn.' : 'Quay về trang trước để xem các đánh giá khác.'}</p></div>}
      <nav className="history-pagination" aria-label="Phân trang đánh giá của tôi">{page > 1 && <Link to={`/danh-gia-cua-toi?page=${page - 1}`} className="button button-outline">Trang trước</Link>}<span aria-current="page">Trang {page}</span>{current.reviews.length === 10 && page < 100_000 && <Link to={`/danh-gia-cua-toi?page=${page + 1}`} className="button button-outline">Trang sau</Link>}</nav>
    </>}
  </>;
}

function PersonalReviewCard({ review, token, saved }: { review: HotelReview; token: string; saved: (message: string) => void }) {
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (!editing && restoreFocus.current) { restoreFocus.current = false; editButton.current?.focus(); }
  }, [editing]);
  return <article className="review-card personal-review-card">
    <div className="review-card-heading"><div><span className="eyebrow">KHÁCH SẠN</span><h2><Link to={`/khach-san/${encodeURIComponent(review.hotelId)}#danh-gia`}>{review.hotelName}</Link></h2></div><ReviewRating value={review.starRate} /></div>
    {editing ? <ReviewForm hotelId={review.hotelId} token={token} review={review} saved={saved} cancel={() => { restoreFocus.current = true; setEditing(false); }} />
      : <><p className="review-comment">{review.comment}</p><button ref={editButton} className="button button-outline button-small" onClick={() => setEditing(true)}><Icon name="edit" size={16} />Chỉnh sửa đánh giá</button></>}
  </article>;
}
