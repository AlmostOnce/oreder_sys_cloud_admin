import { ApiError } from '../auth/errors.ts'
import { authSession } from '../auth/runtime.ts'

/**
 * 业务 API 的统一出口。
 *
 * 职责：把业务请求集中到一处，页面和 api 模块不再直接接触 AuthSession。
 * 令牌注入、401 单飞刷新并重放、绝对期限到期清会话都由 AuthSession 负责；
 * 这里只补齐统一响应包之外的通用能力（游标分页、错误文案）。
 */
export interface ApiRequestOptions {
  method?: string
  body?: unknown
  /**
   * 业务请求头。
   *
   * 目前仅用于评价评论等要求 `Idempotency-Key` 的写接口；Accept、Content-Type 与
   * Authorization 仍由请求层统一生成，调用方不能通过这里覆盖认证信息。
   */
  headers?: Record<string, string>
  signal?: AbortSignal
}

/** 发送一次业务请求；路径以网关前缀之后的部分传入，例如 `/products/admin/windows`。 */
export function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  return authSession.request<T>(path, options)
}

/**
 * 游标分页响应。
 *
 * 后端各服务统一返回 items / nextCursor / hasMore 三个字段，
 * 不返回总条数和总页数，因此前端不能伪造页码，只能按 nextCursor 继续加载。
 */
export interface CursorPage<T> {
  items: T[]
  /** 下一页游标；hasMore 为 false 时通常为 null。 */
  nextCursor: string | null
  hasMore: boolean
}

/** 游标分页查询参数；cursor 为空表示第一页，其余键为各接口自己的筛选条件。 */
export type CursorPageQuery = Record<string, string | number | null | undefined>

/** 拉取一页游标分页数据，供退款队列等按游标翻页的列表复用。 */
export function fetchCursorPage<T>(
  path: string,
  query: CursorPageQuery = {},
  signal?: AbortSignal,
): Promise<CursorPage<T>> {
  return apiRequest<CursorPage<T>>(path + toQueryString(query), { signal })
}

/** 拼接查询串；空值直接忽略，键值统一编码，避免手写字符串遗漏转义。 */
export function toQueryString(query: CursorPageQuery): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === '') continue
    params.set(key, String(value))
  }
  const text = params.toString()
  return text ? '?' + text : ''
}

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
    if (error.status === 403) return messages.forbidden ?? (error.message || '当前账号没有执行此操作的权限。')
    if (error.status === 404) return messages.notFound ?? (error.message || '目标记录不存在或已被删除，请刷新后重试。')
    // 409 后端会写明具体原因（如「优惠券已过期」「该订单的这道菜已经评价」），
    // 调用方未显式覆盖时优先展示后端文案，只有后端未给出说明才退回通用提示。
    if (error.status === 409) return messages.conflict ?? (error.message || '数据状态已变化，请刷新后重试。')
    if (error.message) return error.message
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}
