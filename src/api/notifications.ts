import { apiRequest, fetchCursorPage } from './http.ts'

/**
 * 管理端通知中心接口契约。
 *
 * 直接复用通知服务「当前登录用户」接口：接收人由 JWT 解析，不传用户编号。
 * 页面只展示收到的站内信，未读数与消息列表共用同一服务口径。
 */

/** 一条收到的系统消息。 */
export interface NotificationItem {
  notificationId: string
  type: string
  title: string
  content: string
  orderId: number | null
  bizType: string | null
  bizId: string | null
  createdAt: string
  readAt: string | null
}

/** 读取当前账号收到的消息，cursor 为空表示第一页。 */
export function listNotifications(
  cursor = '',
  signal?: AbortSignal,
): Promise<{ items: NotificationItem[]; nextCursor: string | null; hasMore: boolean }> {
  return fetchCursorPage<NotificationItem>('/notifications', { cursor, limit: 20 }, signal)
}

/** 读取当前账号未读系统消息数。 */
export function fetchUnreadNotificationCount(signal?: AbortSignal): Promise<number> {
  return apiRequest<number>('/notifications/unread-count', { signal })
}

/** 把一条消息标记为已读；消息归属由服务端按 JWT 校验。 */
export function markNotificationRead(notificationId: string): Promise<null> {
  return apiRequest<null>(`/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: 'POST',
    body: {},
  })
}

/** 把当前账号全部系统消息标记为已读。 */
export function markAllNotificationsRead(): Promise<null> {
  return apiRequest<null>('/notifications/read-all', { method: 'POST', body: {} })
}
