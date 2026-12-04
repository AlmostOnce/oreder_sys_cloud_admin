import {
  apiDownload,
  apiRequest,
  fetchCursorPage,
  type CursorPage,
} from './http.ts'

/**
 * 图片黑名单管理端契约。
 *
 * 文件服务按「内容对象键」封禁图片：同一内容无论换文件键、换业务位都进不来，
 * 已有引用在读取时也会被统一拒绝。管理端只负责展示证据、手动拉黑、预览与解封，
 * 封禁判定与数据范围仍由文件服务负责。
 */

/** 一条图片黑名单记录，与后端 FileBlacklistItemVO 对齐。 */
export interface ImageBlacklistItem {
  id: number
  objectKey: string
  sourceFileKey: string | null
  bizType: string | null
  bizRef: number | null
  uploaderId: number | null
  originalName: string | null
  contentType: string | null
  fileSize: number | null
  reason: string
  operatorId: number | null
  /** MODERATION 违规处置 / ADMIN_MANUAL 管理端手动拉黑。 */
  source: string
  /** 1 生效，0 已解封。 */
  status: number
  revokedBy: number | null
  revokedAt: string | null
  createdAt: string
  /** 物理文件是否仍在；旧记录可能已被回收，只能看字段不能预览。 */
  previewAvailable: boolean
}

/** 图片黑名单查询条件；空值不进入查询串。 */
export interface ImageBlacklistQuery {
  keyword?: string
  bizType?: string
  status?: number
  cursor?: string | null
  size?: number
}

/** 按条件读取一页黑名单记录。 */
export function listImageBlacklist(
  query: ImageBlacklistQuery,
  signal?: AbortSignal,
): Promise<CursorPage<ImageBlacklistItem>> {
  return fetchCursorPage<ImageBlacklistItem>(
    '/files/admin/blacklist',
    {
      keyword: query.keyword,
      bizType: query.bizType,
      status: query.status,
      cursor: query.cursor,
      size: query.size ?? 20,
    },
    signal,
  )
}

/**
 * 手动拉黑图片。
 *
 * target 支持完整图片地址、32 位文件键或 64 位内容摘要；服务端会解析并校验
 * 目标确实是图片。返回落库后的记录，用于提示本次封禁的来源文件键。
 */
export function banImage(target: string, reason?: string): Promise<ImageBlacklistItem> {
  return apiRequest('/files/admin/blacklist/ban', {
    method: 'POST',
    body: { target, reason: reason ?? '' },
  })
}

/** 解封一条记录；重复解封幂等。 */
export function revokeImageBlacklist(id: number): Promise<null> {
  return apiRequest('/files/admin/blacklist/' + id + '/revoke', { method: 'POST' })
}

/**
 * 读取被封图片内容用于预览。
 *
 * 被封内容在公开内容接口上会统一 403，而 `<img>` 无法携带 Authorization 头，
 * 因此这里用带令牌的二进制请求取流，由页面生成本地对象 URL。
 */
export function loadImageBlacklistPreview(
  id: number,
  signal?: AbortSignal,
): Promise<{ blob: Blob; filename: string | null }> {
  return apiDownload('/files/admin/blacklist/' + id + '/preview', { signal })
}
