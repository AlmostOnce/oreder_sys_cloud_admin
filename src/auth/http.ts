import type { ApiEnvelope } from './contracts.ts'
import { ApiError } from './errors.ts'

/** 请求层仅依赖 fetch 注入，支持浏览器运行和隔离的单元验证。 */
export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

/** 向管理端 API 发送请求，并校验 HTTP 状态与后端业务状态码。 */
export class ApiClient {
  constructor(
    private readonly baseUrl = '/api',
    private readonly fetcher: FetchLike = globalThis.fetch.bind(globalThis),
  ) {}

  /** 请求 JSON 或 multipart 接口；Bearer 令牌只通过 Authorization 请求头发送。 */
  async request<T>(
    path: string,
    options: {
      method?: string
      body?: unknown
      accessToken?: string
      /** 业务附加请求头，例如幂等键；认证头仍由本层统一写入。 */
      headers?: Record<string, string>
      signal?: AbortSignal
    } = {},
  ): Promise<T> {
    const headers = new Headers({ Accept: 'application/json' })
    // 先写入业务头，再写认证头，保证调用方无法覆盖 Authorization。
    for (const [name, value] of Object.entries(options.headers ?? {})) {
      if (name.toLowerCase() === 'authorization') continue
      headers.set(name, value)
    }

    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
    if (options.body !== undefined && !isFormData) {
      headers.set('Content-Type', 'application/json')
    }
    if (options.accessToken) headers.set('Authorization', `Bearer ${options.accessToken}`)

    let response: Response
    try {
      response = await this.fetcher(`${this.baseUrl}${path}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body === undefined
            ? undefined
            : isFormData
              ? (options.body as FormData)
              : JSON.stringify(options.body),
        signal: options.signal,
        cache: 'no-store',
      })
    } catch {
      throw new ApiError('网络连接失败，请检查网关是否已启动后重试。', 0)
    }

    const envelope = await readEnvelope<T>(response)
    if (!response.ok) {
      throw new ApiError(
        envelope.message || statusMessage(response.status),
        response.status,
        envelope.code,
      )
    }
    if (envelope.code !== 'COMMON_000') {
      throw new ApiError(
        envelope.message || '请求未成功，请稍后重试。',
        response.status,
        envelope.code,
      )
    }
    // Void endpoints such as logout legitimately return data: null.
    return envelope.data as T
  }

  /**
   * 下载二进制响应（CSV 等）。
   *
   * 与 {@link request} 分开的原因：正常响应不是统一 JSON 包，不能按 JSON 解析；
   * 但失败响应仍是统一包，必须解析出后端文案后再抛 ApiError，否则 409「导出上限」
   * 这类提示会退化成「HTTP 409」。
   *
   * 默认 GET；按勾选账号导出时账号集合可能很长，改用 POST 加 JSON 请求体传递，
   * 避免把几十个 UUID 拼进查询串触发 URL 长度限制。
   */
  async requestBlob(
    path: string,
    options: {
      accessToken?: string
      signal?: AbortSignal
      method?: string
      body?: unknown
    } = {},
  ): Promise<{ blob: Blob; filename: string | null }> {
    const headers = new Headers({ Accept: 'text/csv, application/octet-stream' })
    if (options.accessToken) headers.set('Authorization', `Bearer ${options.accessToken}`)

    let requestBody: string | undefined
    if (options.body !== undefined) {
      headers.set('Content-Type', 'application/json')
      requestBody = JSON.stringify(options.body)
    }

    let response: Response
    try {
      response = await this.fetcher(`${this.baseUrl}${path}`, {
        method: options.method ?? 'GET',
        headers,
        body: requestBody,
        signal: options.signal,
        cache: 'no-store',
      })
    } catch {
      throw new ApiError('网络连接失败，请检查网关是否已启动后重试。', 0)
    }

    if (!response.ok) {
      const envelope = await readEnvelope<null>(response)
      throw new ApiError(
        envelope.message || statusMessage(response.status),
        response.status,
        envelope.code,
      )
    }

    return {
      blob: await response.blob(),
      filename: parseFilename(response.headers.get('Content-Disposition')),
    }
  }
}

/** 从 Content-Disposition 提取文件名；优先 RFC 5987 的 UTF-8 形式。 */
function parseFilename(disposition: string | null): string | null {
  if (!disposition) return null
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1]
  if (encoded) {
    try {
      return decodeURIComponent(encoded)
    } catch {
      // 百分号编码非法时退回下面的裸文件名形式，而不是直接丢掉整个文件名。
    }
  }
  return /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? null
}

/** 尽可能解析统一响应；非 JSON 网关错误仍转换成可读的 HTTP 异常。 */
async function readEnvelope<T>(response: Response): Promise<ApiEnvelope<T>> {
  try {
    return (await response.json()) as ApiEnvelope<T>
  } catch {
    return {
      code: `HTTP_${response.status}`,
      message: statusMessage(response.status),
      data: null,
    }
  }
}

/** 为没有后端 message 的错误响应提供简短中文提示。 */
function statusMessage(status: number): string {
  if (status === 401) return '登录已过期，请重新登录。'
  if (status === 403) return '当前账号没有执行此操作的权限。'
  if (status === 429) return '操作过于频繁，请稍后再试。'
  if (status === 404) return '请求的内容不存在，请刷新后重试。'
  if (status >= 500) return '服务暂时不可用，请稍后重试。'
  return `请求失败（HTTP ${status}），请稍后重试。`
}
