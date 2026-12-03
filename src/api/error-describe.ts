import { ApiError } from '../auth/errors.ts'

/**
 * 业务错误文案转换。
 *
 * 单独成文件是为了打断 `auth/session.ts → api/http.ts → auth/runtime.ts →
 * auth/session.ts` 的循环依赖：会话层只需要把异常转成中文提示，不需要整个
 * 业务请求客户端；一旦放在 http.ts 里，测试或按需加载时可能在 AuthSession
 * 尚未初始化时先构造共享实例。
 */

/** 特定业务对同一 HTTP 状态需要不同提示时，通过该结构覆盖默认文案。 */
export interface ApiErrorMessages {
  forbidden?: string
  notFound?: string
  conflict?: string
}

/**
 * 把请求异常转换为可展示的中文说明。
 *
 * 403/404/409 由调用方按业务场景覆盖文案；其余状态复用请求层已生成的中文提示，
 * 网络错误保留“网关未启动”的排查指引，任何情况下都不向界面暴露原始堆栈。
 */
export function describeApiError(
  error: unknown,
  fallback: string,
  messages: ApiErrorMessages = {},
): string {
  if (error instanceof ApiError) {
    if (error.status === 403)
      return messages.forbidden ?? (error.message || '当前账号没有执行此操作的权限。')
    if (error.status === 404)
      return messages.notFound ?? (error.message || '目标记录不存在或已被删除，请刷新后重试。')
    // 409 后端会写明具体原因（如「优惠券已过期」「该订单的这道菜已经评价」），
    // 调用方未显式覆盖时优先展示后端文案，只有后端未给出说明才退回通用提示。
    if (error.status === 409)
      return messages.conflict ?? (error.message || '数据状态已变化，请刷新后重试。')
    if (error.message) return error.message
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}
