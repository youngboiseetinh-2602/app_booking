import { useEffect, useRef, useState } from 'react';
import { ApiError, errorMessage } from '../../lib/api';
import { useDialogDismiss } from '../../lib/useDialogDismiss';
import { formatBookingTime } from '../bookings/history-api';
import type { PersonalBooking } from '../bookings/history-api';
import { decideBooking } from './api';

export function BookingDecisionDialog({ booking, decision, token, close, finished }: {
  booking: PersonalBooking; decision: 'ACCEPT' | 'CANCEL'; token: string;
  close: () => void; finished: (success: boolean, message: string) => void;
}) {
  const { dialogRef: dialog, dismiss, closing } = useDialogDismiss(close);
  const inFlight = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const previous = document.activeElement;
    const element = dialog.current;
    const overflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      inFlight.current?.abort(); element?.close(); document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [dialog]);
  async function confirm(): Promise<void> {
    if (inFlight.current || closing.current) return;
    const controller = new AbortController();
    inFlight.current = controller; setBusy(true);
    try {
      const message = await decideBooking(booking.id, decision, token, controller.signal);
      if (!controller.signal.aborted) finished(true, `${decision === 'ACCEPT' ? 'Đã duyệt' : 'Đã từ chối'} yêu cầu của ${booking.userName}. ${message}`);
    } catch (error) {
      if (!controller.signal.aborted) finished(false, error instanceof ApiError && (error.status === 0 || error.status >= 500)
        ? 'Chưa xác định được kết quả xử lý. Danh sách đang tải lại; hãy kiểm tra trạng thái trước khi thử lại.' : errorMessage(error));
    }
  }
  return <dialog ref={dialog} className="cancel-booking-dialog" aria-labelledby="booking-decision-title" onCancel={event => { event.preventDefault(); if (!inFlight.current) dismiss(); }}>
    <span className="eyebrow">XÁC NHẬN XỬ LÝ</span><h2 id="booking-decision-title">{decision === 'ACCEPT' ? 'Duyệt yêu cầu đặt phòng?' : 'Từ chối yêu cầu đặt phòng?'}</h2>
    <p className="cancel-hotel">{booking.userName}</p><p>{booking.hotelName}<br />{booking.roomName} · {booking.roomTypeName}<br />Nhận phòng: {formatBookingTime(booking.startTime)}<br />Trả phòng: {formatBookingTime(booking.endTime)}</p>
    <p>{decision === 'ACCEPT' ? 'Chỉ yêu cầu đang chờ duyệt mới được chấp nhận.' : 'Yêu cầu sẽ bị từ chối và không thu phí hủy của khách.'} Hệ thống kiểm tra lại trạng thái và quyền xử lý trước khi lưu.</p>
    {busy && <p role="status">Đang xử lý yêu cầu…</p>}
    <div className="cancel-dialog-actions"><button autoFocus className="button button-outline" disabled={busy} onClick={dismiss}>Quay lại</button><button className={`button ${decision === 'ACCEPT' ? 'button-primary' : 'button-danger'}`} disabled={busy} onClick={() => { void confirm(); }}>{busy ? 'Đang xử lý…' : decision === 'ACCEPT' ? 'Xác nhận duyệt' : 'Xác nhận từ chối'}</button></div>
  </dialog>;
}
