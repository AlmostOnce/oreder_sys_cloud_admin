import { authSession } from '../auth/runtime.ts'

// 错误文案实现独立成模块，避免会话层导入本文件时形成循环依赖；
// 这里继续导出，既有的页面导入路径保持不变。
export { describeApiError, type ApiErrorMessages } from './error-describe.ts'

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

/** 下载二进制响应的选项；POST 导出用 body 传账号集合，避免 URL 过长。 */
export interface ApiDownloadOptions {
  method?: string
  body?: unknown
  signal?: AbortSignal
}

/** 下载二进制响应（CSV 等）；401 刷新与重放由会话层处理。 */
export function apiDownload(
  path: string,
  options: ApiDownloadOptions = {},
): Promise<{ blob: Blob; filename: string | null }> {
  return authSession.download(path, options)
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
