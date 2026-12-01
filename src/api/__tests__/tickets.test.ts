import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  addManagementTicketNote,
  closeManagementTicket,
  listManagementTickets,
  replyManagementTicket,
} from '../tickets.ts'

/**
 * 工单接口契约的最小用例。
 *
 * 固定状态/游标筛选、公开回复、内部备注与关闭原因四条最容易写错的路径，
 * 避免页面依赖的接口语义在后续重构中悄悄改变。
 */
describe('tickets api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue({ items: [], nextCursor: null, hasMore: false })
  })

  it('按状态与游标读取工单队列', async () => {
    await listManagementTickets({ status: 'PROCESSING', cursor: 'cursor-1' })
    expect(request).toHaveBeenCalledWith(
      '/support/management/tickets?status=PROCESSING&cursor=cursor-1&limit=20',
      { signal: undefined },
    )
  })

  it('未选择状态时不传 status', async () => {
    await listManagementTickets()
    expect(request).toHaveBeenCalledWith('/support/management/tickets?limit=20', {
      signal: undefined,
    })
  })

  it('类型筛选单独生效，系统管理员只在软件类型内翻页', async () => {
    await listManagementTickets({ type: 'SOFTWARE' })
    expect(request).toHaveBeenCalledWith('/support/management/tickets?type=SOFTWARE&limit=20', {
      signal: undefined,
    })
  })

  it('公开回复与内部备注分别走独立路径', async () => {
    await replyManagementTicket('t-1', '已联系餐厅核实')
    expect(request).toHaveBeenCalledWith('/support/management/tickets/t-1/reply', {
      method: 'POST',
      body: { content: '已联系餐厅核实' },
    })

    request.mockClear()
    await addManagementTicketNote('t-1', '内部交接：等待餐厅回复')
    expect(request).toHaveBeenCalledWith('/support/management/tickets/t-1/notes', {
      method: 'POST',
      body: { content: '内部交接：等待餐厅回复' },
    })
  })

  it('关闭工单保留可选原因，空原因发送 null', async () => {
    await closeManagementTicket('t-1', '  已处理完成  ')
    expect(request).toHaveBeenCalledWith('/support/management/tickets/t-1/close', {
      method: 'POST',
      body: { reason: '已处理完成' },
    })

    request.mockClear()
    await closeManagementTicket('t-1')
    expect(request).toHaveBeenCalledWith('/support/management/tickets/t-1/close', {
      method: 'POST',
      body: { reason: null },
    })
  })
})
