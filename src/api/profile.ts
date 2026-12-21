import type { AdminProfile } from '../auth/contracts.ts'
import { apiRequest } from './http.ts'

/**
 * 当前登录账号的自助资料接口。
 *
 * 只操作 JWT 对应的本人账号：用户编号由服务端从令牌读取，前端不传；
 * 昵称与密码都不属于业务数据，因此不放进账号治理页，而是在顶栏账号菜单里完成。
 */

/** 修改本人昵称；成功返回服务端落库后的完整资料，用于刷新顶栏显示。 */
export function updateOwnNickname(username: string, signal?: AbortSignal): Promise<AdminProfile> {
  return apiRequest<AdminProfile>('/users/me/profile', {
    method: 'PUT',
    body: { username },
    signal,
  })
}

/** 修改本人登录密码所需的当前密码与新密码；不接受用户编号。 */
export interface ChangeOwnPasswordPayload {
  currentPassword: string
  newPassword: string
}

/**
 * 校验当前密码后修改本人登录密码。
 *
 * 服务端会递增凭据版本，成功后旧访问令牌与刷新令牌立即失效；
 * 调用方必须清理本地会话并让用户用新密码重新登录，不能继续复用当前页面。
 */
export function changeOwnPassword(
  payload: ChangeOwnPasswordPayload,
  signal?: AbortSignal,
): Promise<null> {
  return apiRequest<null>('/users/me/password', {
    method: 'PUT',
    body: payload,
    signal,
  })
}
