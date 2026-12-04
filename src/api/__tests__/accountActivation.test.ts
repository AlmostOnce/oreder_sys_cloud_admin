import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/http.ts', () => ({
  // 只替换请求层，路径与请求体仍由真实模块组装。
  ApiClient: class {
    request(path: string, options?: unknown) {
      return request(path, options)
    }
  },
}))

import { confirmAccountActivation } from '../accountActivation.ts'

/**
 * 开通链接确认接口契约的最小用例。
 *
 * 链接只携带一次性凭据，确认时提交凭据与新密码；路径一旦写错就会 401 或 404，
 * 而这条链路只有被邀请人首次设密时才走，回归时最容易漏测。
 */
describe('accountActivation api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue(null)
  })

  it('确认激活只提交链接凭据与新密码，不重复传邮箱', async () => {
    await confirmAccountActivation({
      token: 'a'.repeat(64),
      newPassword: 'new-pass-1',
    })
    expect(request).toHaveBeenCalledWith('/auth/account-activation/confirm', {
      method: 'POST',
      body: { token: 'a'.repeat(64), newPassword: 'new-pass-1' },
    })
  })
})
