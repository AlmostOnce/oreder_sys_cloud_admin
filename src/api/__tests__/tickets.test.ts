import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  addManagementTicketNote,
  closeManagementTicket,
  fetchSimilarTickets,
  generateTicketAiDraft,
  getTicketAiDraft,
  listManagementTickets,
  replyManagementTicket,
  ticketCategoryOptions,
  updateManagementTicketCategory,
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

  it('相似检索与读取草稿走只读 GET 接口', async () => {
    await fetchSimilarTickets('t-1', 5)
    expect(request).toHaveBeenCalledWith('/support/management/tickets/t-1/similar?topK=5', {
      signal: undefined,
    })

    request.mockClear()
    await getTicketAiDraft('t-1')
    expect(request).toHaveBeenCalledWith('/support/management/tickets/t-1/ai-draft', {
      signal: undefined,
    })
  })

  it('生成草稿通过 query 传 force 且不携带回复正文，采纳分类单独走 category 路径', async () => {
    await generateTicketAiDraft('t-1', true)
    expect(request).toHaveBeenCalledWith('/support/management/tickets/t-1/ai-draft?force=true', {
      method: 'POST',
    })

    request.mockClear()
    await generateTicketAiDraft('t-1', false)
    expect(request).toHaveBeenCalledWith('/support/management/tickets/t-1/ai-draft?force=false', {
      method: 'POST',
    })

    request.mockClear()
    await updateManagementTicketCategory('t-1', 'PORTION_PRICE')
    expect(request).toHaveBeenCalledWith('/support/management/tickets/t-1/category', {
      method: 'POST',
      body: { category: 'PORTION_PRICE' },
    })
  })

  it('分类白名单按工单类型隔离', () => {
    const diningCodes = ticketCategoryOptions('DINING').map((item) => item.value)
    const softwareCodes = ticketCategoryOptions('SOFTWARE').map((item) => item.value)
    expect(diningCodes).toContain('PORTION_PRICE')
    expect(diningCodes).not.toContain('CRASH')
    expect(softwareCodes).toContain('CRASH')
    expect(softwareCodes).not.toContain('PORTION_PRICE')
    expect(ticketCategoryOptions('UNKNOWN')).toEqual([])
  })
})
