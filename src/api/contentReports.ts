import { apiRequest, toQueryString } from './http.ts'

/**
 * 举报受理队列的管理端契约。
 *
 * 职责：读取按被举报次数排序的聚合队列，并更新某个对象的处理状态。
 * 边界：这里不缓存次数、不在前端重新排序——服务端 COUNT(*) 才是唯一事实来源。
 */

/** 举报对象类型：评论 / 头像 / 昵称。 */
export type ReportTargetType = 'COMMENT' | 'AVATAR' | 'NICKNAME'

/** 举报处理状态。 */
export type ReportStatus = 'PENDING' | 'PROCESSING' | 'RESOLVED' | 'REJECTED'

/** 一个被举报对象一行，次数是服务端按对象聚合的结果。 */
export interface ReportItem {
  targetType: ReportTargetType | string
  targetTypeLabel: string
  targetId: string
  targetContent: string
  reportTypes: string[]
  reportCount: number
  status: ReportStatus | string
  statusLabel: string
  lastReportedAt: string | null
}

/** 读取举报队列；筛选条件留空表示不过滤。 */
export function listContentReports(
  query: { status?: string; targetType?: string } = {},
  signal?: AbortSignal,
): Promise<ReportItem[]> {
  return apiRequest('/moderation/reports' + toQueryString({
    status: query.status,
    targetType: query.targetType,
  }), { signal })
}

/** 更新某对象的举报状态；targetId 使用列表返回的对象公开标识。 */
export function resolveContentReports(
  targetType: string,
  targetId: string,
  status: ReportStatus,
): Promise<null> {
  return apiRequest('/moderation/reports/status', {
    method: 'PATCH',
    body: { targetType, targetId, status },
  })
}
