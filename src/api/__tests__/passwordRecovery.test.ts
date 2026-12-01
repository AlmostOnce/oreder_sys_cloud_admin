import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/http.ts', () => ({
  // 只替换请求层，路径与请求体仍由真实模块组装——用例要锁定的正是这两项。
  ApiClient: class {
    request(path: string, options?: unknown) {
      return request(path, options)
    }
  },
}))

import { confirmPasswordReset, sendRecoveryCode, verifyRecoveryCode } from '../passwordRecovery.ts'

/**
 * 密码找回接口契约的最小用例。
 *
 * 固定三步的路径与请求体：找回发生在登录之前，路径一旦写错就会 401 或 404，
 * 而这条链路只有忘记密码时才走，回归时最容易漏测。
 */
describe('passwordRecovery api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue(null)
  })

  it('发码请求带邮箱与图形验证码', async () => {
    await sendRecoveryCode({ email: 'ops@example.com', captchaId: 'cap-1', captchaCode: 'AB12' })
    expect(request).toHaveBeenCalledWith('/auth/password-reset/code', {
      method: 'POST',
      body: { email: 'ops@example.com', captchaId: 'cap-1', captchaCode: 'AB12' },
    })
  })

  it('校验返回一次性重置令牌与有效期', async () => {
    request.mockResolvedValue({ resetToken: 'rt-1', expiresIn: 600 })

    const grant = await verifyRecoveryCode({ email: 'ops@example.com', code: '123456' })

    expect(request).toHaveBeenCalledWith('/auth/password-reset/verify', {
      method: 'POST',
      body: { email: 'ops@example.com', code: '123456' },
    })
    expect(grant).toEqual({ resetToken: 'rt-1', expiresIn: 600 })
  })

  it('重置只提交令牌与新密码，不重复传邮箱', async () => {
    await confirmPasswordReset({ resetToken: 'rt-1', newPassword: 'new-pass-1' })
    expect(request).toHaveBeenCalledWith('/auth/password-reset/confirm', {
      method: 'POST',
      body: { resetToken: 'rt-1', newPassword: 'new-pass-1' },
    })
  })
})
