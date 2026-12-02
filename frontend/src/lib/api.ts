export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
  token?: string;
  signal?: AbortSignal;
}

const baseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export async function request(path: string, options: RequestOptions = {}): Promise<unknown> {
  let response: Response;
  const timeout = AbortSignal.timeout(15_000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json, text/plain',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError(0, timeout.aborted
      ? 'Kết nối mất quá nhiều thời gian. Vui lòng thử lại.'
      : 'Chưa thể kết nối đến máy chủ. Vui lòng thử lại sau.');
  }

  const text = await response.text();
  let data: unknown = text;
  try { data = text ? JSON.parse(text) : null; } catch { /* String responses are valid for this API. */ }

  if (!response.ok) {
    let message = 'Không thể thực hiện yêu cầu. Vui lòng thử lại.';
    if (isRecord(data) && typeof data.message === 'string') message = data.message;
    else if (isRecord(data) && Array.isArray(data.message) && typeof data.message[0] === 'string') message = data.message[0];
    else if (response.status === 401) message = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    else if (response.status === 403) message = 'Bạn không có quyền thực hiện thao tác này.';
    else if (response.status >= 500) message = 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.';
    if (response.status === 401 && options.token) {
      window.dispatchEvent(new CustomEvent('session:unauthorized', { detail: options.token }));
    }
    throw new ApiError(response.status, message);
  }
  return data;
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Có lỗi xảy ra. Vui lòng thử lại.';
}

export function invalidResponse(): never {
  throw new ApiError(502, 'Dữ liệu từ máy chủ chưa hợp lệ. Vui lòng thử lại sau.');
}
