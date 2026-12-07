import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import { advanceOrderStatus, fetchOrderQueueSummary, fetchSalesReport, listWindowQueue } from '../order-admin.ts'

/**
 * 订单工作台与报表接口契约的最小用例。
 *
 * 固定队列的窗口/状态/游标参数、状态推进路径与报表 ISO 时间参数，
 * 防止把商家接口误接到顾客订单端点。
 */
describe('order admin api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue({ items: [], nextCursor: null, hasMore: false })
  })

  it('订单队列固定窗口与状态，并携带游标', async () => {
    await listWindowQueue(9, 'active', '42')
    expect(request).toHaveBeenCalledWith(
      '/orders/admin/queue?windowId=9&status=active&cursor=42&limit=20',
      { signal: undefined },
    )
  })

  it('待办概要默认汇总全部授权档口，也可按单档口查询', async () => {
    request.mockResolvedValue({ windowId: null, paid: 2, preparing: 1, waitingPickup: 3 })

    const summary = await fetchOrderQueueSummary()

    expect(summary.paid).toBe(2)
    expect(request).toHaveBeenCalledWith('/orders/admin/queue/summary', { signal: undefined })
    await fetchOrderQueueSummary(9)
    expect(request).toHaveBeenCalledWith('/orders/admin/queue/summary?windowId=9', {
      signal: undefined,
    })
  })

  it('状态推进使用商家状态迁移端点与枚举名', async () => {
    request.mockResolvedValue({ orderId: 12, status: '制作中' })
    await advanceOrderStatus(12, 'PREPARING')

    expect(request).toHaveBeenCalledWith('/orders/12/status', {
      method: 'PATCH',
      body: { status: 'PREPARING' },
    })
  })

  it('报表携带 ISO 时间区间并按需附带档口', async () => {
    request.mockResolvedValue({})
    await fetchSalesReport({
      from: '2026-11-01T00:00:00',
      to: '2026-11-08T00:00:00',
      windowId: 9,
    })

    expect(request).toHaveBeenCalledWith(
      '/statistics/admin/sales-report?from=2026-11-01T00%3A00%3A00&to=2026-11-08T00%3A00%3A00&windowId=9',
      { signal: undefined },
    )
  })
})
