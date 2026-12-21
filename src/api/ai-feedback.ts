import { apiRequest, toQueryString } from './http.ts'

/** 按场景、提供方与模型聚合的反馈统计。 */
export interface FeedbackGroup {
  sceneCode: string
  provider: string
  model: string
  totalCount: number
  positiveCount: number
  negativeCount: number
  negativeRate: number
}

/** 后端返回的时间窗汇总与负面原因排行。 */
export interface FeedbackSummary {
  days: number
  fromTime: string
  toTime: string
  totalCount: number
  positiveCount: number
  negativeCount: number
  negativeRate: number
  items: FeedbackGroup[]
  topReasons: { reason: string; count: number }[]
}

/** 查询反馈统计，天数范围与后端保持一致。 */
export function fetchFeedbackSummary(days: number): Promise<FeedbackSummary> {
  return apiRequest<FeedbackSummary>('/ai/admin/feedback/summary' + toQueryString({ days }))
}
