import { ApiClient } from '../auth/http.ts'

/**
 * 管理端开通链接的匿名确认接口。
 *
 * 职责：被邀请人打开开通链接后设置首次登录密码。链接中的一次性凭据由系统
 * 管理员在账号页生成并复制转交，系统不发送邮件，因此这里没有「发码/发链接」入口。
 * 边界：激活发生在登录之前，不使用 authSession，也不应触发令牌刷新或登出；
 * 接口在网关与认证服务白名单内，由认证服务按来源 IP 限流并校验一次性凭据。
 */
const client = new ApiClient()

/**
 * 使用链接中的一次性凭据设置登录密码并完成激活。
 *
 * 密码规则与服务端一致：6–64 个字符，且 UTF-8 字节数不超过 72。
 * 激活成功后邮箱同时标记为已验证、凭据作废，账号即可正常登录。
 */
export function confirmAccountActivation(input: {
  token: string
  newPassword: string
}): Promise<null> {
  return client.request<null>('/auth/account-activation/confirm', {
    method: 'POST',
    body: input,
  })
}
