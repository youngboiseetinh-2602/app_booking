import { useEffect, useRef, useState } from 'react';
import { ApiError, errorMessage } from '../../lib/api';

export function useManagerMutation() {
  const inFlight = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => inFlight.current?.abort(), []);
  async function run(task: (signal: AbortSignal) => Promise<string>, saved: (message: string) => void): Promise<void> {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller; setBusy(true); setError('');
    try {
      const message = await task(controller.signal);
      if (!controller.signal.aborted) saved(message);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof ApiError && (failure.status === 0 || failure.status >= 500)
        ? 'Chưa xác định được kết quả. Hãy làm mới dữ liệu để kiểm tra trước khi gửi lại.' : errorMessage(failure));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      if (inFlight.current === controller) inFlight.current = null;
    }
  }
  return { busy, error, clearError: () => setError(''), run };
}
