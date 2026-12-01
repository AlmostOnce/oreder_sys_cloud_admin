import { ApiClient } from '../auth/http.ts'

/**
 * 密码找回的匿名接口封装。
 *
 * 职责：声明登录前可用的三步找回流程（发码 → 校验 → 重置）与图形验证码获取。
 * 边界：不使用 authSession——找回发生在登录之前，没有会话，也不应该触发令牌刷新或登出。
 * 三个接口都在网关白名单内（/api/auth/password-reset/*），由认证服务限流并校验邮箱验证码。
 */
const client = new ApiClient()

/** 校验通过后下发的重置凭据。 */
export interface RecoveryGrant {
  /** 一次性重置令牌，仅在 confirm 时使用。 */
  resetToken: string
  /** 令牌有效期（秒）。 */
  expiresIn: number
}

/** 获取图形验证码由登录页统一负责（authSession.fetchCaptcha），这里不重复声明。 */

/**
 * 第一步：向注册邮箱发送验证码。
 *
 * 邮箱不存在时服务端按同样的成功语义返回，避免把接口变成账号探测器；
 * 页面因此只能提示「如邮箱已注册，验证码将发送」，不能断言账号存在。
 */
export function sendRecoveryCode(input: {
  email: string
  captchaId: string
  captchaCode: string
}): Promise<null> {
  return client.request<null>('/auth/password-reset/code', { method: 'POST', body: input })
}

/** 第二步：校验邮件验证码，换取一次性重置令牌。 */
export function verifyRecoveryCode(input: { email: string; code: string }): Promise<RecoveryGrant> {
  return client.request<RecoveryGrant>('/auth/password-reset/verify', {
    method: 'POST',
    body: input,
  })
}

/**
 * 第三步：用重置令牌设置新密码。
 *
 * 密码规则与服务端一致：6–64 个字符，且 UTF-8 字节数不超过 72。
 */
export function confirmPasswordReset(input: {
  resetToken: string
  newPassword: string
}): Promise<null> {
  return client.request<null>('/auth/password-reset/confirm', {
    method: 'POST',
    body: input,
  })
}
