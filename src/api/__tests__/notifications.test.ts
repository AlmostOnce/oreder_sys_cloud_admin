import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  fetchUnreadNotificationCount,
  listNotifications,
  markNotificationRead,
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

  it('标记已读只提交消息标识', async () => {
    request.mockResolvedValue(null)
    await markNotificationRead('notice-1')
    expect(request).toHaveBeenCalledWith('/notifications/notice-1/read', {
      method: 'POST',
      body: {},
    })
  })
})
