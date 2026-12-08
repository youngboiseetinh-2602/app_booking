import { invalidResponse, isRecord, request } from '../../lib/api';

export interface UserNotification {
  id: string;
  senderId: string;
  senderName: string;
  receiverId: string | null;
  receiverName: string | null;
  title: string;
  message: string;
  createdAt: string;
}

export interface NotificationInput { title: string; message: string }

export async function createNotification(receiverId: string | null, input: NotificationInput, token: string, signal: AbortSignal): Promise<string> {
  const path = receiverId === null ? '/notifications' : `/notifications/${encodeURIComponent(receiverId)}`;
  const data = await request(path, { method: 'POST', body: input, token, signal });
  if (typeof data !== 'string' || !data.trim()) invalidResponse();
  return data;
}

function parseNotification(data: unknown, userId: string): UserNotification {
  if (!isRecord(data) || typeof data.id !== 'string' || !data.id ||
    typeof data.senderId !== 'string' || !data.senderId ||
    typeof data.senderName !== 'string' || !data.senderName.trim() ||
    (data.receiverId !== null && data.receiverId !== userId) ||
    typeof data.title !== 'string' || !data.title.trim() ||
    typeof data.message !== 'string' || !data.message.trim() ||
    typeof data.createdAt !== 'string' || !/(?:Z|[+-]\d{2}:\d{2})$/.test(data.createdAt) || !Number.isFinite(Date.parse(data.createdAt))) invalidResponse();

  let receiverName: string | null = null;
  if (data.receiverId === null) {
    if (data.receiverName !== null) invalidResponse();
  } else {
    if (typeof data.receiverName !== 'string' || !data.receiverName.trim()) invalidResponse();
    receiverName = data.receiverName;
  }

  return {
    id: data.id, senderId: data.senderId, senderName: data.senderName,
    receiverId: data.receiverId, receiverName,
    title: data.title, message: data.message, createdAt: data.createdAt,
  };
}

export async function getMyNotifications(userId: string, token: string, signal: AbortSignal): Promise<UserNotification[]> {
  const data = await request('/notifications/me', { token, signal });
  if (!Array.isArray(data)) invalidResponse();
  const notifications = data.map((value: unknown) => parseNotification(value, userId));
  if (new Set(notifications.map(notification => notification.id)).size !== notifications.length) invalidResponse();
  return notifications;
}
