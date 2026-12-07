import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import { fetchRefundQueueSummary, listManagedRefunds } from '../orders.ts'

/**
 * 退款队列接口契约。
 *
 * 固定 windowId 的传参：服务端对非全平台范围的账号要求 windowId，
 * 之前不传会让档口负责人与餐厅经理打开退款页直接 400，队列一条都加载不出来。
 */
describe('refund queue api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue({ items: [], nextCursor: null, hasMore: false })
  })

  it('档口负责人与经理的队列固定 windowId 并携带游标', async () => {
    await listManagedRefunds(9, '42')

    expect(request).toHaveBeenCalledWith('/orders/refunds/manage?windowId=9&cursor=42', {
      signal: undefined,
    })
  })

  it('读取角色口径下的退款待办概要', async () => {
    request.mockResolvedValue({ pendingApproval: 4, escalated: 0 })

    const summary = await fetchRefundQueueSummary()

    expect(summary.pendingApproval).toBe(4)
    expect(request).toHaveBeenCalledWith('/orders/refunds/manage/summary', { signal: undefined })
  })

  it('总经理查看全部时不拼 windowId', async () => {
    await listManagedRefunds(null)

    expect(request).toHaveBeenCalledWith('/orders/refunds/manage', { signal: undefined })
  })
})
