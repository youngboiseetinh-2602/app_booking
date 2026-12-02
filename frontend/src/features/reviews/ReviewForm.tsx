import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Icon } from '../../components/Icon';
import { ApiError, errorMessage } from '../../lib/api';
import { Link } from '../../lib/router';
import { createReview, updateReview } from './api';
import type { HotelReview, ReviewInput } from './api';

interface ReviewFormProps {
  hotelId: string;
  token: string;
  review?: HotelReview;
  saved: (message: string) => void;
  cancel?: () => void;
}

export function ReviewForm({ hotelId, token, review, saved, cancel }: ReviewFormProps) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const inFlight = useRef<AbortController | null>(null);
  const [comment, setComment] = useState(review?.comment || '');
  const [rating, setRating] = useState(review?.starRate || 0);
  const [errors, setErrors] = useState<{ comment?: string; rating?: string }>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const changed = !review || comment.trim() !== review.comment || rating !== review.starRate;

  useEffect(() => {
    if (review) form.current?.querySelector('textarea')?.focus();
    return () => inFlight.current?.abort();
  }, [review]);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (inFlight.current || !changed) return;
    const validation: { comment?: string; rating?: string } = {};
    if (rating < 1 || rating > 5) validation.rating = 'Vui lòng chọn từ 1 đến 5 sao.';
    if (!comment.trim()) validation.comment = 'Vui lòng nhập nội dung đánh giá.';
    setErrors(validation);
    setError('');
    if (validation.rating) { form.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus(); return; }
    if (validation.comment) { form.current?.querySelector('textarea')?.focus(); return; }
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    setUncertain(false);
    const input: ReviewInput = { comment: comment.trim(), starRate: rating };
    try {
      const message = review
        ? await updateReview(review.id, input, token, controller.signal)
        : await createReview(hotelId, input, token, controller.signal);
      if (!controller.signal.aborted) {
        if (!review) { setComment(''); setRating(0); }
        saved(message);
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        const unknownResult = !review && failure instanceof ApiError && (failure.status === 0 || failure.status >= 500);
        setUncertain(unknownResult);
        setError(unknownResult
          ? 'Chưa xác định được kết quả gửi. Hãy kiểm tra Đánh giá của tôi trước khi gửi lại để tránh tạo trùng.'
          : errorMessage(failure));
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      if (inFlight.current === controller) inFlight.current = null;
    }
  }

  return <form ref={form} className="review-form" aria-label={review ? 'Chỉnh sửa đánh giá' : 'Viết đánh giá'} onSubmit={submit} noValidate aria-busy={busy}>
    {error && <div className="feedback error" role="alert">{error}{uncertain && <Link to="/danh-gia-cua-toi" className="review-inline-link">Kiểm tra đánh giá của tôi</Link>}</div>}
    <fieldset disabled={busy} className="review-form-fields">
      <fieldset className="review-rating" aria-describedby={errors.rating ? `${id}-rating-error` : undefined} aria-invalid={errors.rating ? true : undefined}>
        <legend>Số sao <span aria-hidden="true">*</span></legend>
        <div className="review-rating-options">{[1, 2, 3, 4, 5].map(value => <label key={value} className="review-rating-choice"><input type="radio" name="starRate" value={value} checked={rating === value} onChange={() => { setRating(value); setErrors(previous => ({ ...previous, rating: undefined })); }} required /><Icon name="star" size={18} /><span>{value} sao</span></label>)}</div>
        {errors.rating && <span id={`${id}-rating-error`} className="field-message">{errors.rating}</span>}
      </fieldset>
      <div className={`field${errors.comment ? ' field-error' : ''}`}><label htmlFor={`${id}-comment`}>Nội dung đánh giá <span aria-hidden="true">*</span></label><textarea id={`${id}-comment`} name="comment" rows={4} value={comment} onChange={event => { setComment(event.target.value); setErrors(previous => ({ ...previous, comment: undefined })); }} aria-invalid={errors.comment ? true : undefined} aria-describedby={errors.comment ? `${id}-comment-error` : undefined} required />{errors.comment && <span id={`${id}-comment-error`} className="field-message">{errors.comment}</span>}</div>
      <div className="review-form-actions"><button className="button button-primary" type="submit" disabled={busy || !changed}>{busy ? 'Đang gửi…' : review ? 'Lưu đánh giá' : 'Gửi đánh giá'}<Icon name="check" size={17} /></button>{cancel && <button className="button button-outline" type="button" disabled={busy} onClick={cancel}>Hủy chỉnh sửa</button>}</div>
    </fieldset>
  </form>;
}
