import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  broadcastNotification,
  fetchNotificationPreferences,
  fetchUnreadNotificationCount,
  listNotifications,
  markNotificationRead,
  requestNotificationSocketTicket,
  updateNotificationPreference,
} from '../notifications.ts'

/** 通知中心契约：接收人由 JWT 决定，前端只传游标与消息标识。 */
describe('notifications api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue({ items: [], nextCursor: null, hasMore: false })
  })

  it('消息列表携带游标与固定页大小', async () => {
    await listNotifications('cursor-1')
    expect(request).toHaveBeenCalledWith('/notifications?cursor=cursor-1&limit=20', {
      signal: undefined,
    })
  })

  it('未读数读取当前账号的独立端点', async () => {
    request.mockResolvedValue(3)
    await expect(fetchUnreadNotificationCount()).resolves.toBe(3)
    expect(request).toHaveBeenCalledWith('/notifications/unread-count', { signal: undefined })
  })

  it('申请 WebSocket 票据走 POST 且不携带长期令牌', async () => {
    request.mockResolvedValue({ ticket: 'ticket-value', expiresInSeconds: 30 })
    await expect(requestNotificationSocketTicket()).resolves.toEqual({
      ticket: 'ticket-value',
      expiresInSeconds: 30,
    })
    expect(request).toHaveBeenCalledWith('/notifications/socket-ticket', {
      method: 'POST',
      body: {},
      signal: undefined,
    })
  })

  it('标记已读只提交消息标识', async () => {
    request.mockResolvedValue(null)
    await markNotificationRead('notice-1')
    expect(request).toHaveBeenCalledWith('/notifications/notice-1/read', {
      method: 'POST',
      body: {},
    })
  })

  it('通知偏好读取当前账号的分类开关', async () => {
    request.mockResolvedValue([])
    await fetchNotificationPreferences()
    expect(request).toHaveBeenCalledWith('/notifications/preferences', { signal: undefined })
  })

  it('保存偏好只提交单个分类与开关状态', async () => {
    request.mockResolvedValue([])
    await updateNotificationPreference('ORDER', false)
    expect(request).toHaveBeenCalledWith('/notifications/preferences', {
      method: 'PUT',
      body: { preferences: [{ category: 'ORDER', enabled: false }] },
    })
  })

  it('群发按角色提交批次标识与正文', async () => {
    request.mockResolvedValue({ audience: 12, delivered: 12, duplicates: 0 })
    const result = await broadcastNotification({
      batchId: 'batch-20261204',
      roleCode: 'CUSTOMER',
      title: '系统维护通知',
      content: '今晚 22:00 开始维护。',
    })
    expect(request).toHaveBeenCalledWith('/users/admin/notifications/broadcast', {
      method: 'POST',
      body: {
        batchId: 'batch-20261204',
        roleCode: 'CUSTOMER',
        title: '系统维护通知',
        content: '今晚 22:00 开始维护。',
      },
    })
    expect(result.delivered).toBe(12)
  })

  it('群发按指定账号时提交账号标识列表', async () => {
    request.mockResolvedValue({ audience: 2, delivered: 2, duplicates: 0 })
    await broadcastNotification({
      batchId: 'batch-20261204',
      userUuids: ['uuid-1', 'uuid-2'],
      title: '维护通知',
      content: '今晚维护。',
    })
    expect(request).toHaveBeenCalledWith('/users/admin/notifications/broadcast', {
      method: 'POST',
      body: {
        batchId: 'batch-20261204',
        userUuids: ['uuid-1', 'uuid-2'],
        title: '维护通知',
        content: '今晚维护。',
      },
    })
  })
})
