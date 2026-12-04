import { apiDownload, apiRequest, toQueryString } from './http.ts'

/**
 * 系统日志（审计流水）的管理端契约。
 *
 * 职责：声明审计流水的分页查询参数与返回结构。
 * 边界：审计只读，本模块不提供任何修改或删除接口；写入由各业务服务在服务端完成，
 * 管理端只是查看者。前端埋点不可信，也从不作为审计来源。
 */

/** 审计动作的结果；后端只产生这两个值。 */
export type AuditOutcome = 'SUCCESS' | 'FAILURE'

/** 一条审计流水，与后端 AuditLogVO 对齐。 */
export interface AuditLogEntry {
  auditId: number
  eventId: string
  /** 同一次请求的串联标识；网关未透传时为空。 */
  requestId: string | null
  /** 服务端时间，形如 2026-11-30T17:30:00.123。 */
  occurredAt: string
  serviceName: string
  actorUserId: number | null
  /** 动作发生时的角色快照；匿名或无法解析时为 ANONYMOUS。 */
  actorRole: string
  action: string
  targetType: string
  targetId: string | null
  outcome: AuditOutcome | string
  errorCode: string | null
  /** 变更前快照，JSON 原文；无快照时为 null。 */
  beforeState: string | null
  /** 变更后快照，JSON 原文；无快照时为 null。 */
  afterState: string | null
  clientIp: string | null
  userAgent: string | null
}

/** 审计流水分页结果。 */
export interface AuditLogPage {
  records: AuditLogEntry[]
  total: number
  page: number
  size: number
}

/** 审计查询条件；空值不会拼进查询串。 */
export interface AuditLogQuery {
  /** ISO 日期时间，作为发生时间下界（含）。 */
  from?: string
  /** ISO 日期时间，作为发生时间上界（不含）。 */
  to?: string
  actorUserId?: number | null
  action?: string
  targetType?: string
  targetId?: string
  outcome?: string
  keyword?: string
  page?: number
  size?: number
}

/**
 * 分页读取审计流水。
 *
 * 服务端按发生时间倒序返回，并按操作者、动作、目标、结果与关键词过滤；
 * 每页最多 200 条，超出会被服务端收敛。
 *
 * 接口归属已由 statistics-service 迁到 audit-service：网关把 `/api/audit/**`
 * 剥掉 `/api` 后转发到 audit-service 的 `/audit/**`。
 */
export function listAuditLogs(
  query: AuditLogQuery = {},
  signal?: AbortSignal,
): Promise<AuditLogPage> {
  return apiRequest<AuditLogPage>(
    '/audit/admin/logs' +
      toQueryString({
        from: query.from,
        to: query.to,
        actorUserId: query.actorUserId,
        action: query.action,
        targetType: query.targetType,
        targetId: query.targetId,
        outcome: query.outcome,
        keyword: query.keyword,
        page: query.page,
        size: query.size,
      }),
    { signal },
  )
}

/**
 * 读取审计流水的可查询保留天数。
 *
 * 超期记录仍在库中，但不进入页面与导出；前端只用它展示口径，不自行推算日期边界。
 */
export function fetchAuditRetentionDays(signal?: AbortSignal): Promise<number> {
  return apiRequest<number>('/audit/admin/logs/retention', { signal })
}

/**
 * 按当前筛选条件导出审计流水 CSV。
 *
 * 与列表查询共用同一套条件，服务端还会再做一次脱敏并记录 AUDIT_EXPORT；
 * 上限 5000 条，超出返回 409，调用方应提示缩小时间范围。
 */
export function exportAuditLogs(
  query: AuditLogQuery = {},
  signal?: AbortSignal,
): Promise<{ blob: Blob; filename: string | null }> {
  return apiDownload(
    '/audit/admin/logs/export' +
      toQueryString({
        from: query.from,
        to: query.to,
        actorUserId: query.actorUserId,
        action: query.action,
        targetType: query.targetType,
        targetId: query.targetId,
        outcome: query.outcome,
        keyword: query.keyword,
      }),
    { signal },
  )
}
