import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request, download } = vi.hoisted(() => ({ request: vi.fn(), download: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request, download } }))

import { exportAuditLogs, listAuditLogs } from '../audit.ts'

/**
 * 审计查询契约：条件必须原样进入查询串。
 *
 * 重点守住「操作者精确筛选」——这是追查单个管理员动作的主路径，
 * 拼错参数会静默退化成全量查询，比报错更难发现。
 */
describe('audit api', () => {
  beforeEach(() => {
    request.mockReset()
    download.mockReset()
    request.mockResolvedValue({ records: [], total: 0, page: 1, size: 20 })
    download.mockResolvedValue({ blob: new Blob(), filename: null })
  })

  it('列表把操作者、结果与分页拼进查询串', async () => {
    await listAuditLogs({ actorUserId: 42, outcome: 'FAILURE', page: 2, size: 20 })
    expect(request).toHaveBeenCalledWith(
      '/audit/admin/logs?actorUserId=42&outcome=FAILURE&page=2&size=20',
      { signal: undefined },
    )
  })

  it('空操作者与空结果不进入查询串', async () => {
    await listAuditLogs({ actorUserId: null, outcome: '', keyword: 'USER_ROLE_ASSIGN' })
    expect(request).toHaveBeenCalledWith('/audit/admin/logs?keyword=USER_ROLE_ASSIGN', {
      signal: undefined,
    })
  })

  it('导出沿用同一套操作者条件', async () => {
    await exportAuditLogs({ actorUserId: 42 })
    expect(download).toHaveBeenCalledWith('/audit/admin/logs/export?actorUserId=42', {
      signal: undefined,
    })
  })
})
