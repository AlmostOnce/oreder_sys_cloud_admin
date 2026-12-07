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

/**
 * 一次性 WebSocket 连接票据。
 *
 * 票据只用于握手，不能替代访问令牌；过期或断线后必须重新申请。
 */
export interface NotificationSocketTicket {
  ticket: string
  expiresInSeconds: number
}

/** 为当前账号申请短效连接票据；长期访问令牌不进入 WebSocket URL。 */
export function requestNotificationSocketTicket(signal?: AbortSignal): Promise<NotificationSocketTicket> {
  return apiRequest<NotificationSocketTicket>('/notifications/socket-ticket', {
    method: 'POST',
    body: {},
    signal,
  })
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

/**
 * 系统管理员群发站内信的请求体。
 *
 * 收件人范围二选一：传 roleCode 按角色群发，传 userUuids 按指定账号群发。
 * batchId 由发起端生成，同一批次重试不会重复投递；服务端仍会按角色门禁校验。
 */
export interface NotificationBroadcastRequest {
  batchId: string
  roleCode?: string
  userUuids?: string[]
  title: string
  content: string
}

/** 群发结果：audience 为未注销收件人数，delivered 为新写入条数。 */
export interface NotificationBroadcastResult {
  audience: number
  delivered: number
  duplicates: number
}

/** 群发站内信；仅系统管理员可用，服务端写审计。 */
export function broadcastNotification(
  body: NotificationBroadcastRequest,
  signal?: AbortSignal,
): Promise<NotificationBroadcastResult> {
  return apiRequest('/users/admin/notifications/broadcast', {
    method: 'POST',
    body,
    signal,
  })
}

/**
 * 一个可配置的通知分类开关。
 *
 * 分类编码由服务端枚举决定，前端只原样回传；平台治理分类（SYSTEM）不在列表中，
 * 服务端不会返回，也不接受关闭，避免「处罚已执行但当事人不知情」。
 */
export interface NotificationPreference {
  category: string
  label: string
  description: string
  enabled: boolean
}

/** 读取当前账号的通知分类开关；未保存过的分类由服务端按默认开启返回。 */
export function fetchNotificationPreferences(signal?: AbortSignal): Promise<NotificationPreference[]> {
  return apiRequest<NotificationPreference[]>('/notifications/preferences', { signal })
}

/**
 * 保存单个分类的开关。
 *
 * 只提交变化的那一项，服务端按分类幂等保存并返回保存后的完整列表；
 * 调用方应直接用返回值刷新界面，避免本地状态与服务端口径分叉。
 */
export function updateNotificationPreference(
  category: string,
  enabled: boolean,
): Promise<NotificationPreference[]> {
  return apiRequest<NotificationPreference[]>('/notifications/preferences', {
    method: 'PUT',
    body: { preferences: [{ category, enabled }] },
  })
}
