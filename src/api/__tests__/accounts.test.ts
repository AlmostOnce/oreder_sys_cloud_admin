import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  listAccountDirectory,
  listScopeCandidates,
  listUserScopes,
  replaceUserScopes,
  resetUserAvatar,
  revokeUserScope,
  revokeUserSessions,
  updateUserRole,
  updateUserStatus,
} from '../accounts.ts'

/**
 * 账号与数据范围接口契约的最小用例。
 *
 * 固定目录/候选检索的查询串、角色与状态写请求体、范围读写路径，
 * 防止把覆盖式保存误接到单条撤销端点上。
 */
describe('accounts api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue({ items: [], nextCursor: null, hasMore: false })
  })

  it('账号目录携带筛选与固定页大小', async () => {
    await listAccountDirectory({ keyword: 'ali', roleCode: 'STALL_MANAGER', status: 1 })
    expect(request).toHaveBeenCalledWith(
      '/users/admin/directory?keyword=ali&roleCode=STALL_MANAGER&status=1&size=20',
      { signal: undefined },
    )
  })

  it('范围候选只发送关键词与游标', async () => {
    await listScopeCandidates({ keyword: 'li', cursor: '42' })
    expect(request).toHaveBeenCalledWith(
      '/users/admin/scope-candidates?keyword=li&cursor=42&size=20',
      { signal: undefined },
    )
  })

  it('改角色与封禁账号使用各自端点', async () => {
    request.mockResolvedValue({})
    await updateUserRole('uuid-1', 'RESTAURANT_MANAGER')
    await updateUserStatus('uuid-1', 0)
    await updateUserStatus('uuid-1', 0, '2026-12-09T08:00:00')
    await updateUserStatus('uuid-1', 1)

    expect(request).toHaveBeenNthCalledWith(1, '/users/uuid-1/role', {
      method: 'PUT',
      body: { roleCode: 'RESTAURANT_MANAGER' },
    })
    // 永久封禁：不带 bannedUntil。
    expect(request).toHaveBeenNthCalledWith(2, '/users/uuid-1/status', {
      method: 'PATCH',
      body: { status: 0 },
    })
    // 限期封禁：请求体携带本地时间格式的截止时间（后端 LocalDateTime 反序列化要求）。
    expect(request).toHaveBeenNthCalledWith(3, '/users/uuid-1/status', {
      method: 'PATCH',
      body: { status: 0, bannedUntil: '2026-12-09T08:00:00' },
    })
    // 解封：绝不携带 bannedUntil，否则后端返回 400。
    expect(request).toHaveBeenNthCalledWith(4, '/users/uuid-1/status', {
      method: 'PATCH',
      body: { status: 1 },
    })
  })

  it('强制下线走独立端点，不带请求体', async () => {
    request.mockResolvedValue(null)
    await revokeUserSessions('uuid-1')

    // 下线只递增凭据版本：不能复用 status（会改状态）或 role（会改身份）。
    expect(request).toHaveBeenCalledWith('/users/uuid-1/sessions/revoke', {
      method: 'POST',
    })
  })

  it('头像封禁走处置端点，POST 无请求体', async () => {
    request.mockResolvedValue(null)
    await resetUserAvatar('uuid-1')

    // 重置是只读语义外的处置动作：POST，无请求体（原因由服务端生成）。
    expect(request).toHaveBeenCalledWith('/users/uuid-1/avatar/reset', {
      method: 'POST',
    })
  })

  it('覆盖保存范围发送完整列表，撤销走单条删除端点', async () => {
    request.mockResolvedValue([])
    await replaceUserScopes('uuid-2', [
      { scopeType: 'PLATFORM', scopeRef: null },
      { scopeType: 'RESTAURANT', scopeRef: 3 },
      { scopeType: 'WINDOW', scopeRef: 8 },
    ])
    await listUserScopes('uuid-2')
    await revokeUserScope('uuid-2', 11)

    expect(request).toHaveBeenNthCalledWith(1, '/users/uuid-2/scopes', {
      method: 'PUT',
      body: {
        scopes: [
          { scopeType: 'PLATFORM', scopeRef: null },
          { scopeType: 'RESTAURANT', scopeRef: 3 },
          { scopeType: 'WINDOW', scopeRef: 8 },
        ],
      },
    })
    expect(request).toHaveBeenNthCalledWith(2, '/users/uuid-2/scopes', {
      signal: undefined,
    })
    expect(request).toHaveBeenNthCalledWith(3, '/users/uuid-2/scopes/11', {
      method: 'DELETE',
    })
  })
})
