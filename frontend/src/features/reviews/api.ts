import { ApiError, invalidResponse, isRecord, request } from '../../lib/api';

export interface HotelReview {
  id: string;
  hotelId: string;
  hotelName: string;
  reviewerName: string;
  comment: string;
  starRate: number;
}
export interface ReviewInput { comment: string; starRate: number }

function parseReviews(data: unknown, hotelId?: string): HotelReview[] {
  if (!Array.isArray(data) || data.length > 10) invalidResponse();
  const reviews = data.map((value: unknown): HotelReview => {
    if (!isRecord(value) || typeof value.id !== 'string' || !value.id ||
      typeof value.hotelId !== 'string' || !value.hotelId || (hotelId !== undefined && value.hotelId !== hotelId) ||
      typeof value.hotelName !== 'string' || !value.hotelName.trim() || typeof value.reviewerName !== 'string' ||
      typeof value.comment !== 'string' || !value.comment.trim() || typeof value.starRate !== 'number' ||
      !Number.isInteger(value.starRate) || value.starRate < 1 || value.starRate > 5) invalidResponse();
    return { id: value.id, hotelId: value.hotelId, hotelName: value.hotelName,
      reviewerName: value.reviewerName, comment: value.comment, starRate: value.starRate };
  });
  if (new Set(reviews.map(review => review.id)).size !== reviews.length) invalidResponse();
  return reviews;
}

export async function getHotelReviews(hotelId: string, page: number, signal: AbortSignal): Promise<HotelReview[]> {
  try {
    return parseReviews(await request(`/reviews/hotel/${encodeURIComponent(hotelId)}?page=${page}`, { signal }), hotelId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && error.message === 'Không có đánh giá nào ở trang này') return [];
    throw error;
  }
}

export async function getMyReviews(page: number, token: string, signal: AbortSignal): Promise<HotelReview[]> {
  try {
    return parseReviews(await request(`/reviews/me?page=${page}`, { token, signal }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && error.message === 'Không có đánh giá nào của bạn ở trang này') return [];
    throw error;
  }
}

export async function createReview(hotelId: string, input: ReviewInput, token: string, signal: AbortSignal): Promise<string> {
  const result = await request(`/reviews/hotel/${encodeURIComponent(hotelId)}`, { method: 'POST', body: input, token, signal });
  if (typeof result !== 'string' || !result.trim()) invalidResponse();
  return result;
}

export async function updateReview(reviewId: string, input: ReviewInput, token: string, signal: AbortSignal): Promise<string> {
  const result = await request(`/reviews/${encodeURIComponent(reviewId)}`, { method: 'PATCH', body: input, token, signal });
  if (typeof result !== 'string' || !result.trim()) invalidResponse();
  return result;
}

export function reviewPage(search: string, name = 'page'): number {
  const value = Number(new URLSearchParams(search).get(name) || 1);
  return Number.isSafeInteger(value) && value > 0 && value <= 100_000 ? value : 1;
}
