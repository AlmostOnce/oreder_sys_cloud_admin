import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

// profile.ts 经 api/http.ts 调用会话层，测试直接替换 authSession，
// 路径、方法与请求体仍由真实模块组装。
vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import { changeOwnPassword, updateOwnNickname } from '../profile.ts'

/**
 * 管理员自助资料与改密接口契约。
 *
 * 两条链路都只操作 JWT 对应的本人账号，请求体绝不能出现用户编号；
 * 路径写错会落到账号治理接口并触发 403，因此单独回归。
 */
describe('profile api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue(null)
  })

  it('修改昵称只提交新昵称，不携带用户编号', async () => {
    await updateOwnNickname('运营小张')

    expect(request).toHaveBeenCalledWith('/users/me/profile', {
      method: 'PUT',
      body: { username: '运营小张' },
      signal: undefined,
    })
  })

  it('修改密码只提交当前密码与新密码', async () => {
    await changeOwnPassword({ currentPassword: 'old-pass', newPassword: 'new-pass' })

    expect(request).toHaveBeenCalledWith('/users/me/password', {
      method: 'PUT',
      body: { currentPassword: 'old-pass', newPassword: 'new-pass' },
      signal: undefined,
    })
  })
})
