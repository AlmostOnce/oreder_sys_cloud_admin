import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import { listContentReports, resolveContentReports } from '../contentReports.ts'

/** 举报接口契约：筛选走查询串，状态更新走独立 PATCH，不在前端重算次数。 */
describe('content reports api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue([])
  })

  it('队列查询保留对象与状态筛选', async () => {
    await listContentReports({ status: 'PENDING', targetType: 'COMMENT' })
    expect(request).toHaveBeenCalledWith('/moderation/reports?status=PENDING&targetType=COMMENT', {
      signal: undefined,
    })
  })

  it('状态更新按对象整体提交', async () => {
    request.mockResolvedValue(null)
    await resolveContentReports('NICKNAME', '违规昵称', 'RESOLVED')
    expect(request).toHaveBeenCalledWith('/moderation/reports/status', {
      method: 'PATCH',
      body: { targetType: 'NICKNAME', targetId: '违规昵称', status: 'RESOLVED' },
    })
  })
})
