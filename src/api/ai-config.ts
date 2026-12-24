import { apiRequest, toQueryString } from './http.ts'

/**
 * AI 场景配置与 Prompt 版本管理契约。
 *
 * 接口只对 SYSTEM_ADMIN 开放；场景编码与枚举一致，前端不提供新增或删除场景入口。
 * 场景级超时、并发与每日配额留空表示沿用全局默认，提交时显式传 null 才能清空覆盖。
 */

/** 场景配置视图，与后端 AiSceneConfigVO 对齐。 */
export interface AiSceneConfig {
  sceneCode: string
  enabled: boolean
  description: string | null
  /** 场景模型调用总超时（毫秒）；null 表示沿用全局默认。 */
  timeoutMs: number | null
  /** 单用户场景并发上限；null 表示沿用全局默认。 */
  maxUserConcurrency: number | null
  /** 单用户场景每日 token 上限；null 表示沿用全局默认。 */
  sceneDailyTokens: number | null
  /** 思考开关：当前仅落库与展示，模型层尚未接入。 */
  thinkingEnabled: boolean
  updatedAt: string
}

/** 场景整行更新请求；数值参数为 null 表示沿用全局默认。 */
export interface AiSceneUpdatePayload {
  enabled: boolean
  timeoutMs: number | null
  maxUserConcurrency: number | null
  sceneDailyTokens: number | null
  thinkingEnabled: boolean
}

/** Prompt 版本状态。 */
export type AiPromptStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED' | (string & {})

/** Prompt 版本视图，与后端 AiPromptTemplateVO 对齐。 */
export interface AiPromptTemplate {
  id: number
  code: string
  version: number
  content: string
  status: AiPromptStatus
  remark: string | null
  createdAt: string
}

/** 新建 Prompt 草稿请求。 */
export interface AiPromptCreatePayload {
  sceneCode: string
  content: string
  remark?: string
}

/** 读取全部场景配置。 */
export function listAiScenes(signal?: AbortSignal): Promise<AiSceneConfig[]> {
  return apiRequest<AiSceneConfig[]>('/ai/admin/scenes', { signal })
}

/** 整行更新场景配置；空值字段必须显式传 null 才会回到全局默认。 */
export function updateAiScene(
  sceneCode: string,
  payload: AiSceneUpdatePayload,
): Promise<AiSceneConfig> {
  return apiRequest<AiSceneConfig>('/ai/admin/scenes/' + encodeURIComponent(sceneCode), {
    method: 'PUT',
    body: payload,
  })
}

/** 读取 Prompt 版本列表；sceneCode 为空时返回全部场景版本。 */
export function listAiPrompts(sceneCode?: string, signal?: AbortSignal): Promise<AiPromptTemplate[]> {
  return apiRequest<AiPromptTemplate[]>(
    '/ai/admin/prompts' + toQueryString({ sceneCode: sceneCode || undefined }),
    { signal },
  )
}

/** 新建一个 DRAFT 状态的 Prompt 版本，版本号由服务端递增。 */
export function createAiPrompt(payload: AiPromptCreatePayload): Promise<AiPromptTemplate> {
  return apiRequest<AiPromptTemplate>('/ai/admin/prompts', {
    method: 'POST',
    body: payload,
  })
}

/** 启用指定 Prompt 版本；同场景旧 ACTIVE 由服务端自动归档。 */
export function activateAiPrompt(id: number): Promise<AiPromptTemplate> {
  return apiRequest<AiPromptTemplate>('/ai/admin/prompts/' + id + '/activate', {
    method: 'POST',
  })
}
