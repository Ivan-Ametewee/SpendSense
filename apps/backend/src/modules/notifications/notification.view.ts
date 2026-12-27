interface StoredNotification {
  id: string;
  type: string;
  status: string;
  title: string;
  message: string;
  data: unknown;
  scheduledAt: Date | null;
  readAt: Date | null;
  createdAt: Date;
}

export function toNotificationView(n: StoredNotification) {
  return {
    notificationId: n.id,
    type: n.type,
    status: n.status,
    title: n.title,
    message: n.message,
    data: n.data ?? null,
    /** When it may be shown (after quiet hours). */
    scheduledAt: n.scheduledAt,
    readAt: n.readAt,
    createdAt: n.createdAt,
  };
}
