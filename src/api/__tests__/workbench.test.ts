import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

// workbench.ts 经 api/http.ts 调用会话层，测试直接替换 authSession。
vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  fetchOrderQueueSummary,
  fetchRefundQueueSummary,
  fetchTicketSummary,
} from '../workbench.ts'

/**
 * 工作台待办计数接口契约。
 *
 * 三个路径分别对应订单、退款与工单服务；路径写错会落到游标分页列表，
 * 工作台会把第一页条数误当成待办总数，因此单独回归。
 */
describe('workbench api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue(null)
  })

  it('读取订单待办计数', async () => {
    await fetchOrderQueueSummary()

    expect(request).toHaveBeenCalledWith('/orders/admin/queue/summary', { signal: undefined })
  })

  it('读取退款待办计数', async () => {
    await fetchRefundQueueSummary()

    expect(request).toHaveBeenCalledWith('/orders/refunds/manage/summary', { signal: undefined })
  })

  it('读取工单待办计数', async () => {
    await fetchTicketSummary()

    expect(request).toHaveBeenCalledWith('/support/management/tickets/summary', {
      signal: undefined,
    })
  })
})
