import { apiDownload, apiRequest, toQueryString } from './http.ts'

/**
 * AI 知识库管理契约。
 *
 * 原件由管理端直传文件服务，AI 服务只登记文件键并回查归属与类型组；正文不经过
 * AI 服务中转。索引状态、块数与失败摘要都由服务端维护，前端只展示与触发重建。
 */

/** 索引状态，与 ai_knowledge_document.index_status 一致。 */
export type KnowledgeIndexStatus = 'PENDING' | 'INDEXING' | 'READY' | 'FAILED'

/** 管理端知识文档视图，与后端 AiKnowledgeDocumentVO 对齐。 */
export interface KnowledgeDocument {
  id: number
  title: string
  category: string
  fileKey: string
  fileName: string
  fileExt: string
  fileSize: number
  docVersion: number
  enabled: boolean
  indexStatus: KnowledgeIndexStatus
  chunkCount: number
  indexSchemaVersion: string | null
  embeddingModel: string | null
  embeddingDimension: number | null
  lastError: string | null
  lastIndexedAt: string | null
  retryCount: number
  createdAt: string
  updatedAt: string
}

/** 分页结果，与后端 AiKnowledgeDocumentPageVO 对齐。 */
export interface KnowledgePage {
  items: KnowledgeDocument[]
  total: number
  page: number
  size: number
}

/** 列表筛选条件；空值不进入查询串。 */
export interface KnowledgeQuery {
  keyword?: string
  category?: string
  indexStatus?: string
  enabled?: boolean | null
  page?: number
  size?: number
}

/** 检索命中片段，与后端 AiKnowledgeSearchHit 对齐。 */
export interface KnowledgeSearchHit {
  kbDocId: number
  fileKey: string
  title: string
  category: string
  section: string
  chunkIndex: number
  snippet: string
  updatedAt: string
  score: number
}

/** 检索请求；条数与阈值为空时由服务端使用配置默认值。 */
export interface KnowledgeSearchQuery {
  query: string
  topK?: number
  minSimilarity?: number
  category?: string
}

/** 索引执行结果，与后端 AiKnowledgeReindexResponse 对齐。 */
export interface KnowledgeReindexResult {
  attempted: number
  succeeded: number
  failed: number
  chunks: number
}

/** 按筛选条件分页读取知识文档。 */
export function listKnowledgeDocuments(
  query: KnowledgeQuery,
  signal?: AbortSignal,
): Promise<KnowledgePage> {
  return apiRequest<KnowledgePage>(
    '/ai/admin/knowledge/documents' +
      toQueryString({
        keyword: query.keyword,
        category: query.category,
        indexStatus: query.indexStatus,
        enabled: query.enabled === null || query.enabled === undefined ? undefined : String(query.enabled),
        page: query.page ?? 1,
        size: query.size ?? 20,
      }),
    { signal },
  )
}

/** 读取单篇文档详情。 */
export function fetchKnowledgeDocument(id: number, signal?: AbortSignal): Promise<KnowledgeDocument> {
  return apiRequest<KnowledgeDocument>('/ai/admin/knowledge/documents/' + id, { signal })
}

/** 读取允许的知识分类白名单；下拉选项与服务端登记校验同源。 */
export function fetchKnowledgeCategories(signal?: AbortSignal): Promise<string[]> {
  return apiRequest<string[]>('/ai/admin/knowledge/categories', { signal })
}

/** 登记知识文档；文件键来自上传接口，标题与分类由管理员填写。 */
export function createKnowledgeDocument(payload: {
  title: string
  category: string
  fileKey: string
}): Promise<KnowledgeDocument> {
  return apiRequest<KnowledgeDocument>('/ai/admin/knowledge/documents', {
    method: 'POST',
    body: payload,
  })
}

/** 修改标题、分类或替换原件；版本号用于检测并发修改。 */
export function updateKnowledgeDocument(
  id: number,
  payload: { version: number; title: string; category: string; fileKey: string },
): Promise<KnowledgeDocument> {
  return apiRequest<KnowledgeDocument>('/ai/admin/knowledge/documents/' + id, {
    method: 'PUT',
    body: payload,
  })
}

/** 启用或停用文档；停用时服务端同步清理向量。 */
export function setKnowledgeDocumentEnabled(id: number, enabled: boolean): Promise<KnowledgeDocument> {
  return apiRequest<KnowledgeDocument>('/ai/admin/knowledge/documents/' + id + '/status', {
    method: 'POST',
    body: { enabled },
  })
}

/** 删除文档；deleteFile 为 true 时同时删除文件服务中的原件。 */
export function deleteKnowledgeDocument(id: number, deleteFile: boolean): Promise<null> {
  return apiRequest<null>(
    '/ai/admin/knowledge/documents/' + id + toQueryString({ deleteFile: String(deleteFile) }),
    { method: 'DELETE' },
  )
}

/** 手动重建单篇文档；索引进行中时服务端返回 409。 */
export function reindexKnowledgeDocument(id: number): Promise<KnowledgeReindexResult> {
  return apiRequest<KnowledgeReindexResult>('/ai/admin/knowledge/documents/' + id + '/reindex', {
    method: 'POST',
  })
}

/** 批量重建；force 为 true 时重建全部启用文档。 */
export function reindexKnowledge(force: boolean): Promise<KnowledgeReindexResult> {
  return apiRequest<KnowledgeReindexResult>(
    '/ai/admin/knowledge/reindex' + toQueryString({ force: String(force) }),
    { method: 'POST' },
  )
}

/** 检索启用的知识片段，用于管理端验证索引效果。 */
export function searchKnowledge(query: KnowledgeSearchQuery, signal?: AbortSignal): Promise<{
  query: string
  hits: KnowledgeSearchHit[]
}> {
  return apiRequest<{ query: string; hits: KnowledgeSearchHit[] }>('/ai/knowledge/search', {
    method: 'POST',
    body: query,
    signal,
  })
}

/** 上传知识原件；业务类型固定为 AI_KNOWLEDGE_DOC，由文件服务校验类型组与角色。 */
export function uploadKnowledgeFile(file: File): Promise<{ fileKey: string; originalName: string }> {
  const body = new FormData()
  body.append('file', file)
  body.append('bizType', 'AI_KNOWLEDGE_DOC')
  return apiRequest<{ fileKey: string; originalName: string }>('/files/upload', {
    method: 'POST',
    body,
  })
}

/** 以当前管理员令牌下载原件，返回二进制内容供页面生成本地下载链接。 */
export function downloadKnowledgeOriginal(
  fileKey: string,
  signal?: AbortSignal,
): Promise<{ blob: Blob; filename: string | null }> {
  return apiDownload('/files/' + encodeURIComponent(fileKey) + '/content', { signal })
}
