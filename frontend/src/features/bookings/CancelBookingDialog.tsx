import { useEffect, useRef, useState } from 'react';
import { ApiError, errorMessage } from '../../lib/api';
import { formatPrice } from './api';
import { cancelMyBooking, formatBookingTime } from './history-api';
import type { PersonalBooking } from './history-api';

interface CancelBookingDialogProps {
  booking: PersonalBooking;
  token: string;
  close: () => void;
  completed: (booking: PersonalBooking) => void;
  failed: (message: string) => void;
}

export function CancelBookingDialog({ booking, token, close, completed, failed }: CancelBookingDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const estimate = booking.status === 'ACCEPT' ? Math.round(booking.totalPrice * 30 / 100) : 0;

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
  }, []);

  async function confirm(): Promise<void> {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const result = await cancelMyBooking(booking, token, controller.signal);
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

  return <dialog ref={dialog} className="cancel-booking-dialog" aria-labelledby="cancel-title" aria-describedby="cancel-policy" onCancel={event => { event.preventDefault(); if (!request.current) close(); }}>
    <span className="eyebrow">XÁC NHẬN THAO TÁC</span>
    <h2 id="cancel-title">Hủy yêu cầu đặt phòng?</h2>
    <p className="cancel-hotel">{booking.hotelName}</p>
    <p>{booking.roomName} · {booking.roomTypeName}<br />Nhận phòng: {formatBookingTime(booking.startTime)}</p>
    <div className="cancel-fee"><span>Phí hủy dự kiến</span><strong>{formatPrice(estimate)}</strong></div>
    <p id="cancel-policy">Đơn chờ duyệt được hủy miễn phí. Đơn đã duyệt có phí hủy 30% tổng tiền. Phí thực tế do hệ thống tính theo trạng thái đơn lúc xử lý, kể cả khi khách sạn vừa duyệt đơn.</p>
    <p>Thao tác hủy không thể hoàn tác.</p>
    {busy && <p role="status">Đang gửi yêu cầu hủy. Vui lòng chờ kết quả…</p>}
    <div className="cancel-dialog-actions">
      <button autoFocus className="button button-outline" disabled={busy} onClick={close}>Giữ đặt phòng</button>
      <button className="button button-danger" disabled={busy} onClick={() => { void confirm(); }}>{busy ? 'Đang hủy…' : 'Xác nhận hủy'}</button>
    </div>
  </dialog>;
}
