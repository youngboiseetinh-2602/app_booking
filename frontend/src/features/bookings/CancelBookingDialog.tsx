import { useEffect, useRef, useState } from 'react';
import { ApiError, errorMessage } from '../../lib/api';
import { useDialogDismiss } from '../../lib/useDialogDismiss';
import { formatPrice } from './api';
import { cancelMyBooking, formatBookingTime, getCancellationQuote } from './history-api';
import type { CancellationQuote, PersonalBooking } from './history-api';

type QuoteState = { status: 'loading' } | { status: 'ready'; quote: CancellationQuote } | { status: 'error'; message: string };

interface CancelBookingDialogProps {
  booking: PersonalBooking;
  token: string;
  close: () => void;
  completed: (booking: PersonalBooking) => void;
  failed: (message: string) => void;
}

export function CancelBookingDialog({ booking, token, close, completed, failed }: CancelBookingDialogProps) {
  const { dialogRef: dialog, dismiss, closing } = useDialogDismiss(close);
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [quoteState, setQuoteState] = useState<QuoteState>({ status: 'loading' });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getCancellationQuote(booking, token, controller.signal).then(quote => {
      if (!controller.signal.aborted) setQuoteState({ status: 'ready', quote });
    }).catch(error => {
      if (!controller.signal.aborted) setQuoteState({ status: 'error', message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [booking, token, revision]);

  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      request.current?.abort();
      element?.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [dialog]);

  async function confirm(): Promise<void> {
    if (request.current || closing.current || quoteState.status !== 'ready') return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const result = await cancelMyBooking(booking, quoteState.quote.estimatedCancellationFee, token, controller.signal);
      if (!controller.signal.aborted) completed(result);
    } catch (error) {
      if (!controller.signal.aborted) {
        const uncertain = error instanceof ApiError && (error.status === 0 || error.status >= 500);
        failed(uncertain
          ? 'Chưa xác định được kết quả hủy. Danh sách đang được tải lại; hãy kiểm tra trạng thái trước khi thử lại.'
          : errorMessage(error));
      }
    }
  }

  return <dialog ref={dialog} className="cancel-booking-dialog" aria-labelledby="cancel-title" aria-describedby="cancel-policy" onCancel={event => { event.preventDefault(); if (!request.current) dismiss(); }}>
    <span className="eyebrow">XÁC NHẬN THAO TÁC</span>
    <h2 id="cancel-title">Hủy yêu cầu đặt phòng?</h2>
    <p className="cancel-hotel">{booking.hotelName}</p>
    <p>{booking.roomName} · {booking.roomTypeName}<br />Nhận phòng: {formatBookingTime(booking.startTime)}</p>
    {quoteState.status === 'loading' && <p role="status">Đang tải chính sách và phí hủy của khách sạn…</p>}
    {quoteState.status === 'error' && <div className="feedback error" role="alert"><p>{quoteState.message}</p><button type="button" className="button button-outline" onClick={() => { setQuoteState({ status: 'loading' }); setRevision(value => value + 1); }}>Tải lại chính sách hủy</button></div>}
    {quoteState.status === 'ready' && <>
      <div className="cancel-fee"><span>Phí hủy dự kiến</span><strong>{formatPrice(quoteState.quote.estimatedCancellationFee)}</strong></div>
      <p>Trạng thái hiện tại: {quoteState.quote.status === 'PENDING' ? 'Chờ duyệt' : 'Đã duyệt'}.</p>
    </>}
    <p id="cancel-policy">{quoteState.status === 'ready' ? <>Đơn chờ duyệt được hủy miễn phí. Đơn đã duyệt được hủy miễn phí trước giờ nhận phòng ít nhất <strong>{quoteState.quote.freeCancellationHours} giờ</strong>, đến <strong>{formatBookingTime(quoteState.quote.freeCancellationUntil)}</strong>. Sau mốc này, phí hủy là <strong>{quoteState.quote.cancellationFeePercent}% tổng tiền</strong>. Hệ thống kiểm tra lại chính sách và trạng thái đơn khi xác nhận; nếu phí thay đổi, bạn cần xem lại và xác nhận lại.</> : 'Phí hủy áp dụng theo chính sách riêng của khách sạn. Vui lòng chờ tải chính sách trước khi xác nhận.'}</p>
    <p>Thao tác hủy không thể hoàn tác.</p>
    {busy && <p role="status">Đang gửi yêu cầu hủy. Vui lòng chờ kết quả…</p>}
    <div className="cancel-dialog-actions">
      <button autoFocus className="button button-outline" disabled={busy} onClick={dismiss}>Giữ đặt phòng</button>
      <button className="button button-danger" disabled={busy || quoteState.status !== 'ready'} onClick={() => { void confirm(); }}>{busy ? 'Đang hủy…' : 'Xác nhận hủy'}</button>
    </div>
  </dialog>;
}
