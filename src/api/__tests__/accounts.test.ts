import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  addNicknameBlacklistTerm,
  deleteNicknameBlacklistTerm,
  listAccountDirectory,
  listNicknameBlacklist,
  listScopeCandidates,
  listUserScopes,
  listUserSessions,
  replaceUserScopes,
  resetUserAvatar,
  resetUserNickname,
  revokeUserScope,
  revokeUserSession,
  revokeUserSessions,
  setNicknameBlacklistEnabled,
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

  it('活动会话只读查询使用会话列表端点', async () => {
    request.mockResolvedValue([])
    await listUserSessions('uuid-1')

    // 查询不能带 method，避免被误做成写操作；列表随刷新变化，不写审计。
    expect(request).toHaveBeenCalledWith('/users/uuid-1/sessions', {
      signal: undefined,
    })
  })

  it('单设备下线按 sessionId 走 DELETE，与全量下线端点分开', async () => {
    request.mockResolvedValue(true)
    await revokeUserSession('uuid-1', 'sess-1')

    // 返回 false 表示会话已被刷新淘汰，页面应刷新列表而不是报失败。
    expect(request).toHaveBeenCalledWith('/users/uuid-1/sessions/sess-1', {
      method: 'DELETE',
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

  it('昵称处置缺省不带请求体，指定名放在 replacement 字段', async () => {
    request.mockResolvedValue({
      nickname: '原名#0123456789abcdef',
      blacklisted: true,
      violation: 'WARN',
    })
    await resetUserNickname('uuid-1')
    await resetUserNickname('uuid-1', '新昵称')

    // 留空由服务端生成处置名；空对象让后端按「未指定」处理。
    expect(request).toHaveBeenNthCalledWith(1, '/users/uuid-1/nickname/reset', {
      method: 'POST',
      body: {},
    })
    expect(request).toHaveBeenNthCalledWith(2, '/users/uuid-1/nickname/reset', {
      method: 'POST',
      body: { replacement: '新昵称' },
    })
  })

  it('昵称黑名单保留 enabled=false 过滤条件并走独立前缀', async () => {
    request.mockResolvedValue([])
    await listNicknameBlacklist({ keyword: '代刷', enabled: false })
    await addNicknameBlacklistTerm('代刷', '人工补录')
    await setNicknameBlacklistEnabled(7, false)
    await deleteNicknameBlacklistTerm(7)

    expect(request).toHaveBeenNthCalledWith(
      1,
      '/moderation/nickname-blacklist?keyword=%E4%BB%A3%E5%88%B7&enabled=false',
      { signal: undefined },
    )
    expect(request).toHaveBeenNthCalledWith(2, '/moderation/nickname-blacklist', {
      method: 'POST',
      body: { term: '代刷', note: '人工补录' },
    })
    expect(request).toHaveBeenNthCalledWith(3, '/moderation/nickname-blacklist/7', {
      method: 'PATCH',
      body: { enabled: false },
    })
    expect(request).toHaveBeenNthCalledWith(4, '/moderation/nickname-blacklist/7', {
      method: 'DELETE',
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
